import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { addFinePointer, bootGame } from './game';

/**
 * #425: the pause and map buttons, and a tap to pass a card or skip a cinematic. Fingers are raw touch events
 * (`Input.dispatchTouchEvent`, which `page.touchscreen` and `locator.tap()` send too), so each tap takes the path
 * a thumb takes. Nothing here reads pixels: every test boots with `renderer=none`.
 */

/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test e2e/touch-menu.spec.ts`. */
const MEDIA = 'docs/pr-media/425';
const CAPTURE = !!process.env.CAPTURE;

type Point = { x: number; y: number };
type Logged = { type: string; payload: Record<string, unknown> };
type Hook = {
	step(n: number): void;
	paused: boolean;
	menuTab: string | null;
	playerPosition: { x: number; y: number; z: number } | null;
	settings: { bindings: { keyboard: Record<string, string[]> } };
	bus: { log: Logged[]; on(type: string, fn: () => void): void };
	emit(type: string, payload: unknown): void;
	do(action: string, ...args: unknown[]): unknown;
	touch: { shown: boolean; menu: string[]; stick: { down: boolean }; held: string[] };
	hud: { card: boolean; cardsShown: number; prompt: string };
	player: { cinematic: string | null };
	ctx: { time: { speed: number; elapsed: number }; input: { device: string; touch: { tap(action: string): void } }; entities: { player: { controllable: boolean } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const PHONE = { width: 844, height: 390 };
const SMALL_PHONE = { width: 667, height: 375 };
/** Below the audit's smallest: an iPhone SE (1st gen) or a 4-inch phone, held sideways (#450). */
const SMALLEST_PHONE = { width: 568, height: 320 };
const TABLET = { width: 1180, height: 820 };

test.use({ hasTouch: true, viewport: PHONE });
test.beforeEach(async ({ page }) => {
	// Boots the game; slow on a busy machine.
	test.slow();
	// A gamepad on the desk of whoever runs this is read by headless Chromium, and would take the device from touch.
	await page.addInitScript(() => {
		const pads: unknown[] = [];
		Object.defineProperty(navigator, 'getGamepads', { value: () => pads });
		(window as unknown as { __pads: unknown[] }).__pads = pads;
	});
});

/** Fingers on the glass, each with its own id, so one can stay down while the game moves on under it. */
class Fingers {
	private readonly points = new Map<number, Point>();
	private constructor(
		private readonly page: Page,
		private readonly cdp: CDPSession,
	) {}

	static async on(page: Page): Promise<Fingers> {
		return new Fingers(page, await page.context().newCDPSession(page));
	}

	/** Two frames on, whatever the touch did has reached the page and been drawn. */
	private settle(): Promise<void> {
		return this.page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	}

	async down(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...this.points].map(([i, p]) => ({ id: i, ...p })) });
		await this.settle();
	}

	async up(id: number): Promise<void> {
		const at = this.points.get(id)!;
		this.points.delete(id);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ id, ...at }] });
		await this.settle();
	}

	/** Down and up with no frame between, as a quick thumb is. */
	async tap(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...this.points].map(([i, p]) => ({ id: i, ...p })) });
		await this.up(id);
	}
}

const controls = (page: Page) => page.locator('#touch-controls');
const menuButton = (page: Page, action: 'pause' | 'map') => page.locator(`#touch-controls .touch-menu-button[data-action="${action}"]`);
const menu = (page: Page) => page.locator('#settings-menu');
const count = (page: Page, type: string) => page.evaluate((t) => (window.__game as unknown as Hook).bus.log.filter((e) => e.type === t).length, type);
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function centre(page: Page, selector: string): Promise<Point> {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Boots into play with no card (`skipIntro`). */
async function boot(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, query);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}

