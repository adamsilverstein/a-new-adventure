import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

/** #404: the menu footer keeps its height when the device changes, so a mouse press with a pad active lands. */

const MEDIA = 'docs/pr-media/404';
/** PR shots, named for the build they show: `PR_MEDIA=after npx playwright test menu-footer -g "as tall"`. */
const shoot = (page: Page, name: string) => (process.env.PR_MEDIA ? page.screenshot({ path: `${MEDIA}/${process.env.PR_MEDIA}-${name}.png` }).then(() => undefined) : Promise.resolve());
/** The menu is DOM, so skip WebGL unless taking shots. */
const RENDERER = process.env.PR_MEDIA ? '' : 'renderer=none';

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());

/** A fake pad, driven through `__pad`. */
async function addPad(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
}

async function tap(page: Page, button: number): Promise<void> {
	for (const pressed of [true, false]) {
		await page.evaluate(
			([b, p]) =>
				new Promise((done) => {
					(window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[b as number].pressed = p as boolean;
					requestAnimationFrame(() => requestAnimationFrame(done));
				}),
			[button, pressed],
		);
	}
}

/** Where the menu's parts sit, and what is under the pointer. */
const layout = (page: Page, x: number, y: number) =>
	page.evaluate(
		([px, py]) => {
			const top = (sel: string) => Math.round(document.querySelector(sel)!.getBoundingClientRect().top);
			return {
				device: document.querySelector<HTMLElement>('#pause-controls')!.dataset.device,
				footerTop: top('.ana-menu-foot'),
				buttonTop: top('#kingdom-new'),
				under: document.elementFromPoint(px!, py!)?.id ?? '',
			};
		},
		[x, y],
	);

// 100% and 125% keep the hints in the footer at 720p; 200% moves them to the end of the panel.
for (const textScale of [1, 1.25, 2]) {
	test(`a mouse press with the pad active lands on New kingdom at ${textScale * 100}% text, though the keyboard footer is taller`, async ({ page }) => {
		await addPad(page);
		await bootGame(page, `menu-footer-${textScale * 100}`, RENDERER);
		// Stands in for fonts that draw the keyboard's controls taller than the pad's, as the Linux container's did.
		await page.addStyleTag({ content: '.ana-foot-controls[data-device="keyboard"] { font-size: 1.6em; }' });
		await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
		await tap(page, 9);
		await expect(page.locator('#settings-menu')).toBeVisible();

		// The button's foot on the panel's foot, the pointer just inside it: the first thing a taller footer covers.
		const button = page.locator('#kingdom-new');
		await button.evaluate((el) => el.scrollIntoView({ block: 'end' }));
		const box = (await button.boundingBox())!;
		const x = box.x + box.width / 2;
		const y = box.y + box.height - 3;
		await page.mouse.move(x, y);
		const before = await layout(page, x, y);
		expect(before.device).toBe('gamepad');
		expect(before.under).toBe('kingdom-new');

		await page.mouse.down();
		const pressed = await layout(page, x, y);
		await page.mouse.up();

		// The press swapped the hints for the keyboard's, and nothing moved under the pointer.
		expect(pressed.device).toBe('keyboard');
		expect(pressed).toEqual({ ...before, device: 'keyboard' });
		await expect(page.locator('#kingdom-confirm')).toBeVisible();
	});
}

test('the footer is as tall for the pad as for the keyboard, and only the hints for the device in use are in the menu', async ({ page }) => {
	await addPad(page);
	await bootGame(page, 'menu-footer-steady', RENDERER);
	await tap(page, 9);
	await expect(page.locator('#settings-menu')).toBeVisible();
	const height = () => page.locator('.ana-menu-foot').evaluate((el) => el.getBoundingClientRect().height);
	const pad = await height();
	await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'gamepad');
	await shoot(page, 'pad');
	await page.keyboard.press('ArrowDown');
	await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'keyboard');
	await shoot(page, 'keyboard');
	expect(await height()).toBe(pad);
	// Back to the pad: d-pad down.
	await tap(page, 13);
	await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'gamepad');
	expect(await height()).toBe(pad);

	// The room is held by a measured height, not by a second set of hints: only the pad's are in the menu.
	await expect(page.locator('#settings-menu')).toContainText('Left stick');
	await expect(page.locator('#settings-menu')).not.toContainText('Arrow keys move and switch tabs');
});
