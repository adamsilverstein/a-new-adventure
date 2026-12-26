import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

/** #580: the title screen. Start is one press away, and nothing behind it moves until then. */
type Hook = GameHook & { paused: boolean; tick: number; title: { shown: boolean; painted: boolean; asking: boolean } };
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const start = (page: Page) => page.locator('#title-start');

async function open(page: Page, kingdom: string, query = 'fresh=1&renderer=none'): Promise<void> {
	await page.goto(`/?seed=1&kingdom=${kingdom}&${query}`);
	await expect(start(page)).toBeVisible();
}

/** A kingdom someone has played in, reopened on its title. */
async function reopen(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
	await open(page, kingdom, 'renderer=none');
}

const began = (page: Page) => expect.poll(() => game(page, (g) => !g.title.shown && g.events.includes('run:started'))).toBe(true);
const waiting = (page: Page) => game(page, (g) => g.title.shown && !g.events.includes('run:started') && !g.events.includes('generation:started'));

test('a new player sees the name and one clear button, and nothing runs behind it', async ({ page }) => {
	await open(page, 'title-new');
	await expect(page.getByRole('heading', { level: 1, name: 'A New Adventure' })).toBeVisible();
	await expect(start(page)).toBeFocused();
	await expect(start(page)).toHaveText(/^Set out as /);
	await expect(page.locator('#title-new')).toHaveCount(0);
	const tick = await game(page, (g) => g.tick);
	await page.waitForTimeout(400);
	expect(await waiting(page)).toBe(true);
	expect(await game(page, (g) => g.tick)).toBeGreaterThanOrEqual(tick);
	await start(page).click();
	await began(page);
	await expect(page.locator('#title-screen')).toHaveCount(0);
});

for (const key of ['Enter', 'j']) {
	test(`${key} starts at once`, async ({ page }) => {
		await open(page, `title-key-${key.toLowerCase()}`);
		await page.keyboard.press(key);
		await began(page);
	});
}

