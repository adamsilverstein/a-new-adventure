import type { Page } from '@playwright/test';
import { bootGame, expect, Fingers, gotoGame, test } from './game';

/**
 * #572: four things a first-time player missed (#554): Dash named after a fall into the gap, a resting
 * stick on touch, no star against the pot trail on the minimap, and an item line that names its moves plainly.
 *
 * PR shots, only when asked: `CAPTURE=after npx playwright test e2e/newcomer.spec.ts` (or `CAPTURE=before` on main).
 */
const MEDIA = 'docs/pr-media/572';
const CAPTURE = process.env.CAPTURE;
const PHONE = { width: 844, height: 390 };

type Hook = {
	generation: number;
	currentRoom: string | null;
	world: { falls: number };
	hud: { teach: { mode: string; text: string | null; tried: string[] } };
	minimap: { goal: { seal: string | null; room: string | null; way: { room: string; side: string } | null; edge: string | null }; ways: { room: string; side: string }[] };
	touch: { shown: boolean; stick: { down: boolean } };
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	ctx: { input: { touch: { move(x: number, y: number): void } }; entities: { player: { controllable: boolean; teleport(p: object): void } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const teach = (page: Page) => game(page, (g) => g.hud.teach);
const inPlay = (page: Page) => expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
const shoot = (page: Page, name: string) => page.screenshot({ path: `${MEDIA}/${CAPTURE}-${name}.png` });

/**
 * Walks into the gap by key, as a new player does. From over 2.5 m off (`REARM_DISTANCE`): nearer than that, the edge
 * holds an heir who has just fallen until a step sees no key down, and a new press can come before one does.
 */
async function fallIn(page: Page): Promise<void> {
	const before = await game(page, (g) => g.world.falls);
	await game(page, (g) => g.ctx.entities.player!.teleport({ x: -5, y: 0, z: 0 }));
	await page.keyboard.down('KeyD');
	await expect.poll(() => game(page, (g) => g.world.falls)).toBeGreaterThan(before);
	await page.keyboard.up('KeyD');
}

/** The heir's first spell, which brings up the Cast line. */
const findSpell = (page: Page) => game(page, (g) => g.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));

test.describe('after a fall into the gap', () => {
	test('an heir who has not dashed sees Dash alone, until they dash', async ({ page }) => {
		await bootGame(page, 'newcomer-gap', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await fallIn(page);
		await expect.poll(() => teach(page)).toMatchObject({ mode: 'dash', text: 'Space Dash' });
		await expect(page.locator('#hud-teach li:visible')).toHaveCount(1);
		await expect(page.locator('.hud-live')).toHaveText('Press Space to dash.');

		// Another fall changes nothing, and leaving the room does not send it away.
		await fallIn(page);
		await game(page, (g) => g.do('enterRoom', 'pot-corridor'));
		await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('pot-corridor');
		expect(await teach(page)).toMatchObject({ mode: 'dash', text: 'Space Dash' });

		await page.keyboard.press('Space');
		await expect(page.locator('#hud-teach li[data-step="dash"]')).toHaveAttribute('data-done', 'true');
		await expect.poll(async () => (await teach(page)).mode).toBe('none');
	});

	test('an heir who has dashed is not told, nor after a reload', async ({ page }) => {
		await bootGame(page, 'newcomer-dashed', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await page.keyboard.press('Space');
		await expect.poll(async () => (await teach(page)).tried).toEqual(['dash']);
		await fallIn(page);
		expect((await teach(page)).mode).not.toBe('dash');
		// Any later save carries it.
		await game(page, (g) => g.do('bank'));
		await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=newcomer-dashed&room=dash-gap');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom === 'dash-gap');
		await inPlay(page);
		await fallIn(page);
		expect((await teach(page)).mode).not.toBe('dash');
	});

	test('the line follows the device: a pad button, or the on-screen Dash glyph', async ({ page }) => {
		await bootGame(page, 'newcomer-device', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await fallIn(page);
		await expect.poll(async () => (await teach(page)).text).toBe('Space Dash');
		await game(page, (g) => g.ctx.input.touch.move(0.5, 0));
		await expect.poll(async () => (await teach(page)).text).toBe('Dash');
		await expect(page.locator('#hud-teach li[data-step="dash"] kbd[data-control="dash"] svg')).toBeVisible();
	});

	test('a hint that takes its place gives it back, unless the heir dashed meanwhile', async ({ page }) => {
		await bootGame(page, 'newcomer-back', 'renderer=none&room=dash-gap');
		// The perched caster shoots while the test waits, and a slow machine waits longer.
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await inPlay(page);
		await fallIn(page);
		await expect.poll(async () => (await teach(page)).mode).toBe('dash');
		// A first spell: its line has six seconds, then Dash is back.
		await findSpell(page);
		await expect.poll(async () => (await teach(page)).mode).toBe('cast');
		await expect.poll(() => teach(page), { timeout: 15_000 }).toMatchObject({ mode: 'dash', text: 'Space Dash' });
		// The deflect hint: ticked off by the first bolt sent back.
		await game(page, (g) => g.do('enterRoom', 'reed-shallows'));
		await expect.poll(async () => (await teach(page)).mode).toBe('deflect');
		await game(page, (g) => g.emit('projectile:deflected', { projectileId: 'test', position: { x: 0, y: 1, z: 0 } }));
		await expect.poll(() => teach(page), { timeout: 10_000 }).toMatchObject({ mode: 'dash', text: 'Space Dash' });
		await page.keyboard.press('Space');
		await expect.poll(async () => (await teach(page)).mode).toBe('none');
	});

	test('a dash while another hint is up means the line does not come back', async ({ page }) => {
		await bootGame(page, 'newcomer-meanwhile', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await fallIn(page);
		await expect.poll(async () => (await teach(page)).mode).toBe('dash');
		await findSpell(page);
		await expect.poll(async () => (await teach(page)).mode).toBe('cast');
		await page.keyboard.press('Space');
		await expect.poll(async () => (await teach(page)).mode, { timeout: 15_000 }).toBe('none');
	});

	test('on touch it is read out as the on-screen button', async ({ page }) => {
		await bootGame(page, 'newcomer-touch-words', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await game(page, (g) => g.ctx.entities.player!.teleport({ x: -5, y: 0, z: 0 }));
		await game(page, (g) => g.ctx.input.touch.move(1, 0));
		await expect.poll(() => game(page, (g) => g.world.falls)).toBe(1);
		await game(page, (g) => g.ctx.input.touch.move(0, 0));
		await expect(page.locator('.hud-live')).toHaveText('Use the Dash button to cross.');
	});

	test('a new heir does not inherit the line', async ({ page }) => {
		await bootGame(page, 'newcomer-heir', 'renderer=none&room=dash-gap');
		await inPlay(page);
		await fallIn(page);
		await expect.poll(async () => (await teach(page)).mode).toBe('dash');
		await page.evaluate(() => window.__game!.do('nextGeneration'));
		await expect.poll(() => game(page, (g) => g.generation)).toBe(2);
		await expect.poll(async () => (await teach(page)).mode).toBe('none');
	});
});

test.describe('the resting stick', () => {
	test.use({ hasTouch: true, viewport: PHONE });
	const rest = (page: Page) => page.locator('#touch-controls .touch-rest');

	for (const { width, height, text } of [
		{ width: 568, height: 320, text: 1 },
		{ width: 667, height: 375, text: 2 },
		{ width: 844, height: 390, text: 1 },
		{ width: 1180, height: 820, text: 1 },
	]) {
		test(`stands in the lower left, clear of the HUD, at ${width}x${height} and ${text * 100}% text`, async ({ page }) => {
			await page.setViewportSize({ width, height });
			await bootGame(page, `newcomer-stick-${width}`, 'renderer=none');
			await inPlay(page);
			await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t }), text);
			await expect(rest(page)).toBeVisible();
			const box = (await rest(page).boundingBox())!;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.y).toBeGreaterThan(height / 2);
			expect(box.y + box.height).toBeLessThanOrEqual(height);
			expect(box.x + box.width).toBeLessThan(width / 2);
			for (const other of ['.hud-hearts', '.hud-coins', '#hud-teach', '.touch-menu']) {
				const o = await page.locator(other).boundingBox();
				if (!o) continue;
				const apart = o.x >= box.x + box.width || o.x + o.width <= box.x || o.y >= box.y + box.height || o.y + o.height <= box.y;
				expect(apart, `${other} ${JSON.stringify(o)} against the stick ${JSON.stringify(box)}`).toBe(true);
			}
		});
	}

	test('gives way to a thumb, comes back if it lifted without moving, and goes for good at the first move', async ({ page }) => {
		await bootGame(page, 'newcomer-stick-move', 'renderer=none');
		await inPlay(page);
		const fingers = await Fingers.on(page);
		await expect(rest(page)).toBeVisible();
		await fingers.down(1, { x: 150, y: 250 });
		await expect(rest(page)).toBeHidden();
		await fingers.up(1);
		await expect(rest(page)).toBeVisible();
		await fingers.down(1, { x: 150, y: 250 });
		await fingers.move(1, { x: 195, y: 250 });
		await fingers.up(1);
		await expect.poll(() => game(page, (g) => g.touch.stick.down)).toBe(false);
		await expect(rest(page)).toBeHidden();
	});

	test('is not there on the keyboard', async ({ page }) => {
		await bootGame(page, 'newcomer-stick-keys', 'renderer=none');
		await inPlay(page);
		await page.keyboard.press('KeyJ');
		await expect(rest(page)).toBeHidden();
	});
});

test('the minimap has no star until the back alley, and the Map tab has it from the start', async ({ page }) => {
	await bootGame(page, 'newcomer-star', 'renderer=none');
	await inPlay(page);
	const mark = () => game(page, (g) => ({ room: g.minimap.goal.room, way: g.minimap.goal.way, edge: g.minimap.goal.edge }));
	const none = { room: null, way: null, edge: null };
	expect(await mark()).toEqual(none);
	// The way north is still there, as a ring like the others.
	expect((await game(page, (g) => g.minimap.ways)).filter((w) => w.room === 'village').map((w) => w.side).sort()).toEqual(['east', 'north', 'west']);
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await expect(page.locator('#map-village .map-way[data-goal]')).toHaveAttribute('data-side', 'north');
	await page.evaluate(() => window.__game!.do('closeMenu'));
	await page.waitForFunction(() => (window.__game as unknown as { paused: boolean }).paused === false);

	await game(page, (g) => g.do('enterRoom', 'pot-corridor'));
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('pot-corridor');
	expect(await mark()).toEqual(none);
	await game(page, (g) => g.do('enterRoom', 'back-alley'));
	await expect.poll(mark).toEqual({ room: null, way: { room: 'back-alley', side: 'north' }, edge: null });
	// Seen once is enough. From the village the short way on is through the market street, not seen yet.
	await game(page, (g) => g.do('enterRoom', 'village'));
	await expect.poll(mark).toEqual({ room: null, way: { room: 'village', side: 'north' }, edge: null });
});

test.describe('PR shots', () => {
	test.skip(!CAPTURE, 'set CAPTURE=before or CAPTURE=after to write the screenshots');

	test('desktop: the gap, the star and the first item', async ({ page }) => {
		test.slow();
		await page.setViewportSize({ width: 1280, height: 720 });
		await bootGame(page, 'newcomer-shots');
		await inPlay(page);
		await game(page, (g) => g.do('setSettings', { minimap: true }));
		await page.waitForTimeout(800);
		await shoot(page, 'village-star');
		await game(page, (g) => g.emit('item:granted', { itemId: 'founders-gauntlets', source: 'inherited-chest' }));
		await page.waitForTimeout(700);
		await shoot(page, 'item');
		// Long enough for the first-run panel to have gone.
		await game(page, (g) => g.do('enterRoom', 'dash-gap'));
		await page.waitForTimeout(21_000);
		await fallIn(page);
		await page.waitForTimeout(1_200);
		await shoot(page, 'gap');
	});

	for (const [name, size] of [['phone', PHONE], ['tablet', { width: 1180, height: 820 }]] as const) {
		test.describe(name, () => {
			test.use({ hasTouch: true, viewport: size });
			test(`${name}: the stick`, async ({ page }) => {
				test.slow();
				await bootGame(page, `newcomer-shots-${name}`);
				await inPlay(page);
				await page.waitForTimeout(2_500);
				await shoot(page, `stick-${name}`);
			});
		});
	}
});
