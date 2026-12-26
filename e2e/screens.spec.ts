import type { Page } from '@playwright/test';
import type { KingdomSave } from '../src/core/kingdom';
import { riverFinds, threeGenerations, twoRegions } from '../src/systems/settings/fixtures';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

/** #72: Family and Map tabs in the pause menu. */

type Hook = GameHook & {
	paused: boolean;
	menuTab: string | null;
	awaitingContinue: number | null;
	kingdom: { rooms: Record<string, { stateId: string; visited: boolean }> };
	ctx: { entities: { player: { controllable: boolean } } };
};

const MEDIA = 'docs/pr-media/72';
/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test ...`. */
const capture = (page: Page, path: string) => (process.env.CAPTURE === '1' ? page.screenshot({ path }).then(() => undefined) : Promise.resolve());
/** The menus are DOM, so skip WebGL unless capturing PR shots: software GL made each pad tap's two frames slow on CI (#205). */
const RENDERER = process.env.CAPTURE === '1' || process.env.PR_MEDIA ? '' : 'renderer=none';
/** #287's shots: `PR_MEDIA=1 npx playwright test screens -g "two regions"`. */
const MEDIA_287 = 'docs/pr-media/287';
const shoot = (page: Page, name: string) => (process.env.PR_MEDIA ? page.screenshot({ path: `${MEDIA_287}/${name}.png` }).then(() => undefined) : Promise.resolve());

// Boots, plays generations or reloads; slow on a busy machine.
test.beforeEach(() => test.slow());

const menuTab = (page: Page) => page.evaluate(() => (window.__game as unknown as Hook).menuTab);

/** Open a kingdom from a fixture save, as a returning player would. */
async function bootFixture(page: Page, kingdom: string, save: KingdomSave = threeGenerations(kingdom), query = ''): Promise<void> {
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s), [kingdom, JSON.stringify(save)]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER ? `&${RENDERER}` : ''}${query}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
}

/** Die where the heir stands and carry on as the next heir. */
async function dieAndContinue(page: Page, generation: number): Promise<void> {
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(
		(g) => {
			const game = window.__game as unknown as Hook;
			if (game.awaitingContinue) game.do('continueRun');
			return game.generation === g && game.events.lastIndexOf('run:started') > game.events.lastIndexOf('player:died');
		},
		generation,
		{ timeout: 15_000 },
	);
}

test('the fixture kingdom: M opens the map, the Family tab lists three heirs', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootFixture(page, 'screens-fixture');

	await page.keyboard.press('KeyM');
	await expect(page.locator('#panel-map')).toBeVisible();
	expect(await menuTab(page)).toBe('map');
	expect(await page.evaluate(() => window.__game!.events)).toContain('screen:opened');
	await expect(page.locator('#map-pot-corridor')).toHaveAttribute('data-tell', 'collapsed-floor');
	await expect(page.locator('#map-well-yard')).toHaveAttribute('aria-label', /Bren's lost pouch, 18 coins/);
	await expect(page.locator('#map-old-shrine')).toHaveAttribute('aria-label', /ancestor's chest/);
	await expect(page.locator('#map-village')).toHaveAttribute('aria-current', 'location');
	await expect(page.locator('#map-village')).toBeFocused();
	// Never visited: hidden.
	await expect(page.locator('#map-chapel')).toHaveCount(0);
	await expect(page.locator('#map-seal-stone')).toHaveCount(0);
	await page.locator('#map-pot-corridor').focus();
	await expect(page.locator('#map-detail')).toContainText('Changed in generation 2: Floor collapsed across the middle');
	await capture(page, `${MEDIA}/1-map.png`);

	await page.locator('#tab-family').click();
	const heirs = page.locator('.family-heir');
	await expect(heirs).toHaveCount(3);
	await expect(heirs.nth(0)).toContainText('Aldric');
	await expect(heirs.nth(0)).toContainText('Fell in the');
	await expect(heirs.nth(0)).toContainText('Changed the');
	await expect(heirs.nth(0)).toContainText('Hid the');
	await expect(heirs.nth(1)).toContainText('Spared the forest guardian');
	await expect(heirs.nth(1)).toContainText('Broke the forest seal');
	// Each coin fact once per card (#237): banked, then where Bren's dropped coins are, in one line.
	const coinLines = await heirs.evaluateAll((cards) => cards.map((c) => [...c.querySelectorAll('.family-coins')].map((li) => li.textContent)));
	for (const lines of coinLines) expect(new Set(lines).size).toBe(lines.length);
	expect(coinLines[0]).toEqual(['40 coins banked']);
	expect(coinLines[1]).toEqual(['24 coins banked', '18 coins still lie in the well yard']);
	await expect(heirs.nth(0)).not.toContainText('seal');
	await expect(heirs.nth(2)).toContainText('On the road now');
	await expect(heirs.locator('svg[role="img"]')).toHaveCount(3);
	await capture(page, `${MEDIA}/2-family.png`);

	// M from another tab flips to the map; M on the map closes the menu.
	await page.keyboard.press('KeyM');
	expect(await menuTab(page)).toBe('map');
	await page.keyboard.press('KeyM');
	await expect(page.locator('#settings-menu')).toBeHidden();
	await page.waitForFunction(() => !(window.__game as unknown as Hook).paused);
	expect(await page.evaluate(() => window.__game!.events)).toContain('screen:closed');
	expect(errors).toEqual([]);
});

test('two regions: the map bands the river above the forest, and the family tree names the troll and the river (#287)', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootFixture(page, 'screens-river', twoRegions('screens-river'), '&room=willow-gate');
	expect(await page.evaluate(() => window.__game!.currentRoom)).toBe('willow-gate');

	await page.keyboard.press('KeyM');
	await expect(page.locator('#panel-map')).toBeVisible();
	// One band per region, north first, each named; the river's rows sit above the forest's.
	const bands = page.locator('.map-band');
	expect(await bands.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.area))).toEqual(['river', 'forest', 'village']);
	expect(await page.locator('.map-band-name').allTextContents()).toEqual(['The river', 'The forest', 'The village']);
	const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
	const [river, forest] = [await box('.map-band-river'), await box('.map-band-forest')];
	expect(river.y + river.height).toBeLessThanOrEqual(forest.y + 1);
	// Every known river room sits inside the river band, and none of the forest's does.
	const inBand = (cell: { y: number; height: number }, band: { y: number; height: number }) => cell.y >= band.y - 1 && cell.y + cell.height <= band.y + band.height + 1;
	const riverRooms = ['willow-gate', 'reed-shallows', 'mill-race', 'ferry-landing', 'toll-house', 'bridge-foot', 'stepping-stones', 'weir', 'otter-holt', 'ruined-bridge', 'old-ford', 'river-seal'];
	expect(await page.locator('.map-room[data-area="river"]').evaluateAll((els) => els.map((e) => e.id.replace('map-', '')).sort())).toEqual([...riverRooms].sort());
	for (const id of riverRooms) expect(inBand(await box(`#map-${id}`), river), id).toBe(true);
	expect(inBand(await box('#map-seal-stone'), river)).toBe(false);
	expect(inBand(await box('#map-seal-stone'), forest)).toBe(true);
	// Unvisited river rooms stay hidden.
	await expect(page.locator('#map-heron-island')).toHaveCount(0);
	// The names don't cover a room, and the map fits the menu without a sideways scroll.
	const names = await page.locator('.map-band-name').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right));
	const firstRoom = await page.locator('.map-room').evaluateAll((els) => Math.min(...els.map((e) => e.getBoundingClientRect().left)));
	for (const right of names) expect(right).toBeLessThanOrEqual(firstRoom + 1);
	expect(await page.locator('#panel-map').evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);

	// Each name sticks to the top of the panel while its band is in view and stops at the band's end, so
	// at any scroll position, at 100% and 200% text, no two names overlap and each lies inside its own band.
	for (const textScale of [2, 1]) {
		await page.evaluate((scale) => window.__game!.do('setSettings', { textScale: scale }), textScale);
		const checked = await page.evaluate(async () => {
			const panel = document.querySelector<HTMLElement>('#panel-map')!;
			const frame = () => new Promise((done) => requestAnimationFrame(done));
			const mid = (area: string) => {
				const band = panel.querySelector<HTMLElement>(`.map-band-${area}`)!.getBoundingClientRect();
				return panel.scrollTop + band.top + band.height / 2 - panel.getBoundingClientRect().top;
			};
			const end = panel.scrollHeight - panel.clientHeight;
			const stops = [0, mid('river'), mid('forest'), end, ...Array.from({ length: 40 }, (_, i) => (end * i) / 39)];
			const problems: string[] = [];
			for (const top of stops) {
				panel.scrollTop = top;
				await frame();
				const names = [...panel.querySelectorAll<HTMLElement>('.map-band-name')].map((e) => ({ area: e.dataset.area!, box: e.getBoundingClientRect(), band: e.closest('.map-band')!.getBoundingClientRect() }));
				for (const [i, a] of names.entries()) {
					if (a.box.top < a.band.top - 1 || a.box.bottom > a.band.bottom + 1) problems.push(`${a.area} outside its band at ${Math.round(top)}`);
					for (const b of names.slice(i + 1)) if (a.box.top < b.box.bottom && b.box.top < a.box.bottom) problems.push(`${a.area} over ${b.area} at ${Math.round(top)}`);
				}
			}
			panel.scrollTop = mid('forest');
			await frame();
			const view = panel.getBoundingClientRect();
			const forest = panel.querySelector<HTMLElement>('.map-band-name[data-area="forest"]')!.getBoundingClientRect();
			// Its start is at the top of the panel (at 200% text a 720p panel is shorter than the whole name).
			const midForestNamed = forest.top >= view.top - 1 && forest.top <= view.top + 40;
			panel.scrollTop = 0;
			return { problems, midForestNamed, scrolls: end > 0 };
		});
		expect(checked.problems, `text ${textScale}`).toEqual([]);
		// Scrolled halfway down the forest, its name still starts at the top of the panel.
		if (checked.scrolls) expect(checked.midForestNamed, `text ${textScale}`).toBe(true);
	}

	// Changes show their tells: the troll's mended bridge, the weir, and the river's own turn.
	await expect(page.locator('#map-ruined-bridge')).toHaveAttribute('data-tell', 'mended');
	await expect(page.locator('#map-bridge-foot')).toHaveAttribute('data-tell', 'mended');
	await expect(page.locator('#map-weir')).toHaveAttribute('data-tell', 'collapsed-floor');
	await expect(page.locator('#map-weir')).toHaveAttribute('aria-label', /Cael's lost pouch, 12 coins/);
	await expect(page.locator('#map-toll-house')).toHaveAttribute('data-tell', 'flooded');
	await expect(page.locator('#map-toll-house')).toHaveAttribute('aria-label', /^Toll house, the river\. The river rose in generation 5: /);
	await expect(page.locator('#map-willow-gate')).toHaveAttribute('aria-current', 'location');
	await expect(page.locator('#map-willow-gate')).toBeFocused();
	await page.locator('#map-ruined-bridge').focus();
	await expect(page.locator('#map-detail')).toHaveText('Ruined bridge, the river. Changed in generation 4: The troll mended its bridge.');
	// The arrow keys still walk the map across the band edge: north from the seal stone is the willow gate.
	await page.locator('#map-seal-stone').focus();
	await page.keyboard.press('ArrowUp');
	await expect(page.locator('#map-willow-gate')).toBeFocused();
	if (process.env.PR_MEDIA) {
		// Mid-scroll at 720p: the river's name has stopped at its band's end, the forest's has taken the top.
		await page.locator('#panel-map').evaluate((e) => (e.scrollTop = 429));
		await shoot(page, 'map-two-regions-scrolled');
		// Tall enough for all three bands at once, then the colour-safe palette (the forest band goes amber).
		await page.setViewportSize({ width: 1280, height: 1640 });
		await page.locator('#panel-map').evaluate((e) => (e.scrollTop = 0));
		await shoot(page, 'map-two-regions');
		await page.evaluate(() => window.__game!.do('setSettings', { colourSafe: true }));
		await shoot(page, 'map-two-regions-colour-safe');
		await page.evaluate(() => window.__game!.do('setSettings', { colourSafe: false }));
		await page.setViewportSize({ width: 1280, height: 720 });
	}

	await page.locator('#tab-family').click();
	const heirs = page.locator('.family-heir');
	await expect(heirs).toHaveCount(5);
	await expect(heirs.nth(1)).toContainText('Spared the forest guardian');
	await expect(heirs.nth(1)).toContainText('Broke the forest seal');
	await expect(heirs.nth(2)).toContainText("Paid the bridge troll's toll");
	await expect(heirs.nth(2)).toContainText('Changed the ruined bridge: mended');
	// The garden keeps the mended look on the map but has its own caption: nothing at the bridge foot was mended (#358).
	await expect(heirs.nth(2)).toContainText('Changed the bridge foot: a garden was planted');
	await expect(heirs.nth(2)).not.toContainText('bridge foot: mended');
	await expect(heirs.nth(2)).not.toContainText('seal');
	await expect(heirs.nth(3)).toContainText('Passed the bridge troll');
	await expect(heirs.nth(3)).toContainText('Broke the river seal');
	await expect(heirs.nth(3).locator('.family-turn')).toHaveText('After their time, the river rose over the willow gate, the reed shallows, the toll house and the old ford');
	await expect(heirs.nth(3).locator('.family-turn svg.map-tell-flooded')).toHaveCount(1);
	await expect(heirs.nth(4)).toContainText('On the road now');
	// No raw string keys anywhere on either tab.
	expect(await page.locator('#settings-menu').evaluate((e) => e.textContent)).not.toMatch(/family\.|map\./);
	if (process.env.PR_MEDIA) {
		await page.waitForFunction(() => ((window.__game as unknown as { familyPortraits: { painted: number } }).familyPortraits?.painted ?? 0) >= 5);
		await heirs.nth(3).scrollIntoViewIfNeeded();
		await heirs.nth(2).evaluate((e) => e.scrollIntoView({ block: 'start' }));
		await shoot(page, 'family-two-regions');
		// #358's shot: `PR_MEDIA=1 MEDIA_NAME=after npx playwright test screens -g "two regions"`.
		await heirs.nth(2).screenshot({ path: `docs/pr-media/358/${process.env.MEDIA_NAME ?? 'after'}-family-bridge-foot.png` });
	}
	expect(errors).toEqual([]);
});

