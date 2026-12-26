import type { Page } from '@playwright/test';
import { threeGenerations } from '../src/systems/settings/fixtures';
import { addFinePointer, bootGame, expect, gotoGame, test } from './game';

/**
 * The arrow keys walk the pause menu like the d-pad: up and down leave a slider or a checkbox as they found it, and
 * left and right set a slider. Down used to lower the game speed, and save it.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());

const focus = (page: Page) =>
	page.evaluate(() => {
		const e = document.activeElement as HTMLElement;
		return { id: e.id || e.textContent || '', type: e instanceof HTMLInputElement ? e.type : null };
	});
const settings = (page: Page) => page.evaluate(() => structuredClone(window.__game!.settings));
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function openMenu(page: Page): Promise<void> {
	await page.keyboard.press('Escape');
	await expect(page.locator('#menu-resume')).toBeFocused();
}

/** Presses `step` until focus is back on Resume, and returns what it passed. */
async function walk(page: Page, step: () => Promise<void>): Promise<{ id: string; type: string | null }[]> {
	const passed = [];
	for (let i = 0; i < 100; i++) {
		await step();
		const at = await focus(page);
		if (at.id === 'menu-resume') return passed;
		passed.push(at);
	}
	throw new Error(`never came back to Resume; last on ${JSON.stringify(passed.at(-1))}`);
}

test('down and up walk past every slider and checkbox in Settings without changing one, as the d-pad does', async ({ page }) => {
	await bootGame(page, 'menu-arrows-walk', 'renderer=none');
	const before = await settings(page);
	await openMenu(page);
	const down = await walk(page, () => page.keyboard.press('ArrowDown'));
	const inputs = await page.locator('#panel-settings input').evaluateAll((all) => all.filter((e) => !(e as HTMLInputElement).disabled && !e.closest('[hidden]')).map((e) => ({ id: e.id, type: (e as HTMLInputElement).type })));
	expect(new Set(inputs.map((i) => i.type))).toEqual(new Set(['range', 'checkbox']));
	expect(down.filter((e) => e.type)).toEqual(inputs);
	const up = await walk(page, () => page.keyboard.press('ArrowUp'));
	expect(up).toEqual([...down].reverse());
	expect(await settings(page)).toEqual(before);

	await page.evaluate(() => {
		const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
		window.__pads!.push({ id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons });
	});
	const pad = await walk(page, async () => {
		for (const pressed of [true, false]) {
			await page.evaluate((d) => void ((window.__pads![0] as { buttons: { pressed: boolean }[] }).buttons[13]!.pressed = d), pressed);
			await frames(page);
		}
	});
	expect(pad).toEqual(down);
	expect(await settings(page)).toEqual(before);
});

test('left and right still set the game speed, and up and down leave it there through a reload', async ({ page }) => {
	await bootGame(page, 'menu-arrows-speed', 'renderer=none');
	await openMenu(page);
	await page.keyboard.press('ArrowDown');
	const speed = page.locator('#setting-gameSpeed');
	await expect(speed).toBeFocused();
	const saved = async () => (await settings(page)).gameSpeed;
	expect(await saved()).toBe(1);
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('ArrowLeft');
	expect(await saved()).toBeCloseTo(0.9);
	await page.keyboard.press('ArrowRight');
	expect(await saved()).toBeCloseTo(0.95);
	await expect(speed).toBeFocused();
	for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
	await expect(speed).not.toBeFocused();
	expect(await saved()).toBeCloseTo(0.95);
	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=menu-arrows-speed&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true);
	expect(await saved()).toBeCloseTo(0.95);
});

test('no page key, and no arrow with Ctrl, Alt or Cmd, changes a slider that has focus', async ({ page }) => {
	await bootGame(page, 'menu-arrows-page-keys', 'renderer=none');
	await openMenu(page);
	// Halfway, so a step either way would show.
	const middle = await page.locator('#panel-settings input[type=range]').evaluateAll((all) =>
		all.map((e) => {
			const input = e as HTMLInputElement;
			input.value = String((Number(input.min) + Number(input.max)) / 2);
			input.dispatchEvent(new Event('input', { bubbles: true }));
			input.dispatchEvent(new Event('change', { bubbles: true }));
			return input.id;
		}),
	);
	expect(middle.length).toBeGreaterThan(3);
	const before = await settings(page);
	const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
	const pages = ['PageUp', 'PageDown', 'Home', 'End'];
	const keys = [...pages, ...pages.map((k) => `Shift+${k}`), ...['Control', 'Alt', 'Meta'].flatMap((m) => [...arrows, ...pages].map((k) => `${m}+${k}`))];
	const changed: string[] = [];
	for (const id of middle) {
		const slider = page.locator(`#${id}`);
		await slider.focus();
		for (const key of keys) {
			const was = await slider.inputValue();
			await page.keyboard.press(key);
			if ((await slider.inputValue()) !== was) changed.push(`${id} ${key}`);
			await expect(slider, `after ${key}`).toBeFocused();
		}
	}
	expect(changed).toEqual([]);
	expect(await settings(page)).toEqual(before);
	// On purpose still works.
	const speed = page.locator('#setting-gameSpeed');
	await speed.focus();
	await page.keyboard.press('ArrowRight');
	expect((await settings(page)).gameSpeed).toBeGreaterThan(before.gameSpeed as number);
});

