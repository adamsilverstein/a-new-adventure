import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';
import { twoRegions } from '../src/systems/settings/fixtures';

/** #437: the ways nobody has taken and the next goal, on the minimap and the Map tab. */

type Mark = { room: string; side: string };
type Minimap = { visible: boolean; rooms: string[]; current: string | null; ways: Mark[]; goal: { seal: string | null; room: string | null; way: Mark | null; edge: string | null } };
type Save = { generation: number; heir: { name: string }; rooms: Record<string, unknown>; seals: Record<string, unknown> };
type Hook = { minimap: Minimap; ctx: { bus: { emit(type: string, payload: unknown): void }; kingdom: { update(fn: (s: Save) => void): void } } };

const minimap = (page: Page) => page.evaluate(() => (window.__game as unknown as Hook).minimap);
const enter = (page: Page, room: string) => page.evaluate((r) => window.__game!.do('enterRoom', r), room);
const waysOf = (m: Minimap, room: string) => m.ways.filter((w) => w.room === room).map((w) => w.side).sort();

const visit = (page: Page, ids: string[]) =>
	page.evaluate((rooms) => {
		(window.__game as unknown as Hook).ctx.kingdom.update((s) => {
			for (const id of rooms) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
		});
	}, ids);

/** Break a seal as guardian/ does: the save first, then the event. */
const breakSeal = (page: Page, sealId: string) =>
	page.evaluate((id) => {
		const g = window.__game as unknown as Hook;
		g.ctx.kingdom.update((s) => {
			s.seals[id] = { broken: true, generation: s.generation, heirName: s.heir.name, outcome: 'spared' };
		});
		g.ctx.bus.emit('seal:broken', { sealId: id, roomId: id, generation: 1, heirName: 'Aldric', outcome: 'spared' });
	}, sealId);

const VILLAGE = ['village', 'market-street', 'back-alley'];
const FOREST = [...VILLAGE, 'forest-edge', 'bramble-path', 'ember-hollow', 'mossy-bridge', 'woodcutter-camp', 'fallen-oak', 'swarm-hive', 'mushroom-ring', 'hunter-blind', 'sunken-path', 'old-shrine', 'thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'];

async function boot(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, query);
	await page.evaluate(() => window.__game!.do('setSettings', { minimap: true }));
}

const openMap = async (page: Page) => {
	await page.evaluate(() => window.__game!.do('openMenu', 'map'));
	await expect(page.locator('#panel-map')).toBeVisible();
};
/** Closing only starts the resume: the menu can't open again until the game has it back. */
const closeMap = async (page: Page) => {
	await page.evaluate(() => window.__game!.do('closeMenu'));
	await page.waitForFunction(() => (window.__game as unknown as { paused: boolean }).paused === false, undefined, { timeout: 30_000 });
};

/** PR shots: `PR_MEDIA=1 npx playwright test e2e/map-goal.spec.ts`. */
const MEDIA = process.env.PR_MEDIA ? 'docs/pr-media/437' : null;

test.describe('ways not yet taken', () => {
	test('a known room shows a way on each open door into an unvisited room, until that room is visited', async ({ page }) => {
		await boot(page, 'map-goal-ways');
		await expect.poll(async () => waysOf(await minimap(page), 'village')).toEqual(['east', 'north', 'west']);

		await enter(page, 'market-street');
		await expect.poll(async () => (await minimap(page)).current).toBe('market-street');
		let m = await minimap(page);
		expect(waysOf(m, 'village')).toEqual(['east', 'west']);
		expect(waysOf(m, 'market-street')).toEqual(['north']);

		await enter(page, 'back-alley');
		await expect.poll(async () => (await minimap(page)).current).toBe('back-alley');
		m = await minimap(page);
		expect(waysOf(m, 'market-street')).toEqual([]);
		expect(waysOf(m, 'back-alley')).toEqual(['east', 'north', 'west']);
	});

	test('a barred door is not a way, and a sealed door becomes one when its seal breaks', async ({ page }) => {
		await boot(page, 'map-goal-barred');
		await visit(page, FOREST);
		// The forest edge's shortcut north is barred in base, and the camp behind it is known anyway.
		await enter(page, 'seal-stone');
		await expect.poll(async () => (await minimap(page)).current).toBe('seal-stone');
		expect(waysOf(await minimap(page), 'seal-stone')).toEqual([]);
		await breakSeal(page, 'seal-stone');
		await expect.poll(async () => waysOf(await minimap(page), 'seal-stone')).toEqual(['west']);
	});
});