/** The first touch of a session: on the field, right of the middle, where it starts no stick and lands on no button. */
async function firstTouch(page: Page, fingers: Fingers): Promise<void> {
	const view = page.viewportSize()!;
	await fingers.tap(9, { x: view.width * 0.6, y: view.height * 0.3 });
	await expect(controls(page)).toBeVisible();
}

/** The heir falls, and the next heir's card is up. Records when that card showed and went, in game time. */
async function fallToCard(page: Page): Promise<void> {
	const before = await game(page, (g) => g.hud.cardsShown);
	await page.evaluate(() => {
		const hook = window.__game as unknown as Hook & { cardAt: { shown?: number; done?: number } };
		const at: { shown?: number; done?: number } = (hook.cardAt = {});
		hook.bus.on('generation:started', () => (at.shown ??= hook.ctx.time.elapsed));
		hook.bus.on('intro:finished', () => {
			if (at.shown !== undefined) at.done ??= hook.ctx.time.elapsed;
		});
		hook.do('damagePlayer', 99);
	});
	// Polled every frame in the page, so the test knows of the card within a frame of its showing.
	await page.waitForFunction((n) => (window.__game as unknown as Hook).hud.cardsShown > n, before, { timeout: 30_000 });
}

const cardSeconds = (page: Page) =>
	page.evaluate(() => {
		const at = (window.__game as unknown as { cardAt: { shown: number; done: number } }).cardAt;
		return at.done - at.shown;
	});