test('the page keys scroll the settings from a slider as they do from a checkbox', async ({ page }) => {
	await bootGame(page, 'menu-arrows-scroll', 'renderer=none');
	await openMenu(page);
	const panel = page.locator('#panel-settings');
	/** Where each key leaves the list, starting halfway down it. */
	const from = async (on: string) => {
		const ends: Record<string, number> = {};
		for (const key of ['PageUp', 'PageDown', 'Home', 'End']) {
			await page.locator(on).first().focus();
			await panel.evaluate((e) => void (e.scrollTop = (e.scrollHeight - e.clientHeight) / 2));
			const start = await panel.evaluate((e) => e.scrollTop);
			await page.keyboard.press(key);
			// A browser's own scroll is eased: wait until it has moved and come to rest.
			await expect.poll(() => panel.evaluate((e) => e.scrollTop)).not.toBe(start);
			await panel.evaluate(async (e) => {
				for (let last = -1, still = 0; still < 10; still = e.scrollTop === last ? still + 1 : 0) {
					last = e.scrollTop;
					await new Promise((r) => requestAnimationFrame(r));
				}
			});
			ends[key] = await panel.evaluate((e) => Math.round(e.scrollTop));
		}
		return ends;
	};
	const checkbox = await from('#panel-settings input[type=checkbox]');
	const slider = await from('#setting-gameSpeed');
	// How much of a page a browser keeps in view differs by system, so not to the pixel.
	const near = (await panel.evaluate((e) => e.clientHeight)) / 10;
	for (const [key, at] of Object.entries(checkbox)) expect(Math.abs(slider[key]! - at), `${key}: ${slider[key]} from a slider, ${at} from a checkbox`).toBeLessThan(near);
	expect((await settings(page)).gameSpeed).toBe(1);
});

test.describe('with a touch screen and keys', () => {
	// An iPad's size. On a shorter screen the browser's scroll anchoring makes up the difference and hides a short scroll.
	test.use({ hasTouch: true, viewport: { width: 768, height: 1024 } });

	test('End from a slider reaches the bottom on the first press after a tap, which brings the binding tables back', async ({ page }) => {
		await addFinePointer(page);
		await bootGame(page, 'menu-arrows-touch', 'renderer=none');
		await openMenu(page);
		const dialog = page.locator('.ana-menu');
		await page.locator('#settings-title').tap();
		await expect(dialog).toHaveAttribute('data-device', 'touch');
		const panel = page.locator('#panel-settings');
		const short = await panel.evaluate((e) => e.scrollHeight);
		await page.locator('#setting-gameSpeed').focus();
		await page.keyboard.press('End');
		await expect(dialog).toHaveAttribute('data-device', 'keyboard');
		const { left, height } = await panel.evaluate((e) => ({ left: e.scrollHeight - e.clientHeight - e.scrollTop, height: e.scrollHeight }));
		expect(height).toBeGreaterThan(short);
		expect(left).toBeLessThan(2);
	});
});

test('up and down walk the heirs on the Family tab and the rooms on the Map tab, and left and right switch tabs', async ({ page }) => {
	const kingdom = 'menu-arrows-tabs';
	await page.addInitScript(([k, save]) => localStorage.setItem(`ana:kingdom:${k}`, save!), [kingdom, JSON.stringify(threeGenerations(kingdom))] as const);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await openMenu(page);
	const press = async (key: string, on: string) => {
		await page.keyboard.press(key);
		await expect(page.locator(on), `after ${key}`).toBeFocused();
	};
	await press('ArrowRight', '#family-1');
	await press('ArrowDown', '#family-2');
	await press('ArrowDown', '#family-3');
	await press('ArrowUp', '#family-2');
	await press('ArrowRight', '#map-village');
	await press('ArrowUp', '#map-market-street');
	await press('ArrowDown', '#map-village');
});

test("on a small phone at 200% text, down reads an heir's card and their letter to the end before the next heir (#634)", async ({ page }) => {
	const kingdom = 'menu-arrows-letter';
	const save = threeGenerations(kingdom);
	save.history[0]!.letter = 'I fell in the pot corridor. The corridor floor caved in where I fell. Dash across. The shop front on Market street fell in. Look behind it. The gauntlets are yours now.';
	await page.setViewportSize({ width: 568, height: 320 });
	await page.addInitScript(
		([k, save]) => {
			localStorage.setItem(`ana:kingdom:${k}`, save!);
			localStorage.setItem('ana:settings', JSON.stringify({ textScale: 2 }));
		},
		[kingdom, JSON.stringify(save)] as const,
	);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate(() => window.__game!.do('openMenu', 'family'));
	await page.locator('#family-1').focus();
	// How far the foot of the letter is below the list, each time down is pressed, until the next heir has the focus.
	const below: number[] = [];
	for (let i = 0; i < 20 && (await page.locator('#family-1').evaluate((e) => e === document.activeElement)); i++) {
		below.push(await page.locator('#family-1 .family-letter').evaluate((e) => Math.round(e.getBoundingClientRect().bottom - e.closest('.ana-menu-body')!.getBoundingClientRect().bottom)));
		await page.keyboard.press('ArrowDown');
	}
	expect(below[0], 'the letter starts out of view').toBeGreaterThan(0);
	expect(below.at(-1), 'and has been read to its foot').toBeLessThanOrEqual(0);
	await expect(page.locator('#family-2')).toBeFocused();
});
