import type { Page } from '@playwright/test';
import { expect, gotoGame, test } from './game';

/**
 * #516: on a short screen at large text the Map tab cuts both lines that say where to go: the room's line under
 * the map and the goal's line over the footer. Each keeps its height, so the map stays in view, and scrolls in
 * place, so the rest is a swipe (here a wheel) on the line away.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());
test.use({ hasTouch: true });

const LINES = { room: '#map-detail', goal: '.map-goal-foot .map-goal-text' } as const;

/** Where a line sits and how far its words run, beside the panel and the dialog it must stay inside. */
const measure = (page: Page, selector: string) =>
	page.evaluate((sel) => {
		const line = document.querySelector<HTMLElement>(sel)!;
		const box = line.getBoundingClientRect();
		const dialog = document.querySelector('.ana-menu')!.getBoundingClientRect();
		return {
			top: box.top,
			bottom: box.bottom,
			dialogTop: dialog.top,
			dialogBottom: dialog.bottom,
			clientHeight: line.clientHeight,
			scrollHeight: line.scrollHeight,
			clientWidth: line.clientWidth,
			scrollWidth: line.scrollWidth,
			scrollTop: line.scrollTop,
			overflowY: getComputedStyle(line).overflowY,
		};
	}, selector);

for (const view of [
	{ width: 844, height: 390, textScale: 1.5 },
	{ width: 844, height: 390, textScale: 2 },
	{ width: 568, height: 320, textScale: 1 },
	{ width: 568, height: 320, textScale: 2 },
]) {
	test(`at ${view.width}x${view.height} and ${view.textScale * 100}% text, both of the Map tab's lines read in full`, async ({ page }) => {
		await page.setViewportSize(view);
		await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=map-lines-${view.width}-${view.textScale}&renderer=none`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.evaluate((textScale) => window.__game!.do('setSettings', { textScale }), view.textScale);
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await expect(page.locator('#panel-map [aria-current]')).toBeFocused();
		await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
		await expect(page.locator(LINES.goal)).toBeVisible();

		for (const [name, selector] of Object.entries(LINES)) {
			const line = await measure(page, selector);
			// Whole lines in the dialog, and nothing cut at the side.
			expect(line.top, `${name} line's top`).toBeGreaterThanOrEqual(line.dialogTop);
			expect(line.bottom, `${name} line's foot`).toBeLessThanOrEqual(line.dialogBottom);
			expect(line.scrollWidth, `${name} line's width`).toBeLessThanOrEqual(line.clientWidth);
			if (line.scrollHeight <= line.clientHeight + 1) continue;
			// Longer than its box: the line scrolls, and a swipe on it reaches its last words.
			expect(line.overflowY, `${name} line scrolls`).toBe('auto');
			const box = (await page.locator(selector).boundingBox())!;
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await expect
				.poll(async () => {
					await page.mouse.wheel(0, 200);
					const now = await measure(page, selector);
					return now.scrollTop >= now.scrollHeight - now.clientHeight - 1;
				}, { message: `${name} line scrolls to its end` })
				.toBe(true);
		}

		// The map stays in view: the heir's room shows between the panel's top and the room's line (#503).
		const shown = await page.evaluate(() => {
			const panel = document.querySelector<HTMLElement>('#panel-map')!;
			const room = document.querySelector<HTMLElement>('#panel-map [aria-current]')!.getBoundingClientRect();
			const top = panel.getBoundingClientRect().top + panel.clientTop;
			const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
			return Math.min(room.bottom, line) - Math.max(room.top, top);
		});
		expect(shown).toBeGreaterThan(0);
	});
}