/** #351's shots: `PR_MEDIA=1 MEDIA_NAME=after npx playwright test screens -g "tree lines"`. */
const shoot351 = (page: Page, name: string) => (process.env.PR_MEDIA ? page.screenshot({ path: `docs/pr-media/351/${process.env.MEDIA_NAME ?? 'after'}-${name}.png` }).then(() => undefined) : Promise.resolve());

test("the river items' tree lines: each find says how it was got, and a stash find stays generic (#351)", async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootFixture(page, 'screens-tree-lines', riverFinds('screens-tree-lines'));
	await page.evaluate(() => window.__game!.do('openMenu', 'family'));
	const heirs = page.locator('.family-heir');
	await expect(heirs).toHaveCount(5);
	if (process.env.PR_MEDIA) {
		await page.waitForFunction(() => ((window.__game as unknown as { familyPortraits: { painted: number } }).familyPortraits?.painted ?? 0) >= 5);
		for (const scale of [1, 2]) {
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), scale);
			await heirs.nth(3).evaluate((e) => e.scrollIntoView({ block: 'start' }));
			await shoot351(page, `family-${scale * 100}`);
		}
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	}
	const finds = (n: number) => heirs.nth(n).locator('.family-find');
	await expect(finds(0)).toHaveText(["Found the founder's gauntlets"]);
	await expect(finds(2)).toHaveText(['Was given a reed whistle on Heron island']);
	await expect(finds(3)).toHaveText(["Found a kingfisher feather in the fisher's hut", 'Found a lantern moth in the otter holt', 'Was given a skipping stone on Heron island']);
	await expect(finds(4)).toHaveText(["Was given the ferryman's coin once the ferry ran again", 'Was given the bridge iron by the troll', 'Was given a willow band on Heron island', 'Found the lantern moth']);
	// The stash line is untouched.
	await expect(heirs.nth(0).locator('.family-stash')).toHaveText('Hid the ancestor\'s blade for a grandchild');
	// A screen reader reads the card by its name and each line as written: no raw keys.
	await expect(heirs.nth(4)).toHaveAttribute('aria-labelledby', 'family-5-name');
	expect(await page.locator('#panel-family').evaluate((e) => e.textContent)).not.toMatch(/item\.|family\./);
	// At 200% text every find line wraps inside its card: nothing cut off or scrolled sideways.
	for (const scale of [2, 1]) {
		await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), scale);
		const clipped = await page.locator('.family-find').evaluateAll((lines) =>
			lines.filter((li) => {
				const card = li.closest('.family-text')!.getBoundingClientRect();
				const box = li.getBoundingClientRect();
				return li.scrollWidth > li.clientWidth + 1 || box.right > card.right + 1;
			}).map((li) => li.textContent),
		);
		expect(clipped, `text ${scale}`).toEqual([]);
		expect(await page.locator('#panel-family').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `text ${scale}`).toBe(true);
	}
	expect(errors).toEqual([]);
});

