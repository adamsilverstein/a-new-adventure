import type { Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { addFinePointer, bootGame, expect, gotoGame, noPixels, smallWindow, test } from './game';

/** #423: touch as a third input device. Nothing here is visible; the on-screen controls (#424) call `ctx.input.touch`. */

type Touch = {
	move(x: number, y: number): void;
	press(action: string, id?: number): void;
	release(action: string, id?: number): void;
	tap(action: string): void;
	releaseAll(): void;
};
type Hook = {
	step(n: number): void;
	menuTab: string | null;
	playerPosition: { x: number; y: number; z: number } | null;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		input: { device: string; touch: Touch; held(action: string): boolean; move(): { x: number; y: number } };
		entities: { player: { controllable: boolean; teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } | null };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

test.use({ hasTouch: true });
// Boots the game; slow on a busy machine.
test.beforeEach(async ({ page }) => {
	test.slow();
	await noPixels(page);
});

const device = (page: Page) => game(page, (g) => g.ctx.input.device);
const swings = (page: Page) => game(page, (g) => g.bus.log.filter((e) => e.type === 'player:attack').length);

async function boot(page: Page, kingdom: string, query = ''): Promise<void> {
	await bootGame(page, kingdom, query);
	// With a canvas a busy machine draws a few frames a second, and the heir needs a good many of them.
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false), { timeout: 20_000 }).toBe(true);
}

/** The middle of the play field, clear of the HUD's corners. */
async function fieldCentre(page: Page): Promise<{ x: number; y: number }> {
	const view = page.viewportSize()!;
	return { x: view.width / 2, y: view.height / 2 };
}

test('the first touch makes touch the device, and a key press gives it back', async ({ page }) => {
	// A laptop with a touch screen starts as the keyboard; a phone starts as touch (#426, e2e/touch-hints.spec.ts).
	await addFinePointer(page);
	await boot(page, 'touch-device', 'renderer=none');
	expect(await device(page)).toBe('keyboard');
	const at = await fieldCentre(page);
	await page.touchscreen.tap(at.x, at.y);
	await expect.poll(() => device(page)).toBe('touch');
	await page.keyboard.press('KeyW');
	await expect.poll(() => device(page)).toBe('keyboard');
	const seen = await game(page, (g) => g.bus.log.filter((e) => e.type === 'input:device').map((e) => e.payload.device));
	expect(seen).toEqual(['touch', 'keyboard']);
});

// With a canvas the touch is cancelled there; without one (renderer=none) the mouse events are told apart on arrival.
for (const [name, query] of [
	['on the canvas', ''],
	['with no canvas', 'renderer=none'],
] as const) {
	test(`a tap on the play field does not swing, ${name}`, async ({ page }) => {
		await boot(page, `touch-tap-${query ? 'none' : 'gl'}`, query);
		const at = await fieldCentre(page);
		await page.touchscreen.tap(at.x, at.y);
		await page.touchscreen.tap(at.x + 30, at.y);
		await expect.poll(() => device(page)).toBe('touch');
		await game(page, (g) => g.step(10));
		expect(await swings(page)).toBe(0);
		expect(await device(page)).toBe('touch');
	});
}

test('a real mouse click still swings on a touch screen, and makes the keyboard the device', async ({ page }) => {
	await boot(page, 'touch-mouse');
	const at = await fieldCentre(page);
	await page.touchscreen.tap(at.x, at.y);
	await expect.poll(() => device(page)).toBe('touch');
	await page.mouse.move(at.x - 100, at.y - 60);
	// Sent together: waiting for each on a slow machine holds the button long enough to swing again (#676).
	await Promise.all([page.mouse.down(), page.mouse.up()]);
	await expect.poll(() => swings(page)).toBe(1);
	expect(await device(page)).toBe('keyboard');
});

test('a touch control taps and holds actions with a key\'s edges, and steers the heir', async ({ page }) => {
	await boot(page, 'touch-source', 'renderer=none');
	const out = await game(page, (g) => {
		const count = (type: string) => g.bus.log.filter((e) => e.type === type).length;
		const touch = g.ctx.input.touch;
		// Two taps in one task: no animation frame can poll between them.
		touch.tap('interact');
		touch.tap('interact');
		g.step(2);
		const uses = count('player:interact');
		const start = { ...g.playerPosition! };
		touch.move(1, 0);
		g.step(30);
		const walked = g.playerPosition!.x - start.x;
		touch.press('dash', 4);
		g.step(1);
		const held = g.ctx.input.held('dash');
		touch.releaseAll();
		g.step(1);
		return { uses, walked, held, device: g.ctx.input.device, dashes: count('player:dash'), after: { held: g.ctx.input.held('dash'), move: g.ctx.input.move() } };
	});
	expect(out.uses).toBe(2);
	expect(out.walked).toBeGreaterThan(0.5);
	expect(out.held).toBe(true);
	expect(out.dashes).toBe(1);
	expect(out.device).toBe('touch');
	expect(out.after).toEqual({ held: false, move: { x: 0, y: 0 } });
});

