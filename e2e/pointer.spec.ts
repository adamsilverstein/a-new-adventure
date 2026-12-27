import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';
import { ROOMS } from '../src/systems/world/rooms';

/**
 * #571: the star that leads on once the player seems lost, and an honest end when nothing is left to find.
 * The wait is skipped by stepping the simulation, so no test sits through it.
 *
 * PR shots, only when asked: `CAPTURE=after npx playwright test e2e/pointer.spec.ts` (or `CAPTURE=before` on main).
 */
const MEDIA = 'docs/pr-media/571';
const CAPTURE = process.env.CAPTURE;

type At = { x: number; y: number; edge: boolean } | null;
type Save = { generation: number; heir: { name: string }; rooms: Record<string, unknown>; seals: Record<string, unknown>; guardians: Record<string, unknown> };
type Hook = {
	currentRoom: string | null;
	step(n: number): void;
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	hud: { barks: unknown };
	pointer?: { showing: boolean; seconds: number; target: { doorId?: string; propId?: string; spawnId?: string } | null; steps: number | null };
	world: { pointer: At; doors: { id: string; to: string }[] };
	guardian: { state: string; x: number; z: number } | null;
	events: string[];
	minimap: { goal: { room: string | null; way: { room: string; side: string } | null } };
	ctx: { kingdom: { get(): Save }; entities: { player: { controllable: boolean; teleport(p: object): void } | null } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const pointer = (page: Page) => game(page, (g) => g.pointer!);
const at = (page: Page) => game(page, (g) => g.world.pointer);
const enter = async (page: Page, room: string) => {
	await page.evaluate((r) => window.__game!.do('enterRoom', r), room);
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe(room);
};
/** Play on for `seconds` with nothing new, in one go. */
const wait = (page: Page, seconds: number) => page.evaluate((n) => window.__game!.step(n), Math.round(seconds * 60));
const LOST_SECONDS = 90;

/**
 * Fights a real guardian for `seconds` without striking, keeping `away` metres off it on `axis`: near enough that it
 * walks in rather than throwing, so its blows come far apart. How many looks found the star.
 */
const dodge = (page: Page, axis: 'x' | 'z', away: number, seconds: number) =>
	page.evaluate(
		({ axis, away, seconds }) => {
			const g = window.__game as unknown as Hook;
			const heir = g.ctx.entities.player!;
			let shown = 0;
			for (let i = 0; i < seconds * 4; i++) {
				// Every second and a half it closes in, and the heir is off again, across the middle of the floor.
				if (i % 6 === 0) {
					const b = g.guardian!;
					const p = { x: b.x, y: 0, z: b.z };
					p[axis] += b[axis] > 0 ? -away : away;
					heir.teleport(p);
				}
				g.step(15);
				if (g.pointer!.showing) shown++;
			}
			return { shown, state: g.guardian?.state };
		},
		{ axis, away, seconds },
	);

const VILLAGE = ['village', 'market-street', 'back-alley'];
const FOREST = [...VILLAGE, 'forest-edge', 'bramble-path', 'ember-hollow', 'mossy-bridge', 'woodcutter-camp', 'fallen-oak', 'swarm-hive', 'mushroom-ring', 'hunter-blind', 'sunken-path', 'old-shrine', 'thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'];

/** Boots into a kingdom that has seen `rooms` (all of them when null), broken `seals` and spared the guardians in `settled` this generation, in `room`. */
async function boot(page: Page, kingdom: string, { rooms, seals = [], settled = [], room = 'village', query = 'renderer=none' }: { rooms: string[] | null; seals?: string[]; settled?: string[]; room?: string; query?: string }): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
	const save = await page.evaluate(
		({ known, seals, settled }) => {
			const s = JSON.parse(JSON.stringify((window.__game as unknown as Hook).ctx.kingdom.get())) as Save;
			for (const id of known) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
			for (const id of seals) s.seals[id] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'spared' };
			for (const id of settled) {
				s.guardians[id] = { met: [s.generation], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'spared', disposition: 'friendly', deeds: [{ generation: s.generation, heirName: s.heir.name, outcome: 'spared' }] };
			}
			return JSON.stringify(s);
		},
		{ known: rooms ?? Object.keys(ROOMS), seals, settled },
	);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, save]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&room=${room}${query ? `&${query}` : ''}`);
	await page.waitForFunction((r) => window.__game?.ready === true && window.__game.currentRoom === r, room);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}
test.describe('the pointer', () => {
	test('shows only after a while with nothing new, leads to the star on the map, and goes at the next new room', async ({ page }) => {
		await boot(page, 'pointer-lost', { rooms: VILLAGE });
		await wait(page, LOST_SECONDS - 10);
		expect((await pointer(page)).showing).toBe(false);
		expect(await at(page)).toBeNull();
		await wait(page, 11);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'north' } });
		await expect.poll(() => at(page)).not.toBeNull();
		// The way it leads to is the one with the star.
		expect((await game(page, (g) => g.minimap.goal)).way).toEqual({ room: 'back-alley', side: 'north' });

		// Followed through known rooms, it stays.
		await enter(page, 'market-street');
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'north' } });
		await expect.poll(() => at(page)).not.toBeNull();
		await enter(page, 'back-alley');
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'north' } });
		// Through the marked door: a new room.
		await enter(page, 'forest-edge');
		expect((await pointer(page)).showing).toBe(false);
		await expect.poll(() => at(page)).toBeNull();
	});

	test('leads along the pots before the back alley has been seen, not north to the seal', async ({ page }) => {
		await boot(page, 'pointer-pots', { rooms: ['village'] });
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'east' }, steps: 0 });
		await expect.poll(() => at(page)).not.toBeNull();
		// The minimap has no star yet to disagree with (#572).
		expect(await game(page, (g) => g.minimap.goal)).toMatchObject({ room: null, way: null });
	});

	test('leads on to the back alley from the market street, not back to the pots', async ({ page }) => {
		await boot(page, 'pointer-north-first', { rooms: ['village', 'market-street'], room: 'market-street' });
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'north' }, steps: 0 });
	});

	test('hides in a fight, a cinematic and the menu, and is read out as it comes up', async ({ page }) => {
		await boot(page, 'pointer-hides', { rooms: VILLAGE });
		await wait(page, LOST_SECONDS + 1);
		await expect.poll(() => at(page)).not.toBeNull();
		await expect(page.locator('.hud-live')).toHaveText('A star shows the way on.');
		await game(page, (g) => g.emit('player:damaged', { amount: 0, hearts: 3, maxHearts: 3, sourceId: 'x', position: { x: 0, y: 0, z: 0 } }));
		// Longer than the pause a hit makes, which holds every step for its first 0.1 s.
		await wait(page, 0.5);
		expect((await pointer(page)).showing).toBe(false);
		await wait(page, 5);
		expect((await pointer(page)).showing).toBe(true);
		await game(page, (g) => g.emit('cinematic:started', { id: 'pointer-test' }));
		await expect.poll(() => at(page)).toBeNull();
		await game(page, (g) => g.emit('cinematic:ended', { id: 'pointer-test' }));
		await expect.poll(() => at(page)).not.toBeNull();

		// The menu covers it and stops the clock, and it is still there after.
		await page.keyboard.press('Escape');
		await expect(page.locator('#settings-menu')).toBeVisible();
		const { seconds } = await pointer(page);
		await page.waitForTimeout(1_000);
		expect((await pointer(page)).seconds).toBe(seconds);
		const star = (await at(page))!;
		const covered = await page.evaluate((s) => document.elementFromPoint(((s.x + 1) / 2) * innerWidth, ((1 - s.y) / 2) * innerHeight)?.closest('#settings-menu') !== null, star);
		expect(covered).toBe(true);
		await page.keyboard.press('Escape');
		await page.waitForFunction(() => (window.__game as unknown as { paused: boolean }).paused === false);
		await expect.poll(() => at(page)).not.toBeNull();
	});

	test('the clock stands still in a cinematic and under the opening card', async ({ page }) => {
		await boot(page, 'pointer-clock', { rooms: VILLAGE });
		await game(page, (g) => g.emit('cinematic:started', { id: 'pointer-test' }));
		const before = (await pointer(page)).seconds;
		await wait(page, 30);
		expect((await pointer(page)).seconds).toBe(before);
		await game(page, (g) => g.emit('cinematic:ended', { id: 'pointer-test' }));
		await wait(page, 5);
		expect((await pointer(page)).seconds).toBeGreaterThan(before + 4);

		// Without skipIntro, the card holds the screen for two seconds of real time.
		await page.goto('/?seed=1&title=0&kingdom=pointer-card&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('generation:started'));
		const under = await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			const start = g.pointer!.seconds;
			g.step(30 * 60);
			return { carded: !g.events.includes('intro:finished'), added: g.pointer!.seconds - start };
		});
		expect(under).toEqual({ carded: true, added: 0 });
	});

	test('leads to the troll while it bars the seal, and stays away for its whole fight', async ({ page }) => {
		test.slow();
		await boot(page, 'pointer-troll', { rooms: null, seals: ['seal-stone'], room: 'ruined-bridge' });
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { spawnId: 'troll' } });
		await expect.poll(() => at(page)).not.toBeNull();
		const fight = await dodge(page, 'z', 5, 60);
		expect(fight.state).not.toBe('guard');
		expect(fight.shown).toBe(0);
		// Out of the bridge, still unsettled: back it comes, and back to the troll.
		await enter(page, 'river-seal');
		await wait(page, 5);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'south' } });
	});

	test('stays away for the whole of the stag\'s fight', async ({ page }) => {
		test.slow();
		await boot(page, 'pointer-stag', { rooms: FOREST, room: 'stag-approach' });
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'north' } });
		await enter(page, 'guardian-glade');
		expect((await dodge(page, 'x', 6, 60)).shown).toBe(0);
	});

	test('a switch in Settings turns it off, and back on', async ({ page }) => {
		await boot(page, 'pointer-setting', { rooms: VILLAGE });
		await wait(page, LOST_SECONDS + 1);
		expect((await pointer(page)).showing).toBe(true);
		await page.keyboard.press('Escape');
		const toggle = page.getByRole('switch', { name: 'Show the way when I seem lost' });
		await expect(toggle).toBeChecked();
		await toggle.click();
		await expect(toggle).not.toBeChecked();
		await page.keyboard.press('Escape');
		await expect.poll(async () => (await pointer(page)).showing).toBe(false);
		await page.evaluate(() => window.__game!.do('setSettings', { pointer: true }));
		await expect.poll(async () => (await pointer(page)).showing).toBe(true);
	});

	test('leads to the seal stone in its own room, then on to the nearest way once every seal is broken', async ({ page }) => {
		await boot(page, 'pointer-seal', { rooms: FOREST, room: 'seal-stone', settled: ['old-stag'] });
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { propId: 'seal-stone' } });
		await expect.poll(() => at(page)).not.toBeNull();

		await boot(page, 'pointer-ways', { rooms: Object.keys(ROOMS).filter((id) => id !== 'cellar'), seals: ['seal-stone', 'river-seal'] });
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: true, target: { doorId: 'west' }, steps: 1 });
	});

	for (const { width, height, touch, text } of [
		{ width: 568, height: 320, touch: true, text: 1 },
		{ width: 844, height: 390, touch: true, text: 2 },
		{ width: 1180, height: 820, touch: true, text: 1 },
		{ width: 1280, height: 720, touch: false, text: 1 },
		{ width: 960, height: 540, touch: false, text: 2 },
	]) {
		test.describe(`at ${width}x${height}`, () => {
			test.use({ hasTouch: touch, viewport: { width, height } });
			test(`keeps on screen and clear of the HUD and the buttons, wherever the heir stands, at ${text * 100}% text`, async ({ page }) => {
				test.slow();
				await boot(page, `pointer-fit-${width}`, { rooms: VILLAGE });
				await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t, minimap: true }), text);
				await wait(page, LOST_SECONDS + 1);
				for (const spot of [{ x: -9, z: 5 }, { x: 0, z: 6 }, { x: 9, z: 5 }, { x: 0, z: 0 }, { x: 9, z: -3 }]) {
					await page.evaluate((p) => (window.__game as unknown as Hook).ctx.entities.player!.teleport({ ...p, y: 0 }), spot);
					// The camera follows, and the boxes are read a few times a second.
					await page.waitForTimeout(1_200);
					const star = await at(page);
					expect(star, JSON.stringify(spot)).not.toBeNull();
					const px = { x: ((star!.x + 1) / 2) * width, y: ((1 - star!.y) / 2) * height };
					expect(px.x).toBeGreaterThan(0);
					expect(px.x).toBeLessThan(width);
					expect(px.y).toBeGreaterThan(0);
					expect(px.y).toBeLessThan(height);
					const under = await page.evaluate(
						(p) =>
							[...document.querySelectorAll('.hud-hearts, .hud-coins, .hud-tr, .minimap[data-visible="true"], .touch-button, .touch-menu-button')]
								.filter((e) => {
									const b = e.getBoundingClientRect();
									return b.width > 0 && p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom;
								})
								.map((e) => e.className),
						px,
					);
					expect(under, `star at ${JSON.stringify(px)} from ${JSON.stringify(spot)}`).toEqual([]);
				}
			});
		});
	}
});

test.describe('nothing left to find', () => {
	test('the map and the castle gate say the castle is still to come', async ({ page }) => {
		await boot(page, 'pointer-done', { rooms: null, seals: ['seal-stone', 'river-seal'], room: 'river-seal' });
		await wait(page, LOST_SECONDS + 1);
		expect(await pointer(page)).toMatchObject({ showing: false, target: null });
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await expect(page.locator('#map-goal')).toHaveText('You have seen every room and broken every seal. The castle is still to come.');
		await page.evaluate(() => window.__game!.do('closeMenu'));
		await page.waitForFunction(() => (window.__game as unknown as { paused: boolean }).paused === false);

		await game(page, (g) => g.ctx.entities.player!.teleport({ x: 0, y: 0, z: -6 }));
		await page.keyboard.down('KeyW');
		await expect(page.locator('.hud-captions')).toContainText('The castle is still to come.');
		await page.keyboard.up('KeyW');
	});
});

test.describe('PR shots', () => {
	test.skip(!CAPTURE, 'set CAPTURE=before or CAPTURE=after to write the screenshots');
	const shoot = (page: Page, name: string) => page.screenshot({ path: `${MEDIA}/${CAPTURE}-${name}.png` });
	const stand = (page: Page, x: number, z: number) => page.evaluate((p) => (window.__game as unknown as Hook).ctx.entities.player!.teleport({ ...p, y: 0 }), { x, z });

	test('desktop: pinned to the edge, over its door, the map and the gate', async ({ page }) => {
		test.slow();
		await page.setViewportSize({ width: 1280, height: 720 });
		await boot(page, 'pointer-shots', { rooms: VILLAGE, query: '' });
		await wait(page, LOST_SECONDS + 1);
		await stand(page, -4, 6);
		await page.waitForTimeout(2_500);
		await shoot(page, 'edge');
		await stand(page, 5, -4);
		await page.waitForTimeout(2_500);
		await shoot(page, 'door');
		await boot(page, 'pointer-shots-keeper', { rooms: null, seals: ['seal-stone'], room: 'ruined-bridge', query: '' });
		await wait(page, LOST_SECONDS + 1);
		await page.waitForTimeout(2_500);
		await shoot(page, 'keeper');
		await boot(page, 'pointer-shots-done', { rooms: null, seals: ['seal-stone', 'river-seal'], room: 'river-seal', query: '' });
		await page.waitForTimeout(1_500);
		await stand(page, 0, -6);
		await page.keyboard.down('KeyW');
		await page.waitForTimeout(1_200);
		await page.keyboard.up('KeyW');
		await shoot(page, 'gate');
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await page.waitForTimeout(500);
		await shoot(page, 'map');
	});

	test.describe('phone', () => {
		test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });
		test('phone', async ({ page }) => {
			test.slow();
			await boot(page, 'pointer-shots-phone', { rooms: VILLAGE, query: '' });
			await wait(page, LOST_SECONDS + 1);
			await stand(page, 6, 6);
			await page.waitForTimeout(2_500);
			await shoot(page, 'phone');
		});
	});
});
