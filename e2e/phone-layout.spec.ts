import { expect, test, type Page } from '@playwright/test';
import { gotoGame, type GameHook } from './game';

/**
 * #429, #450, #458: a phone held sideways, with and without a notch. Boxes, not pixels: each test reads
 * where the HUD, the on-screen controls and the menu sit, and checks them against the screen and each other.
 */

/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=after npx playwright test e2e/phone-layout.spec.ts`. */
const MEDIA = process.env.SHOT_DIR ?? 'docs/pr-media/429';
/** Text sizes for the shots, e.g. `SHOT_SCALES=1.5,2` (#472). */
const SHOT_SCALES = (process.env.SHOT_SCALES ?? '1,2').split(',').map(Number);
const CAPTURE = process.env.CAPTURE ?? '';

type Hook = GameHook & {
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	events: string[];
	generation: number;
	ctx: { entities: { player: { controllable: boolean } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const SE = { width: 667, height: 375 };
const SMALL = { width: 568, height: 320 };

test.use({ hasTouch: true });
test.beforeEach(() => {
	// Boots the game, with the renderer for the shots; slow on a busy machine.
	test.slow();
});

async function frames(page: Page, n = 2): Promise<void> {
	await page.evaluate((n) => new Promise<void>((done) => {
		let left = n;
		const tick = () => (--left <= 0 ? done() : requestAnimationFrame(tick));
		requestAnimationFrame(tick);
	}), n);
}

/** Every animation that ends has ended: toasts rise in, so their boxes move for a moment. */
async function settled(page: Page): Promise<void> {
	await frames(page);
	await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
}

/** A tap on the field, right of the middle: brings the on-screen controls up without starting the stick. */
async function firstTouch(page: Page): Promise<void> {
	const view = page.viewportSize()!;
	await page.touchscreen.tap(view.width * 0.6, view.height * 0.3);
	await expect(page.locator('#touch-controls')).toBeVisible();
}

type Box = { name: string; left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Boxes of what is on screen now, by selector; anything hidden or empty is left out. */
function boxes(page: Page, named: Record<string, string>): Promise<Box[]> {
	return page.evaluate((named) => {
		const out: Box[] = [];
		for (const [name, sel] of Object.entries(named)) {
			let n = 0;
			document.querySelectorAll(sel).forEach((el) => {
				const r = el.getBoundingClientRect();
				const style = getComputedStyle(el);
				// Numbered among those shown, so the first shown is always plain `name`.
				if (r.width > 0 && r.height > 0 && style.visibility !== 'hidden') out.push({ name: n++ ? `${name} ${n}` : name, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
			});
		}
		return out;
	}, named);
}

/** An iPhone held sideways: the notch's inset on both sides, the home indicator's at the bottom. */
const INSETS = { top: 0, right: 47, bottom: 21, left: 47 };

test.describe('inside the safe area (#429)', () => {
	// Every phone at every text size the setting offers past 100%, up to 200% (#472).
	for (const [view, scale] of [
		[SMALL, 1],
		[SMALL, 1.5],
		[SMALL, 2],
		[SE, 1],
		[SE, 1.5],
		[SE, 2],
		[{ width: 844, height: 390 }, 1],
		[{ width: 844, height: 390 }, 1.5],
		[{ width: 844, height: 390 }, 2],
	] as const) {
		test(`at ${view.width}x${view.height} and ${scale * 100}% text the HUD, the controls and the menu keep off the notch and the home indicator`, async ({ page }) => {
			await page.setViewportSize(view);
			await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=phone-safe-${view.width}-${scale * 10}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
			await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false), { timeout: 30_000 }).toBe(true);
			// Chromium has no notch to report, so the page's own names for the insets are set as Safari would.
			await page.addStyleTag({ content: `:root { --safe-top: ${INSETS.top}px; --safe-right: ${INSETS.right}px; --safe-bottom: ${INSETS.bottom}px; --safe-left: ${INSETS.left}px; }` });
			await game(page, (g) => g.do('setSettings', { minimap: true }));
			await page.evaluate((textScale) => window.__game!.do('setSettings', { textScale }), scale);
			await firstTouch(page);
			await game(page, (g) => g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' }));
			await expect(page.locator('.touch-button[data-action="cast"]')).toBeVisible();
			await settled(page);
			const safe = { left: INSETS.left, top: INSETS.top, right: view.width - INSETS.right, bottom: view.height - INSETS.bottom };
			const inside = (b: Box, where: string) => {
				expect(b.left, `${b.name} left ${where}`).toBeGreaterThanOrEqual(safe.left);
				expect(b.top, `${b.name} top ${where}`).toBeGreaterThanOrEqual(safe.top);
				expect(b.right, `${b.name} right ${where}`).toBeLessThanOrEqual(safe.right);
				expect(b.bottom, `${b.name} bottom ${where}`).toBeLessThanOrEqual(safe.bottom);
			};
			const named = {
				hearts: '.hud-hearts',
				coins: '.hud-coins',
				generation: '.hud-tr',
				minimap: '.minimap',
				// The item's toast and the first-run panel. Not the opening caption over them, which only a test's skipIntro brings.
				toast: '.hud-item, #hud-teach',
				'touch button': '#touch-controls .touch-button:not([hidden])',
				'menu button': '#touch-controls .touch-menu-button',
			};
			const check = (play: Box[], when: string) => {
				for (const name of ['hearts', 'coins', 'generation', 'minimap', 'toast', 'touch button', 'menu button']) expect(play.map((b) => b.name), `${name} on screen ${when}`).toContain(name);
				for (const b of play) inside(b, when);
				// And none over another: the toasts and the first-run panel keep clear of the buttons too.
				for (const a of play) for (const b of play) if (a !== b && !(a.name.startsWith('touch button') && b.name.startsWith('touch button'))) expect(overlaps(a, b), `${a.name} over ${b.name} ${when}`).toBe(false);
			};
			check(await boxes(page, named), 'with the item toast up');
			// On the shortest screens the Cast line waits for the toast (#472).
			const waited = !(await page.locator('#hud-teach').isVisible());
			// The Cast line on its own, once the item's toast has gone (#472: at 568x320 and 200% it covered the coins).
			await expect(page.locator('.hud-item')).toBeHidden({ timeout: 20_000 });
			await expect(page.locator('#hud-teach')).toBeVisible();
			await settled(page);
			check(await boxes(page, named), 'with the Cast line up');
			// Where it waited for the toast, it waited with its time untouched: the line's 6 s are still to run.
			if (waited) {
				await page.waitForTimeout(3000);
				await expect(page.locator('#hud-teach'), 'the Cast line 3 s after the toast').toBeVisible();
			}

			// The stick is drawn where the thumb lands, not off by the inset.
			const cdp = await page.context().newCDPSession(page);
			const at = { x: INSETS.left + 60, y: view.height - INSETS.bottom - 70 };
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
			await frames(page);
			const [knob] = await boxes(page, { knob: '#touch-controls .touch-stick-knob' });
			expect(Math.abs((knob!.left + knob!.right) / 2 - at.x), 'the knob is under the thumb').toBeLessThan(2);
			expect(Math.abs((knob!.top + knob!.bottom) / 2 - at.y), 'the knob is under the thumb').toBeLessThan(2);
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, ...at }] });

			await game(page, (g) => g.do('openMenu'));
			const [menu] = await boxes(page, { menu: '#settings-menu' });
			inside(menu!, 'with the menu open');
		});
	}
});

test.describe("the card's line (#429)", () => {
	for (const view of [SMALL, SE, { width: 844, height: 390 }, { width: 1180, height: 820 }]) {
		for (const scale of [1, 2]) {
			test(`at ${view.width}x${view.height} and ${scale * 100}% text it clears the heir's name and the Continue button, with no first-run panel behind it`, async ({ page }) => {
				await page.setViewportSize(view);
				await page.addInitScript((scale) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: scale })), scale);
				await gotoGame(page, `/?seed=1&fresh=1&renderer=none&kingdom=phone-card-${view.width}-${scale}`);
				await page.waitForFunction(() => (window.__game as unknown as { hud?: { card: boolean } } | undefined)?.hud?.card === true);
				await expect(page.locator('.hud-chronicle')).toBeVisible();
				// The run has started under the card, so the first-run panel has its lines: it waits for the card to go.
				await page.waitForFunction(() => (window.__game as unknown as Hook).events.includes('run:started'));
				await frames(page);
				await expect(page.locator('#hud-teach')).toBeHidden();
				const card = await boxes(page, { 'generation line': '.hud-card-gen', "heir's name": '.hud-card-heir', 'chronicle line': '.hud-chronicle' });
				const line = card.find((b) => b.name === 'chronicle line')!;
				for (const b of card) {
					expect(b.top, `${b.name} on screen`).toBeGreaterThanOrEqual(0);
					expect(b.bottom, `${b.name} on screen`).toBeLessThanOrEqual(view.height);
					if (b !== line) expect(overlaps(b, line), `the line under ${b.name}`).toBe(false);
				}
				// Nor does the card's text run over the hearts or the coins, which show through the painted card's veil (#472).
				for (const b of await boxes(page, { hearts: '.hud-hearts', coins: '.hud-coins', generation: '.hud-tr' })) for (const c of card) expect(overlaps(b, c), `${c.name} over the ${b.name}`).toBe(false);

				await page.waitForFunction(() => (window.__game as unknown as Hook).events.includes('intro:finished'));
				await expect(page.locator('#hud-teach')).toBeVisible();
				await game(page, (g) => g.do('damagePlayer', 10));
				await page.waitForFunction(() => (window.__game as unknown as Hook).generation === 2);
				const prompt = page.getByRole('button', { name: /^Continue as / });
				await expect(prompt).toBeVisible({ timeout: 15_000 });
				await expect(page.locator('.hud-chronicle')).toBeVisible();
				const handoff = await boxes(page, { 'chronicle line': '.hud-chronicle', 'Continue button': '#hud-continue' });
				expect(handoff.map((b) => b.name)).toEqual(['chronicle line', 'Continue button']);
				for (const b of handoff) {
					expect(b.top, `${b.name} on screen`).toBeGreaterThanOrEqual(0);
					expect(b.bottom, `${b.name} on screen`).toBeLessThanOrEqual(view.height);
				}
				expect(overlaps(handoff[0]!, handoff[1]!), 'the line under the Continue button').toBe(false);
			});
		}
	}

	test('a desktop window keeps the card as it was: the line low and on its own', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 720 });
		await gotoGame(page, '/?seed=1&fresh=1&renderer=none&kingdom=phone-card-desktop');
		await page.waitForFunction(() => (window.__game as unknown as { hud?: { card: boolean } } | undefined)?.hud?.card === true);
		const placed = await page.evaluate(() => {
			const line = document.querySelector('.hud-chronicle')!;
			const style = getComputedStyle(line);
			return { position: style.position, bottom: parseFloat(style.bottom) };
		});
		expect(placed.position).toBe('absolute');
		expect(placed.bottom).toBeCloseTo(720 * 0.22, 0);
	});
});

