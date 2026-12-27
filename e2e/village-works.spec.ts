import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** The family's coins mend the house, and stay given (#700). */
type Hook = GameHook & {
	kingdom: KingdomSave;
	do(name: string, ...args: unknown[]): unknown;
	hud: { interact: string | null };
	ctx: { kingdom: { update(fn: (k: KingdomSave) => void): void }; entities: { player: { teleport(p: object): void } } };
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const saved = (page: Page) => game(page, (g) => [g.kingdom.bank, g.kingdom.given]);
const toTheLadder = (page: Page) => game(page, (g) => g.ctx.entities.player.teleport({ x: -9.6, y: 0, z: -3.2 }));

test('one press gives the banked coins to the house, and they stay given', async ({ page }) => {
	await bootGame(page, 'village-works', 'renderer=none');
	await toTheLadder(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Banked coins mend the house');
	await game(page, (g) => g.ctx.kingdom.update((k) => (k.bank = 60)));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Mend the house');
	await page.keyboard.press('KeyE');
	await expect.poll(() => saved(page)).toEqual([0, 60]);

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=village-works&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await expect.poll(() => saved(page)).toEqual([0, 60]);
	await game(page, (g) => g.ctx.kingdom.update((k) => (k.bank = 500)));
	await toTheLadder(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Mend the house');
	await page.keyboard.press('KeyE');
	// Only what the house still needs.
	await expect.poll(() => saved(page)).toEqual([410, 150]);
	// Pressing again takes nothing by the house, and a death neither takes back nor counts it twice.
	await page.keyboard.press('KeyE');
	await game(page, (g) => g.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2);
	expect(await saved(page)).toEqual([410, 150]);
});

test('beside the chest every heir opens first, Interact opens the chest', async ({ page }) => {
	await bootGame(page, 'works-chest');
	// The chest's own body holds the heir off, nearer to the coin sign than to it.
	await game(page, (g) => g.ctx.entities.player.teleport({ x: -10.5, y: 0, z: -3.5 }));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	expect(await page.evaluate(() => window.__game!.events)).toContain('note:shown');
});
