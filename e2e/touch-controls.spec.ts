import type { CDPSession, Page } from '@playwright/test';
import { addFinePointer, bootGame, expect, gotoGame, noPixels, test } from './game';

/**
 * #424: the on-screen stick and buttons. Fingers are raw touch events (`Input.dispatchTouchEvent`), so the
 * path under test is the one a thumb takes: the browser's pointer events, the control, `ctx.input.touch`, the heir.
 *
 * These tests read input, events and DOM boxes, not pixels, so they boot with `renderer=none`: CI draws with
 * software GL on one worker, and a frame at tablet size took long enough there to run a five second wait out.
 * The two tests under "on the canvas" keep the renderer, for what only a canvas changes.
 */

/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test e2e/touch-controls.spec.ts`. */
const MEDIA = 'docs/pr-media/424';
const CAPTURE = !!process.env.CAPTURE;

type Point = { x: number; y: number };
type Logged = { type: string; payload: Record<string, unknown> };
type Spot = { id: string; roomId: string; radius: number; enabled(): boolean; position(): { x: number; y?: number; z: number } };
type Hook = {
	step(n: number): void;
	currentRoom: string | null;
	playerPosition: { x: number; y: number; z: number } | null;
	bus: { log: Logged[] };
	emit(type: string, payload: unknown): void;
	do(action: string, ...args: unknown[]): unknown;
	touch: { shown: boolean; stick: { down: boolean; base: Point; axis: Point }; held: string[]; use: boolean; cast: { shown: boolean; left: number } };
	hud: { card: boolean; prompt: string };
	player: { controllable: boolean; cinematic: string | null };
	camera: { focus: { x: number; y: number; z: number } };
	projectiles: { id: string; x: number; z: number; deflected: boolean }[];
	ctx: {
		time: { speed: number };
		input: { device: string; held(action: string): boolean; move(): Point; touch: { move(x: number, y: number): void } };
		camera: { projectionMatrix: { elements: number[] }; matrixWorldInverse: { elements: number[] }; updateMatrixWorld(): void };
		entities: {
			player: { controllable: boolean; teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } | null;
			interactables: { all(): Spot[] };
		};
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const PHONE = { width: 844, height: 390 };
/** The smallest phone in the audit: every button must still be a thumb wide here. */
const SMALL_PHONE = { width: 667, height: 375 };
/** Smaller still: a 4-inch phone held sideways (#450). */
const SMALLEST_PHONE = { width: 568, height: 320 };
const TABLET = { width: 1180, height: 820 };
/** Far outside every room: nothing to walk into or to use. */
const VOID = { x: 200, z: 200 };

test.use({ hasTouch: true, viewport: PHONE });
test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

/** Fingers on the glass, each with its own id, so one can stay down while another taps. */
class Fingers {
	private readonly points = new Map<number, Point>();
	private constructor(
		private readonly page: Page,
		private readonly cdp: CDPSession,
	) {}

	static async on(page: Page): Promise<Fingers> {
		return new Fingers(page, await page.context().newCDPSession(page));
	}

	private list(): { id: number; x: number; y: number }[] {
		return [...this.points].map(([id, p]) => ({ id, ...p }));
	}

	/** Two frames on, whatever the touch did has reached the page and been drawn. */
	private settle(): Promise<void> {
		return this.page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	}

	async down(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.list() });
		await this.settle();
	}

	async move(id: number, to: Point, steps = 6): Promise<void> {
		const from = this.points.get(id)!;
		for (let i = 1; i <= steps; i++) {
			this.points.set(id, { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
			await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: this.list() });
		}
		await this.settle();
	}

	/**
	 * Lifts one finger; the others stay where they are. The last finger up sends a touchEnd with no points, as
	 * CDP documents. While others stay down it names the finger: Chromium lifts the points a touchEnd names, and a
	 * touchEnd with none lifts every finger, while a touchMove that leaves a finger out lifts nothing (#487).
	 */
	async up(id: number): Promise<void> {
		const at = this.points.get(id)!;
		this.points.delete(id);
		const lifted = this.points.size > 0 ? [{ id, ...at }] : [];
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: lifted });
		await this.settle();
	}

	/** Down and up with no frame between: shorter than a frame, as a quick thumb is. */
	async tap(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.list() });
		await this.up(id);
	}

	async cancel(): Promise<void> {
		this.points.clear();
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
		await this.settle();
	}
}

const controls = (page: Page) => page.locator('#touch-controls');
/** The stick itself is a point with no size; its knob is what shows. */
const stickKnob = (page: Page) => page.locator('#touch-controls .touch-stick-knob');
const button = (page: Page, action: string) => page.locator(`#touch-controls .touch-button[data-action="${action}"]`);

