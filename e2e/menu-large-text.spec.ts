import type { CDPSession, Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { expect, gotoGame, test } from './game';

/**
 * #458: the pause menu on a phone at every text size the setting offers. The sliders keep a width a finger
 * can slide along, no tab scrolls sideways, and on a short screen the header takes one row, so the panel
 * keeps its height. Fingers are raw touch events, and everything read is DOM, so each test boots with
 * `renderer=none`. Shots keep the renderer: `CAPTURE=after npx playwright test e2e/menu-large-text.spec.ts`.
 */
const MEDIA = process.env.SHOT_DIR ?? 'docs/pr-media/458';
/** Text sizes for the shots, e.g. `SHOT_SCALES=1.5,2` (#472). */
const SHOT_SCALES = (process.env.SHOT_SCALES ?? '1,2').split(',').map(Number);
const CAPTURE = process.env.CAPTURE;
const RENDERER = CAPTURE ? '' : '&renderer=none';

type Hook = { do(action: string, ...args: unknown[]): unknown; settings: Record<string, number>; ctx: { entities: { player: { controllable: boolean } | null } } };
type Point = { x: number; y: number };
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const SMALLEST = { width: 568, height: 320 };
const SE = { width: 667, height: 375 };
const PHONE = { width: 844, height: 390 };
const TABLET = { width: 1180, height: 820 };
/** Every step the text size setting offers, from its least to its most. */
const SCALES = [0.75, 1, 1.25, 1.5, 1.75, 2];
const TABS = ['settings', 'family', 'map'] as const;
/** The least a thumb can hit, each way, and the least a slider can be for a finger to slide along it. */
const TAP = 44;
const SLIDE = 160;

const menu = (page: Page) => page.locator('#settings-menu');
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** A five-generation kingdom: a full family tree, and a map across the village, the forest and the river. */
async function boot(page: Page, kingdom: string): Promise<void> {
	const save = twoRegions(kingdom);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await expect.poll(() => game(page, (g) => g.ctx.entities.player?.controllable ?? false), { timeout: 30_000 }).toBe(true);
}

/** The menu open on `tab` at `textScale`, laid out for it. */
async function openAt(page: Page, textScale: number, tab: (typeof TABS)[number] = 'settings'): Promise<void> {
	if (await menu(page).isVisible()) {
		await page.evaluate(() => window.__game!.do('closeMenu'));
		await expect.poll(() => page.evaluate(() => (window.__game as unknown as { paused: boolean }).paused)).toBe(false);
	}
	await page.evaluate(
		([s, t]) => {
			const g = window.__game!;
			g.do('setSettings', { textScale: s });
			g.do('openMenu', t);
		},
		[textScale, tab] as const,
	);
	await expect(menu(page)).toBeVisible();
	await frames(page);
}

/** What the menu shows at this size: each tab's sideways scroll, the sliders' widths, the panel's height and the targets' sizes. */
function measure(page: Page) {
	return menu(page).evaluate((root) => {
		const visible = (el: Element) => el.getClientRects().length > 0;
		const panel = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')].find(visible)!;
		const sliders = [...root.querySelectorAll<HTMLInputElement>('input[type="range"]')].filter(visible).map((el) => ({ name: el.id, width: el.getBoundingClientRect().width }));
		const targets = [...root.querySelectorAll<HTMLElement>('[role="tab"], #menu-resume')].filter(visible).map((el) => {
			const box = el.getBoundingClientRect();
			return { name: el.id, width: box.width, height: box.height };
		});
		const tabs = root.querySelector('[role="tablist"]')!;
		const row = { lines: new Set([...tabs.children].map((e) => Math.round(e.getBoundingClientRect().top))).size, room: tabs.getBoundingClientRect().right - tabs.lastElementChild!.getBoundingClientRect().right };
		return { row, sideways: panel.scrollWidth - panel.clientWidth, panel: panel.clientHeight, sliders, targets, page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
	});
}

async function tap(page: Page, cdp: CDPSession, at: Point): Promise<void> {
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...at }] });
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await frames(page);
}

test.beforeEach(() => {
	// Boots the game; slow on a busy machine.
	test.slow();
});

