import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

interface SwarmInfo {
	id: string;
	state: string;
	alive: number;
	size: number;
	x: number;
	z: number;
}

type SwarmHook = GameHook & {
	swarms: SwarmInfo[];
	enemies: { id: string; kind: string }[];
	ctx: {
		time: { speed: number };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void }; position: { x: number; z: number } } };
	};
};

/** Run `fn` against the hook in the page in one go, so the live loop can't step in between. */
const game = <T>(page: Page, fn: (g: SwarmHook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

async function arena(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom);
	// The swarm's own room. #86 authors a swarm and a hive tree at its centre, so clear the swarm and
	// use the open lane south of the hive (z 3.2), so each test meets only the swarm it spawns.
	await page.evaluate(() => window.__game!.do('enterRoom', 'swarm-hive'));
	await page.evaluate(() => window.__game!.do('clearEnemies'));
	await game(page, (g) => {
		g.ctx.entities.player.teleport({ x: -4, y: 0, z: 3.2 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
}

test('a swarm spawns as a group of small critters', async ({ page }) => {
	await arena(page, 'swarm-spawn');
	const id = await page.evaluate(() => window.__game!.do('spawnEnemy', 'swarm', 2, 3.2, 8));
	expect(id).toBe('swarm-hive:debug-1');
	const enemies = await page.evaluate(() => (window.__game as SwarmHook).enemies.filter((e) => e.kind === 'swarm'));
	expect(enemies).toHaveLength(8);
	expect(await page.evaluate(() => (window.__game as SwarmHook).swarms)).toMatchObject([{ id, alive: 8, size: 8 }]);
});

test('the swarm bunches and buzzes before it nips for a quarter heart', async ({ page }) => {
	await arena(page, 'swarm-nip');
	await page.evaluate(() => window.__game!.do('spawnEnemy', 'swarm', 1, 3.2, 6));
	await page.waitForFunction(() => window.__game!.hearts.hearts < 3);
	expect(await page.evaluate(() => window.__game!.hearts.hearts)).toBeCloseTo(2.75);
	const events = await page.evaluate(() => window.__game!.events);
	expect(events.indexOf('enemy:telegraph')).toBeGreaterThanOrEqual(0);
	expect(events.indexOf('enemy:telegraph')).toBeLessThan(events.indexOf('player:damaged'));
});

test('one dash through the bunch pops at least half the swarm and cancels the nip', async ({ page }) => {
	await arena(page, 'swarm-dash');
	// Stop the live loop and step by hand: on a loaded runner the loop could otherwise land the nip
	// between seeing the bunch and the dash (#133).
	await game(page, (g) => {
		g.ctx.time.speed = 0;
	});
	await page.evaluate(() => window.__game!.do('spawnEnemy', 'swarm', 1, 3.2, 8));
	const out = await game(page, (g) => {
		for (let i = 0; i < 600 && g.swarms[0]?.state !== 'bunch'; i++) g.step(1);
		const bunched = g.swarms[0]?.state === 'bunch';
		// Dash a reaction time into the tell, once the wider cloud has pulled in.
		g.step(24);
		// A lone critter can sting before the bunch (#132), so judge the dash by the hearts it costs, not by a full 3.
		const heartsBefore = g.hearts.hearts;
		const s = g.swarms[0]!;
		const p = g.ctx.entities.player.position;
		const dx = s.x - p.x;
		const dz = s.z - p.z;
		const d = Math.hypot(dx, dz);
		g.ctx.entities.player.facing.set(dx / d, 0, dz / d);
		g.press('dash', true);
		g.step(1);
		g.press('dash', false);
		g.step(20);
		// Unfreeze before the page closes: a frozen loop hung brambles.spec's next page load.
		g.ctx.time.speed = 1;
		return { bunched, before: s.alive, after: g.swarms[0]?.alive ?? 0, heartsBefore, hearts: g.hearts.hearts };
	});
	expect(out.bunched).toBe(true);
	expect(out.before).toBe(8);
	expect(out.after).toBeLessThanOrEqual(out.before / 2);
	expect(out.heartsBefore - out.hearts).toBe(0);
});