async function centreOf(page: Page, action: string): Promise<Point> {
	const box = (await button(page, action).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Boots into play. No renderer unless the test is about the canvas. */
async function boot(page: Page, kingdom: string, canvas = false): Promise<void> {
	if (!CAPTURE) await noPixels(page);
	await bootGame(page, kingdom, canvas ? '' : 'renderer=none');
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}

/** The first touch of a session: on the field, right of the middle, where it starts no stick and lands on no button. */
async function firstTouch(page: Page, fingers: Fingers): Promise<void> {
	const view = page.viewportSize()!;
	await fingers.tap(9, { x: view.width * 0.6, y: view.height * 0.3 });
	await expect(controls(page)).toBeVisible();
}

async function place(page: Page, at: { x: number; z: number }, facing = { x: 1, z: 0 }): Promise<void> {
	await page.evaluate(
		([at, facing]) => {
			const g = (window as unknown as { __game: Hook }).__game;
			g.ctx.entities.player!.teleport({ x: at.x, y: 0, z: at.z });
			g.ctx.entities.player!.facing.set(facing.x, 0, facing.z);
			g.bus.log.length = 0;
		},
		[at, facing] as const,
	);
}

/**
 * Stops the game's own steps, as the pause menu does, while frames and input polling go on. The test then counts the
 * steps itself, so how long the machine takes between two touches can't run a dash or a cooldown out.
 */
const hold = (page: Page) => game(page, (g) => void (g.ctx.time.speed = 0));
const giveEmber = (page: Page) => game(page, (g) => g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' }));
const count = (page: Page, type: string) => page.evaluate((t) => (window.__game as unknown as Hook).bus.log.filter((e) => e.type === t).length, type);

/** Stand the heir beside someone to talk to in the room they start in. Returns that villager's interactable id. */
async function standByVillager(page: Page): Promise<string> {
	const id = await game(page, (g) => {
		const npc = g.ctx.entities.interactables.all().find((i) => i.id.includes(':npc:') && i.roomId === g.currentRoom && i.enabled());
		if (!npc) return null;
		const p = npc.position();
		g.ctx.entities.player!.teleport({ x: p.x + Math.min(0.9, npc.radius * 0.6), y: 0, z: p.z });
		g.bus.log.length = 0;
		return npc.id;
	});
	expect(id, 'someone to talk to in the first room').not.toBeNull();
	return id!;
}

test.describe('who sees the controls', () => {
	test('nothing shows for a keyboard or mouse player, the first touch brings them, and a key takes them away', async ({ page }) => {
		// A laptop with a touch screen: a phone has the controls from the start (#426, e2e/touch-hints.spec.ts).
		await addFinePointer(page);
		await boot(page, 'touch-ctl-device');
		await expect(controls(page)).toBeHidden();
		await page.keyboard.press('KeyD');
		await page.mouse.click(PHONE.width / 2, PHONE.height / 2);
		await game(page, (g) => g.step(5));
		await expect(controls(page)).toBeHidden();
		await expect(stickKnob(page)).toBeHidden();

		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await expect(button(page, 'attack')).toBeVisible();
		await expect(button(page, 'dash')).toBeVisible();

		await page.keyboard.press('KeyD');
		await expect(controls(page)).toBeHidden();
		await expect(button(page, 'attack')).toBeHidden();
	});

	test('a gamepad press hides them, and whatever a thumb was holding is let go', async ({ page }) => {
		await boot(page, 'touch-ctl-pad');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 220, y: 250 });
		await fingers.down(2, await centreOf(page, 'attack'));
		expect(await game(page, (g) => ({ held: g.touch.held, x: g.ctx.input.move().x }))).toEqual({ held: ['attack'], x: 1 });

		// A pad appears with its south button down.
		await page.evaluate(() => {
			const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 0, touched: i === 0, value: i === 0 ? 1 : 0 }));
			(window as unknown as { __pads: unknown[] }).__pads.push({ connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 });
		});
		await expect.poll(() => game(page, (g) => g.ctx.input.device)).toBe('gamepad');
		await expect(controls(page)).toBeHidden();
		const after = await game(page, (g) => {
			g.step(2);
			return { held: g.touch.held, stick: g.touch.stick.down, attack: g.ctx.input.held('attack'), move: g.ctx.input.move() };
		});
		expect(after).toEqual({ held: [], stick: false, attack: false, move: { x: 0, y: 0 } });
	});

	test('they are hidden behind the heir card and the Continue prompt, and back in play', async ({ page }) => {
		// No skipIntro: the first card plays.
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=touch-ctl-card&renderer=none');
		await page.waitForFunction(() => (window.__game as unknown as Hook | undefined)?.hud?.card === true);
		// Touch becomes the device under the card, and two frames are drawn with it up.
		const underCard = await page.evaluate(async () => {
			const g = (window as unknown as { __game: Hook }).__game;
			g.ctx.input.touch.move(0, -1);
			g.ctx.input.touch.move(0, 0);
			await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
			return { card: g.hud.card, device: g.ctx.input.device, shown: g.touch.shown, hidden: (document.querySelector('#touch-controls') as HTMLElement).hidden };
		});
		expect(underCard).toEqual({ card: true, device: 'touch', shown: false, hidden: true });
		// The heir is already theirs to move under the first card, so it is the card that hides the controls.
		await expect.poll(() => game(page, (g) => g.hud.card)).toBe(false);
		await expect(controls(page)).toBeVisible();

		// The heir falls: the veil, the next heir's card, then the prompt.
		await page.evaluate(() => window.__game!.do('damagePlayer', 99));
		await expect(controls(page)).toBeHidden();
		await expect(page.locator('#hud-continue')).toBeVisible({ timeout: 30_000 });
		const atPrompt = await game(page, (g) => ({ prompt: g.hud.prompt, device: g.ctx.input.device, shown: g.touch.shown }));
		expect(atPrompt).toEqual({ prompt: 'shown', device: 'touch', shown: false });
		// A left thumb on the veil starts no stick.
		const fingers = await Fingers.on(page);
		await fingers.down(1, { x: 120, y: 300 });
		expect(await game(page, (g) => g.touch.stick.down)).toBe(false);
		await expect(stickKnob(page)).toBeHidden();
		await fingers.up(1);

		const box = (await page.locator('#hud-continue').boundingBox())!;
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
		await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
		await expect(controls(page)).toBeVisible();
	});

	test('they are hidden while the pause menu is up, and a held button is let go as it opens', async ({ page }) => {
		await boot(page, 'touch-ctl-pause');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 150, y: 180 });
		await fingers.down(2, await centreOf(page, 'dash'));
		expect(await game(page, (g) => ({ dash: g.ctx.input.held('dash'), y: g.ctx.input.move().y }))).toEqual({ dash: true, y: -1 });

		await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
		await expect(controls(page)).toBeHidden();
		// Both fingers are still on the glass: it is the control that let go, not the last finger lifting.
		const open = await game(page, (g) => {
			g.step(2);
			return { held: g.touch.held, stick: g.touch.stick.down, dash: g.ctx.input.held('dash'), move: g.ctx.input.move() };
		});
		expect(open).toEqual({ held: [], stick: false, dash: false, move: { x: 0, y: 0 } });
		await fingers.up(2);
		await fingers.up(1);

		await page.evaluate(() => window.__game!.do('closeMenu'));
		await expect(controls(page)).toBeVisible();
	});

	test('they are hidden while a cinematic plays', async ({ page }) => {
		await boot(page, 'touch-ctl-cinematic');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		// A cinematic is timed in the game's steps: with those stopped it plays for as long as the test wants.
		await hold(page);
		const playing = await game(page, (g) => {
			g.emit('cinematic:request', { id: 'touch-test', focus: { ...g.playerPosition! }, distance: 8, pushMs: 150, holdMs: 1500 });
			g.step(5);
			return g.player.cinematic;
		});
		expect(playing).toBe('touch-test');
		await expect(controls(page)).toBeHidden();
		await fingers.down(1, { x: 150, y: 250 });
		expect(await game(page, (g) => ({ playing: g.player.cinematic, stick: g.touch.stick.down, shown: g.touch.shown }))).toEqual({ playing: 'touch-test', stick: false, shown: false });
		await fingers.up(1);
		expect(
			await game(page, (g) => {
				for (let i = 0; i < 600 && g.player.cinematic; i++) g.step(1);
				return g.player.cinematic;
			}),
		).toBeNull();
		await expect(controls(page)).toBeVisible();
	});
});

