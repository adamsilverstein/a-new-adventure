import { expect, test, type Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame } from './game';

/**
 * The two Medium findings from M3a QA (#336): the map's description line, and what a barred door says.
 * `PR_MEDIA=before` or `PR_MEDIA=after` also shoots the map into docs/pr-media/336/; `before` (run on the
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

	test('the ferry door keeps the general line: the ferryman has to come back', async ({ page }) => {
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
		expect(got).toEqual(['Barred shut. Something on the other side has to change first.']);
	});

	// From the room whose own change opens the door, "the other side" points the wrong way (#338 review).
	for (const [roomId, doorId] of [
		['ferry-landing', 'ferry'],
		['woodcutter-camp', 'shortcut'],
	] as const) {
		test(`the ${doorId} door from ${roomId} points at this side`, async ({ page }) => {
			await bootGame(page, `qa-door-${roomId}`, `room=${roomId}${RENDERER}`);
			const got = await tryDoor(page, roomId, doorId);
			expect(got).toEqual({ room: roomId, lines: ['Barred shut. Something on this side has to change first.'] });
		});
	}
});

/** Where the selected room and its description are, against the visible part of the Map panel. */
const mapView = (page: Page) =>
	page.evaluate(() => {
		const panel = document.querySelector<HTMLElement>('#panel-map')!;
		const room = document.activeElement as HTMLElement;
		const rect = (e: Element) => {
			const { top, bottom } = e.getBoundingClientRect();
			return { top, bottom };
		};
		// The visible panel: its box inside the border, cut to the screen.
		const view = { top: Math.max(0, rect(panel).top + panel.clientTop), bottom: Math.min(innerHeight, rect(panel).bottom) };
		// The focus ring: a 0.2em outline 0.2em out (settings.css).
		const ring = 0.4 * parseFloat(getComputedStyle(room).fontSize);
		return { id: room.id, ring, area: room.dataset.area ?? null, label: room.getAttribute('aria-label'), text: document.querySelector('#map-detail')!.textContent, view, room: rect(room), detail: rect(document.querySelector('#map-detail')!) };
	});

/** The description is the selected room's, wholly inside the visible panel, and the room is in view above it. */
function expectDescribed(at: Awaited<ReturnType<typeof mapView>>, note: string): void {
	expect(at.text, note).toBe(at.label);
	expect(at.detail.top, `${note}: line top`).toBeGreaterThanOrEqual(at.view.top - 1);
	expect(at.detail.bottom, `${note}: line bottom`).toBeLessThanOrEqual(at.view.bottom + 1);
	expect(at.room.top - at.ring, `${note}: room and its focus ring below the panel top`).toBeGreaterThanOrEqual(at.view.top - 1);
	expect(at.room.bottom + at.ring, `${note}: room and its focus ring clear of the line`).toBeLessThanOrEqual(at.detail.top + 1);
}

async function bootMap(page: Page, kingdom: string): Promise<void> {
	await page.setViewportSize({ width: 1280, height: 720 });
	const save = twoRegions(kingdom);
	await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [kingdom, JSON.stringify(save)]);
	await page.goto(`/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => (window.__game as Any).ctx.entities.player.controllable);
}

test.describe("the map keeps the selected room's description in view (#336)", () => {
	test.beforeEach(() => test.slow());

	for (const textScale of [1, 2]) {
		test(`by arrow key, up through the forest to a changed river room, at ${textScale * 100}% text`, async ({ page }) => {
			await bootMap(page, `qa-map-keys-${textScale * 100}`);
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
			await page.evaluate(() => window.__game!.do('openMenu', 'map'));
			await expect(page.locator('#map-village')).toBeFocused();
			// 200% on 720p is the short layout, where the footer's hints end the panel.
			expect(await page.locator('.ana-menu').evaluate((e) => e.hasAttribute('data-compact'))).toBe(textScale === 2);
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
			if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/336/map-river-${textScale * 100}-${process.env.PR_MEDIA}.png` });
			if (BEFORE) return;
			expectDescribed(at, 'the changed river room');
			// And back down: the line follows.
			await page.keyboard.press('ArrowDown');
			expectDescribed(await mapView(page), 'one down');
		});
	}

	test('by gamepad: the d-pad walks up to the river and the line follows, at 200% text', async ({ page }) => {
		await page.addInitScript(() => {
			const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
			(window as unknown as { __pad: typeof pad }).__pad = pad;
			Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
		});
		await bootMap(page, 'qa-map-pad');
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
});
