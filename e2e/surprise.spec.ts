import type { Page } from '@playwright/test';
import { ROOMS, arrival } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

/** The ambush (#588) in the real game: the doors hold the heir in, two waves come, and beating them opens the way. */
interface Hook {
	currentRoom: string;
	enemies: { id: string }[];
	world: { doors: { id: string; blocked: boolean }[] };
	hud: { teach: { held: boolean } };
	surprise: { ambush: { wave: number } | null; done: boolean };
	ctx: { kingdom: { update(fn: (s: { systems: Record<string, unknown> }) => void): void }; entities: { player: { teleport(p: object): void } } };
	do(action: string, ...args: unknown[]): unknown;
	step(n?: number): void;
}

const look = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		return { foes: g.enemies.length, shut: g.world.doors.every((d) => d.blocked), wave: g.surprise.ambush?.wave ?? null };
	});

test('an ambush shuts the doors on a cleared room, and opens them when both waves are beaten', async ({ page }) => {
	await bootGame(page, 'surprise', 'renderer=none');
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('setSettings', { damageTaken: 0 });
		g.ctx.kingdom.update((s) => (s.systems.surprises = { generation: 1, rooms: 99, done: false, last: null }));
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		// At the shrine: nothing springs on an heir who is making up their mind.
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
		g.step(240);
	});
	expect((await look(page)).shut).toBe(false);
	// The hints leave the hedge to the eyes in it, and come back once the first enemies are down.
	const held = () => page.evaluate(() => (window.__game as unknown as Hook).hud.teach.held);
	expect(await held()).toBe(false);
	await page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: 3.5, y: 0, z: 2.5 }));
	await expect.poll(held).toBe(true);
	await expect.poll(async () => (await look(page)).shut).toBe(true);
	for (const wave of [0, 1]) {
		await expect.poll(async () => (await look(page)).foes).toBeGreaterThan(0);
		expect(await look(page)).toMatchObject({ shut: true, wave });
		await expect.poll(held).toBe(false);
		await page.evaluate(() => (window.__game as unknown as Hook).do('clearEnemies'));
	}
	await expect.poll(async () => (await look(page)).shut).toBe(false);
	expect((await look(page)).wave).toBe(null);
	expect(await page.evaluate(() => (window.__game as unknown as Hook).surprise.done)).toBe(true);

	// Every way out is a way out again.
	const room = ROOMS['mushroom-ring']!;
	for (const door of room.doors) {
		const [x, y] = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }[door.side] as [number, number];
		await page.evaluate(
			([at, mx, my]) => {
				const g = window.__game as unknown as Hook & { move(x: number, y: number): void };
				if (g.currentRoom !== 'mushroom-ring') g.do('enterRoom', 'mushroom-ring');
				g.do('clearEnemies');
				g.ctx.entities.player.teleport({ x: at.x, y: 0, z: at.z });
				g.move(mx, my);
			},
			[arrival(room, door), x, y] as const,
		);
		await expect.poll(() => page.evaluate(() => window.__game!.currentRoom), door.id).toBe(door.to);
		await page.evaluate(() => window.__game!.move(0, 0));
	}
});
