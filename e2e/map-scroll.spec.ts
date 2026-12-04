import { expect, test, type Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { gotoGame } from './game';

/** #396: the Map tab tells the player's scroll from one a resize caused. The #336 and #389 map tests are in qa-mediums.spec.ts. */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** PR shots, named for the build they show: `PR_MEDIA=after npx playwright test e2e/map-scroll.spec.ts`. */
const shoot = (page: Page, name: string) => (process.env.PR_MEDIA ? page.screenshot({ path: `docs/pr-media/396/${name}-${process.env.PR_MEDIA}.png` }).then(() => undefined) : Promise.resolve());

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());

async function bootMap(page: Page, kingdom: string, view: { width: number; height: number }): Promise<void> {
	await page.setViewportSize(view);
	const save = twoRegions(kingdom);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as Any).ctx.entities.player.controllable);
	await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
}

/** The focused room and the line under the map, against the visible panel. `ring` is the room's focus ring (settings.css). */
const mapView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.activeElement as HTMLElement;
		const box = room.getBoundingClientRect();
		return {
			id: room.id,
			scrollTop: panel.scrollTop,
			ring: 0.4 * parseFloat(getComputedStyle(room).fontSize),
			panelTop: panel.getBoundingClientRect().top + panel.clientTop,
			lineTop: document.querySelector('#map-detail')!.getBoundingClientRect().top,
			room: { top: box.top, bottom: box.bottom },
		};
	});

/** Resize, and give the layout's own scroll events time to arrive. */
async function resize(page: Page, width: number, height: number): Promise<void> {
	await page.setViewportSize({ width, height });
	await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
	await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
}

test('a room wheeled just out of view stays out through a run of resizes', async ({ page }) => {
	await bootMap(page, 'map-scroll-wheel', { width: 960, height: 540 });
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await expect(page.locator('#map-village')).toBeFocused();
	const opened = await mapView(page);
	await page.locator('#panel-map').hover();
	await page.mouse.wheel(0, -220);
	await expect.poll(async () => (await mapView(page)).scrollTop).toBe(opened.scrollTop - 220);
	const wheeled = await mapView(page);
	expect(wheeled.room.top, 'the room is under the line, just out of view').toBeGreaterThanOrEqual(wheeled.lineTop);

	// Up to the tall layout, then down through 720p, where the layout itself brings a sliver of the room into view.
	await resize(page, 1920, 1080);
	await resize(page, 1280, 720);
	await resize(page, 960, 540);
	await shoot(page, 'wheeled-then-resized');
	const after = await mapView(page);
	expect(after.id).toBe('map-village');
	expect(after.scrollTop, 'the map is where the wheel left it').toBe(wheeled.scrollTop);
	expect(after.room.top, 'the room is still out of view').toBeGreaterThanOrEqual(after.lineTop);
});

// 747x420 is under the 960x540 floor: no room fits between the panel's top and the line there.
test('a room picked by key is whole again after the window goes under the floor and back', async ({ page }) => {
	await bootMap(page, 'map-scroll-floor', { width: 960, height: 540 });
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await expect(page.locator('#map-village')).toBeFocused();
	await page.keyboard.press('ArrowUp');
	const picked = await mapView(page);
	expect(picked.id).not.toBe('map-village');
	expect(picked.room.top - picked.ring, 'the room and its ring are whole to start with').toBeGreaterThanOrEqual(picked.panelTop - 1);

	await resize(page, 747, 420);
	await resize(page, 960, 540);
	await shoot(page, 'under-the-floor-and-back');
	const after = await mapView(page);
	expect(after.id).toBe(picked.id);
	expect(after.room.top - after.ring, "the room's top and ring are below the panel top").toBeGreaterThanOrEqual(after.panelTop - 1);
	expect(after.room.bottom + after.ring, 'and it is clear of the line').toBeLessThanOrEqual(after.lineTop + 1);
});

// The focus handler settles the panel where reveal() left it: that scroll is the map's, not the player's (#414 review).
// At 747x240 the line leaves no room under the panel's top, so the pick can't bring the room into view.
test('a room picked by key where none can show is whole once the window grows back', async ({ page }) => {
	await bootMap(page, 'map-scroll-picked-small', { width: 960, height: 540 });
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await expect(page.locator('#map-village')).toBeFocused();
	await resize(page, 747, 240);
	await page.keyboard.press('ArrowUp');
	const picked = await mapView(page);
	expect(picked.id).not.toBe('map-village');
	// Let the scroll the pick caused arrive before the window grows.
	await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

	await resize(page, 960, 540);
	const after = await mapView(page);
	expect(after.id).toBe(picked.id);
	expect(after.room.top - after.ring, "the room's top and ring are below the panel top").toBeGreaterThanOrEqual(after.panelTop - 1);
	expect(after.room.bottom + after.ring, 'and it is clear of the line').toBeLessThanOrEqual(after.lineTop + 1);
});