test.describe('the pause and map buttons', () => {
	test('Pause opens the menu on Settings with Resume focused, taps switch tab and resume, and Map opens it on Map', async ({ page }) => {
		// A laptop with a touch screen boots as keyboard; a phone would boot with touch as the device (#426).
		await addFinePointer(page);
		await boot(page, 'touch-menu-open');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('keyboard');
		// Nothing for a keyboard player.
		await expect(menuButton(page, 'pause')).toBeHidden();
		await expect(menuButton(page, 'map')).toBeHidden();
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await expect(menuButton(page, 'pause')).toBeVisible();
		await expect(menuButton(page, 'map')).toBeVisible();
		await expect(menuButton(page, 'pause')).toHaveAccessibleName('Pause');
		await expect(menuButton(page, 'map')).toHaveAccessibleName('Map');

		// Pause: the menu, on Settings, with Resume one press away. It stays open once the finger has gone.
		await game(page, (g) => void (g.bus.log.length = 0));
		await fingers.tap(1, await centre(page, '.touch-menu-button[data-action="pause"]'));
		await expect(menu(page)).toBeVisible();
		await frames(page);
		expect(await game(page, (g) => ({ paused: g.paused, tab: g.menuTab, device: g.ctx.input.device, focus: document.activeElement?.id }))).toEqual({
			paused: true,
			tab: 'settings',
			device: 'touch',
			focus: 'menu-resume',
		});
		expect(await count(page, 'game:paused')).toBe(1);
		// Both buttons go while the menu is up.
		await expect(menuButton(page, 'pause')).toBeHidden();
		await expect(menuButton(page, 'map')).toBeHidden();

		// A tap switches tab, and a tap on Resume resumes.
		await fingers.tap(1, await centre(page, '#tab-family'));
		await expect.poll(() => game(page, (g) => g.menuTab)).toBe('family');
		const before = await game(page, (g) => {
			g.bus.log.length = 0;
			return { ...g.playerPosition! };
		});
		await fingers.tap(1, await centre(page, '#menu-resume'));
		await expect(menu(page)).toBeHidden();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
		await expect(menuButton(page, 'pause')).toBeVisible();
		// The tap that closed the menu is not the heir's: no swing, no dash, no step taken.
		const after = await game(page, (g) => {
			g.step(20);
			return { types: g.bus.log.map((e) => e.type), at: { ...g.playerPosition! }, held: g.touch.held, stick: g.touch.stick.down };
		});
		expect(after.types).toContain('game:resumed');
		expect(after.types).not.toContain('player:attack');
		expect(after.types).not.toContain('player:dash');
		expect(after.types).not.toContain('player:interact');
		expect(Math.hypot(after.at.x - before.x, after.at.z - before.z)).toBeLessThan(0.01);
		expect(after).toMatchObject({ held: [], stick: false });

		// Map: the menu straight onto Map, on the heir's room, as M opens it.
		await game(page, (g) => void (g.bus.log.length = 0));
		await fingers.tap(1, await centre(page, '.touch-menu-button[data-action="map"]'));
		await expect(menu(page)).toBeVisible();
		await frames(page);
		expect(await game(page, (g) => ({ tab: g.menuTab, onRoom: document.activeElement?.getAttribute('aria-current') }))).toEqual({ tab: 'map', onRoom: 'location' });
		expect(await game(page, (g) => g.bus.log.filter((e) => e.type === 'game:paused' || e.type === 'screen:opened').map((e) => e.type))).toEqual(['game:paused', 'screen:opened']);
		await fingers.tap(1, await centre(page, '#menu-resume'));
		await expect(menu(page)).toBeHidden();
		await expect.poll(() => game(page, (g) => g.paused)).toBe(false);
		// One map opened, one closed.
		expect([await count(page, 'screen:opened'), await count(page, 'screen:closed')]).toEqual([1, 1]);

		// A key takes the device back, and the buttons go with the rest.
		await page.keyboard.press('KeyD');
		await expect(menuButton(page, 'pause')).toBeHidden();
		await expect(menuButton(page, 'map')).toBeHidden();
		expect(await game(page, (g) => g.touch.menu)).toEqual([]);
	});

	test('a mouse click or a screen reader presses them, and a right click does not', async ({ page }) => {
		await boot(page, 'touch-menu-click');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		const at = await centre(page, '.touch-menu-button[data-action="pause"]');
		await page.mouse.click(at.x, at.y, { button: 'right' });
		await frames(page);
		expect(await game(page, (g) => g.paused)).toBe(false);
		// A click with no pointer under it, as a screen reader sends.
		await page.evaluate(() => (document.querySelector('.touch-menu-button[data-action="map"]') as HTMLElement).click());
		await expect(menu(page)).toBeVisible();
		expect(await game(page, (g) => g.menuTab)).toBe('map');
	});

	test('while a key is being rebound, a tap is not taken for the left mouse button', async ({ page }) => {
		await boot(page, 'touch-menu-rebind');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await fingers.tap(1, await centre(page, '.touch-menu-button[data-action="pause"]'));
		await expect(menu(page)).toBeVisible();
		// A key first: on touch the binding rows are hidden until one is pressed (#427).
		await page.keyboard.press('Shift');
		const add = page.locator('#bind-keyboard-dash-add');
		await add.tap();
		await expect(add).toHaveClass(/ana-capturing/);
		// The next tap, on the row's name: the browser follows it with a mousedown of its own. A tap that lands
		// outside the binding rows would put the menu in its touch layout, which ends the capture (#427).
		await fingers.tap(1, await centre(page, 'tr:has(#bind-keyboard-dash-add) th'));
		await frames(page);
		const keys = await game(page, (g) => g.settings.bindings.keyboard);
		expect(keys.dash).not.toContain('Mouse0');
		expect(keys.attack).toContain('Mouse0');
		// A real mouse button is still taken.
		const title = await centre(page, '#settings-title');
		await page.mouse.click(title.x, title.y, { button: 'middle' });
		await expect.poll(() => game(page, (g) => g.settings.bindings.keyboard.dash)).toContain('Mouse1');
	});
});

