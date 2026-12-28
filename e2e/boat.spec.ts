import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** Minnow's boat (#724) in the real game. */
interface Hook {
	currentRoom: string;
	cinematic: string | null;
	events: string[];
	hud: { interact: string | null };
	heirVisual: { clip: string };
	ctx: {
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, object>; relics: object[] }) => void): void };
		entities: { player: { position: { x: number; z: number }; teleport(p: object): void } };
	};
	do(action: string, ...args: unknown[]): unknown;
	step(n?: number): void;
}
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/** The second heir at the willow gate, by the boat. */
const byTheBoat = (page: Page) =>
	game(page, (g) => {
		g.ctx.kingdom.update((s) => {
			s.generation = 2;
			s.rooms['fishers-hut'] = { stateId: 'base', changedInGeneration: 0, visited: true, firstVisitedIn: 1, cleared: [], scuffs: [] };
		});
		g.do('enterRoom', 'willow-gate');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 1.6, y: 0, z: -1.4 });
	});

test('Use rows the heir from the willow gate to the hut and back, and a press on the way skips it', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'boat', 'renderer=none');
	await byTheBoat(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the hut');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
	// The oars in hand, and nothing over the picture but a menu.
	await expect.poll(() => game(page, (g) => g.heirVisual.clip)).toBe('row');
	await expect(page.locator('.hud-hearts')).toBeHidden();
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('fishers-hut');
	await expect.poll(() => game(page, (g) => g.heirVisual.clip)).toBe('idle');
	const there = await game(page, (g) => ({ z: g.ctx.entities.player.position.z, cinematic: g.cinematic }));
	expect(there).toMatchObject({ cinematic: null });
	expect(there.z).toBeCloseTo(5, 0);

	await game(page, (g) => g.ctx.entities.player.teleport({ x: 1.6, y: 0, z: 4.6 }));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the gate');
	await page.keyboard.press('KeyE');
	await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
	expect(await game(page, (g) => g.events.includes('cinematic:skipped'))).toBe(false);
	await page.waitForTimeout(350);
	await page.keyboard.press('Space');
	await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('willow-gate');
	expect(await game(page, (g) => g.events.includes('cinematic:skipped'))).toBe(true);
	expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
	test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

	test('the buttons are out of the picture on the way, and a tap anywhere still skips it', async ({ page }) => {
		await bootGame(page, 'boat-touch', 'renderer=none');
		await byTheBoat(page);
		await expect.poll(() => game(page, (g) => g.hud.interact)).toContain('Row to the hut');
		const attack = page.locator('.touch-button[data-action="attack"]');
		await expect(attack).toBeVisible();
		await page.locator('.touch-button[data-action="interact"]').tap();
		await expect.poll(() => game(page, (g) => g.cinematic)).toBe('boat:row');
		await expect(attack).toBeHidden();
		await page.waitForTimeout(350);
		await page.touchscreen.tap(740, 330);
		await expect.poll(() => game(page, (g) => g.events.includes('cinematic:skipped'))).toBe(true);
		await expect.poll(() => game(page, (g) => g.currentRoom)).toBe('fishers-hut');
		await expect(page.locator('.hud-hearts')).toBeVisible();
		await expect(attack).toBeVisible();
	});
});
