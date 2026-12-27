import type { Page } from '@playwright/test';
import { expect, gotoGame, test, type GameHook } from './game';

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

/**
 * The same boxes, read on the first frame `sel` is up without `gone` and nothing is still moving. Ask before it happens:
 * the page watches for itself, so a line that is alone for only a second isn't missed on a slow machine.
 */
async function boxesOnce(page: Page, sel: string, gone: string, named: Record<string, string>): Promise<{ boxes: Promise<Box[]> }> {
	await page.evaluate(([sel, gone, named]) => {
		const shown = (s: string) => [...document.querySelectorAll(s)].filter((el) => el.getBoundingClientRect().height > 0 && getComputedStyle(el).visibility !== 'hidden');
		(window as unknown as { __once: Promise<Box[]> }).__once = new Promise((done) => {
			const tick = () => {
				const moving = document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity);
				if (shown(gone).length || !shown(sel).length || moving) return void requestAnimationFrame(tick);
				done(Object.entries(named).flatMap(([name, s]) => shown(s).map((el, n) => {
					const r = el.getBoundingClientRect();
					return { name: n ? `${name} ${n + 1}` : name, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
				})));
			};
			tick();
		});
	}, [sel, gone, named] as const);
	return { boxes: page.evaluate(() => (window as unknown as { __once: Promise<Box[]> }).__once) };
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
			await expect(page.locator('.hud-item')).toBeVisible();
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
			// At 568x320 and 100% the line beside the toast has only its last second left alone, after the opening caption: watched for from here.
			const alone = await boxesOnce(page, '#hud-teach', '.hud-item', named);
			alone.boxes.catch(() => undefined);
			check(await boxes(page, named), 'with the item toast up');
			// On the shortest screens the Cast line waits for the toast (#472).
			const waited = !(await page.locator('#hud-teach').isVisible());
			// The Cast line on its own, once the item's toast has gone (#472: at 568x320 and 200% it covered the coins).
			check(await alone.boxes, 'with the Cast line up');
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
				// The new heir's name stays over the button (#667), but for a screen too short for both, where the button says it.
				const named = view.height / (16 * scale) >= 14;
				await expect(prompt).toHaveText(named ? /Continue$/ : /Continue as \S/, { useInnerText: true });
				const words = { 'generation line': '.hud-card-gen', "heir's name": '.hud-card-heir' };
				const handoff = await boxes(page, { 'chronicle line': '.hud-chronicle', 'Continue button': '#hud-continue', ...(named && words) });
				expect(handoff.map((b) => b.name)).toEqual(['chronicle line', 'Continue button', ...(named ? Object.keys(words) : [])]);
				// The ring round the button leaves the line whole: 10 px clear of it.
				const [chronicle, button] = handoff;
				const ring = await prompt.evaluate((e) => 0.45 * parseFloat(getComputedStyle(e).fontSize));
				expect(button!.top - ring - chronicle!.bottom, 'clear of the line').toBeGreaterThanOrEqual(10);
				expect(button!.bottom + ring, 'the ring on screen').toBeLessThanOrEqual(view.height);
				if (!named) await expect(page.locator('.hud-card')).toBeHidden();
				for (const b of handoff) {
					expect(b.top, `${b.name} on screen`).toBeGreaterThanOrEqual(0);
					expect(b.bottom, `${b.name} on screen`).toBeLessThanOrEqual(view.height);
				}
				for (const [i, a] of handoff.entries()) for (const b of handoff.slice(i + 1)) expect(overlaps(a, b), `${a.name} under the ${b.name}`).toBe(false);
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

test.describe('the inherited chest (#580)', () => {
	for (const [view, scale] of [SMALL, SE, { width: 844, height: 390 }].flatMap((view) => [1, 1.5, 2].map((scale) => [view, scale] as const))) {
		test(`at ${view.width}x${view.height} and ${scale * 100}% text the find and the ancestor's note keep off the hearts, the coins and the edges, and both are read`, async ({ page }) => {
			await page.setViewportSize(view);
			await page.addInitScript((scale) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: scale })), scale);
			await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&kingdom=phone-chest-${view.width}-${scale * 10}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
			const playing = () => expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false), { timeout: 30_000 }).toBe(true);
			await playing();
			await firstTouch(page);
			for (const heir of ['first', 'second']) {
				if (heir === 'second') {
					await game(page, (g) => g.do('nextGeneration'));
					await page.waitForFunction(() => (window.__game as unknown as Hook).generation === 2);
					await playing();
				}
				// Every line the screen reader is given, from here on.
				await page.evaluate(() => {
					const w = window as unknown as { __said: string[]; __watch?: MutationObserver };
					w.__said = [];
					w.__watch?.disconnect();
					const live = document.querySelector('.hud-live')!;
					w.__watch = new MutationObserver(() => live.textContent && w.__said.push(live.textContent));
					w.__watch.observe(live, { childList: true });
				});
				await page.evaluate(() => (window.__game as unknown as Hook).emit('chest:opened', { chestId: 'x', kind: 'inherited', roomId: window.__game!.currentRoom, position: { x: 0, y: 0, z: 0 }, contents: [] }));
				// The gauntlets are news to the first heir only (#634).
				await expect(page.locator('.hud-item')).toBeVisible({ visible: heir === 'first' });
				const check = async (when: string) => {
					await settled(page);
					const shown = await boxes(page, { find: '.hud-item', note: '.hud-note', hearts: '.hud-hearts', coins: '.hud-coins', generation: '.hud-tr' });
					// One that has gone stands over nothing.
					expect(shown.map((b) => b.name), `what is up ${when}`).toContain(when === 'with the find up' ? 'find' : 'note');
					for (const b of shown.filter((b) => b.name === 'find' || b.name === 'note')) {
						expect.soft(b.top, `the ${heir} heir's ${b.name} under the top ${when}`).toBeGreaterThanOrEqual(0);
						expect.soft(b.bottom, `the ${heir} heir's ${b.name} over the foot ${when}`).toBeLessThanOrEqual(view.height);
						for (const corner of shown) if (corner !== b) expect.soft(overlaps(b, corner), `the ${heir} heir's ${b.name} over the ${corner.name} ${when}`).toBe(false);
					}
				};
				if (heir === 'first') await check('with the find up');
				const note = page.locator('.hud-note');
				await expect(note).toBeVisible({ timeout: 15_000 });
				await check('with the note up');
				// Said whole and once, whether it came up with the find or after it. Lines take turns, so it may be said a little later.
				const text = await page.evaluate(() => document.querySelector('.hud-note-author')!.textContent!.replace(/^\W+/, ''));
				// The queue also says older lines that name the same heir, so count the note's own line only.
				const said = () => page.evaluate((from) => (window as unknown as { __said: string[] }).__said.filter((line) => line.startsWith(from)).length, `A note from ${text}: `);
				await expect.poll(said, { message: `the ${heir} heir's note, said aloud`, timeout: 30_000 }).toBe(1);
				await expect(note).toBeHidden({ timeout: 15_000 });
				await expect(page.locator('.hud-item')).toBeHidden({ timeout: 15_000 });
				expect(await said(), `the ${heir} heir's note, said once`).toBe(1);
			}
		});
	}
});

