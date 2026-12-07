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
			fade: Number(getComputedStyle(line, '::after').opacity),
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

		// The map stays in view (#503): most of the heir's room shows between the panel's top and the room's line,
		// against as much as could (with Linux's taller text the panel at 568x320 is shorter than a room).
		const { shown, could } = await page.evaluate(() => {
			const panel = document.querySelector<HTMLElement>('#panel-map')!;
			const room = document.querySelector<HTMLElement>('#panel-map [aria-current]')!.getBoundingClientRect();
			const top = panel.getBoundingClientRect().top + panel.clientTop;
			const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
			return { shown: Math.min(room.bottom, line) - Math.max(room.top, top), could: Math.min(room.height, line - top) };
		});
		expect(could).toBeGreaterThan(0);
		expect(shown).toBeGreaterThanOrEqual(0.75 * could);

		for (const [name, selector] of Object.entries(LINES)) {
			const line = await measure(page, selector);
			// Whole lines in the dialog, and nothing cut at the side.
			expect(line.top, `${name} line's top`).toBeGreaterThanOrEqual(line.dialogTop);
			expect(line.bottom, `${name} line's foot`).toBeLessThanOrEqual(line.dialogBottom);
			expect(line.scrollWidth, `${name} line's width`).toBeLessThanOrEqual(line.clientWidth);
			if (line.scrollHeight <= line.clientHeight + 1) {
				// A line that fits shows no fade.
				expect(line.fade, `${name} line's fade`).toBe(0);
				continue;
			}
			// Longer than its box: the line scrolls, fading at its foot, and a swipe on it reaches its last words.
			expect(line.overflowY, `${name} line scrolls`).toBe('auto');
			expect(line.fade, `${name} line's fade before scrolling`).toBeGreaterThan(0);
			const box = (await page.locator(selector).boundingBox())!;
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await expect
				.poll(async () => {
					await page.mouse.wheel(0, 200);
					const now = await measure(page, selector);
					return now.scrollTop >= now.scrollHeight - now.clientHeight - 1;
				}, { message: `${name} line scrolls to its end` })
				.toBe(true);
			// At its end the fade is gone.
			await expect.poll(async () => (await measure(page, selector)).fade, { message: `${name} line's fade at its end` }).toBeLessThan(0.05);
		}

		// A line with nowhere left to scroll hands the wheel on to the map, so it never traps the wheel (#527 CI).
		const panelTop = () => page.locator('#panel-map').evaluate((panel) => panel.scrollTop);
		await page.evaluate(() => {
			document.querySelector<HTMLElement>('#panel-map')!.scrollTop = 0;
			const line = document.querySelector<HTMLElement>('#map-detail')!;
			line.scrollTop = line.scrollHeight;
		});
		const detail = (await page.locator(LINES.room).boundingBox())!;
		await page.mouse.move(detail.x + detail.width / 2, detail.y + detail.height / 2);
		await page.mouse.wheel(0, 200);
		await expect.poll(panelTop, { message: 'a wheel down over the line at its end moves the map' }).toBeGreaterThan(0);

		// Tab from the heir's room never lands inside something hidden from a screen reader: the goal's foot copy
		// scrolls, which makes it a Tab stop in Chrome unless it says otherwise.
		await page.locator('#panel-map [aria-current]').focus();
		for (let i = 0; i < 8; i++) {
			await page.keyboard.press('Tab');
			const hidden = await page.evaluate(() => {
				const active = document.activeElement;
				return active?.closest('[aria-hidden="true"]') ? active.outerHTML.slice(0, 80) : null;
			});
			expect(hidden, `Tab ${i + 1} lands inside aria-hidden`).toBeNull();
		}

		// With the room's line focused, the arrow keys scroll it rather than leaving for Resume.
		const room = await measure(page, LINES.room);
		if (room.scrollHeight > room.clientHeight + 1) {
			await page.evaluate(() => {
				const line = document.querySelector<HTMLElement>('#map-detail')!;
				line.scrollTop = 0;
				line.tabIndex = -1;
				line.focus();
			});
			await page.keyboard.press('ArrowDown');
			await expect(page.locator('#map-detail')).toBeFocused();
			await expect.poll(async () => (await measure(page, LINES.room)).scrollTop).toBeGreaterThan(0);
		}
	});
}