test.describe('the next goal', () => {
	test('sits on the way towards the seal, then on its room, moves to the river seal and goes when both are broken', async ({ page }) => {
		await boot(page, 'map-goal-next');
		// Before the back alley has been seen there is no star here, only the ways (#572, e2e/newcomer.spec.ts).
		await expect.poll(async () => (await minimap(page)).goal).toEqual({ seal: 'seal-stone', room: null, way: null, edge: null });
		await enter(page, 'back-alley');
		await expect.poll(async () => (await minimap(page)).goal.way).toEqual({ room: 'back-alley', side: 'north' });

		// The whole forest known: the mark is on the seal's room, off the map from the village, so the box's edge points north.
		await visit(page, FOREST);
		await enter(page, 'village');
		await expect.poll(async () => (await minimap(page)).goal).toEqual({ seal: 'seal-stone', room: null, way: null, edge: 'north' });
		await enter(page, 'guardian-glade');
		await expect.poll(async () => (await minimap(page)).goal).toEqual({ seal: 'seal-stone', room: 'seal-stone', way: null, edge: null });

		// The forest seal breaks under the heir: the goal is the river seal, by the door that just opened.
		await enter(page, 'seal-stone');
		await expect.poll(async () => (await minimap(page)).goal.room).toBe('seal-stone');
		await breakSeal(page, 'seal-stone');
		await expect.poll(async () => (await minimap(page)).goal).toEqual({ seal: 'river-seal', room: null, way: { room: 'seal-stone', side: 'west' }, edge: null });

		await breakSeal(page, 'river-seal');
		// No seal left: the star is on the nearest way, since there is still river to see (#571).
		await expect.poll(async () => (await minimap(page)).goal).toEqual({ seal: null, room: null, way: { room: 'seal-stone', side: 'west' }, edge: null });
		expect(waysOf(await minimap(page), 'seal-stone')).toEqual(['west']);
	});

	test('the Map tab names the goal, and each room says its ways and the goal in words', async ({ page }) => {
		await boot(page, 'map-goal-tab');
		await openMap(page);
		const line = page.locator('#map-goal');
		await expect(line).toHaveText('Next: break the forest seal. A way not yet taken leads on from the village square.');
		await expect(line.locator('svg')).toHaveCount(1);
		await expect(page.locator('#panel-map')).toHaveAttribute('aria-describedby', 'map-goal');
		const village = page.locator('#map-village');
		await expect(village).toHaveAccessibleName('Village square, the village. As it always was. A way not yet taken leads north, east and west. The way to the next seal leads north. You are here.');
		await expect(village.locator('.map-way')).toHaveCount(3);
		await expect(village.locator('.map-way[data-goal]')).toHaveAttribute('data-side', 'north');
		// The star is drawn, not a ring: shape, not colour, tells the goal's way from the others.
		await expect(village.locator('.map-way[data-goal] svg')).toHaveCount(1);
		await expect(village.locator('.map-way:not([data-goal]) svg')).toHaveCount(0);
		await closeMap(page);

		await visit(page, FOREST);
		await openMap(page);
		await expect(line).toHaveText('Next: break the forest seal. It waits at the seal stone.');
		const seal = page.locator('#map-seal-stone');
		await expect(seal).toHaveAttribute('data-goal', 'true');
		await expect(seal).toHaveAccessibleName(/^Seal stone, the forest\. .*The next seal is here\.$/);
		await expect(page.locator('.map-way[data-goal]')).toHaveCount(0);
		await closeMap(page);

		await breakSeal(page, 'seal-stone');
		await openMap(page);
		await expect(line).toHaveText('Next: break the river seal. A way not yet taken leads on from the seal stone.');
		await expect(page.locator('#map-seal-stone')).not.toHaveAttribute('data-goal', 'true');
		await expect(page.locator('#map-seal-stone .map-way[data-goal]')).toHaveAttribute('data-side', 'west');
		await closeMap(page);

		await breakSeal(page, 'river-seal');
		await openMap(page);
		await expect(line).toHaveText('Every seal is broken. A way not yet taken leads on from the village square.');
		// The star goes to the nearest way (#571). With nothing left it goes too: e2e/pointer.spec.ts.
		await expect(line.locator('svg')).toHaveCount(1);
		await expect(village.locator('.map-way[data-goal]')).toHaveAttribute('data-side', 'east');
		await expect(village).toHaveAccessibleName(/The nearest one leads east\./);
	});
});

