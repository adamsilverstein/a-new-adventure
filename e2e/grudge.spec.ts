import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

type GrudgeHook = GameHook & {
	enemies: { id: string; x: number; z: number; thief?: boolean }[];
	history: { heirName: string; cape?: { by: string; from: string } }[];
	loot: { relics: string[]; looseValue: number };
	ctx: {
		time: { speed: number };
		run: { pouch: number };
		kingdom: { get(): { generation: number; grudge?: { name: string; spawnId: string }; relics: { coins: number }[]; inheritedChest: { note: { short?: string } } }; save(): void };
		bus: { emit(e: string, p: object): void };
		entities: { damageables: { get(id: string): { health: number } | undefined }; player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
	};
};

const ROOM = 'mushroom-ring';
const KILLER = `${ROOM}:ring-rusher-1`;

const enter = (page: Page) =>
	page.evaluate((room) => {
		const g = window.__game as unknown as GrudgeHook;
		g.do('enterRoom', room);
		g.step(50);
		return { thieves: g.enemies.filter((e) => e.thief).map((e) => e.id), piles: g.loot.relics };
	}, ROOM);

test('the enemy that felled an heir has the cape and coins, over a reload, until the next heir takes them back (#638)', async ({ page }) => {
	await bootGame(page, 'grudge');
	expect(await enter(page)).toEqual({ thieves: [], piles: [] });
	const name = await page.evaluate((id) => {
		const g = window.__game as unknown as GrudgeHook;
		g.ctx.time.speed = 0;
		g.ctx.run.pouch = 20;
		g.ctx.entities.damageables.get('player')!.health = 0;
		g.ctx.bus.emit('player:died', { position: { x: 0, y: 0, z: 0 }, roomId: 'mushroom-ring', sourceId: id });
		for (let i = 0; i < 600 && g.ctx.kingdom.get().generation === 1; i++) g.step(1);
		g.do('continueRun');
		g.ctx.kingdom.save();
		return g.ctx.kingdom.get().grudge?.name;
	}, KILLER);
	expect(name).toBeTruthy();
	expect(await page.evaluate(() => (window.__game as unknown as GrudgeHook).ctx.kingdom.get().inheritedChest.note.short)).toContain(`${name} got me`);

	// Not page.reload(): the address bootGame opens asks for a fresh kingdom.
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=grudge');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const { thieves, piles } = await enter(page);
	expect(thieves).toEqual([KILLER]);
	expect(piles).toEqual([]);

	const after = await page.evaluate((id) => {
		const g = window.__game as unknown as GrudgeHook;
		g.ctx.time.speed = 0;
		const foe = g.enemies.find((e) => e.id === id)!;
		g.ctx.entities.damageables.get(id)!.health = 0.5;
		g.ctx.entities.player.teleport({ x: foe.x, y: 0, z: foe.z + 1.2 });
		g.ctx.entities.player.facing.set(0, 0, -1);
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		for (let i = 0; i < 60 && g.ctx.kingdom.get().grudge; i++) g.step(1);
		const { grudge, relics } = g.ctx.kingdom.get();
		return { grudge: grudge ?? null, relics: relics.length, coins: g.loot.looseValue + g.ctx.run.pouch, cape: g.history[0]!.cape };
	}, KILLER);
	expect(after.grudge).toBeNull();
	expect(after.relics).toBe(0);
	// The heir's twenty, and the rusher's own.
	expect(after.coins).toBeGreaterThanOrEqual(20);
	expect(after.cape?.from).toBe(name);
});