// Needs the camera for the mouse aim it must not use, so a real renderer.
test('an attack on touch goes along the facing, not at the pointer', async ({ page }) => {
	await boot(page, 'touch-aim');
	await page.evaluate(() => window.__game!.do('setSettings', { gameSpeed: 0.25 }));
	// The mouse moved in play a moment ago, up and left: a key attack would aim at it.
	const box = (await page.locator('canvas').first().boundingBox())!;
	await page.mouse.move(box.x + 40, box.y + 40);
	await page.mouse.move(box.x + 10, box.y + 10);
	await page.waitForTimeout(100);
	const direction = await game(page, (g) => {
		const p = g.ctx.entities.player!;
		p.teleport({ x: 200, y: 0, z: 200 });
		p.facing.set(1, 0, 0);
		g.bus.log.length = 0;
		g.ctx.input.touch.tap('attack');
		g.step(2);
		return g.bus.log.find((e) => e.type === 'player:attack')?.payload.direction ?? null;
	});
	expect(direction).toMatchObject({ x: 1, z: 0 });
});

test('lifting the last finger releases what a control still holds', async ({ page }) => {
	await boot(page, 'touch-lift', 'renderer=none');
	const at = await fieldCentre(page);
	await game(page, (g) => {
		g.ctx.input.touch.press('attack', 9);
		g.ctx.input.touch.move(0, -1);
		g.step(1);
	});
	expect(await game(page, (g) => g.ctx.input.held('attack'))).toBe(true);
	await page.touchscreen.tap(at.x, at.y);
	await game(page, (g) => g.step(2));
	expect(await game(page, (g) => ({ held: g.ctx.input.held('attack'), move: g.ctx.input.move() }))).toEqual({ held: false, move: { x: 0, y: 0 } });
});

// The touchend of a touch goes to the element it started on, and never reaches the window once that element is gone.
test('a control removed under a finger does not leave its hold or the stick behind', async ({ page }) => {
	await boot(page, 'touch-removed', 'renderer=none');
	await page.evaluate(() => {
		const g = (window as unknown as { __game: Hook }).__game;
		const button = document.createElement('button');
		button.id = 'touch-probe';
		button.style.cssText = 'position: fixed; left: 40px; bottom: 40px; width: 80px; height: 80px;';
		button.addEventListener('pointerdown', (e) => {
			g.ctx.input.touch.press('attack', e.pointerId);
			g.ctx.input.touch.move(1, 0);
			button.remove();
		});
		button.addEventListener('pointerup', (e) => g.ctx.input.touch.release('attack', e.pointerId));
		document.querySelector('#overlay')!.append(button);
	});
	const box = (await page.locator('#touch-probe').boundingBox())!;
	await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
	await expect(page.locator('#touch-probe')).toHaveCount(0);
	await game(page, (g) => g.step(2));
	expect(await game(page, (g) => ({ held: g.ctx.input.held('attack'), move: g.ctx.input.move() }))).toEqual({ held: false, move: { x: 0, y: 0 } });
	// On the play field, well clear of where the probe was.
	const at = await fieldCentre(page);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.up();
	await expect.poll(() => swings(page)).toBeGreaterThan(0);
});