test.describe('where they sit', () => {
	type Box = { name: string; left: number; top: number; right: number; bottom: number };
	const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

	test('each is a thumb wide, clear of the hearts, the coins, the generation, the minimap and the action buttons, and high above the stick at every text size', async ({ page }) => {
		await boot(page, 'touch-menu-layout');
		// A phone has no fine pointer, so it boots as touch: both are there before any finger comes down.
		expect(await game(page, (g) => ({ device: g.ctx.input.device, menu: g.touch.menu }))).toEqual({ device: 'touch', menu: ['pause', 'map'] });
		await expect(menuButton(page, 'pause')).toBeVisible();
		await expect(menuButton(page, 'map')).toBeVisible();
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		// The minimap kept up, a spell for the Cast button, and the line under the coins a refused toll shows.
		await game(page, (g) => {
			g.do('setSettings', { minimap: true });
			g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' });
		});
		for (const [view, textScale] of [
			[SMALLEST_PHONE, 1],
			[SMALLEST_PHONE, 1.5],
			[SMALLEST_PHONE, 2],
			[SMALL_PHONE, 0.75],
			[SMALL_PHONE, 1],
			[SMALL_PHONE, 2],
			[PHONE, 1],
			[PHONE, 2],
			[TABLET, 1],
			[TABLET, 2],
		] as const) {
			await page.setViewportSize(view);
			const { buttons, keepOff } = await page.evaluate(async (textScale) => {
				const g = (window as unknown as { __game: Hook }).__game;
				g.do('setSettings', { textScale });
				g.emit('pouch:refused', { coins: 30, pouch: 5 });
				await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
				const box = (name: string, el: Element | null): Box | null => {
					const r = el?.getBoundingClientRect();
					return r && r.width > 0 && r.height > 0 ? { name, left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
				};
				const buttons = [...document.querySelectorAll('#touch-controls .touch-menu-button')].map((b) => box((b as HTMLElement).dataset.action!, b));
				const keepOff = [
					box('hearts', document.querySelector('.hud-hearts')),
					box('pouch and bank', document.querySelector('.hud-coins')),
					box('short of the toll', document.querySelector('.hud-pouch-short')),
					box('generation', document.querySelector('.hud-tr')),
					box('minimap', document.querySelector('.minimap')),
					...[...document.querySelectorAll('#touch-controls .touch-button')].map((b) => box(`the ${(b as HTMLElement).dataset.action} button`, b)),
				];
				return { buttons: buttons.filter((b): b is Box => b !== null), keepOff: keepOff.filter((b): b is Box => b !== null) };
			}, textScale);
			const where = `at ${view.width}x${view.height}, text ${textScale * 100}%`;
			expect(buttons.map((b) => b.name), where).toEqual(['pause', 'map']);
			expect(keepOff.map((b) => b.name), where).toEqual(['hearts', 'pouch and bank', 'short of the toll', 'generation', 'minimap', 'the attack button', 'the dash button', 'the cast button']);
			for (const b of buttons) {
				expect(b.right - b.left, `${b.name} width ${where}`).toBeGreaterThanOrEqual(44);
				expect(b.bottom - b.top, `${b.name} height ${where}`).toBeGreaterThanOrEqual(44);
				expect(b.left, `${b.name} on screen ${where}`).toBeGreaterThanOrEqual(0);
				expect(b.top, `${b.name} on screen ${where}`).toBeGreaterThanOrEqual(0);
				expect(b.right, `${b.name} on screen ${where}`).toBeLessThanOrEqual(view.width);
				expect(b.bottom, `${b.name} on screen ${where}`).toBeLessThanOrEqual(view.height);
				for (const other of keepOff) expect(overlaps(b, other), `${b.name} over ${other.name} ${where}`).toBe(false);
				// Out of the stick's thumb's way at any text size (#450): it rests low on the left.
				expect(b.bottom, `${b.name} clear of the stick's thumb ${where}`).toBeLessThanOrEqual(view.height * 0.3);
			}
			expect(overlaps(buttons[0]!, buttons[1]!), `pause over map ${where}`).toBe(false);
		}
	});

	test('a thumb on one starts no stick', async ({ page }) => {
		await boot(page, 'touch-menu-stick');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await fingers.down(1, await centre(page, '.touch-menu-button[data-action="pause"]'));
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, paused: g.paused }))).toEqual({ stick: false, paused: false });
		// It acts when the finger lifts, so the menu never opens under a finger still down.
		await fingers.up(1);
		await expect(menu(page)).toBeVisible();
	});
});

