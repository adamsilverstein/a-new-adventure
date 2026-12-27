import type { CDPSession, Page } from '@playwright/test';
import { addFinePointer, bootGame, expect, test } from './game';

/**
 * #426: with touch as the device, every hint shows the glyph of the on-screen control that does the job, and
 * no key. Touches are raw touch events (`Input.dispatchTouchEvent`), the path a thumb takes.
 *
 * Everything read here is DOM and debug state, so each test boots with `renderer=none`. Shots keep the renderer:
 * `CAPTURE=after npx playwright test e2e/touch-hints.spec.ts` (or `CAPTURE=before` on main, with this spec copied over).
 */
const MEDIA = 'docs/pr-media/426';
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : 'renderer=none';

type Spot = { id: string; roomId: string; radius: number; enabled(): boolean; position(): { x: number; z: number } };
type Hook = {
	step(n: number): void;
	currentRoom: string | null;
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	hud: { teach: { mode: string; text: string | null }; interact: string | null };
	touch: { shown: boolean };
	ctx: {
		input: { device: string };
		entities: { player: { controllable: boolean; teleport(p: object): void } | null; interactables: { all(): Spot[] } };
	};
};
type Pad = { connected: boolean; index: number; id: string; mapping: string; axes: number[]; buttons: { pressed: boolean; touched: boolean; value: number }[]; timestamp: number };
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const PHONE = { width: 844, height: 390 };
const TABLET = { width: 1180, height: 820 };

const device = (page: Page) => game(page, (g) => g.ctx.input.device);
const teach = (page: Page) => game(page, (g) => g.hud.teach);
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const controls = (page: Page) => page.locator('#touch-controls');
/** The glyph on an on-screen button: what a hint for it has to show. */
const buttonGlyph = (page: Page, action: string) => page.locator(`#touch-controls .touch-button[data-action="${action}"] .touch-glyph`).innerHTML();
const menuGlyph = (page: Page, action: string) => page.locator(`#touch-controls .touch-menu-button[data-action="${action}"] .touch-glyph`).innerHTML();
/** The polite live region: what a screen reader is told. */
const said = (page: Page) => page.locator('.hud-live').textContent();

/** One press and release of pad button `index`, each seen by a poll. */
async function padTap(page: Page, index: number): Promise<void> {
	for (const pressed of [true, false]) {
		await page.evaluate(
			([i, on]) => {
				const pads = (window as unknown as { __pads: Pad[] }).__pads;
				pads[0] ??= { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
				pads[0].buttons[i as number] = { pressed: on as boolean, touched: on as boolean, value: on ? 1 : 0 };
			},
			[index, pressed] as const,
		);
		await frames(page);
	}
}

/** A finger down and up at `at`, shorter than a frame. */
async function tap(page: Page, cdp: CDPSession, at: { x: number; y: number }): Promise<void> {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, ...at }] });
	await frames(page);
}

/** On the field, right of the middle: it starts no stick and lands on no button. */
const field = (page: Page) => ({ x: page.viewportSize()!.width * 0.6, y: page.viewportSize()!.height * 0.3 });

async function boot(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, RENDERER);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}

/** Stand the heir beside someone to talk to in the room they start in. */
async function standByVillager(page: Page): Promise<void> {
	const found = await game(page, (g) => {
		const npc = g.ctx.entities.interactables.all().find((i) => i.id.includes(':npc:') && i.roomId === g.currentRoom && i.enabled());
		if (!npc) return false;
		const p = npc.position();
		g.ctx.entities.player!.teleport({ x: p.x + Math.min(0.9, npc.radius * 0.6), y: 0, z: p.z });
		return true;
	});
	expect(found, 'someone to talk to in the first room').toBe(true);
}

const findEmber = (page: Page) => game(page, (g) => g.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));

/** Every key cap in `scope` that names a key or a pad button: there should be none on touch. */
const namedCaps = (page: Page, scope: string) => page.locator(`${scope} kbd`).evaluateAll((caps) => caps.map((cap) => cap.textContent ?? '').filter((text) => text !== ''));

