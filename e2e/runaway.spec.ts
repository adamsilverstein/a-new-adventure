import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** The runaway (#588) in the real game: a chest crosses the room on something's back, and one blow gets it. */
interface Hook {
	enemies: unknown[];
	loot: { looseValue: number };
	surprise: { runaway: { run: { x: number; z: number; facing: number; loaded: boolean } | null; hoard: { x: number; z: number } | null }; done: boolean; hoards?: { coins: number }[] };
	ctx: {
		time: { speed: number };
		run: { hearts: number; pouch: number };
		kingdom: { update(fn: (s: { generation: number; systems: Record<string, unknown> }) => void): void };
		entities: { player: { position: { x: number; z: number }; stride?: number; teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
	};
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down: boolean): void;
	step(n?: number): void;
}

const look = (page: Page) =>
	page.evaluate(() => {
		const { surprise, ctx, enemies, loot } = window.__game as unknown as Hook;
		return { run: surprise.runaway.run, glint: surprise.runaway.hoard, left: surprise.hoards?.[0]?.coins ?? null, hearts: ctx.run.hearts, pouch: ctx.run.pouch, coins: ctx.run.pouch + loot.looseValue, foes: enemies.length };
	});

/** A cleared room with one about to break out, and time at a stand once it has. */
async function breakOut(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.kingdom.update((s) => {
			s.generation = 2;
			s.systems.surprises = { generation: 2, rooms: 0, done: true, last: null };
		});
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		// From here a way across stays in the picture; from the middle of the room, or a metre further south, none does.
		g.ctx.entities.player.teleport({ x: 3, y: 0, z: 2 });
	});
	// In real time: the camera has to come to the heir before a hedge counts as on screen.
	await page.waitForTimeout(700);
	await page.evaluate(() => (window.__game as unknown as Hook).do('armSurprise', 'runaway'));
	await page.waitForFunction(() => {
		const g = window.__game as unknown as Hook;
		if (!g.surprise.runaway.run) return false;
		g.ctx.time.speed = 0;
		return true;
	});
}

test('one swing at a runaway wins its chest, and the room is never a fight', async ({ page }) => {
	await bootGame(page, 'runaway', 'renderer=none');
	await breakOut(page);
	const before = await look(page);
	expect(before.foes).toBe(0);
	await expect(page.getByText('running off with a chest').first()).toBeAttached();
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.step(20);
		const { x, z, facing } = g.surprise.runaway.run!;
		const [dx, dz] = [Math.sin(facing), Math.cos(facing)];
		g.ctx.entities.player.teleport({ x: x + dx * 1.2, y: 0, z: z + dz * 1.2 });
		g.ctx.entities.player.facing.set(-dx, 0, -dz);
		g.press('attack', true);
		g.step(4);
		g.press('attack', false);
		g.step(240);
	});
	const after = await look(page);
	expect(after).toMatchObject({ run: null, left: null, hearts: before.hearts });
	// What the chest held, and nothing on top for a thing smashed.
	expect(after.coins).toBe(before.coins + 24);
});

test('an heir at full stride drops back to the ordinary run as it breaks out', async ({ page }) => {
	await bootGame(page, 'runaway-stride', 'renderer=none');
	const [before, after] = await page.evaluate(() => {
		const g = window.__game as unknown as Hook & { move(x: number, z: number): void };
		g.ctx.time.speed = 0;
		// The founder walked in here.
		g.do('enterRoom', 'mushroom-ring');
		g.ctx.kingdom.update((s) => {
			s.generation = 2;
			s.systems.surprises = { generation: 2, rooms: 0, done: true, last: null };
		});
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		const heir = g.ctx.entities.player;
		// Round and round, from side to side: it comes out for nobody on their way to a door (#746), and those are north and south.
		const corners = [[-6, -2.5], [6, -2.5], [6, 2.5], [-6, 2.5]] as const;
		let next = 0;
		const run = () => {
			const { x, z } = heir.position;
			if (Math.hypot(corners[next]![0] - x, corners[next]![1] - z) < 0.8) next = (next + 1) % corners.length;
			const [dx, dz] = [corners[next]![0] - x, corners[next]![1] - z];
			g.move(dx / Math.hypot(dx, dz), dz / Math.hypot(dx, dz));
			g.step(1);
		};
		for (let i = 0; i < 150; i++) run();
		g.do('armSurprise', 'runaway');
		for (let i = 0; i < 3600 && !g.surprise.runaway.run; i++) run();
		const first = heir.stride;
		for (let i = 0; i < 8; i++) run();
		return [first, g.surprise.runaway.run && heir.stride];
	});
	expect(before).toBeGreaterThan(0.5);
	expect(after).toBe(0);
});

test('what gets away lies in the leaves for the next heir, through a reload', async ({ page }) => {
	await bootGame(page, 'runaway-gone', 'renderer=none');
	await breakOut(page);
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		// Out of its way: it runs for the hedge whoever is there.
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 8 });
		g.step(600);
	});
	expect(await look(page)).toMatchObject({ run: null, left: 12, pouch: 0 });

	await page.goto(page.url().replace('&fresh=1', ''));
	await page.waitForFunction(() => (window.__game as unknown as Hook | undefined)?.surprise?.hoards?.length);
	const glint = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.kingdom.update((s) => void s.generation++);
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		return g.surprise.runaway.hoard;
	});
	expect(glint).not.toBeNull();
	await page.evaluate((at) => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: at!.x, y: 0, z: at!.z }), glint);
	await expect.poll(async () => (await look(page)).pouch).toBe(12);
	expect(await look(page)).toMatchObject({ glint: null, left: null });
});
