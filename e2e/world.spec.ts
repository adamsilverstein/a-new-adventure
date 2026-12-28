import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

interface WorldDebug {
	room: string;
	doors: { id: string; to: string; tell: string | null; blocked: boolean }[];
	breakables: string[];
	gaps: { x: number; z: number; w: number; d: number }[];
	tellBoard: string[];
	falls: number;
}

/** Run a snippet against the live game. `g` is window.__game with ctx loosely typed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const world = (page: Page) => inGame(page, (g) => g.world as WorldDebug);

test('every village room builds', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'world-rooms');
	const rooms = ['village', 'pot-corridor', 'dash-gap', 'cracked-wall', 'back-alley', 'market-street', 'chapel', 'well-yard', 'cellar'];
	for (const id of rooms) {
		await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(id);
	}
	expect(errors).toEqual([]);
});

test('walking into a doorway moves to the linked room', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'world-doors');
	// Record where room:entered puts the heir; the walk keeps going after arrival on a slow runner.
	await inGame(page, (g) => {
		g.bus.on('room:entered', (e: { spawn: object }) => (g.__spawn = e.spawn));
	});
	// Stand just inside the east door (wall at x=15, door at z=1) and walk east.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 13.5, y: 0, z: 1 }));
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction(() => window.__game?.currentRoom === 'pot-corridor');
	await page.evaluate(() => window.__game!.move(0, 0));
	// Arrives 1.5 m inside the corridor's west door (x=-11).
	expect(await inGame(page, (g) => g.__spawn)).toEqual({ x: -9.5, y: 0, z: 0 });
	expect(await page.evaluate(() => window.__game!.events)).toEqual(expect.arrayContaining(['door:opened', 'room:exited', 'room:entered']));
	expect(errors).toEqual([]);
});

test('the cracked wall breaks in three hits and the save remembers it', async ({ page }) => {
	await bootGame(page, 'world-cracked', 'room=cracked-wall');
	expect((await world(page)).breakables).toContain('cracked-wall:cracked');
	// The cracked section faces the camera across the middle of the room (z=-2); stand south of it facing north.
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
		g.ctx.entities.player.facing.set(0, 0, -1);
		// One swing per press, each after the last one recovers.
		for (let i = 0; i < 3; i++) {
			g.press('attack');
			g.step(2);
			g.press('attack', false);
			g.step(30);
		}
	});
	await page.waitForFunction(() => window.__game!.events.includes('wall:broken'));
	expect((await world(page)).breakables).not.toContain('cracked-wall:cracked');
	expect(await inGame(page, (g) => g.kingdom.rooms['cracked-wall'].cleared as string[])).toContain('cracked');
});

test('a broken cracked wall stays down, and the hidden chest behind it opens and stays open', async ({ page }) => {
	await bootGame(page, 'world-hidden-chest', 'room=cracked-wall');
	// Start from a save where an earlier heir broke the wall.
	await inGame(page, (g) => {
		g.ctx.kingdom.room('cracked-wall').cleared.push('cracked');
		g.do('reloadRoom');
	});
	expect((await world(page)).breakables).not.toContain('cracked-wall:cracked');

	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: -4.3 }));
	await page.evaluate(() => window.__game!.press('interact'));
	await page.waitForFunction(() => window.__game!.events.includes('chest:opened'));

	await page.evaluate(() => window.__game!.do('reloadRoom'));
	expect((await world(page)).breakables).not.toContain('cracked-wall:cracked');
	const cleared = await inGame(page, (g) => g.kingdom.rooms['cracked-wall'].cleared as string[]);
	expect(cleared).toEqual(expect.arrayContaining(['cracked', 'hidden-chest']));
});

test('walking into the dash gap drops the heir back once; dashing clears it', async ({ page }) => {
	await bootGame(page, 'world-gap');
	await page.evaluate(() => window.__game!.do('enterRoom', 'dash-gap', 'west'));
	expect((await world(page)).gaps).toHaveLength(1);

	// Hold east into the gap for a second: one fall, then the lip holds the heir instead of falling again.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 }));
	await page.evaluate(() => window.__game!.step(1));
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.evaluate(() => window.__game!.step(60));
	await page.evaluate(() => window.__game!.move(0, 0));
	expect((await world(page)).falls).toBe(1);
	expect((await page.evaluate(() => window.__game!.playerPosition!)).x).toBeLessThan(-0.75);
	const shakes = await page.evaluate(() => window.__game!.events.filter((e) => e === 'fx:shake').length);
	expect(shakes).toBeLessThanOrEqual(1);

	// Dash east from a comfortable run-up, 1.25 m short of the lip.
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: -2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.evaluate(() => window.__game!.step(1));
	await page.evaluate(() => window.__game!.press('dash'));
	await page.evaluate(() => window.__game!.step(1));
	await page.evaluate(() => window.__game!.press('dash', false));
	await page.evaluate(() => window.__game!.step(20));
	expect((await world(page)).falls).toBe(1);
	expect((await page.evaluate(() => window.__game!.playerPosition!)).x).toBeGreaterThan(0.45);
});

test('doors into a changed room show its tell, and the room builds that state', async ({ page }) => {
	await bootGame(page, 'world-tells');
	await inGame(page, (g) => {
		const rec = g.ctx.kingdom.room('well-yard');
		rec.stateId = 'flooded';
		rec.changedInGeneration = 1;
		g.do('reloadRoom');
	});
	const doors = (await world(page)).doors;
	expect(doors.find((d) => d.id === 'west')).toMatchObject({ to: 'well-yard', tell: 'flooded' });
	expect(doors.find((d) => d.id === 'east')?.tell).toBeNull();
	// The signpost by the family house points at it, so the change reads from the first screen.
	expect((await world(page)).tellBoard).toEqual(['west']);

	await page.evaluate(() => window.__game!.do('enterRoom', 'well-yard', 'east'));
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('flooded');
	expect((await world(page)).breakables).toContain('well-yard:barrel-drift-1');
});
