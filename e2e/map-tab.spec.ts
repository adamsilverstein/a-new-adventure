import type { Page } from '@playwright/test';
import { expect, gotoGame, test } from './game';

type Save = { rooms: Record<string, unknown> };
type Hook = { ctx: { kingdom: { update(fn: (s: Save) => void): void } } };

/** Rooms on twelve rows of the map: the village and the forest's way north. */
const TWELVE_ROWS = ['village', 'market-street', 'back-alley', 'forest-edge', 'woodcutter-camp', 'hunter-blind', 'sunken-path', 'old-shrine', 'thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'];

/**
 * #503: the Map tab reached from the tab row, on a short screen at 200% text. Focus stays on the tab there, so
 * nothing brought the heir's room into view, and the unseen goal line's band left it under the room's line.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());
test.use({ hasTouch: true });

/**
 * How much of the heir's room shows between the panel's top and the line pinned to its foot, against as much as
 * could. With Linux's taller text, the panel at 568x320 is shorter than a room, so "whole" can't be asked there:
 * the room focused by the Map button shows the same part (#504).
 */
const heirRoomInView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.querySelector<HTMLElement>('#panel-map [aria-current]')!.getBoundingClientRect();
		const top = panel.getBoundingClientRect().top + panel.clientTop;
		const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
		const shown = Math.max(0, Math.min(room.bottom, line) - Math.max(room.top, top));
		return { shown: Math.round(shown), could: Math.round(Math.min(room.height, line - top)) };
	});

for (const view of [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
]) {
	test(`at ${view.width}x${view.height} and 200% text, a tap on the Map tab brings the heir's room into view`, async ({ page }) => {
		await page.setViewportSize(view);
		await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=map-tab-${view.width}&renderer=none`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
		const tab = page.getByRole('tab', { name: 'Map' });
		await tab.tap();
		await expect(tab).toHaveAttribute('aria-selected', 'true');
		// Focus stays on the tab, as for any tab picked on the row.
		await expect(tab).toBeFocused();
		// Most of it: a room taller than the view keeps its focus ring's clearance from the line, as a focused one does.
		await expect.poll(async () => {
			const { shown, could } = await heirRoomInView(page);
			return shown >= 0.75 * could && could > 0;
		}).toBe(true);
	});
}

test('at 1280x720 the map has the room: most of the panel, and no play controls under it', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await gotoGame(page, '/?seed=1&skipIntro=1&fresh=1&kingdom=map-tab-room&renderer=none');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.evaluate((rooms) => {
		(window.__game as unknown as Hook).ctx.kingdom.update((s) => {
			for (const id of rooms) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
		});
	}, TWELVE_ROWS);
	const measure = () =>
		page.evaluate(() => {
			const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
			return { menu: box('#settings-menu').width, controls: box('#pause-controls').height };
		});
	await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
	const settings = await measure();
	expect(settings.controls).toBeGreaterThan(0);
	await page.getByRole('tab', { name: 'Map' }).click();
	const map = await measure();
	expect(map.controls).toBe(0);
	expect(map.menu).toBeGreaterThan(settings.menu);
	// Rows seen whole at once, between the panel's top and the line pinned to its foot, at the best place to scroll to.
	const rows = await page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const whole = () => {
			const top = panel.getBoundingClientRect().top + panel.clientTop;
			const line = document.querySelector('#map-detail')!.getBoundingClientRect().top;
			const boxes = [...panel.querySelectorAll('.map-room')].map((e) => e.getBoundingClientRect());
			return new Set(boxes.filter((r) => r.top >= top - 0.5 && r.bottom <= line + 0.5).map((r) => Math.round(r.top))).size;
		};
		const seen: number[] = [];
		for (let at = 0; at <= panel.scrollHeight - panel.clientHeight; at += 4) {
			panel.scrollTop = at;
			seen.push(whole());
		}
		return { most: Math.max(...seen), all: new Set([...panel.querySelectorAll('.map-room')].map((e) => Math.round(e.getBoundingClientRect().top))).size };
	});
	expect(rows.all).toBe(12);
	expect(rows.most).toBeGreaterThan(6);
	await page.getByRole('tab', { name: 'Settings' }).click();
	expect((await measure()).menu).toBe(settings.menu);
});

test.describe('with a mouse', () => {
	// On a touch screen the first click changes the size of the buttons, and the header with them.
	test.use({ hasTouch: false });

	for (const view of [
		{ width: 1280, height: 720, textScale: 1 },
		{ width: 1024, height: 768, textScale: 1 },
		{ width: 1920, height: 1080, textScale: 1 },
		{ width: 1280, height: 720, textScale: 1.5 },
	]) {
		test(`at ${view.width}x${view.height} and ${view.textScale * 100}% text the tabs, the title and Resume keep their place on every tab`, async ({ page }) => {
			await page.setViewportSize(view);
			await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=map-tab-still-${view.width}-${view.textScale}&renderer=none`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
			await page.evaluate((textScale) => window.__game!.do('setSettings', { textScale }), view.textScale);
			await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
			const places = () =>
				page.evaluate(() =>
					[...document.querySelectorAll('#settings-menu .ana-menu-head h2, #settings-menu .ana-menu-head > .ana-primary, #settings-menu [role="tab"]')].map((e) => {
						const { left, top } = e.getBoundingClientRect();
						return { what: e.textContent, left, top };
					}),
				);
			// Lettering that is still loading would change the heights when it arrives.
			await page.evaluate(() => Promise.all([...document.fonts].map((f) => f.load())).then(() => undefined));
			const settings = await places();
			expect(settings).toHaveLength(5);
			for (const name of ['Family', 'Map', 'Settings']) {
				const tab = page.getByRole('tab', { name });
				await tab.click();
				await expect(tab).toHaveAttribute('aria-selected', 'true');
				// The open tab is bold, which moves the ones after it a pixel or two, more in larger text.
				for (const [i, now] of (await places()).entries()) {
					expect(Math.abs(now.left - settings[i]!.left), `${now.what} sideways on ${name}`).toBeLessThan(2 * view.textScale);
					expect(Math.abs(now.top - settings[i]!.top), `${now.what} down on ${name}`).toBeLessThan(0.5);
				}
				// All of the panel is still on the screen.
				const menu = (await page.locator('#settings-menu').boundingBox())!;
				expect(menu.y).toBeGreaterThanOrEqual(0);
				expect(menu.y + menu.height).toBeLessThanOrEqual(view.height);
			}
		});
	}
});
