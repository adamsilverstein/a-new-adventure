import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, noPixels, smallWindow, test, type GameHook } from './game';

test.beforeEach(({ page }) => noPixels(page));

type Look = { seed: number; age: string; params: Record<string, number> };
type HeirHook = GameHook & {
	heirVisual: { clip: string; played: string[]; name: string; height: number; triangles: number; look: Look | null } | null;
	history: { generation: number; look?: Look }[];
};

const heir = (page: Page) => page.evaluate(() => (window.__game as unknown as HeirHook).heirVisual!);

/** Hand over to the next heir the quick way and start their run. */
async function nextHeir(page: Page): Promise<void> {
	const generation = await page.evaluate(() => window.__game!.generation);
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.waitForFunction((g) => window.__game!.generation === g + 1, generation);
	await page.evaluate(() => window.__game!.do('continueRun'));
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
}

test('the art heir replaces the capsule and its clips follow the motor', async ({ page }) => {
	await bootGame(page, 'heir-clips');
	const first = await heir(page);
	expect(first.name).toBe('heir-young');
	expect(first.triangles).toBeGreaterThan(4000);
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.clip === 'idle');

	// Far from every room, so nothing blocks the walk.
	await page.evaluate(() => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x: 200, y: 0, z: 200 }));
	await page.evaluate(() => window.__game!.move(1, 0));
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.clip === 'walk');
	await page.evaluate(() => window.__game!.press('dash'));
	// Dashes and swings can be over between two polls on a loaded machine, so check what started.
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.played.at(-1) === 'dash');
	await page.evaluate(() => window.__game!.press('dash', false));
	await page.evaluate(() => window.__game!.move(0, 0));
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.clip === 'idle');
	await page.evaluate(() => window.__game!.press('attack'));
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.played.at(-1) === 'attack');
	await page.evaluate(() => window.__game!.press('attack', false));
	await page.evaluate(() => window.__game!.do('heirKneel'));
	await page.waitForFunction(() => (window.__game as unknown as HeirHook).heirVisual?.clip === 'kneel');
});

test('generations 1-3 get different looks, young to old, saved and stable after reload', async ({ page }) => {
	await smallWindow(page);
	await bootGame(page, 'heir-generations');
	const seen = [await heir(page)];
	await nextHeir(page);
	seen.push(await heir(page));
	await nextHeir(page);
	seen.push(await heir(page));

	expect(seen.map((h) => h.name)).toEqual(['heir-young', 'heir-adult', 'heir-old']);
	expect(seen.map((h) => h.look!.age)).toEqual(['young', 'adult', 'old']);
	expect(new Set(seen.map((h) => JSON.stringify(h.look!.params))).size).toBe(3);
	// The family tree's record of each fallen heir carries their look.
	const history = await page.evaluate(() => (window.__game as unknown as HeirHook).history);
	expect(history.map((h) => h.look)).toEqual([seen[0]!.look, seen[1]!.look]);

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=heir-generations');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await heir(page);
	expect(after.look).toEqual(seen[2]!.look);
	expect(after.name).toBe('heir-old');
	expect(after.height).toBeCloseTo(seen[2]!.height, 5);
});