for (const viewport of [SMALLEST, SE, PHONE, TABLET]) {
	test.describe(`at ${viewport.width}x${viewport.height} with touch`, () => {
		test.use({ hasTouch: true, viewport });

		test('at every text size no tab scrolls sideways, each slider is wide enough to slide, and the tabs and Resume are thumb-sized', async ({ page }) => {
			await boot(page, `large-text-${viewport.width}`);
			// A tap makes touch the menu's device, as on a phone.
			const cdp = await page.context().newCDPSession(page);
			await tap(page, cdp, { x: viewport.width * 0.6, y: viewport.height * 0.3 });
			for (const scale of SCALES) {
				for (const tab of TABS) {
					await openAt(page, scale, tab);
					const at = `${tab} at ${scale * 100}%`;
					const m = await measure(page);
					expect(m.sideways, `${at}: sideways scroll`).toBe(0);
					expect(m.page, `${at}: the page's sideways scroll`).toBe(0);
					expect(m.row.lines, `${at}: lines of tabs`).toBe(1);
					expect(m.row.room, `${at}: room left beside the last tab`).toBeGreaterThanOrEqual(0);
					for (const t of m.targets) {
						expect(t.width, `${at}: ${t.name} width`).toBeGreaterThanOrEqual(TAP);
						expect(t.height, `${at}: ${t.name} height`).toBeGreaterThanOrEqual(TAP);
					}
					if (tab === 'settings') {
						expect(m.sliders.length, `${at}: sliders on screen`).toBeGreaterThan(0);
						for (const s of m.sliders) expect(s.width, `${at}: ${s.name} width`).toBeGreaterThanOrEqual(SLIDE);
					}
				}
			}
		});
	});
}

for (const viewport of [SMALLEST, SE, PHONE]) {
	test.describe(`the map at ${viewport.width}x${viewport.height} with touch (#472)`, () => {
		test.use({ hasTouch: true, viewport });

		test('every room name stays inside its room at 150% and 200% text', async ({ page }) => {
			await boot(page, `large-text-names-${viewport.width}`);
			const cdp = await page.context().newCDPSession(page);
			await tap(page, cdp, { x: viewport.width * 0.6, y: viewport.height * 0.3 });
			for (const scale of [1.5, 2]) {
				await openAt(page, scale, 'map');
				const out = await menu(page).evaluate((root) =>
					[...root.querySelectorAll<HTMLElement>('.map-room')]
						.filter((room) => room.getClientRects().length > 0)
						.map((room) => {
							const box = room.getBoundingClientRect();
							const style = getComputedStyle(room);
							const inner = { left: box.left + parseFloat(style.borderLeftWidth), right: box.right - parseFloat(style.borderRightWidth) };
							const range = document.createRange();
							range.selectNodeContents(room.querySelector('.map-name')!);
							const letters = [...range.getClientRects()];
							return { id: room.id || room.textContent, inside: letters.every((l) => l.left >= inner.left - 0.5 && l.right <= inner.right + 0.5) };
						}),
				);
				expect(out.length, `rooms at ${scale * 100}%`).toBeGreaterThan(0);
				for (const room of out) expect(room.inside, `${room.id}: the name inside its room at ${scale * 100}%`).toBe(true);
			}
		});
	});
}

for (const viewport of [SMALLEST, PHONE]) {
	test.describe(`on a ${viewport.width}x${viewport.height} phone at 200% text (#472)`, () => {
		test.use({ hasTouch: true, viewport });

		test('Settings shows two sliders at once, with no empty strip under the panel until there is something to say', async ({ page }) => {
			await boot(page, `large-text-strip-${viewport.width}`);
			const cdp = await page.context().newCDPSession(page);
			await tap(page, cdp, { x: viewport.width * 0.6, y: viewport.height * 0.3 });
			await openAt(page, 2);
			const seen = () =>
				menu(page).evaluate((root) => {
					const panel = root.querySelector<HTMLElement>('#panel-settings')!.getBoundingClientRect();
					// The slider a thumb slides along, whole in the panel's view: its label may sit just above the fold (Linux fonts in CI run a little taller).
					const sliders = [...root.querySelectorAll<HTMLInputElement>('input[type="range"]')].filter((el) => {
						const box = el.getBoundingClientRect();
						return box.top >= panel.top - 1 && box.bottom <= panel.bottom + 1;
					});
					return { sliders: sliders.length, foot: root.querySelector<HTMLElement>('.ana-menu-foot')!.getBoundingClientRect().height };
				});
			const now = await seen();
			expect(now.sliders, 'whole sliders in view').toBeGreaterThanOrEqual(2);
			expect(now.foot, 'the empty status line').toBeLessThanOrEqual(1);
			// Something to say: the line opens to it.
			await page.evaluate(() => {
				document.querySelector('.ana-status')!.textContent = 'Controls reset.';
			});
			await frames(page);
			expect((await seen()).foot, 'the status line with words in it').toBeGreaterThan(20);
		});
	});
}