test.describe('the stick', () => {
	test('floats under the left thumb and walks the heir, with a dead zone, on the very first touch', async ({ page }) => {
		// A touch screen beside a trackpad, which boots as the keyboard (#426).
		await addFinePointer(page);
		await boot(page, 'touch-ctl-walk');
		await hold(page);
		await place(page, VOID);
		const fingers = await Fingers.on(page);
		// No touch has come before this one: the device is still the keyboard as the thumb lands.
		expect(await game(page, (g) => g.ctx.input.device)).toBe('keyboard');
		const landed = { x: 150, y: 250 };
		await fingers.down(1, landed);
		await expect(controls(page)).toBeVisible();
		await expect(stickKnob(page)).toBeVisible();
		const drawn = await page.locator('.touch-stick').evaluate((el) => {
			const r = el.getBoundingClientRect();
			return { x: r.x, y: r.y };
		});
		expect(drawn).toEqual(landed);

		// Inside the dead zone (a fifth of the stick's 50.7 px reach): no walk.
		await fingers.move(1, { x: 157, y: 250 });
		const still = await game(page, (g) => {
			const from = { ...g.playerPosition! };
			g.step(20);
			return { axis: g.touch.stick.axis, move: g.ctx.input.move(), walked: Math.hypot(g.playerPosition!.x - from.x, g.playerPosition!.z - from.z) };
		});
		expect(still.axis).toEqual({ x: 0, y: 0 });
		expect(still.move).toEqual({ x: 0, y: 0 });
		expect(still.walked).toBeLessThan(0.01);

		// Half tilt gives the raw half, as a pad does.
		await fingers.move(1, { x: 150 + 25.35, y: 250 });
		expect((await game(page, (g) => g.ctx.input.move())).x).toBeCloseTo(0.5, 2);

		// Past the rim, to the right: full tilt, and the heir walks east.
		await fingers.move(1, { x: 260, y: 250 });
		const east = await game(page, (g) => {
			const from = { ...g.playerPosition! };
			g.step(30);
			return { move: g.ctx.input.move(), dx: g.playerPosition!.x - from.x, dz: g.playerPosition!.z - from.z };
		});
		expect(east.move).toEqual({ x: 1, y: 0 });
		expect(east.dx).toBeGreaterThan(1);
		expect(Math.abs(east.dz)).toBeLessThan(0.1);

		// Up the screen is away from the camera.
		await fingers.move(1, { x: 150, y: 120 });
		const north = await game(page, (g) => {
			const from = { ...g.playerPosition! };
			g.step(30);
			return { move: g.ctx.input.move(), dz: g.playerPosition!.z - from.z };
		});
		expect(north.move).toEqual({ x: 0, y: -1 });
		expect(north.dz).toBeLessThan(-1);

		await fingers.up(1);
		await expect(stickKnob(page)).toBeHidden();
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, move: g.ctx.input.move() }))).toEqual({ stick: false, move: { x: 0, y: 0 } });

		// It floats: the next thumb starts it somewhere else.
		await fingers.down(1, { x: 300, y: 120 });
		expect(await game(page, (g) => g.touch.stick.base)).toEqual({ x: 300, y: 120 });
		await fingers.up(1);
	});

	test('does not start in the right half, and a cancelled touch lets go of it', async ({ page }) => {
		await boot(page, 'touch-ctl-zone');
		await place(page, VOID);
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await fingers.down(1, { x: PHONE.width / 2 + 40, y: 200 });
		await fingers.move(1, { x: PHONE.width / 2 + 140, y: 200 });
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, move: g.ctx.input.move() }))).toEqual({ stick: false, move: { x: 0, y: 0 } });
		await fingers.up(1);

		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 230, y: 250 });
		expect(await game(page, (g) => g.ctx.input.move())).toEqual({ x: 1, y: 0 });
		// What the browser sends when it takes a touch away (a system gesture, a pan).
		await fingers.cancel();
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, move: g.ctx.input.move() }))).toEqual({ stick: false, move: { x: 0, y: 0 } });
		await expect(stickKnob(page)).toBeHidden();
	});
});