test.describe('a tap on a card or a cinematic', () => {
	test('passes the heir card after its 0.5 s, never as a swing, and not when the finger was down before the card', async ({ page }) => {
		test.setTimeout(120_000);
		// No skipIntro: the cards and the Continue prompt play.
		await page.goto('/?seed=1&fresh=1&kingdom=touch-menu-card&renderer=none');
		await page.waitForFunction(() => (window.__game as unknown as Hook | undefined)?.hud?.card === true);
		const fingers = await Fingers.on(page);
		// Bottom right, where Attack will be once the card has gone.
		const field = { x: PHONE.width - 60, y: PHONE.height - 60 };

		// The first card, with the heir already live under it: taps pass it, and none is a swing or a dash.
		for (let i = 0; i < 60 && (await game(page, (g) => g.hud.card)); i++) await fingers.tap(1, field);
		expect(await game(page, (g) => g.hud.card)).toBe(false);
		const first = await game(page, (g) => {
			g.step(20);
			return g.bus.log.map((e) => e.type);
		});
		expect(first).toContain('intro:finished');
		expect(first).not.toContain('player:attack');
		expect(first).not.toContain('player:dash');
		await expect(controls(page)).toBeVisible();

		// A finger already on the field when the heir falls stays down through the veil and lifts on the next card.
		await fingers.down(2, { x: PHONE.width * 0.6, y: PHONE.height * 0.3 });
		await fallToCard(page);
		// Counted in the page, at the lift itself: was the card up, and did the lift send a tap? No clock is read,
		// so this holds for a lift anywhere in the card. touch/'s own listener runs before this one.
		await page.evaluate(() => {
			const hook = window.__game as unknown as Hook & { lift?: { card: boolean; taps: string[] } };
			const taps: string[] = [];
			const touch = hook.ctx.input.touch;
			const real = touch.tap.bind(touch);
			touch.tap = (action) => {
				taps.push(action);
				real(action);
			};
			window.addEventListener('pointerup', () => (hook.lift = { card: hook.hud.card, taps: [...taps] }), { capture: true, once: true });
		});
		await fingers.up(2);
		expect(await page.evaluate(() => (window.__game as unknown as { lift: { card: boolean; taps: string[] } }).lift)).toEqual({ card: true, taps: [] });
		await expect(page.locator('#hud-continue')).toBeVisible({ timeout: 30_000 });
		expect(await game(page, (g) => g.hud.prompt)).toBe('shown');
		// A tap on the field does not confirm the prompt: that is the button's.
		await fingers.tap(1, field);
		await frames(page);
		expect(await game(page, (g) => g.hud.prompt)).toBe('shown');
		await fingers.tap(1, await centre(page, '#hud-continue'));
		await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);

		// Taps from the card's first frame: the early ones are locked out, a later one passes it.
		await fallToCard(page);
		for (let i = 0; i < 60 && (await game(page, (g) => g.hud.card)); i++) await fingers.tap(1, field);
		await expect(page.locator('#hud-continue')).toBeVisible();
		const seconds = await cardSeconds(page);
		// One 60 fps frame of slack, as in hud.spec.ts.
		expect(seconds).toBeGreaterThanOrEqual(0.5 - 1 / 60);
		expect(seconds).toBeLessThan(1.9);
		expect(await game(page, (g) => g.hud.prompt)).toBe('shown');
	});

	test('skips a skippable cinematic once its skipAfterMs has passed, and not before', async ({ page }) => {
		await boot(page, 'touch-menu-cinematic');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		const field = { x: PHONE.width * 0.6, y: PHONE.height * 0.5 };
		// A cinematic is timed in the game's steps: with those stopped, the test counts them.
		const playing = await game(page, (g) => {
			g.ctx.time.speed = 0;
			g.emit('cinematic:request', { id: 'tap-skip', focus: { ...g.playerPosition! }, distance: 8, pushMs: 100, holdMs: 20_000, skipAfterMs: 1000 });
			// 0.5 s in: not yet skippable.
			g.step(30);
			return g.player.cinematic;
		});
		expect(playing).toBe('tap-skip');
		await expect(controls(page)).toBeHidden();
		await fingers.tap(1, field);
		const early = await game(page, (g) => {
			// To 1.5 s: past skipAfterMs, with the early tap long spent.
			g.step(60);
			return g.player.cinematic;
		});
		expect(early).toBe('tap-skip');

		await fingers.tap(1, field);
		const skipped = await game(page, (g) => {
			// The press, then the 0.1 s return. Unskipped, the hold alone runs 1200 steps.
			g.step(30);
			return { playing: g.player.cinematic, types: g.bus.log.map((e) => e.type) };
		});
		expect(skipped.playing).toBeNull();
		expect(skipped.types).toContain('cinematic:ended');
		expect(skipped.types).not.toContain('player:attack');
		expect(skipped.types).not.toContain('player:dash');
	});

	test('a cinematic with no skipAfterMs plays through a tap', async ({ page }) => {
		await boot(page, 'touch-menu-unskippable');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await game(page, (g) => {
			g.ctx.time.speed = 0;
			g.emit('cinematic:request', { id: 'tap-through', focus: { ...g.playerPosition! }, distance: 8, pushMs: 100, holdMs: 20_000 });
			g.step(90);
		});
		await fingers.tap(1, { x: PHONE.width * 0.6, y: PHONE.height * 0.5 });
		expect(
			await game(page, (g) => {
				g.step(30);
				return g.player.cinematic;
			}),
		).toBe('tap-through');
	});
});

