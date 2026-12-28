import type { Page } from '@playwright/test';
import { twoMarks, twoRegions } from '../src/systems/settings/fixtures';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, gotoGame, test } from './game';

/**
 * The two Medium findings from M3a QA (#336): the map's description line, and what a barred door says.
 * `PR_MEDIA=before` or `PR_MEDIA=after` also shoots the doors into docs/pr-media/336/ and the map into docs/pr-media/364/ and docs/pr-media/375/; `before` (run on the
 * code as it was) only shoots, since the checks are what the fix made true.
 */
const BEFORE = process.env.PR_MEDIA === 'before';
/** The menu is DOM only, so its tests run without WebGL unless they are shooting. */
const RENDERER = process.env.PR_MEDIA ? '' : '&renderer=none';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** Walk the heir into `doorId` of the room they are in, and return what the door said. */
async function tryDoor(page: Page, roomId: string, doorId: string, states: Record<string, string> = {}): Promise<{ room: string; lines: string[] }> {
	const room = ROOMS[roomId]!;
	const door = room.doors.find((d) => d.id === doorId)!;
	const sign = door.side === 'north' || door.side === 'west' ? -1 : 1;
	const across = door.side === 'east' || door.side === 'west';
	const at = across ? { x: sign * (room.size.width / 2 - 1.3), y: 0, z: door.offset } : { x: door.offset, y: 0, z: sign * (room.size.depth / 2 - 1.3) };
	const step = across ? ([sign, 0] as const) : ([0, sign] as const);
	return page.evaluate(
		({ states, at, step }) => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			for (const [id, stateId] of Object.entries(states)) Object.assign(g.ctx.kingdom.room(id), { stateId, changedInGeneration: 1 });
			g.do('reloadRoom');
			g.do('clearEnemies');
			const lines: string[] = [];
			g.ctx.bus.on('bark:show', ({ id, text }: Any) => id === 'door-blocked' && lines.push(text));
			g.ctx.entities.player.teleport(at);
			g.move(step[0], step[1]);
			g.step(90);
			g.move(0, 0);
			return { room: g.currentRoom as string, lines };
		},
		{ states, at, step },
	);
}

/** PR media: the door's line while it is still up. */
async function shootDoor(page: Page, name: string): Promise<void> {
	if (!process.env.PR_MEDIA) return;
	await expect(page.locator('.hud-bark').first()).toBeVisible();
	await page.screenshot({ path: `docs/pr-media/336/${name}-${process.env.PR_MEDIA}.png` });
}

const FERRY = 'No ferryman, no ferry. Smash things at the ferry landing, and he may come back for the next heir.';

test.describe('a barred door says why (#336)', () => {
	test("the seal room's south door, once the bridge has fallen", async ({ page }) => {
		await bootGame(page, 'qa-door-bridge', `room=river-seal${RENDERER}`);
		const got = await tryDoor(page, 'river-seal', 'south', { 'ruined-bridge': 'fallen' });
		// The tell on that door names the bridge too, not a floor giving way.
		const captions = await page.evaluate(() => {
			const g = window.__game as Any;
			const captions: string[] = [];
			g.ctx.scene.traverse((o: Any) => o.userData.caption && captions.push(o.userData.caption));
			return captions;
		});
		expect(captions).toContain('The bridge fell');
		expect(captions).not.toContain('The floor gave way');
		await shootDoor(page, 'door-bridge-fallen');
		expect(got).toEqual({ room: 'river-seal', lines: ['Barred shut. The bridge has fallen into the river.'] });
	});

	test("the toll house's ford door, while the ford is too deep", async ({ page }) => {
		await bootGame(page, 'qa-door-ford', `room=toll-house${RENDERER}`);
		const got = await tryDoor(page, 'toll-house', 'ford');
		await shootDoor(page, 'door-ford-deep');
		expect(got).toEqual({ room: 'toll-house', lines: ['Barred shut. The ford runs too deep to cross.'] });
	});

	test('the ferry door says how the ferryman may come back', async ({ page }) => {
		await bootGame(page, 'qa-door-ferry', 'room=willow-gate&renderer=none');
		const got = await page.evaluate(() => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			g.do('clearEnemies');
			const lines: string[] = [];
			g.ctx.bus.on('bark:show', ({ id, text }: Any) => id === 'door-blocked' && lines.push(text));
			// On the jetty's far end, under the ferry door (as in river-a.spec.ts).
			g.ctx.entities.player.teleport({ x: -5, y: 0, z: -6.4 });
			g.move(0, -1);
			g.step(90);
			g.move(0, 0);
			return lines;
		});
		expect(got).toEqual([FERRY]);
	});

	// The same line from the room whose own change opens the door: it names the place, not a side (#338 review).
	for (const [roomId, doorId, line] of [
		['ferry-landing', 'ferry', FERRY],
		['woodcutter-camp', 'shortcut', "A fallen log bars the way. Smash up the woodcutters' camp, and they may clear it for the next heir."],
	] as const) {
		test(`the ${doorId} door from ${roomId} says what may open it`, async ({ page }) => {
			await bootGame(page, `qa-door-${roomId}`, `room=${roomId}${RENDERER}`);
			const got = await tryDoor(page, roomId, doorId);
			expect(got).toEqual({ room: roomId, lines: [line] });
		});
	}
});

