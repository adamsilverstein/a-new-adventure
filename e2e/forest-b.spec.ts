import type { Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, noPixels, test } from './game';

// The media tests below shoot the picture.
test.beforeEach(async ({ page }) => {
	if (!process.env.PR_MEDIA) await noPixels(page);
});

const TRUNK = ['forest-edge', 'bramble-path', 'ember-hollow', 'mossy-bridge', 'woodcutter-camp'];
const BRANCH_A = ['fallen-oak', 'swarm-hive', 'mushroom-ring'];
const BRANCH_B = ['hunter-blind', 'sunken-path', 'old-shrine'];
const FINALE = ['thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'];
const SET_B = [...BRANCH_B, ...FINALE];

/** Fails the test on any uncaught page error. */
function trackErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	return errors;
}

/** Stand just inside the door from `from` to `to` and walk out through it. */
async function walkThrough(page: Page, from: string, to: string): Promise<void> {
	const room = ROOMS[from]!;
	const door = room.doors.find((d) => d.to === to)!;
	const hw = room.size.width / 2;
	const hd = room.size.depth / 2;
	const inset = 1.4;
	const [x, z, mx, mz] = {
		north: [door.offset, -hd + inset, 0, -1],
		south: [door.offset, hd - inset, 0, 1],
		east: [hw - inset, door.offset, 1, 0],
		west: [-hw + inset, door.offset, -1, 0],
	}[door.side];
	// Step the sim by hand with the live loop stopped: on a loaded machine the heir otherwise stalls in
	// real time while the room's enemies keep acting (#159). Five seconds of game time is plenty for 1.4 m.
	const reached = await page.evaluate(
		([px, pz, vx, vz, id]) => {
			const g = window.__game!;
			const ctx = g.ctx as { time: { speed: number }; entities: { player: { teleport(p: object): void } } };
			ctx.time.speed = 0;
			ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.move(vx as number, vz as number);
			for (let i = 0; i < 300 && g.currentRoom !== id; i++) g.step(1);
			g.move(0, 0);
			// Unfreeze before the page closes: a frozen loop hung brambles.spec's next page load.
			ctx.time.speed = 1;
			return g.currentRoom === id;
		},
		[x, z, mx, mz, to] as const,
	);
	expect(reached, `${from} -> ${to}`).toBe(true);
}

for (const [name, branch] of [
	['A', BRANCH_A],
	['B', BRANCH_B],
] as const) {
	test(`branch ${name} leads from forest-edge through thorn-maze to seal-stone`, async ({ page }) => {
		test.setTimeout(180_000);
		const errors = trackErrors(page);
		await bootGame(page, `forest-branch-${name}`, 'room=forest-edge');
		const path = [...TRUNK, ...branch, ...FINALE];
		for (let i = 0; i < path.length - 1; i++) await walkThrough(page, path[i]!, path[i + 1]!);
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('seal-stone');
		expect(errors).toEqual([]);
	});
}

test('set B rooms build their trees, set pieces and enemies', async ({ page }) => {
	test.setTimeout(90_000);
	const errors = trackErrors(page);
	await bootGame(page, 'forest-b-build');
	for (const id of SET_B) {
		await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
		const base = ROOMS[id]!.states.base;
		const built = await page.evaluate(
			(room) => {
				const scene = (window.__game!.ctx as { scene: { getObjectByName(n: string): { traverse(f: (o: { name: string }) => void): void } | undefined } }).scene;
				const names: string[] = [];
				scene.getObjectByName(`room:${room}`)?.traverse((o) => names.push(o.name));
				return names;
			},
			id,
		);
		for (const b of base.blocks.filter((x) => x.kind === 'tree')) expect(built, `${id} ${b.id}`).toContain(`block:${b.id}`);
		for (const p of base.props.filter((x) => x.kind === 'stash-chest' || x.kind === 'seal-stone')) expect(built, id).toContain(`${p.kind}:${p.id}`);
		const enemies = await page.evaluate(() => (window.__game as unknown as { enemies: unknown[] }).enemies.length);
		expect(enemies, id).toBe(base.spawns.filter((s) => s.kind !== 'guardian').length);
	}
	expect(errors).toEqual([]);
});

/** PR media: `PR_MEDIA=1 npx playwright test forest-b -g media` writes a game-camera shot of each room. */
test('media: a game-camera shot of each set B room', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'forest-b-media');
	// Where to stand: the entry for each room, plus a second spot for rooms taller than one screen.
	const shots: [string, string, number, number][] = [
		['hunter-blind', 'entry', 0, 6.5],
		['hunter-blind', 'north', 0, -5],
		['sunken-path', 'entry', 0, 7.5],
		['sunken-path', 'north', 0, -6],
		['old-shrine', 'entry', 0, 5],
		['old-shrine', 'stash', 0, -0.5],
		['thorn-maze', 'entry', -7.5, 6],
		['thorn-maze', 'middle', 0, 2],
		['thorn-maze', 'north', 0, -8],
		['stag-approach', 'entry', 0, 10.5],
		['stag-approach', 'north', 0, -6],
		['guardian-glade', 'entry', 0, 11.5],
		['guardian-glade', 'arena', 0, 3],
		['seal-stone', 'entry', 0, 6],
	];
	for (const [room, label, x, z] of shots) {
		await page.evaluate((id) => window.__game!.do('enterRoom', id), room);
		await page.evaluate(() => window.__game!.do('clearEnemies'));
		await page.evaluate(([px, pz]) => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
		await page.waitForTimeout(900);
		await page.screenshot({ path: `docs/pr-media/54/${room}-${label}.png` });
	}
});

/** PR media: `PR_MEDIA=1 npx playwright test forest-b -g states` writes a shot of every changed set B state. */
test('media: every changed set B state', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'forest-b-states');
	// Where to stand to see each room's change.
	const spots: Record<string, [number, number]> = {
		'hunter-blind': [0, 3],
		'sunken-path': [3, 3],
		'old-shrine': [0, 0],
		'thorn-maze': [0, 3],
		'stag-approach': [0, 1],
		'guardian-glade': [0, 2],
		'seal-stone': [0, 4],
	};
	for (const id of SET_B) {
		for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
			await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
			await page.evaluate(
				([room, sid]) => {
					(window.__game!.ctx as { kingdom: { room(r: string): { stateId: string } } }).kingdom.room(room!).stateId = sid!;
					window.__game!.do('reloadRoom');
					window.__game!.do('clearEnemies');
				},
				[id, stateId],
			);
			const [x, z] = spots[id]!;
			await page.evaluate(([px, pz]) => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
			await page.waitForTimeout(900);
			expect(await page.evaluate(() => window.__game!.roomState)).toBe(stateId);
			await page.screenshot({ path: `docs/pr-media/62/${id}-${stateId}.png` });
		}
	}
});
