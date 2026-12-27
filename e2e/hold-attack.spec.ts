import type { Page } from '@playwright/test';
import { bootGame, expect, Fingers, passTitle, test } from './game';

type Hook = { player: { controllable: boolean; cinematic: string | null; card: boolean }; bus: { log: { type: string; payload: { pressGap?: number } }[] } };
const swings = (page: Page) => page.evaluate(() => (window.__game as unknown as Hook).bus.log.filter((e) => e.type === 'player:attack').map((e) => e.payload.pressGap ?? 'held'));
const ready = (page: Page) =>
	page.waitForFunction(() => {
		const heir = (window.__game as unknown as Hook | undefined)?.player;
		return heir?.controllable === true && !heir.cinematic && !heir.card;
	});

test.describe('on a phone', () => {
	test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

	test('a thumb resting on Attack swings on, and the menu ends it though the thumb stays down', async ({ page }) => {
		await bootGame(page, 'hold-thumb', 'renderer=none');
		await ready(page);
		const fingers = await Fingers.on(page);
		await page.touchscreen.tap(420, 120);
		const box = (await page.locator('#touch-controls [data-action="attack"]').boundingBox())!;
		await fingers.down(1, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
		await expect.poll(async () => (await swings(page)).length).toBeGreaterThanOrEqual(4);
		expect((await swings(page)).slice(1).every((s) => s === 'held')).toBe(true);
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await page.evaluate(() => window.__game!.do('closeMenu'));
		const before = (await swings(page)).length;
		await page.evaluate(() => window.__game!.step(180));
		expect((await swings(page)).length).toBe(before);
		await fingers.up(1);
	});
});

test('a key still down from the title and the first card swings nothing', async ({ page }) => {
	await page.goto('/?seed=1&fresh=1&renderer=none&kingdom=hold-title');
	await page.keyboard.down('KeyJ');
	await passTitle(page);
	await ready(page);
	await page.evaluate(() => window.__game!.step(180));
	expect(await swings(page)).toEqual([]);
	await page.keyboard.up('KeyJ');
	await page.keyboard.down('KeyJ');
	await expect.poll(async () => (await swings(page)).length).toBeGreaterThanOrEqual(2);
	await page.keyboard.up('KeyJ');
});
