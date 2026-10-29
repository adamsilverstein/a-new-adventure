import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

interface WorldDebug {
	room: string;
	doors: { id: string; to: string; tell: string | null; blocked: boolean }[];
	breakables: string[];
	gaps: { x: number; z: number; w: number; d: number }[];
	falls: number;
}

/** Run a snippet against the live game. `g` is window.__game with ctx loosely typed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const inGame = <T>(page: Page, fn: (g: any) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const world = (page: Page) => inGame(page, (g) => g.world as WorldDebug);

test('every room builds, and walking into a doorway moves to the linked room', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'world-doors');
	const rooms = ['village', 'pot-corridor', 'dash-gap', 'cracked-wall', 'back-alley', 'market-street', 'chapel', 'well-yard', 'cellar'];
	for (const id of rooms) {
		await page.evaluate((room) => window.__game!.do('enterRoom', room), id);
		expect(await page.evaluate(() => window.__game!.currentRoom)).toBe(id);
	}

	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	// Record where room:entered puts the heir; the walk keeps going after arrival on a slow runner.
	await inGame(page, (g) => {
		g.bus.on('room:entered', (e: { spawn: object }) => (g.__spawn = e.spawn));
	});
	// Stand just inside the east door (wall at x=18, door at z=2) and walk east.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 16, y: 0, z: 2 }));
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction(() => window.__game?.currentRoom === 'pot-corridor');
	await page.evaluate(() => window.__game!.move(0, 0));
	// Arrives 1.5 m inside the corridor's west door (x=-11).
	expect(await inGame(page, (g) => g.__spawn)).toEqual({ x: -9.5, y: 0, z: 0 });
	expect(await page.evaluate(() => window.__game!.events)).toEqual(expect.arrayContaining(['door:opened', 'room:exited', 'room:entered']));
	expect(errors).toEqual([]);
});

test('the cracked wall breaks, stays broken, and its hidden chest opens', async ({ page }) => {
	await bootGame(page, 'world-cracked');
	await page.evaluate(() => window.__game!.do('enterRoom', 'cracked-wall'));
	expect((await world(page)).breakables).toContain('cracked-wall:cracked');
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: 2.6, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	for (let i = 0; i < 3; i++) {
		await page.evaluate(() => window.__game!.press('attack'));
		await page.evaluate(() => window.__game!.step(2));
		await page.evaluate(() => window.__game!.press('attack', false));
		await page.evaluate(() => window.__game!.step(2));
	}
	await page.waitForFunction(() => window.__game!.events.includes('wall:broken'));
	expect((await world(page)).breakables).not.toContain('cracked-wall:cracked');

	// Through the gap to the chest.
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 5.5, y: 0, z: 0 }));
	await page.evaluate(() => window.__game!.press('interact'));
	await page.waitForFunction(() => window.__game!.events.includes('chest:opened'));

	// Leaving and coming back keeps the wall down and the chest open.
	await page.evaluate(() => window.__game!.do('enterRoom', 'back-alley'));
	await page.evaluate(() => window.__game!.do('enterRoom', 'cracked-wall'));
	expect((await world(page)).breakables).not.toContain('cracked-wall:cracked');
	const cleared = await inGame(page, (g) => g.kingdom.rooms['cracked-wall'].cleared as string[]);
	expect(cleared).toEqual(expect.arrayContaining(['cracked', 'hidden-chest']));
});

test('walking into the dash gap drops the heir back; dashing clears it', async ({ page }) => {
	await bootGame(page, 'world-gap');
	await page.evaluate(() => window.__game!.do('enterRoom', 'dash-gap', 'west'));
	expect((await world(page)).gaps).toHaveLength(1);

	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: -2, y: 0, z: 0 }));
	await page.evaluate(() => window.__game!.step(1));
	await inGame(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 }));
	await page.evaluate(() => window.__game!.step(1));
	expect((await world(page)).falls).toBe(1);
	expect((await page.evaluate(() => window.__game!.playerPosition!)).x).toBeCloseTo(-2, 1);

	// Dash east from the near edge.
	await inGame(page, (g) => {
		g.ctx.entities.player.teleport({ x: -1.3, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.evaluate(() => window.__game!.step(1));
	await page.evaluate(() => window.__game!.press('dash'));
	await page.evaluate(() => window.__game!.step(1));
	await page.evaluate(() => window.__game!.press('dash', false));
	await page.evaluate(() => window.__game!.step(20));
	expect((await world(page)).falls).toBe(1);
	expect((await page.evaluate(() => window.__game!.playerPosition!)).x).toBeGreaterThan(1);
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

	await page.evaluate(() => window.__game!.do('enterRoom', 'well-yard', 'east'));
	expect(await page.evaluate(() => window.__game!.roomState)).toBe('flooded');
	expect((await world(page)).breakables).toContain('well-yard:barrel-drift-1');
});