test('after three real generations the family lists three heirs, and the map shows the changed room', async ({ page }) => {
	await bootGame(page, 'screens-real', RENDERER);
	// Die in the pot corridor: the death room always changes, so its new state shows on the map.
	await page.evaluate(() => window.__game!.do('enterRoom', 'pot-corridor'));
	await page.waitForFunction(() => window.__game?.currentRoom === 'pot-corridor');
	await dieAndContinue(page, 2);
	await dieAndContinue(page, 3);

	const rooms = await page.evaluate(() => (window.__game as unknown as Hook).kingdom.rooms);
	await page.evaluate(() => window.__game!.do('openMenu', 'family'));
	const heirs = page.locator('.family-heir');
	await expect(heirs).toHaveCount(3);
	await expect(heirs.nth(0)).toContainText('Fell in the');
	await expect(heirs.nth(1)).toContainText('Fell in the');
	await expect(heirs.nth(2)).toContainText('On the road now');
	await expect(heirs.nth(0)).toContainText('Changed the');

	await page.locator('#tab-map').click();
	const known = await page.locator('.map-room').evaluateAll((cells) => cells.map((c) => c.id.replace('map-', '')));
	const visited = Object.entries(rooms).filter(([, r]) => r.visited).map(([id]) => id);
	expect(known.sort()).toEqual([...new Set([...visited, 'village'])].sort());
	expect(rooms['pot-corridor'].stateId).not.toBe('base');
	await expect(page.locator('#map-pot-corridor')).toHaveAttribute('data-tell', /.+/);
	await expect(page.locator('#map-pot-corridor svg.map-icon')).toHaveCount(1);
});

