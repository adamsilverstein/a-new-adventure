import { expect, test } from '@playwright/test';

interface GameHook {
	ready: boolean;
	currentRoom: string | null;
	generation: number;
	playerPosition: { x: number; y: number; z: number } | null;
	pouch: number;
	settings: { gameSpeed: number };
	renderer: string;
	events: string[];
}

declare global {
	interface Window {
		__game?: GameHook;
	}
}

test('boots into the village and exposes window.__game', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.goto('/?seed=1&skipIntro=1&fresh=1&kingdom=e2e');
	await page.waitForFunction(() => window.__game?.ready === true);

	const state = await page.evaluate(() => {
		const g = window.__game!;
		return { room: g.currentRoom, generation: g.generation, player: g.playerPosition, pouch: g.pouch, speed: g.settings.gameSpeed, events: g.events };
	});
	expect(state.room).toBe('village');
	expect(state.generation).toBe(1);
	expect(state.player).not.toBeNull();
	expect(state.pouch).toBe(0);
	expect(state.speed).toBe(1);
	expect(state.events).toContain('run:started');
	expect(errors).toEqual([]);
});

test('smashing a pot fills the pouch', async ({ page }) => {
	await page.goto('/?seed=1&skipIntro=1&fresh=1&kingdom=e2e-smash');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom === 'village');
	await page.screenshot({ path: 'test-results/village.png' });
	// Stand left of pot-1 (3, 0), face east, attack.
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => (window.__game?.pouch ?? 0) > 0);
	expect(await page.evaluate(() => window.__game!.events)).toContain('breakable:smashed');
});
