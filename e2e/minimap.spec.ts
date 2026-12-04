import { expect, test, type Page } from '@playwright/test';
import { bootGame, gotoGame } from './game';

type Minimap = { visible: boolean; rooms: string[]; current: string | null; fresh: string[] };
type MinimapHook = {
	minimap: Minimap;
	ctx: {
		bus: { emit(type: string, payload: unknown): void };
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, { stateId: string; changedInGeneration: number }> }) => void): void };
	};
};
const game = <T>(page: Page, fn: (g: MinimapHook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const minimap = (page: Page) => game(page, (g) => g.minimap);
const enter = (page: Page, room: string) => page.evaluate((r) => window.__game!.do('enterRoom', r), room);

/** #193: a glance at the kingdom on entering each room, or all the time with the setting on. */
test.describe('minimap', () => {
	test('fades in on entering a room with the heir marked, then fades out', async ({ page }) => {
		await bootGame(page, 'minimap-fade', 'renderer=none');
		await enter(page, 'market-street');
		await expect.poll(() => minimap(page)).toMatchObject({ visible: true, current: 'market-street' });
		expect((await minimap(page)).rooms).toEqual(expect.arrayContaining(['market-street', 'village']));
		await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'true');
		// About 2 s of real time, then gone.
		await expect.poll(async () => (await minimap(page)).visible, { timeout: 5_000 }).toBe(false);
		await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'false');
		await enter(page, 'village');
		await expect.poll(() => minimap(page)).toMatchObject({ visible: true, current: 'village' });
	});

	test('waits behind the generation card, then gives its glance once the card goes (#478)', async ({ page }) => {
		// No skipIntro: the first card plays, and the first room is entered under it.
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=minimap-card&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null && (window.__game as unknown as { hud: { card: boolean } }).hud.card);
		// Sampled across the card's 2 s, longer than the glance itself: it never shows on the card.
		const under: boolean[] = [];
		for (let i = 0; i < 6; i++) {
			const at = await game(page, (g) => ({ card: (g as unknown as { hud: { card: boolean } }).hud.card, visible: g.minimap.visible }));
			if (!at.card) break;
			under.push(at.visible);
			await page.waitForTimeout(300);
		}
		expect(under.length).toBeGreaterThan(0);
		expect(under).not.toContain(true);
		// The card goes: the room's glance follows, then fades as usual.
		await page.keyboard.press('KeyE');
		await expect.poll(() => minimap(page)).toMatchObject({ visible: true, current: 'village' });
		await expect.poll(async () => (await minimap(page)).visible, { timeout: 5_000 }).toBe(false);
	});

	test('flags a room changed at the last life', async ({ page }) => {
		await bootGame(page, 'minimap-fresh', 'renderer=none');
		await enter(page, 'market-street');
		await game(page, (g) =>
			g.ctx.kingdom.update((s) => {
				s.rooms['market-street'].stateId = 'opened-wall';
				s.rooms['market-street'].changedInGeneration = s.generation;
			}),
		);
		await enter(page, 'village');
		await expect.poll(async () => (await minimap(page)).fresh).toEqual(['market-street']);
	});

	test('the setting keeps it up, the choice survives a reload, and a cinematic still hides it', async ({ page }) => {
		await bootGame(page, 'minimap-always', 'renderer=none');
		await page.keyboard.press('Escape');
		await page.getByRole('switch', { name: 'Always show the minimap' }).check();
		// Paused, it hides: the Map tab is there.
		expect((await minimap(page)).visible).toBe(false);
		await page.keyboard.press('Escape');
		// Resumed and well past the fade, it stays.
		await page.waitForTimeout(3_000);
		expect((await minimap(page)).visible).toBe(true);

		await gotoGame(page, '/?seed=1&skipIntro=1&renderer=none&kingdom=minimap-always');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.waitForTimeout(3_000);
		expect((await minimap(page)).visible).toBe(true);

		await game(page, (g) => g.ctx.bus.emit('cinematic:started', { id: 'test' }));
		expect((await minimap(page)).visible).toBe(false);
		await game(page, (g) => g.ctx.bus.emit('cinematic:ended', { id: 'test' }));
		expect((await minimap(page)).visible).toBe(true);
	});
});

/** Every room on the map, from world/rooms (#245's worst case is a fully known kingdom). */
const ALL_ROOMS = ['back-alley', 'bramble-path', 'cellar', 'chapel', 'cracked-wall', 'dash-gap', 'ember-hollow', 'fallen-oak', 'forest-edge', 'guardian-glade', 'hunter-blind', 'market-street', 'mossy-bridge', 'mushroom-ring', 'old-shrine', 'pot-corridor', 'seal-stone', 'stag-approach', 'sunken-path', 'swarm-hive', 'thorn-maze', 'village', 'well-yard', 'woodcutter-camp'];

/** #245's review sizes: 800x450 at 150% hid the spell ring entirely. */
const FITS = [
	{ width: 800, height: 450, text: 1.5 },
	{ width: 1280, height: 720, text: 2 },
	{ width: 640, height: 360, text: 1 },
	{ width: 640, height: 360, text: 1.25 },
	// #247: here the map used to fall back to the heir's own row and lose the changed room above.
	{ width: 693, height: 390, text: 1.5 },
	// #250: these still fell to one row, lost the changed neighbour, and drew it bigger than the 3-row map.
	{ width: 640, height: 360, text: 1.5, tightest: true },
	{ width: 800, height: 450, text: 2, tightest: true },
];

