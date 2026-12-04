import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

/** Events since the last game:resumed. */
const sinceResume = (page: Page) => page.evaluate(() => window.__game!.events.slice(window.__game!.events.lastIndexOf('game:resumed')));

async function openMenu(page: Page): Promise<void> {
	await page.keyboard.press('Escape');
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(true);
	await page.waitForTimeout(200);
}

// #214: presses in the first moments after closing the menu were dropped.
test.describe('input right after unpausing', () => {
	test('a dash tapped just after Esc is released still dashes', async ({ page }) => {
		await bootGame(page, 'resume-tap', 'renderer=none');
		await openMenu(page);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(30);
		await page.keyboard.down('Space');
		await page.waitForTimeout(60);
		await page.keyboard.up('Space');
		await expect.poll(() => sinceResume(page)).toContain('player:dash');
	});

	test('a dash pressed while Esc is still held dashes once Esc is up', async ({ page }) => {
		await bootGame(page, 'resume-overlap', 'renderer=none');
		await openMenu(page);
		await page.keyboard.down('Escape');
		await page.waitForTimeout(30);
		await page.keyboard.down('Space');
		await page.waitForTimeout(30);
		await page.keyboard.up('Escape');
		await page.waitForTimeout(60);
		await page.keyboard.up('Space');
		await expect.poll(() => sinceResume(page)).toContain('player:dash');
	});

	test('at about 7 fps a dash tapped in the frame Esc is released still dashes', async ({ page }) => {
		// AI1 played at 7 fps: Esc up and a Space tap could land in the same 140 ms frame.
		await page.addInitScript(() => {
			window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 140);
			window.cancelAnimationFrame = (id) => window.clearTimeout(id);
		});
		await bootGame(page, 'resume-slow', 'renderer=none');
		await openMenu(page);
		await page.keyboard.down('Escape');
		await page.waitForTimeout(300);
		await page.keyboard.up('Escape');
		await page.keyboard.down('Space');
		await page.waitForTimeout(30);
		await page.keyboard.up('Space');
		await expect.poll(() => sinceResume(page)).toContain('player:dash');
	});

	test('M pressed just after Esc opens the map', async ({ page }) => {
		await bootGame(page, 'resume-map', 'renderer=none');
		await openMenu(page);
		await page.keyboard.press('Escape');
		await page.waitForTimeout(30);
		await page.keyboard.press('KeyM');
		await expect.poll(() => page.evaluate(() => (window.__game as unknown as { menuTab: string | null }).menuTab)).toBe('map');
	});

	test('M pressed while the closing Esc is held opens the map once, with screen events paired (#451)', async ({ page }) => {
		await bootGame(page, 'resume-map-held', 'renderer=none');
		await openMenu(page);
		// Frames, not milliseconds: M must go down after the frame that takes Esc as the closing press, and be seen held.
		const frames = () => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
		await page.keyboard.down('Escape');
		await expect.poll(() => page.evaluate(() => document.querySelector('dialog')!.open)).toBe(false);
		await frames();
		await page.keyboard.down('KeyM');
		await frames();
		await page.keyboard.up('Escape');
		const menuTab = () => page.evaluate(() => (window.__game as unknown as { menuTab: string | null }).menuTab);
		const screens = () => page.evaluate(() => window.__game!.events.filter((e) => e === 'screen:opened' || e === 'screen:closed'));
		await expect.poll(menuTab).toBe('map');
		await page.keyboard.up('KeyM');
		expect(await screens()).toEqual(['screen:opened']);
		await page.keyboard.press('Escape');
		await expect.poll(menuTab).toBe(null);
		expect(await screens()).toEqual(['screen:opened', 'screen:closed']);
	});

	test('the Enter that clicks Resume still never reaches the heir', async ({ page }) => {
		await bootGame(page, 'resume-enter', 'renderer=none');
		await openMenu(page);
		await page.locator('#menu-resume').focus();
		await page.keyboard.down('Enter');
		await page.waitForTimeout(150);
		expect(await page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(true);
		await page.keyboard.up('Enter');
		await expect.poll(() => page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(false);
		await page.waitForTimeout(150);
		expect(await sinceResume(page)).not.toContain('player:interact');
	});
});
