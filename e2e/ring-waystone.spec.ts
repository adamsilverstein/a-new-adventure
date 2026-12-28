import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** #802: once an heir has reached the stag, the village stone takes the family to the mushroom ring. */
type Hook = GameHook & {
	do(action: string, ...args: unknown[]): unknown;
	press(action: string): void;
	currentRoom: string;
	kingdom: { waystones: Record<string, { lit: boolean }> };
	hud: { interact: string | null };
	ctx: { entities: { player: { controllable: boolean; position: { x: number; z: number }; teleport(p: object): void } } };
};
const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const toTheStone = (page: Page) => game(page, (g) => g.ctx.entities.player.teleport({ x: -3.3, y: 0, z: -0.9 }));

test('an heir who reaches the stag wakes the way to the ring for the next, and it leads home too', async ({ page }) => {
	test.slow();
	await bootGame(page, 'ring-stone', 'renderer=none');
	await toTheStone(page);
	expect(await game(page, (g) => g.kingdom.waystones)).toEqual({});
	expect(await game(page, (g) => g.hud.interact)).toBeNull();

	await game(page, (g) => g.do('enterRoom', 'guardian-glade'));
	expect(Object.keys(await game(page, (g) => g.kingdom.waystones)).sort()).toEqual(['mushroom-ring', 'village-square']);
	await game(page, (g) => g.do('nextGeneration'));

	// Kept over a reload.
	await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=ring-stone');
	await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as Hook).ctx.entities.player?.controllable);
	await toTheStone(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Travel to the mushroom ring');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('mushroom-ring');
	expect(await game(page, (g) => { const p = g.ctx.entities.player.position; return Math.hypot(p.x + 6.6, p.z - 6.2) < 1; })).toBe(true);

	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Travel to the village');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('village');
});