test.describe('PR shots', () => {
	test.skip(!CAPTURE, 'screenshots are taken with CAPTURE=<before|after>');

	for (const [label, view] of [
		['667x375', SE],
		['568x320', SMALL],
	] as const) {
		for (const scale of SHOT_SCALES) {
			test(`${label} at ${scale * 100}% text`, async ({ page }) => {
				await page.setViewportSize(view);
				const name = (what: string) => `${MEDIA}/${CAPTURE}-${label}-${scale * 100}-${what}.png`;
				await page.addInitScript((scale) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: scale })), scale);
				// No skipIntro: the first card and the first-run panel.
				await gotoGame(page, `/?seed=1&fresh=1&kingdom=phone-shots-${view.width}-${scale}`);
				await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as { hud: { card: boolean } }).hud?.card === true);
				await page.waitForTimeout(900);
				await page.screenshot({ path: name('first-card') });
				await page.waitForFunction(() => (window.__game as unknown as Hook).events.includes('intro:finished'));
				await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false), { timeout: 30_000 }).toBe(true);
				await firstTouch(page);
				await game(page, (g) => g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' }));
				await page.waitForTimeout(900);
				await page.screenshot({ path: name('play') });
				// The Cast line on its own, once the item's toast has gone.
				await expect(page.locator('.hud-item')).toBeHidden({ timeout: 20_000 });
				await page.waitForTimeout(600);
				await page.screenshot({ path: name('play-cast') });
				await game(page, (g) => g.do('openMenu'));
				await page.waitForTimeout(400);
				await page.screenshot({ path: name('menu-settings') });
				await game(page, (g) => g.do('openMenu', 'map'));
				await game(page, (g) => g.do('closeMenu'));
				await game(page, (g) => g.do('openMenu', 'map'));
				await page.waitForTimeout(400);
				await page.screenshot({ path: name('menu-map') });
				await game(page, (g) => g.do('closeMenu'));
				await frames(page, 4);
				await game(page, (g) => g.do('damagePlayer', 10));
				await page.waitForFunction(() => (window.__game as unknown as Hook).generation === 2);
				const prompt = page.getByRole('button', { name: /^Continue as / });
				await expect(prompt).toBeVisible({ timeout: 15_000 });
				await page.waitForTimeout(600);
				await page.screenshot({ path: name('continue') });
			});
		}
	}
});
