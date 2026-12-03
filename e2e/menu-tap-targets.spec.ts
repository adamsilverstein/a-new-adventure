import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { addFinePointer } from './game';

/**
 * #427: on touch the pause menu's controls are at least 44 px each way, the binding rows are away, and a drag
 * that starts on a slider scrolls the panel. Fingers are raw touch events (`Input.dispatchTouchEvent`).
 *
 * Everything read here is DOM, so each test boots with `renderer=none`. Shots keep the renderer:
 * `CAPTURE=after npx playwright test e2e/menu-tap-targets.spec.ts` (or `CAPTURE=before` on main, with this spec copied over).
 */
const MEDIA = 'docs/pr-media/427';
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : '&renderer=none';

type Hook = { do(action: string, ...args: unknown[]): unknown; settings: Record<string, number>; ctx: { bus: { on(type: string, fn: () => void): void }; input: { device: string }; entities: { player: { controllable: boolean } | null } } };
type Pad = { connected: boolean; index: number; id: string; mapping: string; axes: number[]; buttons: { pressed: boolean; touched: boolean; value: number }[]; timestamp: number };
type Point = { x: number; y: number };
type Size = { name: string; width: number; height: number };
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const SE = { width: 667, height: 375 };
const PHONE = { width: 844, height: 390 };
const TABLET = { width: 1180, height: 820 };
const DESKTOP = { width: 1280, height: 720 };
/** The least a thumb can hit, each way. */
const TAP = 44;
const TABS = ['settings', 'family', 'map'] as const;

const menu = (page: Page) => page.locator('#settings-menu');
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const openMenu = async (page: Page, tab?: string) => {
	await page.evaluate((t) => window.__game!.do('openMenu', t), tab);
	await expect(menu(page)).toBeVisible();
};

/** A gamepad on the desk of whoever runs this is read by headless Chromium (#448). The list starts empty; a test may add a pad. */
async function stubPads(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const pads: unknown[] = [];
		Object.defineProperty(navigator, 'getGamepads', { value: () => pads });
		(window as unknown as { __pads: unknown[] }).__pads = pads;
	});
}

/** One press and release of pad button `index`, each seen by a poll. */
async function padTap(page: Page, index: number): Promise<void> {
	for (const pressed of [true, false]) {
		await page.evaluate(
			([i, on]) => {
				const pads = (window as unknown as { __pads: Pad[] }).__pads;
				pads[0] ??= { connected: true, index: 0, id: 'test pad', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), timestamp: 0 };
				pads[0].buttons[i as number] = { pressed: on as boolean, touched: on as boolean, value: on ? 1 : 0 };
			},
			[index, pressed] as const,
		);
		await frames(page);
	}
}