test('Tab and the arrows move between the buttons without starting, and Settings opens over the title', async ({ page }) => {
	await open(page, 'title-settings');
	await page.keyboard.press('Tab');
	await expect(page.locator('#title-settings')).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await expect(start(page)).toBeFocused();
	await page.locator('#title-settings').click();
	const menu = page.getByRole('dialog', { name: 'Menu' });
	await expect(menu).toBeVisible();
	await expect(menu).toContainText('Esc goes back');
	await expect(menu).not.toContainText('resumes');
	await expect(menu.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	expect(await waiting(page)).toBe(true);
	await expect(page.locator('#title-settings')).toBeFocused();
	// Escape on the title itself opens nothing.
	await page.keyboard.press('Escape');
	await expect(menu).toBeHidden();
	expect(await waiting(page)).toBe(true);
});

test('Tab still finds the buttons after a click on the painting, and goes round past the last one', async ({ page }) => {
	await reopen(page, 'title-tab');
	await page.mouse.click(640, 200);
	await expect(start(page)).not.toBeFocused();
	expect(await waiting(page)).toBe(true);
	await page.keyboard.press('Tab');
	await expect(start(page)).toBeFocused();
	for (const next of ['#title-settings', '#title-new']) {
		await page.keyboard.press('Tab');
		await expect(page.locator(next)).toBeFocused();
	}
	// Out of the page at the end, then back in at the first button.
	await page.keyboard.press('Tab');
	await expect(page.locator('#title-new')).not.toBeFocused();
	for (let i = 0; i < 3 && !(await start(page).evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press('Tab');
	await expect(start(page)).toBeFocused();
	expect(await waiting(page)).toBe(true);
});

test('a held Enter asks about a new kingdom once, and opens Settings once', async ({ page }) => {
	await reopen(page, 'title-held');
	const hold = async () => {
		await page.keyboard.down('Enter');
		for (let i = 0; i < 9; i++) await page.keyboard.down('Enter');
		await page.keyboard.up('Enter');
	};
	await page.locator('#title-new').focus();
	await hold();
	await expect(page.locator('#title-keep')).toBeFocused();
	expect(await game(page, (g) => g.title.asking)).toBe(true);
	await page.keyboard.press('Escape');
	await page.locator('#title-settings').focus();
	await hold();
	await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
	expect(await waiting(page)).toBe(true);
});

test('New kingdom asks in the page with Keep focused, and only Erase erases', async ({ page }) => {
	await reopen(page, 'title-erase');
	await expect(start(page)).toBeFocused();
	await expect(start(page)).toHaveText(/^Continue as /);
	await page.locator('#title-new').click();
	await expect(page.getByRole('group', { name: 'Erase this kingdom?' })).toBeVisible();
	await expect(page.locator('#title-keep')).toBeFocused();
	// A stray key neither starts nor erases, and Escape backs out.
	await page.keyboard.press('j');
	expect(await game(page, (g) => g.title.asking && g.title.shown)).toBe(true);
	await page.keyboard.press('Escape');
	await expect(page.locator('#title-new')).toBeFocused();

	await page.locator('#title-new').click();
	await page.waitForTimeout(700);
	await Promise.all([page.waitForEvent('load'), page.locator('#title-erase').click()]);
	await expect(start(page)).toHaveText(/^Set out as /);
	await expect(page.locator('#title-new')).toHaveCount(0);
});

test('a gamepad moves between the buttons, backs out of the question and starts', async ({ page }) => {
	await page.addInitScript(() => {
		const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
		const pad = { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
		navigator.getGamepads = () => [pad as unknown as Gamepad];
		(window as unknown as { __titlePad: typeof pad }).__titlePad = pad;
	});
	const tap = (button: number) =>
		page.evaluate(async (i) => {
			const pad = (window as unknown as { __titlePad: { buttons: { pressed: boolean }[] } }).__titlePad;
			const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
			await frames();
			pad.buttons[i]!.pressed = true;
			await frames();
			pad.buttons[i]!.pressed = false;
			await frames();
		}, button);
	await reopen(page, 'title-pad');
	await tap(15);
	await tap(15);
	await expect(page.locator('#title-new')).toBeFocused();
	await tap(0);
	await expect(page.locator('#title-keep')).toBeFocused();
	await tap(1);
	await expect(page.locator('#title-new')).toBeFocused();
	expect(await waiting(page)).toBe(true);
	await tap(9);
	await began(page);
	// Start began the game: it is not also the pause button.
	expect(await game(page, (g) => g.paused)).toBe(false);
});

test('?skipIntro=1 goes straight to play', async ({ page }) => {
	await bootGame(page, 'title-skip', 'renderer=none');
	expect(await game(page, (g) => g.title.shown)).toBe(false);
	await expect(page.locator('#title-screen')).toHaveCount(0);
});

for (const [name, width, height, textScale] of [
	['a phone', 844, 390, 1],
	['a phone at 200% text', 844, 390, 2],
	['the smallest phone at 200% text', 568, 320, 2],
	['a desktop at 200% text', 1280, 720, 2],
] as const) {
	test(`every button is on screen and big enough on ${name}`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await reopen(page, `title-fit-${width}-${textScale}`);
		await page.evaluate((scale) => window.__game!.do('setSettings', { textScale: scale }), textScale);
		for (const asking of [false, true]) {
			if (asking) await page.locator('#title-new').click();
			for (const button of await page.locator('#title-screen button:visible').all()) {
				const box = (await button.boundingBox())!;
				const label = `${await button.textContent()}`;
				expect(box.height, label).toBeGreaterThanOrEqual(44);
				expect(box.x, label).toBeGreaterThanOrEqual(0);
				expect(box.y, label).toBeGreaterThanOrEqual(0);
				expect(box.x + box.width, label).toBeLessThanOrEqual(width);
				expect(box.y + box.height, label).toBeLessThanOrEqual(height);
			}
		}
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});
}

test('time spent on the title says nothing about how fast the game draws', async ({ page }) => {
	test.slow();
	await open(page, 'title-quality', 'fresh=1&quality=auto');
	await expect.poll(() => game(page, (g) => g.title.painted), { timeout: 45_000 }).toBe(true);
	const framesSeen = () => page.evaluate(() => (window.__game as unknown as { quality: { framesSeen: number } }).quality.framesSeen);
	await page.waitForTimeout(500);
	expect(await framesSeen()).toBe(0);
	await start(page).click();
	await began(page);
	await expect.poll(framesSeen).toBeGreaterThan(0);
});

test('the painting comes up, and stands still under reduced motion', async ({ page }) => {
	test.slow();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, 'title-paint', 'fresh=1');
	await expect.poll(() => game(page, (g) => g.title.painted), { timeout: 45_000 }).toBe(true);
	await page.waitForTimeout(500);
	const one = await page.screenshot();
	await page.waitForTimeout(700);
	expect((await page.screenshot()).equals(one)).toBe(true);
});
