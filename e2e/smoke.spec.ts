import { expect, test } from '@playwright/test';
import { bootGame } from './game';

test('boots into the village and exposes window.__game', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'smoke');

	const state = await page.evaluate(() => {
		const g = window.__game!;
		return { room: g.currentRoom, generation: g.generation, player: g.playerPosition, pouch: g.pouch, settings: g.settings, events: g.events };
	});
	expect(state.room).toBe('village');
	expect(state.generation).toBe(1);
	expect(state.player).not.toBeNull();
	expect(state.pouch).toBe(0);
	expect(state.settings.gameSpeed).toBe(1);
	expect(state.events).toContain('run:started');
	expect(errors).toEqual([]);
});

test('smashing a pot fills the pouch', async ({ page }) => {
	await bootGame(page, 'smash');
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

test('dying hands over to the next generation', async ({ page }) => {
	await bootGame(page, 'death');
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => window.__game?.generation === 2, undefined, { timeout: 10_000 });
	// Run 2 starts when the player picks "Continue as <heir>" (run:continue).
	await page.evaluate(() => window.__game!.do('continueRun'));
	const events = await page.evaluate(() => window.__game!.events);
	expect(events).toContain('player:died');
	expect(events.lastIndexOf('run:started')).toBeGreaterThan(events.indexOf('player:died'));
});