/** A five-generation kingdom: a full family tree, and a map across the village, the forest and the river. */
async function boot(page: Page, kingdom: string): Promise<void> {
	const save = twoRegions(kingdom);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await page.goto(`/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false)).toBe(true);
}

const centre = async (page: Page, selector: string): Promise<Point> => {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** A finger down and up at `at`. */
async function tap(page: Page, cdp: CDPSession, at: Point): Promise<void> {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await frames(page);
}

/** A finger down at the first point, dragged through the rest in turn and lifted. */
async function drag(page: Page, cdp: CDPSession, from: Point, ...path: Point[]): Promise<void> {
	const steps = 8;
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...from }] });
	let last = from;
	for (const to of path) {
		for (let i = 1; i <= steps; i++) {
			const at = { x: last.x + ((to.x - last.x) * i) / steps, y: last.y + ((to.y - last.y) * i) / steps };
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, ...at }] });
			await frames(page);
		}
		last = to;
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await frames(page);
}

/** Counts every settings change from here on: a save, and a new volume for audio/. */
const countChanges = (page: Page) =>
	game(page, (g) => {
		const w = window as unknown as { __changes: number };
		w.__changes = 0;
		g.ctx.bus.on('settings:changed', () => w.__changes++);
	});
const changes = (page: Page) => page.evaluate(() => (window as unknown as { __changes: number }).__changes);

/** The size of everything on screen that matches `selector` in the menu, named for the failure message. */
const sizes = (page: Page, selector: string): Promise<Size[]> =>
	menu(page).evaluate(
		(root, sel) =>
			[...root.querySelectorAll<HTMLElement>(sel)]
				.filter((el) => el.getClientRects().length > 0)
				.map((el) => {
					const box = el.getBoundingClientRect();
					return { name: el.id || el.textContent || el.tagName, width: Math.round(box.width * 10) / 10, height: Math.round(box.height * 10) / 10 };
				}),
		selector,
	);

function expectTappable(found: Size[], what: string, count?: number): void {
	if (count === undefined) expect(found.length, `some ${what} on screen`).toBeGreaterThan(0);
	else expect(found.length, `${what} on screen`).toBe(count);
	for (const { name, width, height } of found) {
		expect(width, `${what} "${name}" is ${width} wide`).toBeGreaterThanOrEqual(TAP);
		expect(height, `${what} "${name}" is ${height} high`).toBeGreaterThanOrEqual(TAP);
	}
}

/** How far each tab's panel can scroll sideways. */
async function sideways(page: Page): Promise<Record<string, number>> {
	const out: Record<string, number> = {};
	const cdp = await page.context().newCDPSession(page);
	for (const tab of TABS) {
		await tap(page, cdp, await centre(page, `#tab-${tab}`));
		await expect(page.locator(`#panel-${tab}`)).toBeVisible();
		out[tab] = await page.locator(`#panel-${tab}`).evaluate((el) => el.scrollWidth - el.clientWidth);
	}
	return out;
}