test.describe('the buttons', () => {
	test('Attack swings the three-hit combo, tap by tap', async ({ page }) => {
		await boot(page, 'touch-ctl-combo');
		await hold(page);
		await place(page, VOID);
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		const attack = await centreOf(page, 'attack');
		await game(page, (g) => (g.bus.log.length = 0));
		for (let i = 0; i < 3; i++) {
			await fingers.tap(2, attack);
			// Through this swing's recovery, as the keyboard combo test steps it.
			await game(page, (g) => g.step(13));
		}
		const radii = await game(page, (g) => g.bus.log.filter((e) => e.type === 'player:attack').map((e) => e.payload.radius as number));
		expect(radii).toHaveLength(3);
		expect(radii[2], 'the third is the finisher').toBeGreaterThan(radii[0]!);
		expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
	});

	test('Dash dashes along the stick, and Dash then Attack is the dash strike, with three fingers down', async ({ page }) => {
		await boot(page, 'touch-ctl-dash');
		await hold(page);
		await place(page, VOID, { x: 0, z: 1 });
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		const dash = await centreOf(page, 'dash');
		const attack = await centreOf(page, 'attack');
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 230, y: 250 });
		await game(page, (g) => (g.bus.log.length = 0));

		await fingers.down(2, dash);
		const dashed = await game(page, (g) => {
			g.step(2);
			return g.bus.log.filter((e) => e.type === 'player:dash').map((e) => e.payload.direction as { x: number; z: number });
		});
		expect(dashed).toHaveLength(1);
		expect(dashed[0]!.x, 'the dash goes where the stick points, not where the heir faced').toBeGreaterThan(0.9);
		// The second thumb lands on Attack while the first is still on Dash and the stick is still held.
		await fingers.down(3, attack);
		const state = await game(page, (g) => {
			g.step(2);
			return {
				held: g.touch.held,
				move: g.ctx.input.move(),
				strikes: g.bus.log.filter((e) => e.type === 'player:attack').map((e) => e.payload),
				order: g.bus.log.map((e) => e.type).filter((type) => type === 'player:dash' || type === 'player:attack' || type === 'player:dash-ended'),
			};
		});
		expect(state.held).toEqual(['attack', 'dash']);
		expect(state.move).toEqual({ x: 1, y: 0 });
		// A dash strike: the bigger hit that ends the dash. A plain swing does 1.
		expect(state.strikes).toHaveLength(1);
		expect(state.strikes[0]).toMatchObject({ damage: 2, radius: 1.4 });
		expect(state.order).toEqual(['player:dash', 'player:attack', 'player:dash-ended']);

		// Each finger lets go of its own button and no other.
		await fingers.up(2);
		expect(await game(page, (g) => g.touch.held)).toEqual(['attack']);
		await fingers.up(3);
		expect(await game(page, (g) => ({ held: g.touch.held, move: g.ctx.input.move() }))).toEqual({ held: [], move: { x: 1, y: 0 } });
		await fingers.up(1);
	});

	test('the heir walks while swinging: the stick thumb stays down through each tap of Attack', async ({ page }) => {
		await boot(page, 'touch-ctl-both');
		await hold(page);
		await place(page, VOID);
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		const attack = await centreOf(page, 'attack');
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 230, y: 250 });
		await game(page, (g) => (g.bus.log.length = 0));
		const from = await game(page, (g) => g.playerPosition!.x);
		await fingers.tap(2, attack);
		const out = await game(page, (g) => {
			g.step(40);
			const swings = g.bus.log.filter((e) => e.type === 'player:attack');
			return { swings: swings.length, stick: g.touch.stick.down, move: g.ctx.input.move(), x: g.playerPosition!.x, swingAlong: swings[0]?.payload.direction as { x: number } };
		});
		expect(out.swings).toBe(1);
		expect(out.stick).toBe(true);
		expect(out.move).toEqual({ x: 1, y: 0 });
		expect(out.x - from).toBeGreaterThan(1);
		expect(out.swingAlong.x, 'the swing goes along the stick').toBeGreaterThan(0.9);
		await fingers.up(1);
	});

	test('a swing by the Attack button sends a bolt back', async ({ page }) => {
		await boot(page, 'touch-ctl-deflect');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		// The bolt's timing is counted in steps, so the finger here is a pointer event on the button itself, inside the same
		// task as the steps. The tests above put real fingers on this button.
		const out = await game(page, (g) => {
			g.do('clearEnemies');
			g.ctx.entities.player!.teleport({ x: -3, y: 0, z: 0 });
			g.ctx.entities.player!.facing.set(1, 0, 0);
			g.do('spawnPerched', 4, 0);
			for (let i = 0; i < 600; i++) {
				const heir = g.playerPosition!;
				const bolt = g.projectiles.find((p) => !p.deflected);
				if (bolt && Math.hypot(bolt.x - heir.x, bolt.z - heir.z) < 1.4) break;
				g.ctx.entities.player!.facing.set(1, 0, 0);
				g.step(1);
			}
			const attack = document.querySelector('#touch-controls [data-action="attack"]')!;
			const finger = (type: string) => attack.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
			finger('pointerdown');
			g.step(1);
			finger('pointerup');
			g.step(1);
			return { device: g.ctx.input.device, deflected: g.bus.log.some((e) => e.type === 'projectile:deflected'), held: g.touch.held };
		});
		expect(out).toEqual({ device: 'touch', deflected: true, held: [] });
	});

	test('Use shows only in reach of something to use, and talks to a villager', async ({ page }) => {
		await boot(page, 'touch-ctl-use');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await place(page, VOID);
		await expect(button(page, 'interact')).toBeHidden();
		expect(await game(page, (g) => g.touch.use)).toBe(false);

		const npc = await standByVillager(page);
		await expect(button(page, 'interact')).toBeVisible();
		// The others have not moved to make room for it.
		const before = await centreOf(page, 'attack');
		await fingers.tap(2, await centreOf(page, 'interact'));
		await expect.poll(() => count(page, 'npc:talked')).toBe(1);
		const talked = await game(page, (g) => g.bus.log.find((e) => e.type === 'player:interact')!.payload.targetId);
		expect(talked).toBe(npc);

		await place(page, VOID);
		await expect(button(page, 'interact')).toBeHidden();
		expect(await centreOf(page, 'attack')).toEqual(before);
	});

	test('Cast shows once the heir holds a spell, casts along the facing, and shows its cooldown', async ({ page }) => {
		await boot(page, 'touch-ctl-cast');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await place(page, VOID);
		await expect(button(page, 'cast')).toBeHidden();
		expect(await game(page, (g) => g.touch.cast)).toEqual({ shown: false, left: 0 });

		await giveEmber(page);
		await expect(button(page, 'cast')).toBeVisible();
		await expect(button(page, 'cast')).toHaveAttribute('data-state', 'ready');
		// The button stands in for hud/'s glyph, in the same corner.
		await expect(page.locator('.hud-spell')).toBeHidden();

		await hold(page);
		await place(page, VOID, { x: 1, z: 0 });
		const castAt = await centreOf(page, 'cast');
		await fingers.tap(2, castAt);
		const cooling = await game(page, (g) => {
			g.step(12);
			const el = document.querySelector('#touch-controls [data-action="cast"]') as HTMLElement;
			return {
				casts: g.bus.log.filter((e) => e.type === 'spell:cast').map((e) => e.payload as { direction: { x: number }; cooldownMs: number }),
				left: g.touch.cast.left,
				drawn: Number(el.style.getPropertyValue('--left')),
				state: el.dataset.state,
				disabled: el.getAttribute('aria-disabled'),
			};
		});
		expect(cooling.casts).toHaveLength(1);
		expect(cooling.casts[0]!.direction.x).toBeGreaterThan(0.9);
		// Ember cools for 1.2 s and 0.2 s of it has run: five sixths are left, on the ring and for tests alike.
		expect(cooling.casts[0]!.cooldownMs).toBe(1200);
		expect(cooling.left).toBeCloseTo(5 / 6, 1);
		expect(cooling.drawn).toBeCloseTo(cooling.left, 2);
		expect(cooling).toMatchObject({ state: 'cooling', disabled: 'true' });

		// A tap inside the cooldown is refused by magic/, and the ring runs out in game time.
		await fingers.tap(2, castAt);
		const after = await game(page, (g) => {
			g.step(80);
			const el = document.querySelector('#touch-controls [data-action="cast"]') as HTMLElement;
			return { casts: g.bus.log.filter((e) => e.type === 'spell:cast').length, left: g.touch.cast.left, state: el.dataset.state, disabled: el.getAttribute('aria-disabled') };
		});
		expect(after).toEqual({ casts: 1, left: 0, state: 'ready', disabled: 'false' });

		// With the controls away (a key press), hud/'s glyph is back.
		await page.keyboard.press('KeyD');
		await expect(controls(page)).toBeHidden();
		await expect(page.locator('.hud-spell')).toBeVisible();
	});

	test('a lost window or a hidden page lets go of everything, and the same pointer can press again', async ({ page }) => {
		await boot(page, 'touch-ctl-blur');
		await hold(page);
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await place(page, VOID);
		// Pointer events on the button itself, so the same pointer id can come back, as a mouse's always does.
		const run = (how: 'blur' | 'hidden') =>
			page.evaluate((how) => {
				const g = (window as unknown as { __game: Hook }).__game;
				const attack = document.querySelector('#touch-controls [data-action="attack"]') as HTMLElement;
				const finger = (type: string) => attack.dispatchEvent(new PointerEvent(type, { pointerId: 41, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true }));
				const read = () => ({ held: g.touch.held, drawn: attack.dataset.held, attack: g.ctx.input.held('attack'), stick: g.touch.stick.down });
				g.bus.log.length = 0;
				finger('pointerdown');
				g.step(30);
				const down = read();
				if (how === 'blur') window.dispatchEvent(new Event('blur'));
				else {
					Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
					document.dispatchEvent(new Event('visibilitychange'));
					delete (document as unknown as Record<string, unknown>).visibilityState;
				}
				// Before any frame: this is the control's own answer, not the frame noticing a pause menu.
				const atOnce = { held: g.touch.held, drawn: attack.dataset.held };
				g.step(2);
				const gone = read();
				// No pointerup ever came for that finger. The same id lands again.
				finger('pointerdown');
				g.step(2);
				const again = read();
				finger('pointerup');
				g.step(30);
				return { down, atOnce, gone, again, after: read(), swings: g.bus.log.filter((e) => e.type === 'player:attack').length };
			}, how);
		const lifted = { held: [], drawn: 'false', attack: false, stick: false };
		const pressed = { held: ['attack'], drawn: 'true', attack: true, stick: false };
		for (const how of ['blur', 'hidden'] as const) {
			const out = await run(how);
			expect(out.down, how).toEqual(pressed);
			expect(out.atOnce, how).toEqual({ held: [], drawn: 'false' });
			expect(out.gone, how).toEqual(lifted);
			// A page that hides also opens the pause menu (#422), so only the blur can be followed by a press.
			if (how === 'blur') {
				expect(out.again, 'the second press from the same pointer is taken').toEqual(pressed);
				expect(out.swings).toBe(2);
				expect(out.after).toEqual(lifted);
			}
		}

		// The stick is let go too, with its thumb still on the glass. First close the menu the hidden page opened.
		await page.evaluate(() => window.__game!.do('closeMenu'));
		await expect(controls(page)).toBeVisible();
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 230, y: 250 });
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, x: g.ctx.input.move().x }))).toEqual({ stick: true, x: 1 });
		await page.evaluate(() => window.dispatchEvent(new Event('blur')));
		expect(await game(page, (g) => ({ stick: g.touch.stick.down, move: g.ctx.input.move() }))).toEqual({ stick: false, move: { x: 0, y: 0 } });
		await expect(stickKnob(page)).toBeHidden();
		await fingers.up(1);
	});

	test('a right or middle mouse button on a control is not a press', async ({ page }) => {
		await boot(page, 'touch-ctl-buttons');
		await hold(page);
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await place(page, VOID);
		const out = await game(page, (g) => {
			const attack = document.querySelector('#touch-controls [data-action="attack"]') as HTMLElement;
			const mouse = (type: string, button: number) => attack.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', button, isPrimary: true, bubbles: true, cancelable: true }));
			const held: string[][] = [];
			for (const button of [2, 1, 0]) {
				mouse('pointerdown', button);
				g.step(2);
				held.push(g.touch.held);
				mouse('pointerup', button);
				g.step(20);
			}
			return { held, swings: g.bus.log.filter((e) => e.type === 'player:attack').length };
		});
		expect(out).toEqual({ held: [[], [], ['attack']], swings: 1 });
	});

	test('each button is wordless, named for screen readers, and answers a click with no pointer under it', async ({ page }) => {
		await boot(page, 'touch-ctl-names');
		const fingers = await Fingers.on(page);
		await firstTouch(page, fingers);
		await giveEmber(page);
		await standByVillager(page);
		await expect(button(page, 'interact')).toBeVisible();
		const names = await page.locator('#touch-controls .touch-button').evaluateAll((all) =>
			all.map((b) => ({ action: (b as HTMLElement).dataset.action, name: b.getAttribute('aria-label'), text: b.textContent!.trim(), glyph: !!b.querySelector('svg.touch-glyph'), tag: b.tagName })),
		);
		expect(names).toEqual([
			{ action: 'attack', name: 'Attack', text: '', glyph: true, tag: 'BUTTON' },
			{ action: 'dash', name: 'Dash', text: '', glyph: true, tag: 'BUTTON' },
			{ action: 'interact', name: 'Use', text: '', glyph: true, tag: 'BUTTON' },
			{ action: 'cast', name: 'Cast', text: '', glyph: true, tag: 'BUTTON' },
		]);
		await expect(page.getByRole('button', { name: 'Attack' })).toBeVisible();
		await expect(page.locator('.touch-stick')).toHaveAttribute('aria-hidden', 'true');

		// What a screen reader's double tap sends: a click, no pointer events.
		await place(page, VOID);
		const swings = await game(page, (g) => {
			(document.querySelector('#touch-controls [data-action="attack"]') as HTMLButtonElement).click();
			g.step(2);
			return g.bus.log.filter((e) => e.type === 'player:attack').length;
		});
		expect(swings).toBe(1);
		// And a finger's tap is one swing, not a second from the click that follows it.
		await game(page, (g) => g.step(40));
		await fingers.tap(2, await centreOf(page, 'attack'));
		await game(page, (g) => g.step(5));
		expect(await count(page, 'player:attack')).toBe(2);
	});
});

