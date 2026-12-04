import type { Page } from '@playwright/test';
import { ROOMS, RIVER_SETS } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

/** The island route, willow-gate to bridge-foot (river set B, #268). */
const ROUTE = ['willow-gate', ...RIVER_SETS.b, 'bridge-foot'];

type Ctx = { time: { speed: number }; entities: { player: { teleport(p: object): void } }; scene: { getObjectByName(n: string): { traverse(f: (o: { name: string }) => void): void } | undefined } };

function trackErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	return errors;
}

/** Stand just inside the door from `from` to `to` and walk out through it, stepping the sim by hand (#159). */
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
	const reached = await page.evaluate(
		([px, pz, vx, vz, id]) => {
			const g = window.__game!;
			const ctx = g.ctx as Ctx;
			ctx.time.speed = 0;
			ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.move(vx as number, vz as number);
			for (let i = 0; i < 300 && g.currentRoom !== id; i++) g.step(1);
			g.move(0, 0);
			ctx.time.speed = 1;
			return g.currentRoom === id;
		},
		[x, z, mx, mz, to] as const,
	);
	expect(reached, `${from} -> ${to}`).toBe(true);
}

test('the island route walks from willow-gate through set B to bridge-foot', async ({ page }) => {
	test.setTimeout(120_000);
	const errors = trackErrors(page);
	await bootGame(page, 'river-b-route', 'room=willow-gate');
	for (let i = 0; i < ROUTE.length - 1; i++) await walkThrough(page, ROUTE[i]!, ROUTE[i + 1]!);
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('bridge-foot');
	expect(errors).toEqual([]);
});

test('set B rooms build their chests, shrine, holt walls, exit markers and enemies', async ({ page }) => {
	test.setTimeout(90_000);
	const errors = trackErrors(page);
	await bootGame(page, 'river-b-build', 'renderer=none');
	for (const id of RIVER_SETS.b) {
		await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
		const room = ROOMS[id]!;
		const base = room.states.base;
		const built = await page.evaluate((r) => {
			const names: string[] = [];
			(window.__game!.ctx as Ctx).scene.getObjectByName(`room:${r}`)?.traverse((o) => names.push(o.name));
			return names;
		}, id);
		for (const p of base.props) {
			if (p.kind === 'chest' || p.kind === 'hidden-chest') expect(built, id).toContain(`chest:${p.id}`);
			if (p.kind === 'cracked-wall' || p.kind === 'pot') expect(built, id).toContain(`breakable:${p.id}`);
			if (p.kind === 'shrine') expect(built, id).toContain('shrine');
		}
		// Every door is lit as an exit from the first PR (#192).
		for (const d of room.doors) expect(built, `${id} ${d.id}`).toContain(`exit-marker:${d.id}`);
		const enemies = await page.evaluate(() => (window.__game as unknown as { enemies: unknown[] }).enemies.length);
		expect(enemies, id).toBe(base.spawns.length);
	}
	expect(errors).toEqual([]);
});

/** PR media: `PR_MEDIA=1 npx playwright test river-b -g media` writes a game-camera shot of each set B room. */
test('media: a game-camera shot of each set B room', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'river-b-media');
	// Where to stand: a spot that frames most of the room, plus a second one for what the first misses.
	const shots: [string, string, number, number][] = [
		['stepping-stones', 'west', -6, 1],
		['stepping-stones', 'east', 6.5, 0],
		['heron-island', 'west', -6.5, 1],
		['heron-island', 'island', 3, 1],
		['fishers-hut', 'south', 0, 4.5],
		['fishers-hut', 'sandbar', 4, -1.25],
		['weir', 'landing', 0.5, 3],
		['weir', 'pond', -6, -5],
		['otter-holt', 'east', 5.5, 0],
		['otter-holt', 'west', -5, -1],
	];
	for (const [room, label, x, z] of shots) {
		await page.evaluate((id) => window.__game!.do('enterRoom', id), room);
		await page.evaluate(() => window.__game!.do('clearEnemies'));
		await page.evaluate(([px, pz]) => (window.__game!.ctx as Ctx).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
		await page.waitForTimeout(900);
		await page.screenshot({ path: `docs/pr-media/268/${room}-${label}.png` });
	}
});