test('a gamepad opens the map with Back, switches tabs with LB and RB, and closes with Back', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await bootFixture(page, 'screens-pad');
	// Two frames down and two up, so the game's and the menu's polls both see the press however slow the frames are.
	const tap = async (button: number) => {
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
	};
	const moves = () =>
		page.evaluate(() => (window.__game!.ctx as { bus: { log: { type: string; payload: { cue?: string } }[] } }).bus.log.filter((e) => e.type === 'fx:sound' && e.payload.cue === 'ui-move').length);
	await tap(8);
	await expect(page.locator('#panel-map')).toBeVisible();
	await expect(page.locator('#map-village')).toBeFocused();
	// Opening is audio/'s ui-open, not a move.
	expect(await moves()).toBe(0);
	// D-pad right walks the map to the nearest room east, not to the next item in a list.
	await tap(15);
	await expect(page.locator('.map-room:focus')).not.toHaveId('map-village');
	expect(await moves()).toBe(1);
	await tap(4);
	expect(await menuTab(page)).toBe('family');
	await tap(4);
	expect(await menuTab(page)).toBe('settings');
	await tap(5);
	await tap(5);
	expect(await menuTab(page)).toBe('map');
	await tap(8);
	await expect(page.locator('#settings-menu')).toBeHidden();
});

