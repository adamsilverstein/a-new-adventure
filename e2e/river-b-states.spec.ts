import { expect, test, type Page } from '@playwright/test';
import { ROOMS, RIVER_SETS } from '../src/systems/world/rooms';
import { grid } from '../src/systems/world/rooms/river/set-b-walk';
import { bootGame } from './game';

/** River set B's changed states (#276): each builds, with its prize, its chests, lit exits and its enemies. */

type Ctx = {
	kingdom: { room(id: string): object };
	time: { speed: number };
	entities: { player: { teleport(p: object): void } };
	scene: { getObjectByName(n: string): { traverse(f: (o: { name: string }) => void): void } | undefined };
};

const STATES = RIVER_SETS.b.flatMap((room) => Object.keys(ROOMS[room]!.states).filter((s) => s !== 'base').map((state) => [room, state] as const));

/** Put `room` in `state` and enter it. */
async function enterIn(page: Page, room: string, state: string): Promise<void> {
	await page.evaluate(
		([id, s]) => {
			const g = window.__game!;
			Object.assign((g.ctx as Ctx).kingdom.room(id!), { stateId: s, changedInGeneration: 1 });
			g.do('enterRoom', id);
		},
		[room, state] as const,
	);
}

test('set B changed states build their prize, chests, exit markers and enemies', async ({ page }) => {
	test.skip(!STATES.length, 'no set B states yet');
	test.setTimeout(120_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'river-b-states', 'renderer=none');
	for (const [id, stateId] of STATES) {
		await enterIn(page, id, stateId);
		expect(await page.evaluate(() => window.__game!.roomState), `${id}/${stateId}`).toBe(stateId);
		const state = ROOMS[id]!.states[stateId]!;
		const built = await page.evaluate((r) => {
			const names: string[] = [];
			(window.__game!.ctx as Ctx).scene.getObjectByName(`room:${r}`)?.traverse((o) => names.push(o.name));
			return names;
		}, id);
		for (const p of state.props) {
			if (p.kind === 'chest' || p.kind === 'hidden-chest') expect(built, `${id}/${stateId}`).toContain(`chest:${p.id}`);
			if (p.kind === 'shrine') expect(built, `${id}/${stateId}`).toContain('shrine');
		}
		for (const d of ROOMS[id]!.doors) expect(built, `${id}/${stateId} ${d.id}`).toContain(`exit-marker:${d.id}`);
		const enemies = await page.evaluate(() => (window.__game as unknown as { enemies: unknown[] }).enemies.length);
		expect(enemies, `${id}/${stateId}`).toBe(state.spawns.length);
	}
	expect(errors).toEqual([]);
});

/** PR media: `PR_MEDIA=1 npx playwright test river-b-states -g media` writes a game-camera shot of each set B state. */
test('media: a game-camera shot of each set B state', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(300_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'river-b-states-media');
	for (const [id, stateId] of STATES) {
		await enterIn(page, id, stateId);
		await page.evaluate(() => window.__game!.do('clearEnemies'));
		// Stand on open floor by the prize, so the shot frames it and the change around it.
		const prize = ROOMS[id]!.states[stateId]!.props.find((p) => p.prize)!;
		const g = grid(ROOMS[id]!, stateId);
		const spots = [0, 1, -1, 2, -2].flatMap((dx) => [1.5, 2, -1.5, -2].map((dz) => [prize.x + dx, prize.z + dz] as const));
		const [x, z] = spots.find(([sx, sz]) => g.isOpen(sx, sz)) ?? [ROOMS[id]!.spawn.x, ROOMS[id]!.spawn.z];
		await page.evaluate(([px, pz]) => (window.__game!.ctx as Ctx).entities.player.teleport({ x: px, y: 0, z: pz }), [x, z]);
		await page.waitForTimeout(900);
		await page.screenshot({ path: `docs/pr-media/276/${id}-${stateId}.png` });
	}
});