/** PR shots, only when asked: they land in tracked docs/pr-media. */
const shoot = (page: Page, name: string) => (CAPTURE ? page.screenshot({ path: `${MEDIA}/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

test.describe('with only a finger to point with', () => {
	test.use({ hasTouch: true, viewport: PHONE });

	test('the first screen has the on-screen controls and their glyphs before any touch, and the hints follow the device both ways', async ({ page }) => {
		await boot(page, 'touch-hints-first');
		// No finger has come down yet: a phone is touch from the start.
		expect(await device(page)).toBe('touch');
		await expect(controls(page)).toBeVisible();
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'controls', text: 'Move, Attack, Dash, Use' });
		expect(await namedCaps(page, '#hud-teach')).toEqual([]);
		await expect(page.locator('#hud-teach')).toHaveAttribute('data-device', 'touch');
		// Each line carries the glyph its button has.
		for (const [step, action] of [['attack', 'attack'], ['dash', 'dash'], ['interact', 'interact']] as const) {
			expect(await page.locator(`#hud-teach li[data-step="${step}"] kbd svg`).innerHTML(), step).toBe(await buttonGlyph(page, action));
		}
		await expect(page.locator('#hud-teach li[data-step="move"] kbd[data-control="move"] svg')).toBeVisible();

		// A key brings the key caps back, and takes the on-screen controls away.
		await page.keyboard.press('KeyW');
		await expect.poll(async () => (await teach(page)).text).toContain('W A S D Move');
		await expect(controls(page)).toBeHidden();
		// A touch brings the glyphs back.
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, field(page));
		await expect.poll(async () => (await teach(page)).text).toContain('Move, Attack');
		expect(await namedCaps(page, '#hud-teach')).toEqual([]);
		// A pad press brings the pad's.
		await padTap(page, 14);
		await expect.poll(async () => (await teach(page)).text).toContain('L stick Move, X Attack');
		await tap(page, cdp, field(page));
		await expect.poll(async () => (await teach(page)).text).toContain('Move, Attack');
	});

	test('someone in reach needs no hand over them beside the Use button, but is read out as "Use" (#703)', async ({ page }) => {
		await boot(page, 'touch-hints-use');
		await standByVillager(page);
		const cap = page.locator('#hud-interact .hud-interact-key');
		await expect.poll(() => said(page)).toBe('Press Use to talk');
		await expect(page.locator('#touch-controls .touch-button[data-action="interact"]')).toBeVisible();
		await expect(cap).toBeHidden();
		// A second thing in reach: the Use button's hand stands over the one it would take.
		await page.evaluate(() => {
			const g = window.__game as unknown as { currentRoom: string; ctx: { entities: { player: { position: { x: number; z: number } }; interactables: { add(i: unknown): void } } } };
			const { x, z } = g.ctx.entities.player.position;
			g.ctx.entities.interactables.add({ id: 'test:second', roomId: g.currentRoom, radius: 9, prompt: 'prompt.open', position: () => ({ x: x + 4, y: 0, z }), enabled: () => true, interact: () => {} });
		});
		await expect(cap).toBeVisible();
		await expect(cap).toHaveAttribute('data-device', 'touch');
		expect(await cap.textContent()).toBe('');
		expect(await cap.locator('svg').innerHTML()).toBe(await buttonGlyph(page, 'interact'));
		// Round, as the button is.
		const box = (await cap.boundingBox())!;
		expect(Math.abs(box.width - box.height)).toBeLessThan(0.5);
		await shoot(page, 'interact-touch');

		await page.keyboard.press('KeyW');
		await expect(cap).toHaveText('E');
		await expect.poll(() => said(page)).toBe('Press E to talk');
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, field(page));
		await expect(cap).toHaveAttribute('data-device', 'touch');
		expect(await cap.textContent()).toBe('');
	});

	test('a spell found is cast with the Cast button: its glyph is in the line, and no Q is on the spell', async ({ page }) => {
		await boot(page, 'touch-hints-cast');
		await findEmber(page);
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'cast', text: 'Ember found. Press Cast to cast it.' });
		const cap = page.locator('#hud-teach .hud-teach-cast kbd');
		await expect(cap).toHaveAttribute('aria-label', 'Cast');
		expect(await cap.textContent()).toBe('');
		expect(await cap.locator('svg').innerHTML()).toBe(await buttonGlyph(page, 'cast'));
		await expect(page.locator('#hud-teach')).not.toContainText('Q');
		// The Cast button has the spell's corner while it is up; under a menu hud/'s glyph shows, with no key on it.
		await game(page, (g) => g.do('openMenu'));
		await game(page, (g) => g.do('closeMenu'));
		await expect(page.locator('.hud-spell-key')).toHaveAttribute('data-device', 'touch');
		await expect(page.locator('.hud-spell-key')).toBeHidden();
		expect(await page.locator('.hud-spell-key').textContent()).toBe('');

		// The line is still up: a key press mid-line names the key.
		await page.keyboard.press('KeyW');
		await expect.poll(async () => (await teach(page)).text).toBe('Ember found. Press Q to cast it.');
		await expect(page.locator('.hud-spell-key')).toHaveText('Q');
		await expect(page.locator('.hud-spell-key')).toBeVisible();
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, field(page));
		await expect.poll(async () => (await teach(page)).text).toBe('Ember found. Press Cast to cast it.');
	});

	test('the deflect hint shows the Attack button, and is read out as "Attack"', async ({ page }) => {
		await boot(page, 'touch-hints-deflect');
		// The reed shallows have a perched caster: the first one met brings the hint.
		await game(page, (g) => g.do('enterRoom', 'reed-shallows'));
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'deflect', text: 'Attack Swing as a bolt reaches you to send it back.' });
		const cap = page.locator('#hud-teach .hud-teach-cast kbd');
		await expect(cap).toHaveCount(1);
		expect(await cap.textContent()).toBe('');
		expect(await cap.locator('svg').innerHTML()).toBe(await buttonGlyph(page, 'attack'));
		await expect.poll(() => said(page)).toBe('Press Attack as a bolt reaches you to send it back.');

		await page.keyboard.press('KeyW');
		await expect.poll(async () => (await teach(page)).text).toBe('J Click Swing as a bolt reaches you to send it back.');
	});

	// On a phone the hints end the open panel (the short layout); on a tablet they are a row of the footer.
	for (const [size, viewport] of [['phone', PHONE], ['tablet', TABLET]] as const) {
		test(`the menu footer lists the on-screen controls on a ${size}, and keeps its height when a key or a tap swaps the hints`, async ({ page }) => {
			await page.setViewportSize(viewport);
			await boot(page, `touch-hints-footer-${size}`);
			await game(page, (g) => g.do('openMenu'));
			await expect(page.locator('#settings-menu')).toBeVisible();
			expect(await page.locator('#settings-menu').getAttribute('data-compact')).toBe(size === 'phone' ? '' : null);
			const hints = page.locator('#pause-controls');
			await expect(hints).toHaveAttribute('data-device', 'touch');
			expect(await namedCaps(page, '#pause-controls')).toEqual([]);
			expect(await hints.locator('.ana-foot-control').allTextContents()).toEqual([' Move', ' Attack', ' Dash', ' Interact', ' Map', ' Pause']);
			expect(await hints.locator('.ana-foot-control').nth(1).locator('svg').innerHTML()).toBe(await buttonGlyph(page, 'attack'));
			// Map and Pause as their own buttons draw them (#425).
			expect(await hints.locator('.ana-foot-control').nth(4).locator('svg').innerHTML()).toBe(await menuGlyph(page, 'map'));
			expect(await hints.locator('.ana-foot-control').nth(5).locator('svg').innerHTML()).toBe(await menuGlyph(page, 'pause'));
			// No keys to work the menu with either.
			await expect(page.locator('#pause-nav')).toBeHidden();
			await expect(page.locator('#settings-menu')).not.toContainText('Arrow keys');

			// The hints' box and the footer's, wherever the hints are.
			const boxes = () =>
				page.evaluate(() => {
					const box = (sel: string) => {
						const r = document.querySelector(sel)!.getBoundingClientRect();
						return { top: Math.round(r.top), height: Math.round(r.height) };
					};
					return { hints: box('.ana-foot-hints').height, foot: box('.ana-menu-foot') };
				});
			await page.locator('#panel-settings').evaluate((el) => (el.scrollTop = el.scrollHeight));
			const touch = await boxes();
			// The touch hints are one short line: the room under them is what the keyboard's lines will need.
			const line = await hints.evaluate((el) => el.getBoundingClientRect().height);
			expect(touch.hints).toBeGreaterThan(line * 2);

			await page.keyboard.press('ArrowDown');
			await expect(hints).toHaveAttribute('data-device', 'keyboard');
			await expect(hints).toContainText('W');
			expect(await boxes(), 'as tall for the keyboard').toEqual(touch);

			// A tap in the menu brings the touch hints back, and nothing has moved under the finger.
			const title = (await page.locator('#settings-title').boundingBox())!;
			const cdp = await page.context().newCDPSession(page);
			await tap(page, cdp, { x: title.x + title.width / 2, y: title.y + title.height / 2 });
			await expect(hints).toHaveAttribute('data-device', 'touch');
			expect(await boxes(), 'as tall for touch again').toEqual(touch);
		});
	}

	test('the footer makes room for touch hints taller than the keyboard\'s, so a tap on a keyboard footer moves nothing', async ({ page }) => {
		await page.setViewportSize(TABLET);
		await boot(page, 'touch-hints-footer-tall');
		// Stands in for a font or a text size that draws the touch hints taller than the keyboard's four lines.
		await page.addStyleTag({ content: '.ana-foot-controls[data-device="touch"] { font-size: 8em; }' });
		await page.keyboard.press('KeyW');
		await expect.poll(() => device(page)).toBe('keyboard');
		await game(page, (g) => g.do('openMenu'));
		const hints = page.locator('#pause-controls');
		await expect(hints).toHaveAttribute('data-device', 'keyboard');
		const foot = () => page.locator('.ana-menu-foot').evaluate((el) => ({ top: Math.round(el.getBoundingClientRect().top), height: Math.round(el.getBoundingClientRect().height) }));
		const keyboard = await foot();
		const title = (await page.locator('#settings-title').boundingBox())!;
		const cdp = await page.context().newCDPSession(page);
		const at = { x: title.x + title.width / 2, y: title.y + title.height / 2 };
		// A finger down swaps the hints, and nothing moves under it.
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
		await expect(hints).toHaveAttribute('data-device', 'touch');
		expect(await foot()).toEqual(keyboard);
		// The touch layout waits for it to lift (#427): the header above is taller then, and the footer as tall as it was.
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id: 1, ...at }] });
		await expect(page.locator('#settings-menu')).toHaveAttribute('data-device', 'touch');
		expect((await foot()).height).toBe(keyboard.height);
	});

	test('with a spell in hand the footer lists Cast, with the spell\'s glyph', async ({ page }) => {
		await boot(page, 'touch-hints-footer-cast');
		await findEmber(page);
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'cast' });
		const glyph = await buttonGlyph(page, 'cast');
		await game(page, (g) => g.do('openMenu'));
		const lines = page.locator('#pause-controls .ana-foot-control');
		expect(await lines.allTextContents()).toEqual([' Move', ' Attack', ' Dash', ' Interact', ' Cast', ' Map', ' Pause']);
		expect(await lines.nth(4).locator('svg').innerHTML()).toBe(glyph);
	});
});