test('Tab opens the map from the game, moves focus inside the menu, and arrows walk the map', async ({ page }) => {
	await bootFixture(page, 'screens-tab');
	// Focus the game itself: its canvas when it draws, the page body without a renderer.
	await page.evaluate(() => {
		const canvas = document.querySelector('canvas');
		if (canvas) canvas.focus();
		else (document.activeElement as HTMLElement | null)?.blur();
	});
	await page.keyboard.press('Tab');
	await expect(page.locator('#panel-map')).toBeVisible();
	expect(await menuTab(page)).toBe('map');
	// paused before the screen opens.
	const order = await page.evaluate(() => window.__game!.events.filter((e) => e === 'game:paused' || e === 'screen:opened'));
	expect(order).toEqual(['game:paused', 'screen:opened']);
	await expect(page.locator('#map-village')).toBeFocused();
	await page.keyboard.press('ArrowUp');
	await expect(page.locator('#map-market-street')).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(page.locator('#map-village')).toBeFocused();
	// In the menu Tab moves focus and leaves the map open.
	await page.keyboard.press('Tab');
	expect(await menuTab(page)).toBe('map');
	await expect(page.locator('#map-village')).not.toBeFocused();
	await expect(page.locator('#settings-menu')).toBeVisible();
});

test('leaving Settings with the New kingdom question open cancels it, so B on another tab closes the menu', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await bootFixture(page, 'screens-reset-tab');
	const tap = async (button: number) => {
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
	};
	await tap(9);
	// With the pad's A, not a mouse click: a mouse press swaps the footer to the keyboard's controls, which stand taller
	// in some fonts and slide over a button at the panel's foot before the click lands.
	await page.locator('#kingdom-new').focus();
	await tap(0);
	await expect(page.locator('#kingdom-confirm')).toBeVisible();
	await tap(5);
	expect(await menuTab(page)).toBe('family');
	await tap(1);
	await expect(page.locator('#settings-menu')).toBeHidden();
	await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
	await tap(9);
	await expect(page.locator('#kingdom-new')).toBeVisible();
	await expect(page.locator('#kingdom-confirm')).toBeHidden();
});