/** Where the selected room and its description are, against the visible part of the Map panel. */
const mapView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.activeElement as HTMLElement;
		const rect = (e: Element) => {
			const { top, bottom, left, right } = e.getBoundingClientRect();
			return { top, bottom, left, right };
		};
		// The visible panel: its box inside the border, cut to the screen.
		const view = { top: Math.max(0, rect(panel).top + panel.clientTop), bottom: Math.min(innerHeight, rect(panel).bottom), left: rect(panel).left + panel.clientLeft, right: rect(panel).left + panel.clientLeft + panel.clientWidth };
		// The focus ring: a 0.2em outline 0.2em out (settings.css).
		const ring = 0.4 * parseFloat(getComputedStyle(room).fontSize);
		return { id: room.id, compact: !!room.closest('[data-compact]'), ring, area: room.dataset.area ?? null, label: room.getAttribute('aria-label'), text: document.querySelector('#map-detail')!.textContent, view, room: rect(room), detail: rect(document.querySelector('#map-detail')!) };
	});

/** The description is the selected room's, wholly inside the visible panel, and the room is in view above it. */
function expectDescribed(at: Awaited<ReturnType<typeof mapView>>, note: string): void {
	// The same sentences as the room's label. The short layout leads with the pouches and chest, the label never does.
	const sentences = (text: string | null) => (text ?? '').split(/(?<=\.) /).sort();
	expect(sentences(at.text), note).toEqual(sentences(at.label));
	if (!at.compact) expect(at.text, note).toBe(at.label);
	expect(at.detail.top, `${note}: line top`).toBeGreaterThanOrEqual(at.view.top - 1);
	expect(at.detail.bottom, `${note}: line bottom`).toBeLessThanOrEqual(at.view.bottom + 1);
	expect(at.room.top - at.ring, `${note}: room and its focus ring below the panel top`).toBeGreaterThanOrEqual(at.view.top - 1);
	expect(at.room.bottom + at.ring, `${note}: room and its focus ring clear of the line`).toBeLessThanOrEqual(at.detail.top + 1);
	// Sideways too: a map wider than the panel scrolls, and the line stays put across it (#364).
	expect(at.room.left - at.ring, `${note}: room and its focus ring inside the panel's left`).toBeGreaterThanOrEqual(at.view.left - 1);
	expect(at.room.right + at.ring, `${note}: room and its focus ring inside the panel's right`).toBeLessThanOrEqual(at.view.right + 1);
	expect(Math.abs(at.detail.left - at.view.left), `${note}: line starts at the panel's left`).toBeLessThanOrEqual(1);
	expect(Math.abs(at.detail.right - at.view.right), `${note}: line ends at the panel's right`).toBeLessThanOrEqual(1);
}

