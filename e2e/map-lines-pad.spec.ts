import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/**
 * #530: on a short screen a gamepad reads both of the Map tab's lines with the right stick: the room's line to its
 * end, then the goal's, while the d-pad walks the map. A cap on a line, and a hint in the footer, say so only then.
 */

// Boots the game; slow on a busy machine.
test.beforeEach(() => test.slow());

const ROOM = '#map-detail';
const GOAL = '.map-goal-foot .map-goal-text';
const HINT = 'Right stick up and down';
const VILLAGE = ['village', 'market-street', 'back-alley', 'forest-edge'];

/** PR shots, named for the build they show: `PR_MEDIA=after npx playwright test e2e/map-lines-pad.spec.ts`. */
const MEDIA = process.env.PR_MEDIA;
const RENDERER = MEDIA ? '' : 'renderer=none';
const shoot = async (page: Page, name: string) => {
	if (MEDIA) await page.screenshot({ path: `docs/pr-media/530/${MEDIA}-${name}.png` });
};

type Pad = { axes: number[]; buttons: { pressed: boolean }[] };
const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

async function addPad(page: Page): Promise<void> {
	await page.evaluate(() => {
		const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
		window.__pads!.push({ id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons });
	});
}

async function button(page: Page, index: number): Promise<void> {
	for (const down of [true, false]) {
		await page.evaluate(([i, d]) => void ((window.__pads![0] as Pad).buttons[i as number]!.pressed = d as boolean), [index, down]);
		await frames(page);
	}
}

/** The right stick pushed one way and let go: x is axis 2, y is axis 3. */
async function flick(page: Page, y: number, x = 0): Promise<void> {
	for (const [ax, ay] of [[x, y], [0, 0]]) {
		await page.evaluate(([a, b]) => void (window.__pads![0] as Pad).axes.splice(2, 2, a!, b!), [ax!, ay!]);
		await frames(page);
	}
}

const line = (page: Page, selector: string) =>
	page.locator(selector).evaluate((e) => ({
		top: e.scrollTop,
		end: e.scrollHeight - e.clientHeight,
		runsOn: e.scrollHeight > e.clientHeight + 1,
		cap: (e as HTMLElement).dataset.padCap ?? null,
		// Drawn, not only set: the cap is the line's ::before.
		drawn: getComputedStyle(e, '::before').content.includes('RS'),
		over: e.scrollWidth - e.clientWidth,
	}));

/** Flicks one way until neither line moves. */
async function readAll(page: Page, y: number): Promise<void> {
	const at = async () => `${(await line(page, ROOM)).top} ${(await line(page, GOAL)).top}`;
	for (let was = '', now = await at(); now !== was; now = await at()) {
		was = now;
		await flick(page, y);
	}
}

const focused = (page: Page) => page.evaluate(() => document.activeElement?.id ?? '');

async function openMap(page: Page, name: string, view: { width: number; height: number; textScale: number }): Promise<void> {
	await page.setViewportSize(view);
	await bootGame(page, name, RENDERER);
	await addPad(page);
	await page.evaluate((rooms) => {
		type Save = { rooms: Record<string, unknown> };
		(window.__game!.ctx as { kingdom: { update(fn: (s: Save) => void): void } }).kingdom.update((s) => {
			for (const id of rooms) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
		});
	}, VILLAGE);
	await page.evaluate((textScale) => window.__game!.do('setSettings', { textScale }), view.textScale);
	await button(page, 8);
	await expect(page.locator('#panel-map [aria-current]')).toBeFocused();
}

for (const view of [
	{ width: 568, height: 320, textScale: 1 },
	{ width: 568, height: 320, textScale: 2 },
	{ width: 844, height: 390, textScale: 1 },
	{ width: 844, height: 390, textScale: 2 },
	{ width: 1024, height: 768, textScale: 1 },
	{ width: 1024, height: 768, textScale: 2 },
]) {
	const name = `${view.width}x${view.height}-${view.textScale * 100}`;
	test(`the right stick reads both lines in full at ${view.width}x${view.height} and ${view.textScale * 100}% text`, async ({ page }) => {
		await openMap(page, `map-pad-${name}`, view);
		const here = await focused(page);
		await shoot(page, name);
		const room = await line(page, ROOM);
		const goal = await line(page, GOAL);
		// At 200% text there is something to read on both sizes of screen, so the test can't pass by never scrolling.
		if (view.textScale === 2) expect(room.runsOn || goal.runsOn).toBe(true);

		for (const [what, l] of [['room', room], ['goal', goal]] as const) {
			expect(l.drawn, `${what} line's cap`).toBe(l.runsOn);
			expect(l.over, `${what} line cut at the side`).toBe(0);
		}
		const hint = page.locator('#pause-nav');
		if (room.runsOn || goal.runsOn) await expect(hint).toContainText(HINT);
		else await expect(hint).not.toContainText(HINT);

		const panel = await page.locator('#panel-map').evaluate((e) => e.scrollTop);
		// The room's line first; the goal's waits for it to end.
		if (room.runsOn) {
			await flick(page, 1);
			expect((await line(page, ROOM)).top).toBeGreaterThan(0);
			if (room.end > 40 * view.textScale) expect((await line(page, GOAL)).top).toBe(0);
		}
		await readAll(page, 1);
		for (const selector of [ROOM, GOAL]) {
			const l = await line(page, selector);
			if (l.runsOn) expect(l.top, `${selector} at its end`).toBeGreaterThanOrEqual(l.end - 1);
		}
		await shoot(page, `${name}-read`);
		await readAll(page, -1);
		expect([(await line(page, ROOM)).top, (await line(page, GOAL)).top]).toEqual([0, 0]);
		// Neither the map nor the room picked moved.
		expect(await page.locator('#panel-map').evaluate((e) => e.scrollTop)).toBe(panel);
		expect(await focused(page)).toBe(here);
	});
}