test.describe('PR media', () => {
	test.skip(!CAPTURE, 'screenshots are taken with CAPTURE=1');

	for (const [name, view] of [
		['phone-844x390', PHONE],
		['tablet-1180x820', TABLET],
	] as const) {
		test(`screenshots at ${name}`, async ({ page }) => {
			test.setTimeout(180_000);
			await page.setViewportSize(view);
			// With the renderer, and the cards: the first one is the card a tap passes.
			await page.goto(`/?seed=1&fresh=1&kingdom=touch-menu-media-${view.width}`);
			await page.waitForFunction(() => (window.__game as unknown as Hook | undefined)?.hud?.card === true);
			const fingers = await Fingers.on(page);
			await page.screenshot({ path: `${MEDIA}/${name}-card.png` });
			for (let i = 0; i < 60 && (await game(page, (g) => g.hud.card)); i++) await fingers.tap(1, { x: view.width * 0.6, y: view.height * 0.5 });
			await expect(controls(page)).toBeVisible();
			await page.waitForTimeout(800);
			await page.screenshot({ path: `${MEDIA}/${name}-after-tap.png` });

			await game(page, (g) => {
				g.do('setSettings', { minimap: true });
				g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' });
			});
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/${name}-play.png` });

			await fingers.tap(1, await centre(page, '.touch-menu-button[data-action="pause"]'));
			await expect(menu(page)).toBeVisible();
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${MEDIA}/${name}-pause-menu.png` });
			await fingers.tap(1, await centre(page, '#menu-resume'));
			await expect(menu(page)).toBeHidden();
			await expect(menuButton(page, 'map')).toBeVisible();
			await fingers.tap(1, await centre(page, '.touch-menu-button[data-action="map"]'));
			await expect(menu(page)).toBeVisible();
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${MEDIA}/${name}-map.png` });
		});
	}
});