async function bootMap(page: Page, kingdom: string, view = { width: 1280, height: 720 }, fixture = twoRegions): Promise<void> {
	await page.setViewportSize(view);
	const save = fixture(kingdom);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as Any).ctx.entities.player.controllable);
}

test.describe("the map keeps the selected room's description in view (#336)", () => {
	test.beforeEach(() => test.slow());

	// 960x540 at 200% is the tightest: one room, its ring and the line have about 13 em of panel between them (#364).
	const VIEWS = [
		{ width: 1280, height: 720, textScale: 1 },
		{ width: 1280, height: 720, textScale: 2 },
		{ width: 960, height: 540, textScale: 1 },
		{ width: 960, height: 540, textScale: 2 },
		{ width: 1920, height: 1080, textScale: 2 },
	];
	for (const { width, height, textScale } of VIEWS) {
		const size = height === 720 ? '' : ` on ${width}x${height}`;
		test(`by arrow key, up through the forest to a changed river room, at ${textScale * 100}% text${size}`, async ({ page }) => {
			await bootMap(page, `qa-map-keys-${height}-${textScale * 100}`, { width, height });
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
			await page.evaluate(() => window.__game!.do('openMenu', 'map'));
			await expect(page.locator('#map-village')).toBeFocused();
			// Under 32 em tall (200% on 720p, say) is the short layout, where the footer's hints end the panel.
			expect(await page.locator('.ana-menu').evaluate((e) => e.hasAttribute('data-compact'))).toBe(height < 32 * 16 * textScale);
			if (!BEFORE) expectDescribed(await mapView(page), 'village');
			const seen = new Set<string>();
			let at = await mapView(page);
			// Up the map: the village, the forest, then the river. Each room on the way is described in view.
			for (let presses = 0; presses < 20 && !(at.area === 'river' && at.text?.includes('Changed in generation')); presses++) {
				await page.keyboard.press('ArrowUp');
				const next = await mapView(page);
				// The top of a column: step sideways and carry on up.
				if (next.id === at.id) await page.keyboard.press(presses % 2 ? 'ArrowLeft' : 'ArrowRight');
				at = await mapView(page);
				seen.add(at.area!);
				if (!BEFORE) expectDescribed(at, at.id);
			}
			expect([...seen].sort()).toEqual(['forest', 'river', 'village'].filter((a) => seen.has(a)));
			expect(seen.has('forest')).toBe(true);
			expect(at.area).toBe('river');
			expect(at.label).toMatch(/, the river\. Changed in generation \d/);
			if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/364/map-river-${width}x${height}-${textScale * 100}-${process.env.PR_MEDIA}.png` });
			if (BEFORE) return;
			expectDescribed(at, 'the changed river room');
			// And back down: the line follows.
			await page.keyboard.press('ArrowDown');
			expectDescribed(await mapView(page), 'one down');
		});
	}

	// The short layout (#364): no room is too far out, too long-named or too long-described to fit, and what the
	// two-line cap cuts is never a coin count. Again with a pouch and a chest together in four rooms (#375).
	const EVERY = [{ width: 960, height: 540 }, { width: 1280, height: 720 }].flatMap((view) => [false, true].map((both) => ({ view, both })));
	for (const { view, both } of EVERY) {
		test(`every known room in turn, at 200% text on ${view.width}x${view.height}${both ? ', with two marks in four rooms' : ''}`, async ({ page }) => {
			await bootMap(page, `qa-map-every-${view.height}${both ? '-both' : ''}`, view, both ? twoMarks : twoRegions);
			await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
			await page.evaluate(() => window.__game!.do('openMenu', 'map'));
			await expect(page.locator('#map-village')).toBeFocused();
			const ids = await page.locator('.map-room').evaluateAll((rooms) => rooms.map((r) => r.id));
			expect(ids.length).toBeGreaterThan(20);
			const cutWithCoins: string[] = [];
			let marked = 0;
			let twice = 0;
			for (const id of ids) {
				await page.locator(`#${id}`).focus();
				expectDescribed(await mapView(page), id);
				const fit = await page.locator(`#${id}`).evaluate((room) => {
					const box = room.getBoundingClientRect();
					const name = room.querySelector('.map-name')!;
					const nameBox = name.getBoundingClientRect();
					const line = document.querySelector<HTMLElement>('#map-detail')!;
					const style = getComputedStyle(line);
					// The line's text box, in lines of its own font (`normal` line height: measured from a one-line probe).
					const probe = line.cloneNode() as HTMLElement;
					probe.textContent = 'x';
					probe.style.cssText = 'position:absolute;visibility:hidden;inline-size:max-content';
					line.after(probe);
					const one = probe.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
					probe.remove();
					const range = document.createRange();
					// The name's own text, line by line: the marks may sit in the room's corner, not on a letter.
					range.selectNodeContents(name);
					const letters = [...range.getClientRects()];
					const marks = [...room.querySelectorAll('.map-mark')].map((m) => m.getBoundingClientRect());
					const onName = marks.some((m) => letters.some((l) => m.left < l.right && m.right > l.left && m.top < l.bottom && m.bottom > l.top));
					// In em of the room's own text: how far the marks stand from the letters beside them, and how wide the tell is drawn.
					const em = parseFloat(getComputedStyle(room).fontSize);
					const beside = marks.flatMap((m) => letters.filter((l) => m.top < l.bottom && m.bottom > l.top).map((l) => (m.left - l.right) / em));
					const tell = room.querySelector('.map-icon');
					// Each coin count in the line, where it is drawn: wholly inside the line's box, and not the place the ellipsis took.
					const text = line.firstChild as Text;
					const inner = { top: line.getBoundingClientRect().top, bottom: line.getBoundingClientRect().top + line.clientTop + line.clientHeight };
					const coins = [...line.textContent!.matchAll(/\d+ coins/g)].map((found) => {
						range.setStart(text, found.index);
						range.setEnd(text, found.index + found[0].length);
						const rects = [...range.getClientRects()];
						return rects.length > 0 && rects.every((r) => r.height > 0 && r.top >= inner.top - 1 && r.bottom <= inner.bottom + 1);
					});
					return {
						nameInside: nameBox.top >= box.top && nameBox.bottom <= box.bottom && nameBox.left >= box.left && nameBox.right <= box.right,
						lines: (line.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / one,
						marks: marks.length,
						onName,
						clear: beside.length ? Math.min(...beside) : null,
						tell: tell ? tell.getBoundingClientRect().width / em : null,
						coins,
						cut: line.scrollHeight > line.clientHeight + 1,
						shown: line.textContent!,
						label: room.getAttribute('aria-label')!,
					};
				});
				if (process.env.PR_MEDIA && both && (id === 'map-woodcutter-camp' || id === 'map-reed-shallows')) await page.screenshot({ path: `docs/pr-media/375/${id}-${view.width}x${view.height}-200-${process.env.PR_MEDIA}.png` });
				if (BEFORE) continue;
				if (process.env.PR_MEDIA && !both && (id === 'map-weir' || id === 'map-well-yard')) await page.screenshot({ path: `docs/pr-media/364/${id}-${view.width}x${view.height}-200-${process.env.PR_MEDIA}.png` });
				expect(fit.nameInside, `${id}: the name is inside its room`).toBe(true);
				expect(fit.lines, `${id}: the line keeps to two lines`).toBeLessThanOrEqual(2.05);
				expect(fit.onName, `${id}: no mark sits on the name's letters`).toBe(false);
				expect(fit.coins, `${id}: every coin count is shown in full`).toEqual(fit.coins.map(() => true));
				// The label keeps the reading order: how the room changed, then what is in it.
				if (fit.coins.length && !fit.label.includes('As it always was')) expect(fit.label, id).toMatch(/(Changed|rose|sank) in generation \d+: .*\d+ coins/);
				if (fit.coins.length && fit.cut) cutWithCoins.push(`${id}: ${fit.shown}`);
				marked += fit.marks ? 1 : 0;
				if (fit.marks < 2) continue;
				twice++;
				// A pouch and a chest take no more of the room than one mark does: the tell is drawn at a size that
				// reads (1.4em when nothing squeezes it) and the name stands off both marks (#375). The limits leave room
				// for the wider Linux fonts (DejaVu Sans), which draw Reed shallows' tell at 0.91em and leave Woodcutter
				// camp 0.18em clear at 960x540.
				if (fit.tell !== null) expect(fit.tell, `${id}: the tell keeps a readable size`).toBeGreaterThanOrEqual(0.8);
				if (fit.clear !== null) expect(fit.clear, `${id}: the name stands clear of both marks`).toBeGreaterThanOrEqual(0.1);
			}
			if (BEFORE) return;
			expect(twice, 'rooms with both a pouch and a chest').toBe(both ? 4 : 0);
			expect(marked, 'rooms with a pouch or chest mark').toBeGreaterThanOrEqual(2);
			// On the smallest screen the fixture has a pouch in a room whose line is cut: the count comes before the cut.
			if (view.height === 540) expect(cutWithCoins.join('\n')).toMatch(/^map-weir: Weir, the river\. Cael's lost pouch, 12 coins\. Changed in generation 4: /m);
		});
	}

	// The line's order belongs to the layout: when the window shrinks under a room already selected, the line
	// is written again pouch first, and back again when the window grows (#375).
	test('a pouch room stays selected while the window shrinks to 960x540, at 200% text', async ({ page }) => {
		await bootMap(page, 'qa-map-shrink', { width: 1920, height: 1080 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await page.locator('#map-weir').focus();
		const line = page.locator('#map-detail');
		const tall = "Weir, the river. Changed in generation 4: The weir broke and its boards jammed across the tailrace. Cael's lost pouch, 12 coins. A way not yet taken leads south.";
		await expect(line).toHaveText(tall);
		await page.setViewportSize({ width: 960, height: 540 });
		await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
		await expect(page.locator('#map-weir')).toBeFocused();
		if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/375/map-weir-shrunk-960x540-200-${process.env.PR_MEDIA}.png` });
		if (BEFORE) return;
		await expect(line).toHaveText(/^Weir, the river\. Cael's lost pouch, 12 coins\. Changed in generation 4: /);
		// The count is drawn inside the line's two lines, not under the cut.
		const shown = await line.evaluate((el) => {
			const range = document.createRange();
			const text = el.firstChild as Text;
			const at = el.textContent!.indexOf('12 coins');
			range.setStart(text, at);
			range.setEnd(text, at + '12 coins'.length);
			const box = el.getBoundingClientRect();
			return [...range.getClientRects()].every((r) => r.height > 0 && r.top >= box.top - 1 && r.bottom <= box.top + el.clientTop + el.clientHeight + 1);
		});
		expect(shown, 'the coin count is shown in full').toBe(true);
		// And the room is still in view over the line, though the panel is now a third of the height.
		expectDescribed(await mapView(page), 'the weir, after the window shrank');
		await page.setViewportSize({ width: 1920, height: 1080 });
		await expect(line).toHaveText(tall);
	});

	// A resize brings a room back into view only while that room has focus (#389): the wheel may have taken the
	// map somewhere else since, and a few pixels of window must not take it back.
	const frames = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	const scrolled = (page: Page) => page.locator('#panel-map').evaluate((panel) => ({ top: panel.scrollTop, left: panel.scrollLeft }));
	test('a map scrolled away by wheel, with no room in focus, stays put when the window resizes', async ({ page }) => {
		await bootMap(page, 'qa-map-wheel', { width: 960, height: 540 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await expect(page.locator('#map-village')).toBeFocused();
		const at = await scrolled(page);
		expect(at.top, 'the village is down the map').toBeGreaterThan(50);
		// Focus leaves the room, as it does on a click beside the map, and the wheel goes to the top.
		await page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await page.locator('#panel-map').hover();
		await page.mouse.wheel(0, -2000);
		await expect.poll(() => scrolled(page)).toEqual({ top: 0, left: at.left });
		await page.setViewportSize({ width: 970, height: 540 });
		await frames(page);
		expect(await scrolled(page), 'the map stays where the wheel left it').toEqual({ top: 0, left: at.left });
		// Across the turn to the tall layout and back as well.
		await page.setViewportSize({ width: 1920, height: 1080 });
		await expect(page.locator('.ana-menu')).not.toHaveAttribute('data-compact', '');
		await page.setViewportSize({ width: 960, height: 540 });
		await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
		await frames(page);
		expect((await scrolled(page)).top, 'and after the layout turned twice').toBe(0);
	});

	// The wheel does not move focus: the room the map opened on, or the last one clicked, is still the focused
	// element when it has been scrolled out of view. Its place is the player's to keep.
	const PATHS = [
		{
			name: 'opened by the map key',
			open: async (page: Page) => {
				// Focus the game itself: its canvas when it draws, the page body without a renderer (as in screens.spec.ts).
				await page.evaluate(() => {
					const canvas = document.querySelector('canvas');
					if (canvas) canvas.focus();
					else (document.activeElement as HTMLElement | null)?.blur();
				});
				await page.keyboard.press('Tab');
				return 'map-village';
			},
		},
		{
			name: 'opened by the tab row, then a room clicked',
			open: async (page: Page) => {
				await page.evaluate(() => window.__game!.do('openMenu'));
				await page.locator('#tab-map').click();
				// To the panel's top, not its middle: centred, the room's own middle can land within a pixel of the pinned line's edge,
				// and Playwright then scrolls it sideways to find a point it can click (#437).
				await page.locator('#map-village').evaluate((room) => room.scrollIntoView({ block: 'start' }));
				await page.locator('#map-village').click();
				return 'map-village';
			},
		},
	];
	for (const path of PATHS) {
		test(`${path.name}: a focused room scrolled out of view by wheel stays out when the window resizes`, async ({ page }) => {
			await bootMap(page, `qa-map-wheel-${PATHS.indexOf(path)}`, { width: 960, height: 540 });
			await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
			const id = await path.open(page);
			await expect(page.locator(`#${id}`)).toBeFocused();
			await expect(page.locator('#map-detail')).toHaveText(/^Village square/);
			await page.locator('#panel-map').hover();
			await page.mouse.wheel(0, -4000);
			await expect.poll(async () => (await scrolled(page)).top).toBe(0);
			await frames(page);
			const at = await scrolled(page);
			const below = async () => (await mapView(page)).room.top - (await mapView(page)).detail.top;
			expect(await below(), 'the room is under the line, out of view').toBeGreaterThan(0);
			await page.setViewportSize({ width: 970, height: 540 });
			await frames(page);
			expect(await scrolled(page), 'the map stays where the wheel left it').toEqual(at);
			await page.setViewportSize({ width: 1920, height: 1080 });
			await expect(page.locator('.ana-menu')).not.toHaveAttribute('data-compact', '');
			await page.setViewportSize({ width: 960, height: 540 });
			await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
			await frames(page);
			expect((await scrolled(page)).top, 'and after the layout turned twice').toBe(0);
			await expect(page.locator(`#${id}`)).toBeFocused();
			// The next key press brings the selection back, as any move does.
			await page.keyboard.press('ArrowUp');
			expectDescribed(await mapView(page), 'the next room by key');
		});
	}

	test('a room in focus and still in view after a little wheel stays in view when the window resizes', async ({ page }) => {
		await bootMap(page, 'qa-map-wheel-focus', { width: 1280, height: 720 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		await expect(page.locator('#map-village')).toBeFocused();
		const before = await scrolled(page);
		await page.locator('#panel-map').hover();
		// Under one room's height: the village moves down the panel and part of it still shows over the line.
		await page.mouse.wheel(0, -40);
		await expect.poll(async () => (await scrolled(page)).top).toBe(before.top - 40);
		await frames(page);
		const moved = await mapView(page);
		expect(moved.room.top, 'part of the room still shows').toBeLessThan(moved.detail.top);
		await page.setViewportSize({ width: 960, height: 540 });
		await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
		await frames(page);
		await expect(page.locator('#map-village')).toBeFocused();
		expectDescribed(await mapView(page), 'the village, after the window shrank');
	});

	// The line is drawn fresh each time the map is shown, so nothing writes it while another tab is up (#389).
	test('the hidden map line is not written again when the window resizes on another tab', async ({ page }) => {
		await bootMap(page, 'qa-map-hidden', { width: 1920, height: 1080 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.evaluate(() => window.__game!.do('openMenu', 'map'));
		// A pouch room: its line reads in another order on the short layout.
		await page.locator('#map-weir').focus();
		await page.locator('#tab-settings').click();
		await expect(page.locator('#panel-map')).toBeHidden();
		await page.locator('#map-detail').evaluate((line) => {
			(window as unknown as { __writes: number }).__writes = 0;
			new MutationObserver((changes) => ((window as unknown as { __writes: number }).__writes += changes.length)).observe(line, { childList: true, characterData: true, subtree: true });
		});
		await page.setViewportSize({ width: 960, height: 540 });
		await expect(page.locator('.ana-menu')).toHaveAttribute('data-compact', '');
		await frames(page);
		expect(await page.evaluate(() => (window as unknown as { __writes: number }).__writes)).toBe(0);
		// Shown again, it is written for the layout it is now in.
		// Read before any room takes focus, which would write the line by itself. The heir's room has no pouch,
		// so its short line ends on how the room changed.
		await page.locator('#tab-map').click();
		await expect(page.locator('#tab-map')).toBeFocused();
		await expect(page.locator('#map-detail')).toHaveText('Village square, the village. You are here. As it always was.');
		await page.locator('#map-weir').focus();
		await expect(page.locator('#map-detail')).toHaveText(/^Weir, the river\. Cael's lost pouch, 12 coins\. Changed in generation 4: /);
	});

	// A returning player has 200% text saved, so nothing has set the short layout when the page loads.
	test('the first line after a tab switch leads with the pouch, with 200% text saved before the page loads', async ({ page }) => {
		await bootMap(page, 'qa-map-first', { width: 960, height: 540 }, (kingdom) => {
			const save = twoRegions(kingdom);
			save.relics.push({ id: 'relic-village', roomId: 'village', position: { x: 3, y: 0, z: 3 }, coins: 9, generation: 4, heirName: 'Della' });
			return save;
		});
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await page.reload();
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.waitForFunction(() => (window.__game as Any).ctx.entities.player.controllable);
		await page.evaluate(() => window.__game!.do('openMenu'));
		// By the tab row, so focus stays on the tab and no room's focus writes the line.
		await page.locator('#tab-map').click();
		await expect(page.locator('#tab-map')).toBeFocused();
		await expect(page.locator('#map-detail')).toHaveText(/^Village square, the village\. Della's lost pouch, 9 coins\. /);
	});

	for (const view of [{ width: 1280, height: 720 }, { width: 960, height: 540 }]) {
		test(`by gamepad: the d-pad walks up to the river and the line follows, at 200% text${view.height === 720 ? '' : ` on ${view.width}x${view.height}`}`, async ({ page }) => {
			await page.addInitScript(() => {
				const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
				(window as unknown as { __pad: typeof pad }).__pad = pad;
				Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
			});
			await bootMap(page, `qa-map-pad-${view.height}`, view);
			await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
			// Two frames down and two up, so the game's and the menu's polls both see the press (as in screens.spec.ts).
			const tap = async (button: number) => {
				for (const pressed of [true, false]) {
					await page.evaluate(
						([b, p]) =>
							new Promise((done) => {
								(window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[b as number]!.pressed = p as boolean;
								requestAnimationFrame(() => requestAnimationFrame(done));
							}),
						[button, pressed],
					);
				}
			};
			await tap(8);
			await expect(page.locator('#map-village')).toBeFocused();
			let at = await mapView(page);
			for (let presses = 0; presses < 20 && at.area !== 'river'; presses++) {
				await tap(12);
				const next = await mapView(page);
				if (next.id === at.id) await tap(presses % 2 ? 14 : 15);
				at = await mapView(page);
				if (!BEFORE) expectDescribed(at, at.id);
			}
			expect(at.area).toBe('river');
			if (!BEFORE) expectDescribed(at, 'a river room');
		});
	}
});
