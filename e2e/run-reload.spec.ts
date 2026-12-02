import { expect, test, type Page } from '@playwright/test';
import { bootGame, gotoGame, type GameHook } from './game';

type Hook = GameHook & {
	runSoFar: { banked: number; playedS: number };
	kingdom: { seed: number; generation: number; history: { coinsBanked: number }[] };
	ctx: { bus: { log: { type: string; payload: { durationMs: number } }[] }; entities: { player: { controllable: boolean } }; kingdom: { reset(seed: number): void } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const RENDERER = 'renderer=none';

/** Back in through the save: `?fresh` would wipe it. Leaving the page is what saves the run. */
async function reload(page: Page, kingdom: string): Promise<void> {
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

async function bank(page: Page, coins: number): Promise<void> {
	await page.waitForFunction(() => (window.__game as Hook).ctx.entities.player.controllable);
	await page.evaluate((v) => window.__game!.do('dropLoot', v), coins);
	await page.waitForFunction((v) => window.__game?.pouch === v, coins);
	await page.evaluate(() => window.__game!.do('bank'));
}

// #392: the run's banked count and start time lived in memory, so a reload mid-run started both again.
test('an heir who banks, reloads and falls is credited with all they banked and all the time they played', async ({ page }) => {
	await bootGame(page, 'run-reload', RENDERER);
	await bank(page, 12);
	// Ten seconds of game time, stepped by hand so a slow machine can't shorten it.
	await page.evaluate(() => window.__game!.step(600));
	const before = await game(page, (g) => g.runSoFar);
	expect(before.banked).toBe(12);
	expect(before.playedS).toBeGreaterThanOrEqual(10);

	await reload(page, 'run-reload');
	const kept = await game(page, (g) => g.runSoFar);
	expect(kept.banked).toBe(12);
	expect(kept.playedS).toBeGreaterThanOrEqual(before.playedS);

	await bank(page, 5);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2, undefined, { timeout: 10_000 });
	const fallen = await game(page, (g) => ({ banked: g.kingdom.history[0]!.coinsBanked, ms: g.ctx.bus.log.find((e) => e.type === 'run:ended')!.payload.durationMs }));
	expect(fallen.banked).toBe(17);
	expect(fallen.ms).toBeGreaterThanOrEqual(10_000);
});

// #391: New kingdom writes the fresh kingdom over the stored save at once (#406), so its seed sticks through a reload.
test('a new kingdom comes back the same after a reload, seed and all', async ({ page }) => {
	await bootGame(page, 'reset-reload', RENDERER);
	await page.waitForFunction(() => (window.__game as Hook).ctx.entities.player.controllable);
	await game(page, (g) => g.ctx.kingdom.reset(777));
	expect(JSON.parse((await page.evaluate(() => localStorage.getItem('ana:kingdom:reset-reload'))) ?? 'null')).toMatchObject({ seed: 777, generation: 1 });

	await reload(page, 'reset-reload');
	expect(await game(page, (g) => ({ seed: g.kingdom.seed, generation: g.kingdom.generation, history: g.kingdom.history.length }))).toEqual({ seed: 777, generation: 1, history: 0 });
});