test.describe('on a 667x375 phone', () => {
	test.use({ hasTouch: true, viewport: SE });

	test('the header is one row on a short screen, so the panel keeps its height at 100% and 200% text', async ({ page }) => {
		await boot(page, 'large-text-header');
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, { x: 400, y: 110 });
		for (const scale of [1, 2]) {
			await openAt(page, scale);
			const row = await menu(page).evaluate((root) => {
				const top = (sel: string) => root.querySelector(sel)!.getBoundingClientRect();
				return { tab: top('#tab-settings'), resume: top('#menu-resume') };
			});
			// Tabs and Resume side by side, not stacked: each spans the other's middle.
			expect(row.tab.top, `one row at ${scale * 100}%`).toBeLessThan(row.resume.top + row.resume.height / 2);
			expect(row.tab.bottom, `one row at ${scale * 100}%`).toBeGreaterThan(row.resume.top + row.resume.height / 2);
			// The title is still the dialog's name, for a screen reader, though it takes no room.
			await expect(menu(page)).toHaveAccessibleName('Paused');
		}
		await openAt(page, 1);
		expect((await measure(page)).panel, 'the panel at 100%').toBeGreaterThanOrEqual(260);
		await openAt(page, 2);
		expect((await measure(page)).panel, 'the panel at 200%').toBeGreaterThanOrEqual(220);
	});

	test('a tap on a stacked slider\'s label line moves nothing; a tap on the slider sets it', async ({ page }) => {
		await boot(page, 'large-text-label-tap');
		const cdp = await page.context().newCDPSession(page);
		await tap(page, cdp, { x: 400, y: 110 });
		await openAt(page, 2);
		const slider = page.locator('#setting-musicVolume');
		await slider.scrollIntoViewIfNeeded();
		await frames(page);
		const before = await game(page, (g) => g.settings.musicVolume);
		const box = (await slider.boundingBox())!;
		const label = (await page.locator('label[for="setting-musicVolume"]').boundingBox())!;
		// Over the slider's left end, on the label's line above it.
		expect(label.y + label.height, 'the label sits above the slider').toBeLessThanOrEqual(box.y + 1);
		await tap(page, cdp, { x: box.x + box.width * 0.1, y: label.y + label.height / 2 });
		expect(await game(page, (g) => g.settings.musicVolume)).toBe(before);
		await tap(page, cdp, { x: box.x + box.width * 0.1, y: box.y + box.height / 2 });
		await expect.poll(() => game(page, (g) => g.settings.musicVolume)).toBeLessThan(before - 0.2);
	});
});

test.describe('PR shots', () => {
	test.skip(!CAPTURE, 'screenshots are taken with CAPTURE=<before|after>');

	for (const [label, viewport] of [
		['667x375', SE],
		['568x320', SMALLEST],
	] as const) {
		test.describe(label, () => {
			test.use({ hasTouch: true, viewport });
			for (const scale of SHOT_SCALES) {
				test(`the menu at ${scale * 100}% text`, async ({ page }) => {
					await boot(page, `large-text-shots-${viewport.width}-${scale}`);
					const cdp = await page.context().newCDPSession(page);
					await tap(page, cdp, { x: viewport.width * 0.6, y: viewport.height * 0.3 });
					for (const tab of TABS) {
						await openAt(page, scale, tab);
						await page.waitForTimeout(400);
						await page.screenshot({ path: `${MEDIA}/${CAPTURE}-${label}-${scale * 100}-${tab}.png` });
					}
				});
			}
		});
	}
});
