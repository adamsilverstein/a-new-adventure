import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

/** #806: the cold fire at the bridge foot is the rest before Old Tollan. */
type Hook = GameHook & {
	do(action: string, ...args: unknown[]): unknown;
	currentRoom: string;
	surprise: { ambush: object | null };
	hud: { interact: string | null };
	ctx: { scene: { traverse(fn: (o: { name: string }) => void): void }; entities: { player: { teleport(p: object): void }; damageables: { get(id: string): { health: number; maxHealth: number } } } };
};
const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const toTheFire = (page: Page) => game(page, (g) => g.ctx.entities.player.teleport({ x: -3.5, y: 0, z: 2.8 }));
const health = (page: Page) => game(page, (g) => g.ctx.entities.damageables.get('player').health);
const flames = (page: Page) => game(page, (g) => { let n = 0; g.ctx.scene.traverse((o) => void (o.name === 'campfire-flame' && n++)); return n; });

test('a hurt heir lights the fire at the bridge foot for one heart, once, and the next finds it cold', async ({ page }) => {
	test.slow();
	await bootGame(page, 'bridge-rest', 'renderer=none');
	await game(page, (g) => g.do('enterRoom', 'bridge-foot', 'west'));
	await toTheFire(page);
	await page.waitForTimeout(300);
	// Whole: nothing to rest for yet.
	expect(await game(page, (g) => g.hud.interact)).toBeNull();
	expect(await flames(page)).toBe(0);

	await game(page, (g) => void (g.ctx.entities.damageables.get('player').health = 1));
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Rest');
	await page.keyboard.press('KeyE');
	await expect.poll(() => health(page)).toBe(2);
	expect(await flames(page)).toBe(3);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBeNull();

	// Away and back: it still burns, and gives nothing more.
	await game(page, (g) => g.do('enterRoom', 'toll-house', 'east'));
	await game(page, (g) => g.do('enterRoom', 'bridge-foot', 'west'));
	expect(await flames(page)).toBe(3);
	await toTheFire(page);
	await page.waitForTimeout(300);
	expect(await game(page, (g) => g.hud.interact)).toBeNull();

	await game(page, (g) => g.do('nextGeneration'));
	await game(page, (g) => g.do('enterRoom', 'bridge-foot', 'west'));
	expect(await flames(page)).toBe(0);
});

test('an ambush that was due leaves an heir who has rested at the fire in peace', async ({ page }) => {
	test.slow();
	await bootGame(page, 'bridge-rest-peace', 'renderer=none');
	await game(page, (g) => g.do('enterRoom', 'bridge-foot', 'west'));
	await game(page, (g) => void (g.ctx.entities.damageables.get('player').health = 1));
	await game(page, (g) => g.do('armSurprise'));
	await toTheFire(page);
	await expect.poll(() => game(page, (g) => g.hud.interact)).toBe('E Rest');
	await page.keyboard.press('KeyE');
	await expect.poll(() => health(page)).toBe(2);
	// It used to spring 0.3 seconds later, and shut the doors 1.5 after that.
	await page.waitForTimeout(3500);
	expect(await game(page, (g) => g.surprise.ambush)).toBeNull();
	expect(await health(page)).toBe(2);
});