test('the pad opens on Resume, up and down skip the tab row, left and right switch tabs (#120)', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await bootFixture(page, 'screens-pad-order');
	const tap = async (button: number) => {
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
	};
	const focusedRole = () => page.evaluate(() => document.activeElement?.getAttribute('role') ?? document.activeElement?.tagName ?? null);
	await tap(9);
	await expect(page.locator('#menu-resume')).toBeFocused();
	await capture(page, 'docs/pr-media/120/menu-opens-on-resume.png');
	for (let i = 0; i < 4; i++) {
		await tap(13);
		expect(await focusedRole()).not.toBe('tab');
	}
	await tap(12);
	await tap(12);
	await tap(12);
	await tap(12);
	await expect(page.locator('#menu-resume')).toBeFocused();
	// Up from Resume wraps to the bottom of Settings, never to the tab row.
	await tap(12);
	expect(await focusedRole()).not.toBe('tab');
	await tap(13);
	await expect(page.locator('#menu-resume')).toBeFocused();

	// Right off a button switches tab, onto that tab's first item.
	await tap(15);
	expect(await menuTab(page)).toBe('family');
	await expect(page.locator('#family-1')).toBeFocused();
	await tap(14);
	expect(await menuTab(page)).toBe('settings');
	await expect(page.locator('#menu-resume')).toBeFocused();
	await tap(4);
	expect(await menuTab(page)).toBe('map');
	await expect(page.locator('#map-village')).toBeFocused();
	await tap(5);
	expect(await menuTab(page)).toBe('settings');
	await expect(page.locator('#menu-resume')).toBeFocused();
});

test('keyboard: Resume comes before the tab row, and arrows on a tab switch tabs', async ({ page }) => {
	await bootFixture(page, 'screens-key-order');
	await page.keyboard.press('Escape');
	await expect(page.locator('#menu-resume')).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.locator('#tab-settings')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	expect(await menuTab(page)).toBe('family');
	await expect(page.locator('#tab-family')).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(page.locator('#menu-resume')).toBeFocused();
});