test('the d-pad still walks the map, a new room reads from its start, and the hints follow the device', async ({ page }) => {
	await openMap(page, 'map-pad-walk', { width: 568, height: 320, textScale: 2 });
	const here = await focused(page);
	await flick(page, 1);
	expect((await line(page, ROOM)).top).toBeGreaterThan(0);

	for (const dpad of [12, 13, 14, 15]) {
		await button(page, dpad);
		if ((await focused(page)) !== here) break;
	}
	expect(await focused(page)).toMatch(/^map-/);
	expect(await focused(page)).not.toBe(here);
	const next = await line(page, ROOM);
	expect(next.top).toBe(0);
	expect(next.cap !== null).toBe(next.runsOn);

	// A key swaps the hints away; the stick brings them back, and reads.
	await page.keyboard.press('Shift');
	for (const selector of [ROOM, GOAL]) expect((await line(page, selector)).cap).toBeNull();
	await expect(page.locator('#pause-nav')).not.toContainText(HINT);
	await flick(page, 1);
	await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'gamepad');
	await expect(page.locator('#pause-nav')).toContainText(HINT);
});

test('the right stick does nothing on the other tabs, or sideways on the map', async ({ page }) => {
	await openMap(page, 'map-pad-quiet', { width: 568, height: 320, textScale: 2 });
	const state = () =>
		page.evaluate(() => ({
			tab: (window.__game as unknown as { menuTab: string | null }).menuTab,
			focus: document.activeElement?.id || document.activeElement?.textContent,
			device: document.querySelector<HTMLElement>('#pause-controls')!.dataset.device,
			scroll: [...document.querySelectorAll('.ana-menu-body, .map-detail, .map-goal-text')].map((e) => [e.scrollTop, e.scrollLeft]),
			settings: JSON.stringify(window.__game!.settings),
		}));
	const same = async (moves: [number, number][]) => {
		const before = await state();
		for (const [x, y] of moves) await flick(page, y, x);
		expect(await state()).toEqual(before);
	};
	await same([[1, 0], [-1, 0]]);
	const all: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
	for (const tab of ['settings', 'family']) {
		await button(page, 5);
		await expect.poll(async () => (await state()).tab).toBe(tab);
		await expect(page.locator('#pause-nav')).not.toContainText(HINT);
		// On Settings, from a slider too, which left and right would change.
		if (tab === 'settings') await button(page, 13);
		await same(all);
		// Nor does it take the hints from the keyboard.
		await page.keyboard.press('Shift');
		await same(all);
	}
});

/** Sets the right stick and leaves it there for over two of its repeats, in the menu's own frames. */
const hold = async (page: Page, y: number) => {
	await page.evaluate((to) => void ((window.__pads![0] as Pad).axes[3] = to), y);
	await page.evaluate(() => new Promise<void>((done) => {
		const from = performance.now();
		let n = 0;
		const tick = () => (++n > 30 && performance.now() - from > 1000 ? done() : requestAnimationFrame(tick));
		requestAnimationFrame(tick);
	}));
};

test('a right stick held through a change of tab or room waits for a new push', async ({ page }) => {
	await openMap(page, 'map-pad-held', { width: 568, height: 320, textScale: 2 });
	const top = async () => (await line(page, ROOM)).top;
	await button(page, 4);
	await button(page, 4);
	await expect.poll(() => page.evaluate(() => (window.__game as unknown as { menuTab: string | null }).menuTab)).toBe('settings');
	await hold(page, 1);
	await button(page, 5);
	await button(page, 5);
	await expect(page.locator('#panel-map [aria-current]')).toBeFocused();
	expect((await line(page, ROOM)).runsOn).toBe(true);
	await hold(page, 1);
	expect(await top(), 'after a tab change').toBe(0);

	await hold(page, 0);
	await hold(page, 1);
	expect(await top(), 'after a new push').toBeGreaterThan(0);
	const here = await focused(page);
	await button(page, 12);
	expect(await focused(page)).not.toBe(here);
	// And back, to a room whose line is known to run on.
	await button(page, 13);
	expect(await focused(page)).toBe(here);
	await hold(page, 1);
	expect(await top(), 'after walking between rooms').toBe(0);
	await hold(page, 0);
	await flick(page, 1);
	expect(await top(), 'after a new push there').toBeGreaterThan(0);
});

test('a raw pad whose fourth axis is a trigger resting at -1 leaves the lines and the hints alone', async ({ page }) => {
	await openMap(page, 'map-pad-raw', { width: 568, height: 320, textScale: 2 });
	await page.evaluate(() => void ((window.__pads![0] as { mapping: string }).mapping = ''));
	await page.keyboard.press('Shift');
	await page.locator(ROOM).evaluate((e) => (e.scrollTop = e.scrollHeight));
	const { top } = await line(page, ROOM);
	expect(top).toBeGreaterThan(0);
	await hold(page, -1);
	expect((await line(page, ROOM)).top).toBe(top);
	await expect(page.locator('#pause-controls')).toHaveAttribute('data-device', 'keyboard');
});