// The only test that draws. Kept small: a frame costs by the pixel under software GL.
test.describe('on the canvas', () => {
	test.use({ viewport: SMALL_PHONE });

	test('the stick starts under a thumb where core cancels the touch, and a mouse on a button holds it and lets go on its own pointerup', async ({ page }) => {
		await boot(page, 'touch-ctl-canvas', true);
		await hold(page);
		await place(page, VOID);
		const fingers = await Fingers.on(page);
		const landed = { x: 120, y: 240 };
		expect(await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.tagName, [landed.x, landed.y])).toBe('CANVAS');
		await fingers.down(1, landed);
		await fingers.move(1, { x: 220, y: 240 }, 3);
		const out = await game(page, (g) => {
			const from = g.playerPosition!.x;
			g.step(30);
			return { device: g.ctx.input.device, base: g.touch.stick.base, move: g.ctx.input.move(), walked: g.playerPosition!.x - from };
		});
		expect(out.device).toBe('touch');
		expect(out.base).toEqual(landed);
		expect(out.move).toEqual({ x: 1, y: 0 });
		expect(out.walked).toBeGreaterThan(1);
		await fingers.up(1);
		expect(await game(page, (g) => g.touch.stick.down)).toBe(false);

		// Core hears mouse presses on the canvas only, so one on a button never reaches the field and touch stays the
		// device. With no canvas it would hear this one on the window and take the device.
		await expect(controls(page)).toBeVisible();
		await game(page, (g) => (g.bus.log.length = 0));
		const attack = await centreOf(page, 'attack');
		await page.mouse.move(attack.x, attack.y);
		await page.mouse.down();
		const down = await game(page, (g) => {
			g.step(2);
			return { held: g.touch.held, attack: g.ctx.input.held('attack'), device: g.ctx.input.device, swings: g.bus.log.filter((e) => e.type === 'player:attack').length };
		});
		expect(down).toEqual({ held: ['attack'], attack: true, device: 'touch', swings: 1 });
		// Dragged off the button and let go over the field: the button still hears it.
		await page.mouse.move(attack.x - 300, attack.y - 150);
		await page.mouse.up();
		const up = await game(page, (g) => {
			g.step(2);
			return { held: g.touch.held, attack: g.ctx.input.held('attack') };
		});
		expect(up).toEqual({ held: [], attack: false });
	});
});