test.describe('a guardian on a phone (#580)', () => {
	for (const view of [SMALL, SE, { width: 844, height: 390 }]) {
		test(`at ${view.width}x${view.height} the stag's name and bar stand clear of the stag, the find and the corners`, async ({ page }) => {
			await page.setViewportSize(view);
			await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&room=village&kingdom=phone-stag-${view.width}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
			await firstTouch(page);
			await expect(page.locator('.hud-guardian'), 'no bar without a guardian').toBeHidden();
			await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&room=guardian-glade&kingdom=phone-stag-${view.width}`);
			await expect(page.locator('.hud-guardian-bar')).toBeVisible({ timeout: 30_000 });
			await firstTouch(page);
			await game(page, (g) => g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' }));
			const named = { name: '.hud-guardian-name', bar: '.hud-guardian-bar', outcome: '.hud-guardian-outcome', find: '.hud-item', hearts: '.hud-hearts', coins: '.hud-coins', generation: '.hud-tr', 'touch button': '#touch-controls .touch-button:not([hidden])' };
			const check = async (when: string) => {
				await settled(page);
				const shown = await boxes(page, named);
				for (const b of shown) for (const other of shown) if (b !== other) expect.soft(overlaps(b, other), `${b.name} over ${other.name} ${when}`).toBe(false);
				// The stag stands in the upper half of the screen as the heir comes in, and nothing of its own bar does.
				for (const b of shown.filter((b) => ['name', 'bar', 'outcome'].includes(b.name))) {
					expect.soft(b.top, `${b.name} in the lower half ${when}`).toBeGreaterThan(view.height / 2);
					expect.soft(b.bottom, `${b.name} on screen ${when}`).toBeLessThanOrEqual(view.height);
				}
				return shown.map((b) => b.name);
			};
			expect(await check('in the fight')).toEqual(expect.arrayContaining(['name', 'bar', 'find']));
			await game(page, (g) => g.emit('guardian:resolved', { guardianId: 'old-stag', roomId: 'guardian-glade', outcome: 'spared', generation: 1 }));
			expect(await check('once it is over')).toEqual(expect.arrayContaining(['outcome', 'find']));
		});
	}
});
