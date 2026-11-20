import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

type Hook = GameHook & {
	kingdom: { seed: number; generation: number; history: { coinsBanked: number }[] };
	ctx: { entities: { player: { controllable: boolean } }; kingdom: { reset(seed: number): void } };
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const RENDERER = 'renderer=none';

/** Back in through the save: `?fresh` would wipe it. Leaving the page is what saves it. */
async function reload(page: Page, kingdom: string): Promise<void> {
	await page.goto(`/?seed=1&skipIntro=1&kingdom=${kingdom}&${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

// #391: New kingdom wipes the stored save; the reload after it writes the fresh kingdom, so its seed sticks.
test('a new kingdom comes back the same after a reload, seed and all', async ({ page }) => {
	await bootGame(page, 'reset-reload', RENDERER);
	await page.waitForFunction(() => (window.__game as Hook).ctx.entities.player.controllable);
	await game(page, (g) => g.ctx.kingdom.reset(777));
	expect(await page.evaluate(() => localStorage.getItem('ana:kingdom:reset-reload'))).toBeNull();

	await reload(page, 'reset-reload');
	expect(await game(page, (g) => ({ seed: g.kingdom.seed, generation: g.kingdom.generation, history: g.kingdom.history.length }))).toEqual({ seed: 777, generation: 1, history: 0 });
});
