import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** The family's coins mend the house, and stay given (#700). */
type Hook = GameHook & {
	kingdom: KingdomSave;
	do(name: string, ...args: unknown[]): unknown;
	hud: { interact: string | null };
	ctx: { scene: { traverse(fn: (o: { name: string }) => void): void }; kingdom: { update(fn: (k: KingdomSave) => void): void }; entities: { player: { teleport(p: object): void } } };
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const saved = (page: Page) => game(page, (g) => [g.kingdom.bank, g.kingdom.given]);
const toTheLadder = (page: Page) => game(page, (g) => g.ctx.entities.player.teleport({ x: -9.6, y: 0, z: -3.2 }));

test('one press gives the banked coins to the house, and they stay given', async ({ page }) => {
	await bootGame(page, 'village-works', 'renderer=none');
	await toTheLadder(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Banked coins mend the house');
	await game(page, (g) => g.ctx.kingdom.update((k) => (k.bank = 60)));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Give 60 for repairs');
	await page.keyboard.press('KeyE');
	await expect.poll(() => saved(page)).toEqual([0, 60]);

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=village-works&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await expect.poll(() => saved(page)).toEqual([0, 60]);
	await game(page, (g) => g.ctx.kingdom.update((k) => (k.bank = 500)));
	await toTheLadder(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Give 90 for repairs');
	await page.keyboard.press('KeyE');
	// Only what the house still needs.
	await expect.poll(() => saved(page)).toEqual([410, 150]);
	await game(page, (g) => g.ctx.entities.player.teleport({ x: -9.9, y: 0, z: -0.4 }));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E For the next heir');
	// Not "Press E to for the next heir".
	await expect(page.locator('.hud-live')).toHaveText('For the next heir', { timeout: 15_000 });
	// Pressing again takes nothing there, and a death neither takes back nor counts it twice.
	await page.keyboard.press('KeyE');
	await game(page, (g) => g.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2);
	expect(await saved(page)).toEqual([410, 150]);
});

test('one heir finishes one project, seen at once, and leaves the next to the next heir (#749)', async ({ page }) => {
	await bootGame(page, 'works-one-gift');
	await game(page, (g) => g.ctx.kingdom.update((k) => Object.assign(k, { given: 150, bank: 700, generation: 3 })));
	// Built again with the house mended: the posts by the path stand dark.
	await game(page, (g) => g.do('enterRoom', 'market-street'));
	await game(page, (g) => g.do('enterRoom', 'village'));
	const lit = () => game(page, (g) => {
		let n = 0;
		g.ctx.scene.traverse((o) => void (n += o.name === 'lantern-glass' ? 1 : 0));
		return n;
	});
	expect(await lit()).toBe(0);
	await game(page, (g) => g.ctx.entities.player.teleport({ x: -9.9, y: 0, z: -0.4 }));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Give 600 for lamps');
	await page.evaluate(() => {
		const counts: number[] = ((window as unknown as { counts: number[] }).counts = []);
		const look = () => {
			let n = 0;
			(window.__game as unknown as Hook).ctx.scene.traverse((o) => void (n += o.name === 'lantern-glass' ? 1 : 0));
			if (n !== counts.at(-1)) counts.push(n);
			requestAnimationFrame(look);
		};
		look();
	});
	await page.keyboard.press('KeyE');
	await expect.poll(lit).toBe(3);
	// Post by post from the first coin on, not all at the end when the heir may have run on.
	expect(await page.evaluate(() => (window as unknown as { counts: number[] }).counts.length)).toBeGreaterThan(2);
	expect(await saved(page)).toEqual([100, 750]);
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
