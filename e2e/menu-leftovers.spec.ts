import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { bootGame } from './game';

/**
 * #457: leftovers from the touch menu (#454). Fingers are raw touch events (`Input.dispatchTouchEvent`). Everything
 * read here is DOM and settings, so each test boots with `renderer=none`.
 */
type Hook = {
	paused: boolean;
	settings: Record<string, number> & { bindings: { keyboard: Record<string, string[]> } };
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	ctx: { bus: { on(type: string, fn: () => void): void }; input: { device: string } };
};
type Point = { x: number; y: number };
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const PHONE = { width: 844, height: 390 };
const TAP = 44;
const menu = (page: Page) => page.locator('#settings-menu');
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function boot(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
}

async function openMenu(page: Page): Promise<void> {
	await page.evaluate(() => window.__game!.do('openMenu'));
	await expect(menu(page)).toBeVisible();
}

const centre = async (page: Page, selector: string): Promise<Point> => {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

async function tap(page: Page, cdp: CDPSession, at: Point): Promise<void> {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await frames(page);
}

test.beforeEach(async ({ page }) => {
	// Boots the game; slow on a busy machine.
	test.slow();
	// A gamepad on the desk of whoever runs this is read by headless Chromium, and would take the device from touch.
	await page.addInitScript(() => Object.defineProperty(navigator, 'getGamepads', { value: () => [] }));
});

test.describe('on a phone', () => {
	test.use({ hasTouch: true, viewport: PHONE });

	test('a tapped tab keeps no hover border', async ({ page }) => {
		await boot(page, 'leftovers-tab');
		await openMenu(page);
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, await centre(page, '#tab-family'));
		await expect(page.locator('#panel-family')).toBeVisible();
		await tap(page, cdp, await centre(page, '#tab-settings'));
		await expect(page.locator('#panel-settings')).toBeVisible();
		// The pointer is still over the tab it tapped: a hover rule would draw its border.
		for (const id of ['#tab-family', '#tab-settings']) {
			const top = await page.locator(id).evaluate((el) => getComputedStyle(el).borderTopColor);
			expect(top, `${id} top border`).toBe('rgba(0, 0, 0, 0)');
		}
	});

	test('"Reset controls" is away with the binding rows, and back for a key', async ({ page }) => {
		await boot(page, 'leftovers-reset');
		await openMenu(page);
		await expect(page.locator('.ana-controls')).toBeHidden();
		await expect(page.locator('#reset-controls')).toBeHidden();
		// "Reset all settings" stays: it resets what a finger can change.
		await expect(page.getByRole('button', { name: 'Reset all settings' })).toBeVisible();
		await page.keyboard.press('ArrowDown');
		await expect(page.locator('#reset-controls')).toBeAttached();
		await expect.poll(() => page.locator('#reset-controls').isHidden()).toBe(false);
	});

	test('the newer-save notice has a thumb-sized button', async ({ page }) => {
		await boot(page, 'leftovers-stale');
		await game(page, (g) => g.emit('kingdom:stale', { kingdomId: 'leftovers-stale' }));
		const button = page.locator('#stale-load');
		await expect(button).toBeVisible();
		const box = (await button.boundingBox())!;
		expect(box.width).toBeGreaterThanOrEqual(TAP);
		expect(box.height).toBeGreaterThanOrEqual(TAP);
	});

	test('a slide still held when the menu closes saves and applies nothing after the close', async ({ page }) => {
		await boot(page, 'leftovers-slide');
		await openMenu(page);
		const slider = page.locator('#setting-textScale');
		await slider.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const before = { value: await slider.inputValue(), scale: await game(page, (g) => g.settings.textScale) };
		await page.evaluate(() => {
			const w = window as unknown as { __changes: number };
			w.__changes = 0;
			(window.__game as unknown as Hook).ctx.bus.on('settings:changed', () => w.__changes++);
		});
		const cdp = await page.context().newCDPSession(page);
		const box = (await slider.boundingBox())!;
		const from = { x: box.x + box.width * 0.1, y: box.y + box.height / 2 };
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...from }] });
		for (let i = 1; i <= 8; i++) {
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + (box.width * 0.85 * i) / 8, y: from.y }] });
			await frames(page);
		}
		// The slide shows while the finger is down; nothing is saved yet.
		expect(await slider.inputValue()).not.toBe(before.value);
		// A second input closes the menu under the finger, then the finger lifts.
		await page.keyboard.press('Escape');
		await expect(menu(page)).toBeHidden();
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await frames(page);
		await frames(page);
		expect(await game(page, (g) => g.settings.textScale)).toBe(before.scale);
		expect(await page.evaluate(() => (window as unknown as { __changes: number }).__changes)).toBe(0);
		// And the slider shows the saved value when the menu opens again.
		await openMenu(page);
		expect(await slider.inputValue()).toBe(before.value);
	});
});

test.describe('with a mouse and keys', () => {
	test("hovering the heir's room on the map keeps its 'you are here' border", async ({ page }) => {
		await boot(page, 'leftovers-map-hover');
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		const here = page.locator('.map-room[aria-current]');
		await expect(here).toBeVisible();
		const border = () => here.evaluate((el) => getComputedStyle(el).borderTopColor);
		const before = await border();
		// The hover border is the muted grey; the heir's room keeps its own.
		const muted = await page.locator('#settings-menu').evaluate((el) => {
			const probe = document.createElement('span');
			probe.style.color = getComputedStyle(el).getPropertyValue('--menu-muted');
			el.append(probe);
			const c = getComputedStyle(probe).color;
			probe.remove();
			return c;
		});
		expect(before).not.toBe(muted);
		await here.hover();
		expect(await here.evaluate((el) => el.matches(':hover'))).toBe(true);
		expect(await border()).toBe(before);
		// An ordinary button still shows the hover.
		await page.locator('#tab-family').hover();
		expect(await page.locator('#tab-family').evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(muted);
	});

	test('removing a binding chip leaves focus in the menu, where the arrow keys still move it', async ({ page }) => {
		await boot(page, 'leftovers-chip');
		await openMenu(page);
		await game(page, (g) => g.do('setSettings', { bindings: { ...g.settings.bindings, keyboard: { ...g.settings.bindings.keyboard, attack: ['KeyJ', 'KeyZ', 'Mouse0'] } } }));
		const chip = page.locator('#bind-keyboard-attack-KeyZ');
		await chip.focus();
		await page.keyboard.press('Enter');
		await expect(chip).toHaveCount(0);
		const focused = () => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName);
		// The next chip in the row takes focus.
		expect(await focused()).toBe('bind-keyboard-attack-Mouse0');
		await page.keyboard.press('ArrowDown');
		const next = await focused();
		expect(next).not.toBe('BODY');
		expect(next).not.toBe('bind-keyboard-attack-Mouse0');

		// The last chip in a row hands focus to the row's Add button.
		await page.locator('#bind-keyboard-attack-Mouse0').focus();
		await page.keyboard.press('Enter');
		expect(await focused()).toBe('bind-keyboard-attack-add');
	});
});