test.describe('on a desktop', () => {
	test('nothing is touch until a finger comes down: the keys are named and no control is on screen', async ({ page }) => {
		await boot(page, 'touch-hints-desktop');
		expect(await device(page)).toBe('keyboard');
		await expect(controls(page)).toBeHidden();
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'controls', text: 'W A S D Move, J Click Attack, Space Dash, E Use' });
		await expect(page.locator('#hud-teach kbd svg')).toHaveCount(0);
		await game(page, (g) => g.do('openMenu'));
		await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'keyboard');
		await expect(page.locator('#pause-nav')).toContainText('Arrow keys');
	});
});

test.describe('on a laptop with a touch screen', () => {
	test.use({ hasTouch: true });

	test('the keys are named until a finger comes down, and then the glyphs show', async ({ page }) => {
		await addFinePointer(page);
		await boot(page, 'touch-hints-laptop');
		expect(await device(page)).toBe('keyboard');
		await expect(controls(page)).toBeHidden();
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'controls', text: 'W A S D Move, J Click Attack, Space Dash, E Use' });
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, field(page));
		await expect.poll(async () => (await teach(page)).text).toContain('Move, Attack');
		await expect(controls(page)).toBeVisible();
	});
});

/** PR media: each hint on a phone and a tablet. Skipped unless CAPTURE names the build (`before` or `after`). */
test.describe('shots', () => {
	test.skip(!CAPTURE, 'only for PR media');
	for (const [size, viewport] of [['phone', PHONE], ['tablet', TABLET]] as const) {
		test.describe(size, () => {
			test.use({ hasTouch: true, viewport });

			test(`each hint at ${viewport.width}x${viewport.height}`, async ({ page }) => {
				await boot(page, `touch-hints-shots-${size}`);
				const cdp = await page.context().newCDPSession(page);
				// On main a phone is the keyboard until its first touch: this makes both builds touch.
				await tap(page, cdp, field(page));
				await expect.poll(() => device(page)).toBe('touch');
				await expect(page.locator('#hud-teach')).toBeVisible();
				await frames(page);
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-first-run.png` });

				await standByVillager(page);
				await frames(page);
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-interact.png` });

				await game(page, (g) => g.ctx.entities.player!.teleport({ x: 0, y: 0, z: 0 }));
				await findEmber(page);
				await expect.poll(async () => (await teach(page)).mode).toBe('cast');
				await frames(page);
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-cast-line.png` });

				await game(page, (g) => g.do('enterRoom', 'reed-shallows'));
				await expect.poll(async () => (await teach(page)).mode).toBe('deflect');
				await frames(page);
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-deflect.png` });

				// Behind the menu the Cast button is away and hud/'s spell glyph has its corner.
				await game(page, (g) => g.do('openMenu'));
				await expect(page.locator('#settings-menu')).toBeVisible();
				// On a phone the hints end the panel.
				await page.locator('#panel-settings').evaluate((el) => (el.scrollTop = el.scrollHeight));
				await frames(page);
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-menu-footer.png` });
				await page.addStyleTag({ content: '#settings-menu, #settings-menu::backdrop { opacity: 0; }' });
				await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${size}-spell.png` });
			});
		});
	}

	for (const input of ['keyboard', 'gamepad'] as const) {
		test(`${input} hints, to show nothing changed`, async ({ page }) => {
			await page.setViewportSize({ width: 1280, height: 720 });
			await boot(page, `touch-hints-shots-${input}`);
			if (input === 'gamepad') await padTap(page, 14);
			else await page.keyboard.press('KeyW');
			await expect.poll(() => device(page)).toBe(input);
			await standByVillager(page);
			await findEmber(page);
			await expect(page.locator('#hud-interact')).toBeVisible();
			// Stop the clock, so both builds are shot on the same frame of the same scene.
			await game(page, (g) => g.do('openMenu'));
			await frames(page);
			await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${input}-menu.png` });
		});
	}
});
