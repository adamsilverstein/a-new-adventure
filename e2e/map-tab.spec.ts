import type { Page } from '@playwright/test';
import { expect, gotoGame, test } from './game';

/**
 * #503: the Map tab reached from the tab row, on a short screen at 200% text. Focus stays on the tab there, so
 * nothing brought the heir's room into view, and the unseen goal line's band left it under the room's line.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());
test.use({ hasTouch: true });

/**
 * How much of the heir's room shows between the panel's top and the line pinned to its foot, against as much as
 * could. With Linux's taller text, the panel at 568x320 is shorter than a room, so "whole" can't be asked there:
 * the room focused by the Map button shows the same part (#504).
 */
const heirRoomInView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.querySelector<HTMLElement>('#panel-map [aria-current]')!.getBoundingClientRect();
		const top = panel.getBoundingClientRect().top + panel.clientTop;
		const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
		const shown = Math.max(0, Math.min(room.bottom, line) - Math.max(room.top, top));
		return { shown: Math.round(shown), could: Math.round(Math.min(room.height, line - top)) };
	});

for (const view of [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
]) {
	test(`at ${view.width}x${view.height} and 200% text, a tap on the Map tab brings the heir's room into view`, async ({ page }) => {
		await page.setViewportSize(view);
		await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=map-tab-${view.width}&renderer=none`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
		const tab = page.getByRole('tab', { name: 'Map' });
		await tab.tap();
		await expect(tab).toHaveAttribute('aria-selected', 'true');
		// Focus stays on the tab, as for any tab picked on the row.
		await expect(tab).toBeFocused();
		// Most of it: a room taller than the view keeps its focus ring's clearance from the line, as a focused one does.
		await expect.poll(async () => {
			const { shown, could } = await heirRoomInView(page);
			return shown >= 0.75 * could && could > 0;
		}).toBe(true);
	});
}

test('at 1280x720 the map has the room: most of the panel, and no play controls under it', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&kingdom=map-tab-room&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const measure = () =>
		page.evaluate(() => {
			const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
			return { menu: box('#settings-menu').width, map: box('#map-detail').top - box('#map-goal').bottom, controls: box('#pause-controls').height };
		});
	await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
	const settings = await measure();
	expect(settings.controls).toBeGreaterThan(0);
	await page.getByRole('tab', { name: 'Map' }).click();
	// A kingdom with every row of the village and most of the forest known, by standing one tall block in for the rooms.
	await page.addStyleTag({ content: '.map-grid { min-block-size: 60em; }' });
	const map = await measure();
	expect(map.controls).toBe(0);
	expect(map.menu).toBeGreaterThan(settings.menu);
	// Six rows of rooms, where four showed.
	const row = await page.evaluate(() => document.querySelector('#panel-map .map-room')!.getBoundingClientRect().height);
	expect(map.map / row).toBeGreaterThan(6);
	await page.getByRole('tab', { name: 'Settings' }).click();
	expect((await measure()).menu).toBe(settings.menu);
});