/** PR shots, only when asked: they land in tracked docs/pr-media. */
const shoot = (page: Page, name: string) => (CAPTURE ? page.screenshot({ path: `${MEDIA}/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());
/** The menu alone, with no frame of the game behind it, to compare two builds byte for byte: `COMPARE=dir` says where. */
const shootMenu = (page: Page, name: string) => (process.env.COMPARE ? menu(page).screenshot({ path: `${process.env.COMPARE}/${CAPTURE}-${name}.png` }).then(() => undefined) : Promise.resolve());

test.beforeEach(async ({ page }) => {
	// Boots the game; slow on a busy machine.
	test.slow();
	await stubPads(page);
});

test.describe('on a phone in landscape, 667x375', () => {
	test.use({ hasTouch: true, viewport: SE });

	test('the tabs, Resume, the sliders, the switches and the buttons are each 44 px or more both ways', async ({ page }) => {
		await boot(page, 'tap-targets-settings');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('touch');
		await openMenu(page);
		expectTappable(await sizes(page, '[role="tab"]'), 'tab', 3);
		expectTappable(await sizes(page, '#menu-resume'), 'Resume', 1);
		// Screen shake is on, so its strength slider shows too.
		expectTappable(await sizes(page, 'input[type="range"]'), 'slider', 7);
		expectTappable(await sizes(page, 'input[type="checkbox"]'), 'switch', 4);
		// Reset all, Playtest and New kingdom. No binding chip is among them, nor Reset controls (#457).
		expectTappable(await sizes(page, '#panel-settings button'), 'button', 4);

		// New kingdom's question, reached as a thumb reaches it.
		const cdp = await page.context().newCDPSession(page);
		await page.locator('#kingdom-new').scrollIntoViewIfNeeded();
		await tap(page, cdp, await centre(page, '#kingdom-new'));
		await expect(page.locator('#kingdom-keep')).toBeFocused();
		expectTappable(await sizes(page, '#kingdom-confirm button'), 'New kingdom button', 2);
		await tap(page, cdp, await centre(page, '#kingdom-keep'));
		await expect(page.locator('#kingdom-new')).toBeVisible();
	});

	test('every room on the map is 44 px or more both ways, and a tap picks it', async ({ page }) => {
		await boot(page, 'tap-targets-map');
		await openMenu(page, 'map');
		const rooms = await sizes(page, '.map-room');
		expect(rooms.length).toBeGreaterThan(8);
		expectTappable(rooms, 'room');
		expectTappable(await sizes(page, '[role="tab"]'), 'tab', 3);

		const cdp = await page.context().newCDPSession(page);
		await page.locator('#map-market-street').scrollIntoViewIfNeeded();
		await tap(page, cdp, await centre(page, '#map-market-street'));
		await expect(page.locator('#map-market-street')).toBeFocused();
		await expect(page.locator('#map-detail')).toContainText('Market street');
	});

	test('the keyboard and gamepad binding rows are away while the device is touch, and back for a key', async ({ page }) => {
		await boot(page, 'tap-targets-bindings');
		await openMenu(page);
		await expect(menu(page)).toHaveAttribute('data-device', 'touch');
		await expect(page.locator('.ana-bindings')).toHaveCount(2);
		for (const table of await page.locator('.ana-bindings').all()) await expect(table).toBeHidden();
		expect(await sizes(page, '.ana-chip, .ana-add')).toEqual([]);
		// Most of the scrolling goes with them.
		const touchScroll = await page.locator('#panel-settings').evaluate((el) => el.scrollHeight);

		await page.keyboard.press('ArrowDown');
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');
		await expect(page.locator('#bind-keyboard-attack-add')).toBeVisible();
		expect(await page.locator('#panel-settings').evaluate((el) => el.scrollHeight)).toBeGreaterThan(touchScroll + 400);
		// Back to its keyboard and mouse size.
		expect((await sizes(page, '#menu-resume'))[0].height).toBe(36);

		// A tap lands on what it was aimed at: the layout changes after it, not under the finger.
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, await centre(page, '#tab-family'));
		await expect(page.locator('#panel-family')).toBeVisible();
		await expect(menu(page)).toHaveAttribute('data-device', 'touch');
		expectTappable(await sizes(page, '[role="tab"]'), 'tab', 3);
		await tap(page, cdp, await centre(page, '#tab-settings'));
		await expect(page.locator('#bind-keyboard-attack-add')).toBeHidden();
	});

	test('a drag that starts on a slider scrolls the panel and leaves the slider alone, and a slider still drags', async ({ page }) => {
		await boot(page, 'tap-targets-drag');
		await openMenu(page);
		const panel = page.locator('#panel-settings');
		const slider = page.locator('#setting-musicVolume');
		// Low enough in the panel that a drag up has somewhere to go.
		await slider.evaluate((el) => el.scrollIntoView({ block: 'end' }));
		const before = { scroll: await panel.evaluate((el) => el.scrollTop), value: await slider.inputValue(), settings: await game(page, (g) => g.settings.musicVolume) };
		const cdp = await page.context().newCDPSession(page);
		const box = (await slider.boundingBox())!;
		// Off the thumb, where a tap would jump the slider.
		const from = { x: box.x + box.width * 0.2, y: box.y + box.height / 2 };
		await drag(page, cdp, from, { x: from.x + 4, y: from.y - 90 });
		await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(before.scroll + 40);
		expect(await slider.inputValue(), 'the slider under the finger').toBe(before.value);
		expect(await game(page, (g) => g.settings.musicVolume)).toBe(before.settings);

		// Along the slider it is a drag of the slider, and the panel stays put.
		const scrolled = await panel.evaluate((el) => el.scrollTop);
		const now = (await slider.boundingBox())!;
		const thumb = { x: now.x + now.width * Number(before.value), y: now.y + now.height / 2 };
		await drag(page, cdp, thumb, { x: now.x + now.width * 0.25, y: thumb.y + 3 });
		await expect.poll(() => game(page, (g) => g.settings.musicVolume)).toBeLessThan(before.settings - 0.2);
		expect(await panel.evaluate((el) => el.scrollTop)).toBe(scrolled);

		// And a tap on it sets it there.
		await tap(page, cdp, { x: now.x + now.width * 0.9, y: thumb.y });
		await expect.poll(() => game(page, (g) => g.settings.musicVolume)).toBeGreaterThan(0.8);
	});

	// A browser's scroll slop is wider than any slide threshold of ours: the scroll can start after the slider has moved.
	for (const [name, path] of [
		['wobbles sideways first', [{ x: 10, y: 0 }, { x: 10, y: -90 }]],
		['runs at 45 degrees', [{ x: 80, y: -80 }]],
	] as const) {
		test(`a scroll from a slider that ${name} leaves it as it was, and saves nothing`, async ({ page }) => {
			await boot(page, `tap-targets-scroll-${path.length}`);
			await openMenu(page);
			const panel = page.locator('#panel-settings');
			const slider = page.locator('#setting-musicVolume');
			await slider.evaluate((el) => el.scrollIntoView({ block: 'end' }));
			const before = { scroll: await panel.evaluate((el) => el.scrollTop), value: await slider.inputValue(), text: await page.locator('#setting-musicVolume-value').textContent() };
			await countChanges(page);
			const cdp = await page.context().newCDPSession(page);
			const box = (await slider.boundingBox())!;
			const from = { x: box.x + box.width * 0.2, y: box.y + box.height / 2 };
			await drag(page, cdp, from, ...path.map((p) => ({ x: from.x + p.x, y: from.y + p.y })));
			await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(before.scroll + 40);
			expect(await slider.inputValue(), 'the slider under the finger').toBe(before.value);
			expect(await page.locator('#setting-musicVolume-value').textContent()).toBe(before.text);
			expect(await game(page, (g) => g.settings.musicVolume)).toBe(Number(before.value));
			expect(await changes(page), 'nothing saved or sounded on the way').toBe(0);
		});
	}

	test('after a key, with the keyboard\'s layout up, a finger\'s scroll from a slider still leaves it alone, and a slide sets it', async ({ page }) => {
		await boot(page, 'tap-targets-scroll-keys');
		await openMenu(page);
		await page.keyboard.press('ArrowDown');
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');
		const panel = page.locator('#panel-settings');
		const slider = page.locator('#setting-musicVolume');
		await slider.evaluate((el) => el.scrollIntoView({ block: 'end' }));
		const before = { scroll: await panel.evaluate((el) => el.scrollTop), value: await slider.inputValue() };
		await countChanges(page);
		const cdp = await page.context().newCDPSession(page);
		const box = (await slider.boundingBox())!;
		const from = { x: box.x + box.width * 0.2, y: box.y + box.height / 2 };
		await drag(page, cdp, from, { x: from.x + 4, y: from.y - 90 });
		await expect.poll(() => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(before.scroll + 40);
		expect(await slider.inputValue(), 'the slider under the finger').toBe(before.value);
		expect(await game(page, (g) => g.settings.musicVolume)).toBe(Number(before.value));
		expect(await changes(page)).toBe(0);
		// The scroll was no tap: the layout is still the keyboard's.
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');

		const now = (await slider.boundingBox())!;
		const thumb = { x: now.x + now.width * Number(before.value), y: now.y + now.height / 2 };
		await drag(page, cdp, thumb, { x: now.x + now.width * 0.25, y: thumb.y + 3 });
		await expect.poll(() => game(page, (g) => g.settings.musicVolume)).toBeLessThan(Number(before.value) - 0.2);
	});
});

for (const viewport of [SE, PHONE, TABLET]) {
	test.describe(`at ${viewport.width}x${viewport.height} with touch`, () => {
		test.use({ hasTouch: true, viewport });

		test('Settings, Family and Map never scroll sideways, and their targets are 44 px or more', async ({ page }) => {
			await boot(page, `tap-targets-sideways-${viewport.width}`);
			await openMenu(page);
			expect(await sideways(page)).toEqual({ settings: 0, family: 0, map: 0 });
			// Left on the Map tab.
			expectTappable(await sizes(page, '.map-room'), 'room');
			expectTappable(await sizes(page, '[role="tab"], #menu-resume'), 'tab or Resume', 4);
			expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
		});
	});
}

test.describe('with a mouse and keys at 1280x720', () => {
	test.use({ viewport: DESKTOP });

	test('nothing is sized for a thumb, and the binding rows are there', async ({ page }) => {
		await boot(page, 'tap-targets-desktop');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('keyboard');
		await openMenu(page);
		await expect(menu(page)).not.toHaveAttribute('data-device', 'touch');
		await expect(page.locator('#bind-keyboard-attack-add')).toBeVisible();
		await expect(page.locator('#bind-gamepad-attack-add')).toBeVisible();
		// The sizes the menu has always had at 100% text.
		const one = async (selector: string) => (await sizes(page, selector))[0];
		expect(await one('#menu-resume')).toMatchObject({ height: 36 });
		expect(await one('#tab-settings')).toMatchObject({ height: 36 });
		expect(await one('#setting-gameSpeed')).toMatchObject({ height: 33.3 });
		expect(await one('#setting-colourSafe')).toMatchObject({ width: 18.7, height: 18.7 });
		expect(await one('#kingdom-new')).toMatchObject({ height: 36 });
		expect((await one('.ana-add')).height).toBeLessThan(TAP);
		// A click keeps it so.
		await page.locator('#tab-map').click();
		await expect(menu(page)).not.toHaveAttribute('data-device', 'touch');
		// 4.2 em of row. To the pixel, not the tenth: a font that wraps a name differently is not this test's business.
		const room = (await one('#map-village')).height;
		expect(room).toBeCloseTo(67.2, 0);
		expect(await one('#tab-map')).toMatchObject({ height: 36 });

		// And so does a pad: d-pad down, then LB twice, back to Settings.
		await padTap(page, 13);
		await expect(menu(page)).toHaveAttribute('data-device', 'gamepad');
		expect((await one('#map-village')).height).toBe(room);
		await padTap(page, 4);
		await padTap(page, 4);
		await expect(page.locator('#bind-gamepad-attack-add')).toBeVisible();
		expect(await one('#menu-resume')).toMatchObject({ height: 36 });
		expect(await one('#setting-gameSpeed')).toMatchObject({ height: 33.3 });
		expect(await one('#setting-colourSafe')).toMatchObject({ width: 18.7, height: 18.7 });
	});
});

test.describe('on a laptop with a touch screen', () => {
	test.use({ hasTouch: true, viewport: DESKTOP });

	test('the menu is the keyboard\'s until a finger taps in it, and a click gives it back', async ({ page }) => {
		await addFinePointer(page);
		await boot(page, 'tap-targets-laptop');
		expect(await game(page, (g) => g.ctx.input.device)).toBe('keyboard');
		await openMenu(page);
		await expect(page.locator('#bind-keyboard-attack-add')).toBeVisible();
		expect((await sizes(page, '#menu-resume'))[0].height).toBe(36);

		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, await centre(page, '#settings-title'));
		await expect(menu(page)).toHaveAttribute('data-device', 'touch');
		await expect(page.locator('#bind-keyboard-attack-add')).toBeHidden();
		expectTappable(await sizes(page, '#menu-resume'), 'Resume', 1);

		// The click lands on the tab it was aimed at, and the keyboard's layout follows it.
		await page.locator('#tab-family').click();
		await expect(page.locator('#panel-family')).toBeVisible();
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');
		await page.locator('#tab-settings').click();
		await expect(page.locator('#bind-keyboard-attack-add')).toBeVisible();
		expect((await sizes(page, '#menu-resume'))[0].height).toBe(36);
	});

	test('a finger can still rebind: a tap in the binding rows leaves them up, and the next tap elsewhere takes them away', async ({ page }) => {
		await addFinePointer(page);
		await boot(page, 'tap-targets-rebind');
		await openMenu(page);
		const add = page.locator('#bind-keyboard-dash-add');
		const dash = () => game(page, (g) => (g.settings as unknown as { bindings: { keyboard: { dash: string[] } } }).bindings.keyboard.dash);
		const cdp = await page.context().newCDPSession(page);
		await add.scrollIntoViewIfNeeded();
		await tap(page, cdp, await centre(page, '#bind-keyboard-dash-add'));
		await expect(add).toHaveClass(/ana-capturing/);
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');
		await page.keyboard.press('KeyK');
		await expect.poll(dash).toContain('KeyK');
		await expect(page.locator('#settings-status')).toHaveText(/Dash/);

		// A tap on a chip takes that input away, and the rows are still there after it.
		await tap(page, cdp, await centre(page, '#bind-keyboard-dash-KeyK'));
		await expect.poll(dash).not.toContain('KeyK');
		await expect(add).toBeVisible();

		// The next tap elsewhere hides the row that had focus, and keys still work the menu.
		await add.focus();
		await tap(page, cdp, await centre(page, '#settings-title'));
		await expect(menu(page)).toHaveAttribute('data-device', 'touch');
		await expect(add).toBeHidden();
		expect(await page.evaluate(() => document.querySelector('#settings-menu')!.contains(document.activeElement))).toBe(true);
		await page.keyboard.press('ArrowRight');
		await expect(page.locator('#panel-family')).toBeVisible();
		await expect(menu(page)).toHaveAttribute('data-device', 'keyboard');
	});
});

/** PR media. Skipped unless CAPTURE names the build (`before` or `after`). */
test.describe('shots', () => {
	test.skip(!CAPTURE, 'only for PR media');
	// With the renderer on, in software GL.
	test.beforeEach(() => test.setTimeout(600_000));

	test.describe('phone', () => {
		test.use({ hasTouch: true, viewport: SE });

		test('each tab at 667x375', async ({ page }) => {
			await boot(page, 'tap-targets-shots-phone');
			// One switch on, one off.
			await page.evaluate(() => window.__game!.do('setSettings', { minimap: true }));
			await openMenu(page);
			const cdp = await page.context().newCDPSession(page);
			for (const tab of TABS) {
				await tap(page, cdp, await centre(page, `#tab-${tab}`));
				await expect(page.locator(`#panel-${tab}`)).toBeVisible();
				// The focus ring is the tap's, not the layout's.
				await page.evaluate(() => (document.activeElement as HTMLElement).blur());
				await frames(page);
				await shoot(page, `phone-${tab}`);
			}
			await tap(page, cdp, await centre(page, '#tab-settings'));
			await page.locator('#panel-settings').evaluate((el) => (el.scrollTop = 190));
			await page.evaluate(() => (document.activeElement as HTMLElement).blur());
			await frames(page);
			await shoot(page, 'phone-settings-scrolled');
		});
	});

	test.describe('desktop', () => {
		test.use({ viewport: DESKTOP });

		test('each tab at 1280x720 with a mouse and keys', async ({ page }) => {
			await boot(page, 'tap-targets-shots-desktop');
			await openMenu(page);
			for (const tab of TABS) {
				await page.locator(`#tab-${tab}`).click();
				await expect(page.locator(`#panel-${tab}`)).toBeVisible();
				// The Family tab paints its portraits one a frame.
				await page.waitForTimeout(1000);
				await shoot(page, `desktop-${tab}`);
				await shootMenu(page, `desktop-${tab}`);
			}
			// The pad's layout: d-pad down, then LB twice, back to Settings.
			await padTap(page, 13);
			await padTap(page, 4);
			await padTap(page, 4);
			await expect(page.locator('#panel-settings')).toBeVisible();
			await shootMenu(page, 'desktop-gamepad');
		});
	});
});