/** Each checked room, and a changed room one row away that must stay on the map (#247). */
const CHECKS = [
	{ room: 'woodcutter-camp', changed: 'bramble-path' },
	{ room: 'mossy-bridge', changed: 'bramble-path' },
	{ room: 'village', changed: 'market-street' },
];

for (const { width, height: viewHeight, text, tightest } of FITS) {
	test(`a fully known kingdom stays clear of the spell glyph and the toasts at ${width}x${viewHeight} and ${text * 100}% text (#245, #247, #250)`, async ({ page }) => {
		await page.setViewportSize({ width, height: viewHeight });
		await bootGame(page, `minimap-fit-${width}-${text}`, 'renderer=none');
		await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t, minimap: true }), text);
		await page.evaluate((ids) => {
			const g = window.__game as unknown as { ctx: { kingdom: { update(fn: (s: { generation: number; rooms: Record<string, unknown> }) => void): void } } };
			g.ctx.kingdom.update((s) => {
				for (const id of ids) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
				// Changed at the last life's end: the rooms the map exists to point at.
				s.rooms['market-street'] = { stateId: 'opened-wall', changedInGeneration: s.generation, visited: true, cleared: [], scuffs: [] };
				s.rooms['bramble-path'] = { stateId: 'scorched', changedInGeneration: s.generation, visited: true, cleared: [], scuffs: [] };
			});
		}, ALL_ROOMS);
		await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await expect(page.locator('.hud-spell')).toBeVisible();
		// The middle of the forest: the most rooms in reach.
		for (const { room, changed } of CHECKS) {
			await enter(page, room);
			await expect.poll(async () => (await minimap(page)).current).toBe(room);
			const { mm, spell, height } = await page.evaluate(() => {
				const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().toJSON() as DOMRect;
				return { mm: r('#minimap'), spell: r('.hud-spell'), height: window.innerHeight };
			});
			const overlaps = mm.left < spell.right && spell.left < mm.right && mm.top < spell.bottom && spell.top < mm.bottom;
			expect(overlaps, `${room}: minimap ${JSON.stringify(mm)} vs spell ${JSON.stringify(spell)}`).toBe(false);
			// The top band only: the toast column lives in the lower half.
			expect(mm.bottom).toBeLessThanOrEqual(height * 0.5);
			expect((await minimap(page)).rooms.length).toBeGreaterThan(1);
			expect((await minimap(page)).fresh, `${room}: the changed ${changed} one row away`).toContain(changed);
			if (tightest) {
				// Dropping rows never grows the rooms back to full size (#250).
				const scale = await page.evaluate(() => parseFloat((document.querySelector('.minimap-grid') as HTMLElement).style.fontSize || '1'));
				expect(scale, `${room}: room scale`).toBeLessThan(0.5);
			}
		}
	});
}

/** #251: changed rooms 3 rows up and 3 down used to stretch the map past the band at every reach. */
for (const { width, height: viewHeight, text } of [
	{ width: 800, height: 450, text: 2 },
	{ width: 640, height: 360, text: 1.5 },
	{ width: 640, height: 360, text: 1.25 },
	{ width: 693, height: 390, text: 1.5 },
	{ width: 480, height: 270, text: 1 },
]) {
	test(`changed rooms 3 up and 3 down still fit at ${width}x${viewHeight} and ${text * 100}% text, with an arrow for any left out (#251)`, async ({ page }) => {
		await page.setViewportSize({ width, height: viewHeight });
		await bootGame(page, `minimap-up3down3-${width}-${text}`, 'renderer=none');
		await page.evaluate((t) => window.__game!.do('setSettings', { textScale: t, minimap: true }), text);
		await page.evaluate((ids) => {
			const g = window.__game as unknown as { ctx: { kingdom: { update(fn: (s: { generation: number; rooms: Record<string, unknown> }) => void): void } } };
			g.ctx.kingdom.update((s) => {
				for (const id of ids) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
				s.rooms['old-shrine'] = { stateId: 'overgrown', changedInGeneration: s.generation, visited: true, cleared: [], scuffs: [] };
				s.rooms['market-street'] = { stateId: 'opened-wall', changedInGeneration: s.generation, visited: true, cleared: [], scuffs: [] };
			});
		}, ALL_ROOMS);
		await game(page, (g) => g.ctx.bus.emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await enter(page, 'woodcutter-camp');
		await expect.poll(async () => (await minimap(page)).current).toBe('woodcutter-camp');
		const state = (await minimap(page)) as Minimap & { edges: string[] };
		if (!state.visible) return; // Too small to draw at all: hidden, which is fine.
		const { mm, spell, height, arrowBottom } = await page.evaluate(() => {
			const r = (sel: string) => document.querySelector(sel)!.getBoundingClientRect().toJSON() as DOMRect;
			const south = document.querySelector('.minimap-edge-south:not([hidden])');
			return { mm: r('#minimap'), spell: r('.hud-spell'), height: window.innerHeight, arrowBottom: south ? south.getBoundingClientRect().bottom : 0 };
		});
		const overlaps = mm.left < spell.right && spell.left < mm.right && mm.top < spell.bottom && spell.top < mm.bottom;
		expect(overlaps, `minimap ${JSON.stringify(mm)} vs spell ${JSON.stringify(spell)}`).toBe(false);
		expect(mm.bottom).toBeLessThanOrEqual(height * 0.5);
		expect(arrowBottom, 'south arrow').toBeLessThanOrEqual(height * 0.5);
		// Each changed room is on the map or pointed at from the edge on its side.
		expect(state.fresh.includes('old-shrine') || state.edges.includes('north'), 'old-shrine, north').toBe(true);
		expect(state.fresh.includes('market-street') || state.edges.includes('south'), 'market-street, south').toBe(true);
	});
}
