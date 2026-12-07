import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/**
 * On the smallest phone each settings checkbox sat alone on a row, its label on the next, so a box read as part of
 * the setting above it: the narrow-screen rule meant for sliders caught the toggle rows too. DOM only, so
 * `renderer=none`.
 */
const SMALLEST = { width: 568, height: 320 };
const PHONE = { width: 844, height: 390 };

async function toggleRows(page: Page): Promise<{ label: string; boxTop: number; boxBottom: number; labelTop: number; labelBottom: number }[]> {
	return page.$$eval('#settings-menu .ana-toggle', (rows) =>
		rows.map((row) => {
			const box = row.querySelector('input')!.getBoundingClientRect();
			const label = row.querySelector('label')!;
			const text = label.getBoundingClientRect();
			return { label: label.textContent ?? '', boxTop: box.top, boxBottom: box.bottom, labelTop: text.top, labelBottom: text.bottom };
		}),
	);
}

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

for (const viewport of [SMALLEST, PHONE]) {
	test(`each checkbox shares a row with its label at ${viewport.width}x${viewport.height}`, async ({ page }) => {
		await page.setViewportSize(viewport);
		await bootGame(page, `toggle-rows-${viewport.width}`, 'renderer=none');
		await page.evaluate(() => window.__game!.do('openMenu'));
		await expect(page.locator('#settings-menu')).toBeVisible();
		for (const scale of [1, 2]) {
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), scale);
			const rows = await toggleRows(page);
			expect(rows.length).toBeGreaterThan(0);
			for (const row of rows) {
				// On the same row, the box's middle falls within the label's first line or the label's within the box.
				const middle = (row.boxTop + row.boxBottom) / 2;
				expect(middle, `${row.label} at ${scale * 100}%`).toBeGreaterThan(row.labelTop - 1);
				expect(row.boxTop, `${row.label} at ${scale * 100}%`).toBeLessThan(row.labelBottom);
			}
		}
	});
}
