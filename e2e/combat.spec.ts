import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

interface EnemyInfo {
	id: string;
	kind: string;
	state: string;
	health: number;
	x: number;
	z: number;
}

type CombatHook = GameHook & {
	enemies: EnemyInfo[];
	projectiles: { id: string }[];
	invulnerable: boolean;
	ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } };
};


/** Put the heir at (x, z) facing +x. */
async function place(page: Page, x: number, z: number): Promise<void> {
	await page.evaluate(
		([px, pz]) => {
			const g = window.__game as CombatHook;
			g.ctx.entities.player.teleport({ x: px, y: 0, z: pz });
			g.ctx.entities.player.facing.set(1, 0, 0);
		},
		[x, z] as const,
	);
}

test('enemies spawn from room data and stay dead for the run once killed', async ({ page }) => {
	await bootGame(page, 'combat-spawn');
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	const enemies = await page.evaluate(() => (window.__game as CombatHook).enemies);
	expect(enemies).toHaveLength(1);
	expect(enemies[0]).toMatchObject({ id: 'pot-corridor:weak-1', kind: 'weak-rusher' });
	expect(await page.evaluate(() => window.__game!.events)).toContain('enemy:spawned');

	// Stand just left of it and swing: the weak rusher has one hit point.
	const { x, z } = enemies[0]!;
	await place(page, x - 1.2, z);
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => window.__game!.events.includes('enemy:died'));
	expect((await page.evaluate(() => (window.__game as CombatHook).enemies)).length).toBe(0);

	await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	expect(await page.evaluate(() => (window.__game as CombatHook).enemies)).toEqual([]);
});

test('a rusher telegraphs before its lunge costs a heart', async ({ page }) => {
	await bootGame(page, 'combat-rusher');
	await place(page, 6, 4);
	await page.evaluate(() => window.__game!.do('spawnEnemy', 'rusher', 8, 4));
	// Read i-frames on the first poll that sees the hit; a slow CI page can take longer than they last to evaluate again.
	const hurt = await page.waitForFunction(
		() => {
			const g = window.__game as CombatHook;
			return g.hearts.hearts < 3 ? { invulnerable: g.invulnerable } : null;
		},
		undefined,
		{ timeout: 5_000 },
	);
	expect(await hurt.jsonValue()).toEqual({ invulnerable: true });
	const events = await page.evaluate(() => window.__game!.events);
	expect(events.indexOf('enemy:telegraph')).toBeGreaterThanOrEqual(0);
	expect(events.indexOf('enemy:telegraph')).toBeLessThan(events.indexOf('player:damaged'));
	expect(events.indexOf('enemy:attack')).toBeLessThan(events.indexOf('player:damaged'));
});

test('a caster fires a projectile that hurts a heir who stands still', async ({ page }) => {
	await bootGame(page, 'combat-caster');
	await place(page, 0, 4);
	await page.evaluate(() => window.__game!.do('spawnEnemy', 'caster', 6, 4));
	await page.waitForFunction(() => window.__game!.events.includes('enemy:projectile'), undefined, { timeout: 5_000 });
	await page.waitForFunction(() => window.__game!.hearts.hearts < 3, undefined, { timeout: 5_000 });
	const events = await page.evaluate(() => window.__game!.events);
	expect(events.indexOf('enemy:projectile')).toBeLessThan(events.indexOf('player:damaged'));
});

test('three hits end the run and hand over to the next heir', async ({ page }) => {
	await bootGame(page, 'combat-death', 'renderer=none');
	await place(page, 6, 4);
	for (const z of [2.5, 4, 5.5]) await page.evaluate((pz) => window.__game!.do('spawnEnemy', 'rusher', 8, pz), z);
	await page.waitForFunction(() => window.__game!.events.includes('player:died'), undefined, { timeout: 10_000 });
	await page.waitForFunction(() => window.__game!.generation === 2, undefined, { timeout: 10_000 });
	// Hearts refill when run 2 starts. With generation's Continue prompt (#40) that waits for
	// run:continue, so continue whenever it is waiting; without it, run 2 starts by itself.
	await page.waitForFunction(() => {
		const g = window.__game as unknown as { awaitingContinue?: number | null; events: string[]; do(action: string): unknown };
		if (g.awaitingContinue) g.do('continueRun');
		return g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
	});
	expect(await page.evaluate(() => window.__game!.hearts)).toEqual({ hearts: 3, max: 3 });
});
