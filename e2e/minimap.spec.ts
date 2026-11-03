import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type Minimap = { visible: boolean; rooms: string[]; current: string | null; fresh: string[] };
type MinimapHook = {
	minimap: Minimap;
	ctx: {
		bus: { emit(type: string, payload: unknown): void };
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, { stateId: string; changedInGeneration: number }> }) => void): void };
	};
};
const game = <T>(page: Page, fn: (g: MinimapHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const minimap = (page: Page) => game(page, (g) => g.minimap);
const enter = (page: Page, room: string) => page.evaluate((r) => window.__game!.do('enterRoom', r), room);

/** #193: a glance at the kingdom on entering each room, or all the time with the setting on. */
test.describe('minimap', () => {
	test('fades in on entering a room with the heir marked, then fades out', async ({ page }) => {
		await bootGame(page, 'minimap-fade', 'renderer=none');
		await enter(page, 'market-street');
		await expect.poll(() => minimap(page)).toMatchObject({ visible: true, current: 'market-street' });
		expect((await minimap(page)).rooms).toEqual(expect.arrayContaining(['market-street', 'village']));
		await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'true');
		// About 2 s of real time, then gone.
		await expect.poll(async () => (await minimap(page)).visible, { timeout: 5_000 }).toBe(false);
		await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'false');
		await enter(page, 'village');
		await expect.poll(() => minimap(page)).toMatchObject({ visible: true, current: 'village' });
	});

	test('flags a room changed at the last life', async ({ page }) => {
		await bootGame(page, 'minimap-fresh', 'renderer=none');
		await enter(page, 'market-street');
		await game(page, (g) =>
			g.ctx.kingdom.update((s) => {
				s.rooms['market-street'].stateId = 'opened-wall';
				s.rooms['market-street'].changedInGeneration = s.generation;
			}),
		);
		await enter(page, 'village');
		await expect.poll(async () => (await minimap(page)).fresh).toEqual(['market-street']);
	});

	test('the setting keeps it up, the choice survives a reload, and a cinematic still hides it', async ({ page }) => {
		await bootGame(page, 'minimap-always', 'renderer=none');
		await page.keyboard.press('Escape');
		await page.getByRole('switch', { name: 'Always show the minimap' }).check();
		// Paused, it hides: the Map tab is there.
		expect((await minimap(page)).visible).toBe(false);
		await page.keyboard.press('Escape');
		// Resumed and well past the fade, it stays.
		await page.waitForTimeout(3_000);
		expect((await minimap(page)).visible).toBe(true);

		await page.goto('/?seed=1&skipIntro=1&renderer=none&kingdom=minimap-always');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.waitForTimeout(3_000);
		expect((await minimap(page)).visible).toBe(true);

		await game(page, (g) => g.ctx.bus.emit('cinematic:started', { id: 'test' }));
		expect((await minimap(page)).visible).toBe(false);
		await game(page, (g) => g.ctx.bus.emit('cinematic:ended', { id: 'test' }));
		expect((await minimap(page)).visible).toBe(true);
	});
});
