import type { Page } from '@playwright/test';
import { expect, gotoGame, test } from './game';

/**
 * #503: the Map tab reached from the tab row, on a short screen at 200% text. Focus stays on the tab there, so
 * nothing brought the heir's room into view, and the unseen goal line's band left it under the room's line.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());
test.use({ hasTouch: true });

/** Some of the heir's room shows between the panel's top and the line pinned to its foot. */
const heirRoomInView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.querySelector<HTMLElement>('#panel-map [aria-current]')!.getBoundingClientRect();
		const top = panel.getBoundingClientRect().top + panel.clientTop;
		const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
		return { whole: room.top >= top && room.bottom <= line, room: [Math.round(room.top), Math.round(room.bottom)], view: [Math.round(top), Math.round(line)] };
	});

for (const view of [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
]) {
	test(`at ${view.width}x${view.height} and 200% text, a tap on the Map tab shows the heir's room`, async ({ page }) => {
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
		await expect.poll(async () => (await heirRoomInView(page)).whole).toBe(true);
	});
}