/** Review of #439: left to scroll with the map, the line was gone as soon as the map ran past it, which is when it is wanted. */
for (const { width, height, text } of [
	{ width: 1280, height: 720, text: 1 },
	{ width: 960, height: 540, text: 2 },
]) {
	test(`the goal line stays in view over a map taller than the panel at ${width}x${height} and ${text * 100}% text`, async ({ page }) => {
		test.slow();
		await page.setViewportSize({ width, height });
		const kingdom = `map-goal-line-${width}`;
		// Two regions known, the river seal still to break.
		const save = twoRegions(kingdom);
		delete save.seals['river-seal'];
		await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}&renderer=none`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t }), text);
		await openMap(page);
		const view = () =>
			page.evaluate(() => {
				const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().toJSON() as DOMRect;
				const panel = document.querySelector<HTMLElement>('#panel-map')!;
				// The line that shows: pinned in the panel, or its copy over the footer on the short screen.
				const pinned = getComputedStyle(document.querySelector('#map-goal')!).position === 'sticky';
				return { line: rect(pinned ? '#map-goal' : '.map-goal-foot'), dialog: rect('#settings-menu, dialog.ana-menu'), panel: rect('#panel-map'), room: document.activeElement!.getBoundingClientRect().toJSON() as DOMRect, scrolls: panel.scrollHeight > panel.clientHeight, focus: document.activeElement!.id };
			});
		const check = async () => {
			const v = await view();
			expect(v.scrolls, 'the map is taller than the panel').toBe(true);
			expect(v.line.height).toBeGreaterThan(0);
			// Whole inside the dialog: pinned to the panel's top, or under the panel on the short screen.
			expect(v.line.top).toBeGreaterThanOrEqual(v.dialog.top);
			expect(v.line.bottom).toBeLessThanOrEqual(v.dialog.bottom);
			expect(v.line.left).toBeGreaterThanOrEqual(v.dialog.left);
			expect(v.line.right).toBeLessThanOrEqual(v.dialog.right);
			const pinned = Math.abs(v.line.top - v.panel.top) <= 2;
			expect(pinned || v.line.top >= v.panel.bottom - 1, `line ${JSON.stringify(v.line)} against panel ${JSON.stringify(v.panel)}`).toBe(true);
			// The focused room is in the panel's view and the line doesn't cover it.
			expect(v.room.bottom, v.focus).toBeGreaterThan(v.panel.top);
			expect(v.room.top, v.focus).toBeLessThan(v.panel.bottom);
			expect(v.room.top >= v.line.bottom - 1 || v.room.bottom <= v.line.top + 1, `${v.focus} clear of the line`).toBe(true);
		};
		await expect(page.locator('#map-goal')).toHaveText(/^Next: break the river seal\./);
		await check();
		if (MEDIA) await page.screenshot({ path: `${MEDIA}/map-line-${width}x${height}.png` });
		// And after walking to the far end of the map.
		await page.locator('#map-river-seal').focus();
		await check();
		await page.locator('#map-village').focus();
		await check();
		// Only the Map tab has it.
		await page.getByRole('tab', { name: 'Family' }).click();
		await expect(page.locator('#panel-family')).toBeVisible();
		await expect(page.locator('#map-goal')).toBeHidden();
	});
}

/** The marks hang outside the rooms, so they must not move the fit (#245) or leave the top band. */
for (const { width, height, text } of [
	{ width: 640, height: 360, text: 1.5 },
	{ width: 800, height: 450, text: 2 },
	{ width: 1280, height: 720, text: 1 },
]) {
	test(`the marks leave the minimap's box as it was and keep to the top band at ${width}x${height} and ${text * 100}% text`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await boot(page, `map-goal-fit-${width}-${text}`);
		await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t }), text);
		await visit(page, [...FOREST, 'river-seal']);
		// Five rows north of the seal's room, so its star is on the box's south edge; the bridge behind is a way.
		await enter(page, 'river-seal');
		await expect.poll(async () => (await minimap(page)).current).toBe('river-seal');
		const m = await minimap(page);
		if (!m.visible) return; // Too small to draw at all: hidden, which is fine.
		expect(m.goal).toEqual({ seal: 'seal-stone', room: null, way: null, edge: 'south' });
		expect(m.ways.length).toBeGreaterThan(0);
		const box = await page.evaluate(() => {
			const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().toJSON() as DOMRect;
			const root = document.querySelector<HTMLElement>('#minimap')!;
			const marked = rect('.minimap-grid');
			// The same rooms without the marks.
			const marks = [...root.querySelectorAll<HTMLElement>('.minimap-way')];
			for (const mark of marks) mark.style.display = 'none';
			const bare = rect('.minimap-grid');
			for (const mark of marks) mark.style.display = '';
			return { marked, bare, star: rect('.minimap-goal-edge'), ways: marks.map((w) => w.getBoundingClientRect().toJSON() as DOMRect), mm: rect('#minimap'), height: innerHeight, width: innerWidth };
		});
		expect(box.marked).toEqual(box.bare);
		expect(box.star.bottom, 'south star').toBeLessThanOrEqual(box.height * 0.5);
		for (const way of box.ways) {
			expect(way.bottom).toBeLessThanOrEqual(box.height * 0.5);
			expect(way.right).toBeLessThanOrEqual(box.width);
			expect(way.top).toBeGreaterThanOrEqual(0);
		}
	});
}

