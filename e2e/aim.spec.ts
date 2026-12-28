import type { Page } from '@playwright/test';
import { bootGame, expect, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

type AimHook = {
	menuTab: string | null;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } };
};
const game = <T>(page: Page, fn: (g: AimHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

/**
 * #211: attack swung at a parked or menu-used mouse. Keys follow the walk once a move key is pressed or the
 * mouse was last used off the field; a click always aims at the cursor. Needs the camera, so a real renderer.
 */
test.describe('attack aim without a mouse', () => {
	type Dir = { x: number; z: number } | null;
	async function placeFacingEast(page: Page): Promise<void> {
		await game(page, (g) => {
			const p = g.ctx.entities.player;
			p.teleport({ x: 200, y: 0, z: 200 });
			p.facing.set(1, 0, 0);
			g.bus.log.length = 0;
		});
	}
	const swing = (page: Page): Promise<Dir> =>
		game(page, (g) => (g.bus.log.find((e) => e.type === 'player:attack')?.payload.direction as { x: number; z: number } | undefined) ?? null);
	/**
	 * Quarter speed: the 2 s mouse window is game time, so it lasts 8 s of real time and a loaded runner can't
	 * let it run out before the key press. Without this the first two cases could pass against main.
	 */
	async function boot(page: Page, kingdom: string): Promise<void> {
		await bootGame(page, kingdom);
		await page.evaluate(() => window.__game!.do('setSettings', { gameSpeed: 0.25 }));
	}
	async function topLeft(page: Page): Promise<void> {
		const box = (await page.locator('canvas').first().boundingBox())!;
		await page.mouse.move(box.x + 10, box.y + 10);
	}

	test('a key attack after clicking Resume swings the way the heir faces, not at the button', async ({ page }) => {
		await boot(page, 'aim-resume');
		await topLeft(page);
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Resume' }).click();
		await expect.poll(() => game(page, (g) => g.menuTab)).toBeNull();
		await placeFacingEast(page);
		await page.keyboard.press('KeyJ');
		await expect.poll(() => swing(page)).toMatchObject({ x: 1, z: 0 });
	});

	test('a key attack while walking swings along the walk, even just after the mouse moved', async ({ page }) => {
		await boot(page, 'aim-walk');
		await placeFacingEast(page);
		await topLeft(page);
		await page.keyboard.down('KeyD');
		await page.waitForTimeout(150);
		await page.keyboard.press('KeyJ');
		await page.keyboard.up('KeyD');
		await expect.poll(() => swing(page)).toMatchObject({ x: 1, z: 0 });
	});

	test('a key attack just after moving the mouse still aims at it, and a click always does', async ({ page }) => {
		await boot(page, 'aim-mouse');
		await placeFacingEast(page);
		await topLeft(page);
		await page.waitForTimeout(100);
		await page.keyboard.press('KeyJ');
		await expect.poll(async () => (await swing(page))?.x ?? 1).toBeLessThan(0);
		// Parked well past the key window, 180 steps (3 s of game time): a click still aims up and left.
		await page.evaluate(() => window.__game!.step(180));
		await placeFacingEast(page);
		await page.mouse.down();
		await page.mouse.up();
		await expect.poll(async () => (await swing(page))?.x ?? 1).toBeLessThan(0);
		expect((await swing(page))!.z).toBeLessThan(0);
	});
});