test.describe('browser gestures', () => {
	type Point = { x: number; y: number };
	/**
	 * Fingers on the glass, as raw touch events: the browser makes the pan, pinch or long press of them itself,
	 * which is where `touch-action` is asked. Each finger goes from `from` to `to`, then all lift after `holdMs`.
	 * Not `Input.synthesizeScrollGesture` and its kin: on Linux those put a finger down and lift it with no
	 * move between, so nothing they are asked to do can happen there, allowed or not.
	 */
	async function fingers(page: Page, paths: { from: Point; to: Point }[], holdMs = 0): Promise<void> {
		const cdp = await page.context().newCDPSession(page);
		const at = (t: number) => paths.map(({ from, to }, id) => ({ id, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
		const moves = paths.some(({ from, to }) => from.x !== to.x || from.y !== to.y) ? 12 : 0;
		for (let i = 1; i <= moves; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / moves) });
		if (holdMs) await page.waitForTimeout(holdMs);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await cdp.detach();
		// Whatever the gesture did has reached the page two frames on.
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	}
	const drag = (page: Page, from: Point, dy: number) => fingers(page, [{ from, to: { x: from.x, y: from.y + dy } }]);
	/** Two fingers: one stays on `c`, the other starts 30 px to its left and spreads to 300 px. */
	const pinch = (page: Page, c: Point) =>
		fingers(page, [
			{ from: c, to: c },
			{ from: { x: c.x - 30, y: c.y }, to: { x: c.x - 300, y: c.y } },
		]);
	const pageView = (page: Page) =>
		page.evaluate(() => ({
			scale: window.visualViewport!.scale,
			scrollX: window.scrollX,
			scrollY: window.scrollY,
			offsetTop: window.visualViewport!.offsetTop,
			selection: String(getSelection()),
		}));
	const still = { scale: 1, scrollX: 0, scrollY: 0, offsetTop: 0, selection: '' };

	test('a pinch, a double tap, a drag and a long press on the play field do nothing', async ({ page }) => {
		// It needs the canvas under the fingers, not a good picture: every call into the page waits for a frame.
		await smallWindow(page);
		await boot(page, 'touch-gestures', 'quality=5');
		// The mouse events a browser makes of a touch the canvas didn't cancel, as it would swing.
		await page.evaluate(() => {
			const w = window as unknown as { mouse: string[] };
			w.mouse = [];
			for (const type of ['mousedown', 'mouseup', 'click']) window.addEventListener(type, () => w.mouse.push(type), true);
		});
		const at = await fieldCentre(page);
		const hud = (await page.locator('.hud-tr').boundingBox())!;
		const onHud = { x: hud.x + hud.width / 2, y: hud.y + hud.height / 2 };
		await pinch(page, at);
		expect(await pageView(page)).toEqual(still);
		await fingers(page, [{ from: at, to: at }]);
		await fingers(page, [{ from: at, to: at }]);
		expect(await pageView(page)).toEqual(still);
		await drag(page, at, -150);
		expect(await pageView(page)).toEqual(still);
		expect(await page.evaluate(() => (window as unknown as { mouse: string[] }).mouse), 'no mouse click made of a touch').toEqual([]);
		// A long press over the HUD's text, where a selection or a callout would start.
		let menus = 0;
		await page.exposeFunction('sawContextMenu', () => menus++);
		await page.evaluate(() => window.addEventListener('contextmenu', () => (window as unknown as { sawContextMenu(): void }).sawContextMenu()));
		await fingers(page, [{ from: onHud, to: onHud }], 1200);
		expect(await pageView(page)).toEqual(still);
		expect(await swings(page)).toBe(0);
		const styles = await page.evaluate(() => {
			const of = (sel: string) => getComputedStyle(document.querySelector(sel)!);
			return { game: of('#game').touchAction, overlay: of('#overlay').touchAction, select: of('.hud-tr').userSelect };
		});
		expect(styles).toEqual({ game: 'none', overlay: 'none', select: 'none' });
		expect(menus, 'no context menu from the long press').toBe(0);
	});

	// On the canvas a touch is cancelled outright. Off it (here there is none) only the CSS stands in the way.
	test('with only touch-action in the way a pinch does not zoom, on the field or the menu, and does once it is taken away', async ({ page }) => {
		await boot(page, 'touch-pinch-css', 'renderer=none');
		const at = await fieldCentre(page);
		await pinch(page, at);
		await drag(page, at, -150);
		expect(await pageView(page)).toEqual(still);
		await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
		const title = (await page.locator('#settings-title').boundingBox())!;
		const onMenu = { x: at.x, y: title.y + title.height / 2 };
		await pinch(page, onMenu);
		expect(await pageView(page)).toEqual(still);
		// The same pinch zooms without the rule: the fingers above were real ones.
		await page.addStyleTag({ content: 'html, body, #game, #overlay { touch-action: auto !important; }' });
		await pinch(page, onMenu);
		await expect.poll(async () => (await pageView(page)).scale).toBeGreaterThan(1);
	});

	test('the Map tab still scrolls under a finger', async ({ page }) => {
		const kingdom = 'touch-map-scroll';
		await page.setViewportSize({ width: 960, height: 540 });
		await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(twoRegions(kingdom))]);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await expect(page.locator('#map-village')).toBeFocused();
		const panel = page.locator('#panel-map');
		const scrollTop = () => panel.evaluate((el) => el.scrollTop);
		const before = await scrollTop();
		expect(before, 'the map opens scrolled down to the village').toBeGreaterThan(200);
		const box = (await panel.boundingBox())!;
		const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		// The finger moves down, so the content follows it and the panel scrolls up.
		await drag(page, centre, 100);
		await expect.poll(scrollTop).toBeLessThan(before - 50);
		expect((await pageView(page)).scale).toBe(1);

		// And the drag is the browser's pan, not something that scrolls whatever the CSS says: forbid it on the panel and it stops.
		await page.addStyleTag({ content: '#panel-map { touch-action: none !important; }' });
		// Any fling from the first drag has run out once two readings a frame apart agree.
		await expect.poll(async () => (await scrollTop()) - (await page.evaluate(() => new Promise((done) => requestAnimationFrame(done))).then(scrollTop))).toBe(0);
		const settled = await scrollTop();
		await drag(page, centre, 100);
		expect(await scrollTop()).toBe(settled);
	});
});
