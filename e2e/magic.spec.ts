import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

type Logged = { type: string; payload: { itemId?: string; stacks?: Record<string, number>; mods?: { smashRadius: number; smashDamage: number } } };
type MagicHook = {
	magic: { items: string[]; stacks: Record<string, number>; mods: { smashRadius: number; smashDamage: number } };
	ctx: {
		bus: { log: Logged[] };
		entities: {
			player: { teleport(p: object): void };
			interactables: { all(): { id: string; position(): { x: number; z: number } }[] };
		};
	};
};
const game = <T>(page: Page, fn: (g: MagicHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

async function openInheritedChest(page: Page): Promise<void> {
	await game(page, (g) => {
		const chest = g.ctx.entities.interactables.all().find((i) => i.id.endsWith('inherited-chest'))!;
		const { x, z } = chest.position();
		g.ctx.entities.player.teleport({ x: x + 0.8, y: 0, z });
	});
	await page.evaluate(() => window.__game!.press('interact'));
	await page.evaluate(() => window.__game!.step(2));
	await page.evaluate(() => window.__game!.press('interact', false));
	await page.waitForFunction(() => window.__game!.events.includes('item:granted'));
}

test('the inherited chest grants the gauntlets as a stack of 1, and a reload keeps it', async ({ page }) => {
	await bootGame(page, 'magic-gauntlets');
	expect((await game(page, (g) => g.magic)).stacks).toEqual({});
	await openInheritedChest(page);

	const after = await game(page, (g) => {
		const log = g.ctx.bus.log;
		const granted = log.findIndex((e) => e.type === 'item:granted');
		return log.slice(granted).filter((e) => e.type === 'item:granted' || e.type === 'magic:changed');
	});
	expect(after.map((e) => e.type).slice(0, 2)).toEqual(['item:granted', 'magic:changed']);
	expect(after[0]!.payload.itemId).toBe('founders-gauntlets');
	expect(after[1]!.payload).toMatchObject({ stacks: { 'founders-gauntlets': 1 }, mods: { smashRadius: 1.5, smashDamage: 1 } });

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=magic-gauntlets');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('magic:changed'));
	expect(await game(page, (g) => g.magic)).toMatchObject({ items: ['founders-gauntlets'], stacks: { 'founders-gauntlets': 1 } });
	const changed = await game(page, (g) => g.ctx.bus.log.find((e) => e.type === 'magic:changed')!.payload);
	expect(changed.stacks).toEqual({ 'founders-gauntlets': 1 });
});

type RiverHook = {
	magic: { stacks: Record<string, number>; riverOffer: string | null; riverShrineTaken: boolean; mods: Record<string, number> };
	ctx: { bus: { emit(type: string, payload: object): void } };
};
const river = <T>(page: Page, fn: (g: RiverHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

test('the river shrine grants a river item once per generation, and a reload keeps it (#272)', async ({ page }) => {
	await bootGame(page, 'magic-river');
	const offer = (await river(page, (g) => g.magic)).riverOffer;
	// No ember charm yet, so no skipping stone.
	expect(['reed-whistle', 'willow-band']).toContain(offer);

	// heron-island's shrine prop comes with set B's rooms (#268); open it the way its interactable will.
	const open = () => river(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'shrine', kind: 'shrine', roomId: 'heron-island', position: { x: 0, y: 0, z: 0 } }));
	await open();
	await open();
	const after = await river(page, (g) => g.magic);
	expect(after).toMatchObject({ stacks: { [offer!]: 1 }, riverShrineTaken: true });
	expect(after.mods[offer === 'reed-whistle' ? 'deflectWindowMs' : 'healOnClear']).toBe(offer === 'reed-whistle' ? 60 : 0.25);

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=magic-river');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('magic:changed'));
	expect(await river(page, (g) => g.magic)).toMatchObject({ stacks: { [offer!]: 1 }, riverOffer: offer, riverShrineTaken: true });
});