test.describe('PR shots', () => {
	test.skip(!MEDIA, 'set PR_MEDIA=1 to write the screenshots');
	// WebGL without a GPU is slow, slower still on a busy machine.
	const patient = expect.configure({ timeout: 30_000 });
	test.use({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });

	for (const palette of ['normal', 'colour-safe'] as const) {
		test(`minimap and Map tab, ${palette}`, async ({ page }) => {
			test.slow();
			await boot(page, `map-goal-shots-${palette}`, '');
			await page.evaluate((safe) => window.__game!.do('setSettings', { colourSafe: safe }), palette === 'colour-safe');
			const corner = { x: 1280 - 420, y: 0, width: 420, height: 300 };

			// Early on: three rooms known, and the star on the way north out of the back alley.
			await visit(page, VILLAGE);
			await enter(page, 'market-street');
			await patient.poll(async () => (await minimap(page)).goal.way).toEqual({ room: 'back-alley', side: 'north' });
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/minimap-way-${palette}.png`, clip: corner });
			if (palette === 'normal') await page.screenshot({ path: `${MEDIA}/play-way-${palette}.png` });
			await openMap(page);
			await page.screenshot({ path: `${MEDIA}/map-way-${palette}.png` });
			await closeMap(page);

			// The forest known: the star on the seal's room, with the changed thorn maze beside it for contrast.
			await visit(page, FOREST);
			await page.evaluate(() => {
				(window.__game as unknown as Hook).ctx.kingdom.update((s) => {
					s.rooms['thorn-maze'] = { stateId: 'overgrown', changedInGeneration: s.generation, visited: true, cleared: [], scuffs: [] };
				});
			});
			await enter(page, 'stag-approach');
			await patient.poll(async () => (await minimap(page)).goal.room).toBe('seal-stone');
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/minimap-room-${palette}.png`, clip: corner });
			await openMap(page);
			await page.locator('#map-seal-stone').focus();
			await page.screenshot({ path: `${MEDIA}/map-room-${palette}.png` });
			await closeMap(page);

			// Back in the village the seal is off the minimap: the star sits on the box's north edge.
			await enter(page, 'village');
			await patient.poll(async () => (await minimap(page)).goal.edge).toBe('north');
			await page.waitForTimeout(600);
			await page.screenshot({ path: `${MEDIA}/minimap-edge-${palette}.png`, clip: corner });
		});
	}
});