test.describe('where they sit', () => {
	type Box = { name: string; left: number; top: number; right: number; bottom: number };

	/** Every button and everything it must keep off, as boxes on screen, with all four buttons up beside a villager. */
	async function layout(page: Page): Promise<{ buttons: Box[]; keepOff: Box[]; speaker: Point[] }> {
		return page.evaluate(() => {
			const g = (window as unknown as { __game: Hook }).__game;
			const box = (name: string, el: Element | null): Box | null => {
				const r = el?.getBoundingClientRect();
				return r && r.width > 0 && r.height > 0 ? { name, left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
			};
			const buttons = [...document.querySelectorAll('#touch-controls .touch-button')].map((b) => box((b as HTMLElement).dataset.action!, b)!);
			const keepOff = [
				box('hearts', document.querySelector('.hud-hearts')),
				box('pouch and bank', document.querySelector('.hud-coins')),
				box('generation', document.querySelector('.hud-tr')),
				box('minimap', document.querySelector('.minimap')),
				box('interact prompt', document.querySelector('#hud-interact')),
			];
			// The villager on screen, feet to head: the world point through the camera's matrices.
			const npc = g.ctx.entities.interactables.all().find((i) => i.id.includes(':npc:') && i.roomId === g.currentRoom && i.enabled())!;
			const p = npc.position();
			g.ctx.camera.updateMatrixWorld();
			const apply = (m: number[], v: number[]) => [0, 1, 2, 3].map((row) => m[row]! * v[0]! + m[row + 4]! * v[1]! + m[row + 8]! * v[2]! + m[row + 12]! * v[3]!);
			const project = (y: number): Point => {
				const clip = apply(g.ctx.camera.projectionMatrix.elements, apply(g.ctx.camera.matrixWorldInverse.elements, [p.x, y, p.z, 1]));
				return { x: ((clip[0]! / clip[3]! + 1) / 2) * innerWidth, y: ((1 - clip[1]! / clip[3]!) / 2) * innerHeight };
			};
			return { buttons, keepOff: keepOff.filter((b): b is Box => b !== null), speaker: [0, 0.6, 1.2, 1.8].map(project) };
		});
	}

	const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

	for (const view of [SMALLEST_PHONE, SMALL_PHONE, PHONE, TABLET]) {
		test(`at ${view.width}x${view.height} each button is a thumb wide and covers none of the HUD, the prompt or the speaker`, async ({ page }) => {
			await page.setViewportSize(view);
			await boot(page, `touch-ctl-layout-${view.width}`);
			const fingers = await Fingers.on(page);
			await firstTouch(page, fingers);
			await giveEmber(page);
			await standByVillager(page);
			// With one thing in reach a phone shows no prompt (#703), so there is a second.
			await page.evaluate(() => {
				const g = (window as unknown as { __game: Hook }).__game;
				const { x, z } = g.playerPosition!;
				(g.ctx.entities.interactables as unknown as { add(i: unknown): void }).add({ id: 'test:second', roomId: g.currentRoom, radius: 9, prompt: 'prompt.open', position: () => ({ x: x + 4, y: 0, z }), enabled: () => true, interact: () => {} });
			});
			await expect(button(page, 'interact')).toBeVisible();
			await expect(button(page, 'cast')).toBeVisible();
			await expect(page.locator('#hud-interact')).toBeVisible();
			// The camera has caught up with the heir once its focus has stopped moving. Nothing draws here, so nothing
			// refreshes the camera's matrices: do that by hand, then give hud/ two frames to hang its prompt by them.
			await expect
				.poll(() =>
					page.evaluate(async () => {
						const g = (window as unknown as { __game: Hook }).__game;
						const a = { ...g.camera.focus };
						await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
						const b = g.camera.focus;
						return Math.hypot(a.x - b.x, a.z - b.z);
					}),
				)
				.toBeLessThan(0.001);
			await page.evaluate(async () => {
				(window as unknown as { __game: Hook }).__game.ctx.camera.updateMatrixWorld();
				await new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
			});

			const { buttons, keepOff, speaker } = await layout(page);
			// The prompt hangs over the villager's head: the boxes below are where a player would see them.
			const prompt = keepOff.find((b) => b.name === 'interact prompt')!;
			const head = speaker.at(-1)!;
			expect(Math.abs((prompt.left + prompt.right) / 2 - head.x), 'the prompt is over the speaker').toBeLessThan(30);
			expect(head.x, 'the speaker is on screen').toBeGreaterThan(0);
			expect(head.x).toBeLessThan(view.width);
			expect(head.y).toBeGreaterThan(0);
			expect(head.y).toBeLessThan(view.height);
			expect(buttons.map((b) => b.name).sort()).toEqual(['attack', 'cast', 'dash', 'interact']);
			expect(keepOff.map((b) => b.name)).toEqual(['hearts', 'pouch and bank', 'generation', 'minimap', 'interact prompt']);
			for (const b of buttons) {
				expect(b.right - b.left, `${b.name} width`).toBeGreaterThanOrEqual(44);
				expect(b.bottom - b.top, `${b.name} height`).toBeGreaterThanOrEqual(44);
				expect(b.left, `${b.name} on screen`).toBeGreaterThanOrEqual(0);
				expect(b.top, `${b.name} on screen`).toBeGreaterThanOrEqual(0);
				expect(b.right, `${b.name} on screen`).toBeLessThanOrEqual(view.width);
				expect(b.bottom, `${b.name} on screen`).toBeLessThanOrEqual(view.height);
				// In the right half, so no thumb aiming for the stick lands on one.
				expect(b.left, `${b.name} in the right half`).toBeGreaterThan(view.width / 2);
				for (const other of keepOff) expect(overlaps(b, other), `${b.name} over the ${other.name}`).toBe(false);
				for (const other of buttons) if (other !== b) expect(overlaps(b, other), `${b.name} over ${other.name}`).toBe(false);
				for (const point of speaker) expect(overlaps(b, { name: 'speaker', left: point.x, right: point.x, top: point.y, bottom: point.y }), `${b.name} over the speaker`).toBe(false);
			}
		});
	}
});

test.describe('PR media', () => {
	test.skip(!CAPTURE, 'screenshots are taken with CAPTURE=1');

	for (const [name, view] of [
		['phone-844x390', PHONE],
		['tablet-1180x820', TABLET],
	] as const) {
		test(`screenshots at ${name}`, async ({ page }) => {
			await page.setViewportSize(view);
			await boot(page, `touch-ctl-media-${view.width}`, true);
			const fingers = await Fingers.on(page);
			await firstTouch(page, fingers);
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/${name}-play.png` });

			// Walking with the stick while Attack is held.
			await fingers.down(1, { x: view.width * 0.16, y: view.height * 0.68 });
			await fingers.move(1, { x: view.width * 0.16 + 40, y: view.height * 0.68 - 30 });
			await fingers.down(2, await centreOf(page, 'attack'));
			await page.waitForTimeout(150);
			await page.screenshot({ path: `${MEDIA}/${name}-stick-and-attack-held.png` });
			await fingers.up(2);
			await fingers.up(1);

			// All four buttons: a spell in the family, a villager in reach, and the spell cooling after a cast.
			await giveEmber(page);
			await standByVillager(page);
			await expect(button(page, 'interact')).toBeVisible();
			await page.waitForTimeout(800);
			await page.screenshot({ path: `${MEDIA}/${name}-all-four.png` });
			await hold(page);
			await fingers.tap(2, await centreOf(page, 'cast'));
			await game(page, (g) => g.step(25));
			await expect(button(page, 'cast')).toHaveAttribute('data-state', 'cooling');
			await page.waitForTimeout(300);
			await page.screenshot({ path: `${MEDIA}/${name}-cast-cooling.png` });
		});
	}
});
