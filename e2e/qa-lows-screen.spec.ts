import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// #339: three things the M3a QA (docs/M3A-QA.md L3 to L5) found on screen over what the player needs to see.

type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): Vec } } };
		entities: { player: { teleport(p: object): void } };
		bus: { on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: { update(fn: (s: { generation: number; rooms: Record<string, unknown> }) => void): void };
	};
};
type Box = { left: number; top: number; right: number; bottom: number };

const VIEWS = [
	{ width: 1280, height: 720 },
	{ width: 960, height: 540 },
];
const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const onScreen = (r: Box, view: { width: number; height: number }) => r.left >= 0 && r.top >= 0 && r.right <= view.width && r.bottom <= view.height;

/** The screen box round world points `points`, through the live camera. */
async function screenBox(page: Page, points: Vec[]): Promise<Box> {
	return page.evaluate((ps) => {
		const g = window.__game as Hook;
		const V = g.ctx.camera.position.constructor;
		const xy = ps.map((c) => {
			const p = new V(c.x, c.y, c.z).project(g.ctx.camera);
			return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
		});
		return { left: Math.min(...xy.map((p) => p.x)), right: Math.max(...xy.map((p) => p.x)), top: Math.min(...xy.map((p) => p.y)), bottom: Math.max(...xy.map((p) => p.y)) };
	}, points);
}

type Obj = {
	name: string;
	visible: boolean;
	matrixWorld: unknown;
	geometry?: { attributes: { position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } } };
	traverse(fn: (o: Obj) => void): void;
};

/** The screen box round every vertex of the first scene object of `names` there is (the troll's body; its outline shell left out). */
async function objectScreenBox(page: Page, names: string[]): Promise<Box> {
	return page.evaluate((ns) => {
		const g = window.__game as Hook & { ctx: { scene: { getObjectByName(n: string): Obj | undefined } } };
		const V = g.ctx.camera.position.constructor as unknown as new (x: number, y: number, z: number) => Vec & { applyMatrix4(m: unknown): { project(c: unknown): Vec } };
		const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
		const root = ns.map((n) => g.ctx.scene.getObjectByName(n)).find(Boolean)!;
		root.traverse((o) => {
			if (!o.geometry || !o.visible || o.name.endsWith(':outline')) return;
			const pos = o.geometry.attributes.position;
			for (let i = 0; i < pos.count; i++) {
				const p = new V(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld).project(g.ctx.camera);
				const x = ((p.x + 1) / 2) * innerWidth;
				const y = ((1 - p.y) / 2) * innerHeight;
				box.left = Math.min(box.left, x);
				box.right = Math.max(box.right, x);
				box.top = Math.min(box.top, y);
				box.bottom = Math.max(box.bottom, y);
			}
		});
		return box;
	}, names);
}

/** The eight corners of a world box from `min` to `max`. */
const corners = (min: Vec, max: Vec): Vec[] => [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z) => ({ x, y, z }))));

/** For tests that only read where boxes are. Pictures for a PR need the room drawn behind them. */
const UNDRAWN = process.env.PR_MEDIA ? '' : '&renderer=none';

/** PR media: `PR_MEDIA=after npx playwright test qa-lows-screen` (or `before`, on main) shoots each check at 1280x720. */
const shot = (page: Page, view: { width: number }, name: string) =>
	process.env.PR_MEDIA && view.width === 1280 ? page.screenshot({ path: `docs/pr-media/339/${name}-${process.env.PR_MEDIA}.png` }) : Promise.resolve();

/** The first screenshot of a WebGL page can take seconds, long enough for a bubble to end: take a throwaway one first. */
const warmShots = (page: Page) => (process.env.PR_MEDIA ? page.screenshot().then(() => undefined) : Promise.resolve());

/** The on-screen boxes of the HUD's top corners and the minimap, by name. */
const hudBoxes = (page: Page) =>
	page.evaluate(() => {
		const box = (sel: string) => {
			const el = document.querySelector<HTMLElement>(sel);
			if (!el || el.dataset.visible === 'false') return null;
			const r = el.getBoundingClientRect();
			return r.width > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
		};
		return { 'heir name': box('.hud-heir'), generation: box('.hud-gen'), hearts: box('.hud-hearts'), pouch: box('.hud-coins'), minimap: box('#minimap') };
	});

for (const view of VIEWS) {
	for (const textScale of [1, 2]) {
		for (const minimap of [false, true]) {
			const withMap = minimap ? ', with the minimap always on' : '';
			test(`L3: Old Tollan's bubble at the toll post covers neither him nor the top HUD, at ${view.width}x${view.height} and ${textScale * 100}% text${withMap}`, async ({ page }) => {
				await page.setViewportSize(view);
				await bootGame(page, `qa-l3-${view.width}-${textScale}-${minimap}`, `room=ruined-bridge${UNDRAWN}`);
				await page.evaluate(({ s, m }) => window.__game!.do('setSettings', { textScale: s, minimap: m }), { s: textScale, m: minimap });
				if (minimap) {
					// The whole river known, so the always-on map is as big as it gets in the corner.
					await page.evaluate((known) => {
						const g = window.__game as Hook;
						g.ctx.kingdom.update((s) => {
							for (const id of known) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
						});
						g.do('enterRoom', 'ruined-bridge');
					}, KNOWN);
					await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'true');
				}
				await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
				await warmShots(page);
				// A short pouch at the post: the troll answers it, the line the QA saw over him.
				await page.evaluate(() => {
					const g = window.__game as Hook;
					g.ctx.run.pouch = 12;
					g.ctx.bus.on('pouch:spend', (p) => queueMicrotask(() => g.emit('pouch:refused', { ...p, pouch: g.ctx.run.pouch })));
					// How far down the bubble gets in any frame, with the camera still on its way.
					const w = window as unknown as { lowest: number };
					w.lowest = 0;
					const watch = () => {
						const el = document.querySelector('.hud-bark[data-anchor="world"]');
						// Its rise-in starts it lower.
						if (el && !el.getAnimations().length) w.lowest = Math.max(w.lowest, el.getBoundingClientRect().bottom);
						requestAnimationFrame(watch);
					};
					requestAnimationFrame(watch);
					g.ctx.entities.player.teleport({ x: -3, y: 0, z: 12.6 });
					g.step(2);
					g.press('interact');
					g.step(2);
					g.press('interact', false);
					g.step(2);
				});
				const bubble = page.locator('.hud-bark[data-anchor="world"]');
				await expect(bubble).toContainText('Come back heavier');
				// Past its rise-in, and with the camera at rest: until then the bubble may have to give way (#690).
				// Read in that same frame, or a slow machine finds the line over.
				const rect = await bubble.evaluate(async (el) => {
					const { position } = (window.__game as Hook).ctx.camera as unknown as { position: Vec };
					for (;;) {
						const { x, y, z } = position;
						await new Promise((r) => setTimeout(r, 100));
						if (Math.hypot(position.x - x, position.y - y, position.z - z) < 0.02 && !el.getAnimations().length) break;
					}
					const { left, top, right, bottom } = el.getBoundingClientRect();
					return { left, top, right, bottom };
				});
				await shot(page, view, `l3-toll-post-${textScale * 100}${minimap ? '-minimap' : ''}`);
				const troll = await objectScreenBox(page, ['guardian:troll:kit', 'guardian:troll:stand-in']);
				expect(overlaps(rect, troll), `bubble ${JSON.stringify(rect)} over the troll ${JSON.stringify(troll)}`).toBe(false);
				expect(rect.right - rect.left, 'the bubble was still up').toBeGreaterThan(0);
				expect(onScreen(rect, view), `bubble ${JSON.stringify(rect)}`).toBe(true);
				expect(await page.evaluate(() => (window as unknown as { lowest: number }).lowest), 'the lowest the bubble got').toBeLessThanOrEqual(view.height);
				for (const [name, box] of Object.entries(await hudBoxes(page))) {
					if (box) expect(overlaps(rect, box), `bubble ${JSON.stringify(rect)} over the ${name} ${JSON.stringify(box)}`).toBe(false);
				}
				if (minimap) expect((await hudBoxes(page)).minimap, 'the minimap is up').not.toBeNull();
			});
		}

		test(`L4: "Dropped coins" stays on screen by the weir's east wall, at ${view.width}x${view.height} and ${textScale * 100}% text`, async ({ page }) => {
			await page.setViewportSize(view);
			await bootGame(page, `qa-l4-${view.width}-${textScale}`, `room=weir${UNDRAWN}`);
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
			await warmShots(page);
			// On the islet by the east wall, hit with coins in the pouch.
			await page.evaluate(() => {
				const g = window.__game as Hook;
				g.ctx.run.pouch = 60;
				g.ctx.entities.player.teleport({ x: 9.3, y: 0, z: 2 });
				g.step(2);
				g.emit('player:damaged', { hearts: 2, amount: 1, maxHearts: 3, sourceId: 'weir:caster', position: { x: 9.3, y: 0, z: 2 } });
			});
			// A caster on the islet may land a hit of its own and spill a second line: each one must read in full.
			// Read as soon as a frame has placed them, before any fades out.
			const handle = await page.waitForFunction(() => {
				const els = [...document.querySelectorAll<HTMLElement>('.loot-float > div')].filter((e) => e.textContent?.includes('grab them') && e.style.left);
				return els.length ? els.map((e) => e.getBoundingClientRect()).map((r) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom })) : null;
			});
			const rects = (await handle.jsonValue()) as Box[];
			await shot(page, view, `l4-weir-islet-${textScale * 100}`);
			for (const rect of rects) expect(onScreen(rect, view), JSON.stringify(rect)).toBe(true);
		});
	}
}

/** Every room of the forest, the village and the river: a family four generations in knows them all. */
const KNOWN = ['back-alley', 'bramble-path', 'cellar', 'chapel', 'cracked-wall', 'dash-gap', 'ember-hollow', 'fallen-oak', 'forest-edge', 'guardian-glade', 'hunter-blind', 'market-street', 'mossy-bridge', 'mushroom-ring', 'old-shrine', 'pot-corridor', 'seal-stone', 'stag-approach', 'sunken-path', 'swarm-hive', 'thorn-maze', 'village', 'well-yard', 'woodcutter-camp', 'willow-gate', 'reed-shallows', 'mill-race', 'ferry-landing', 'toll-house', 'bridge-foot', 'stepping-stones', 'weir', 'otter-holt', 'ruined-bridge', 'old-ford', 'river-seal', 'heron-island'];
const FLOODED = ['willow-gate', 'reed-shallows', 'mill-race', 'ferry-landing', 'heron-island', 'weir'];

/** PR media for #356: `PR_MEDIA=after npx playwright test qa-lows-screen -g "#356"` (or `before`, on main) shoots Pip at 960x540 and 200% text. */
const shot356 = (page: Page, view: { width: number }, textScale: number, minimap: boolean, name: string) =>
	process.env.PR_MEDIA && view.width === 960 && textScale === 2 && !minimap ? page.screenshot({ path: `docs/pr-media/356/${name}-${process.env.PR_MEDIA}.png` }) : Promise.resolve();

// #356: a bubble above its speaker kept under the guardian bar only, so in the village it sat over the top corners.
for (const view of VIEWS) {
	for (const textScale of [1, 2]) {
		for (const minimap of [false, true]) {
			const withMap = minimap ? ', with the minimap always on' : '';
			test(`#356: Pip's and Old Maren's bubbles in the village stay off the top HUD, at ${view.width}x${view.height} and ${textScale * 100}% text${withMap}`, async ({ page }) => {
				await page.setViewportSize(view);
				// The HUD is laid out the same with nothing drawn under it, and a frame costs far less.
				await bootGame(page, `qa-356-${view.width}-${textScale}-${minimap}`, process.env.PR_MEDIA ? '' : 'renderer=none');
				await page.evaluate(({ s, m }) => window.__game!.do('setSettings', { textScale: s, minimap: m }), { s: textScale, m: minimap });
				if (minimap) {
					await page.evaluate((known) => {
						const g = window.__game as Hook;
						g.ctx.kingdom.update((s) => {
							for (const id of known) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
						});
						g.do('enterRoom', 'village');
					}, KNOWN);
					await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'true');
				}
				await warmShots(page);
				const witnesses = await page.evaluate(() => (window.__game as unknown as { story: { witnesses: { role: string; x: number; z: number }[] } }).story.witnesses);
				for (const [role, speaker] of [
					['child', 'Pip'],
					['elder', 'Old Maren'],
				] as const) {
					const npc = witnesses.find((w) => w.role === role)!;
					// From each side: the camera follows the heir, so where they stand moves the speaker on screen.
					for (const [dx, dz, side] of [
						[0, 1.1, 'south'],
						[0, -1.1, 'north'],
						[1.1, 0, 'east'],
						[-1.1, 0, 'west'],
					] as const) {
						await page.evaluate(
							([x, z]) => {
								const g = window.__game as Hook;
								g.ctx.entities.player.teleport({ x, y: 0, z });
								// The camera is most of the way to the heir by now, and still easing.
								g.step(60);
								g.press('interact');
								g.step(2);
								g.press('interact', false);
								g.step(2);
							},
							[npc.x + dx, npc.z + dz],
						);
						// Read once it is past its rise-in animation, in one go, so a slow machine can't lose it in between.
						const handle = await page.waitForFunction((who) => {
							const el = [...document.querySelectorAll<HTMLElement>('.hud-bark[data-anchor="world"]')].find((e) => e.textContent?.includes(who));
							if (!el || el.hidden || el.getAnimations().length) return null;
							const r = el.getBoundingClientRect();
							return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
						}, speaker);
						const rect = (await handle.jsonValue()) as Box;
						if (role === 'child' && side === 'south') await shot356(page, view, textScale, minimap, 'pip-960-200');
						const where = `${speaker}'s bubble, heir to the ${side}, ${JSON.stringify(rect)}`;
						expect(onScreen(rect, view), where).toBe(true);
						for (const [name, box] of Object.entries(await hudBoxes(page))) {
							if (box) expect.soft(overlaps(rect, box), `${where} over the ${name} ${JSON.stringify(box)}`).toBe(false);
						}
					}
				}
				if (minimap) expect((await hudBoxes(page)).minimap, 'the minimap is up').not.toBeNull();
			});
		}
	}
}

/** PR media for #395: `PR_MEDIA=after npx playwright test qa-lows-screen -g "#395"` shoots the bubble the issue names. */
const SHOT_395 = '960-Old Maren-east';

// #374, #395: beside its speaker a bubble sat over the first-run controls panel, and at 960x540 with 200% text nowhere by the speaker was clear of it.
// The panel is what gives way: it waits out of sight while someone speaks, as it does for the heir's note (#379).
for (const [view, textScale] of [
	[{ width: 960, height: 540 }, 2],
	[{ width: 960, height: 540 }, 1.75],
	[{ width: 1024, height: 576 }, 2],
	[{ width: 1280, height: 720 }, 2],
] as const) {
	for (const [role, speaker] of [
		['child', 'Pip'],
		['elder', 'Old Maren'],
	] as const) {
		test(`#395: the first-run controls panel waits while ${speaker} speaks, at ${view.width}x${view.height} and ${textScale * 100}% text`, async ({ page }) => {
			await page.setViewportSize(view);
			const teach = () => teachState(page);
			for (const [dx, dz, side] of [
				[0, 1.1, 'south'],
				[0, -1.1, 'north'],
				[1.1, 0, 'east'],
				[-1.1, 0, 'west'],
			] as const) {
				const media = !!process.env.PR_MEDIA && textScale === 2 && SHOT_395 === `${view.width}-${speaker}-${side}`;
				// A fresh kingdom each time: the panel is only up for the first 20 s of a first run.
				await bootGame(page, `qa-395-${view.width}-${textScale}-${role}-${side}`, media ? '' : 'renderer=none');
				await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
				// The minimap shows for 2 s on the way in and has its own tests above.
				await page.waitForFunction(() => document.querySelector<HTMLElement>('#minimap')?.dataset.visible !== 'true');
				await expect(page.locator('#hud-teach'), 'the controls panel is up before anyone speaks').toBeVisible();
				const npc = (await page.evaluate(() => (window.__game as unknown as { story: { witnesses: { role: string; x: number; z: number }[] } }).story.witnesses)).find((w) => w.role === role)!;
				await page.evaluate(
					([x, z]) => {
						const g = window.__game as Hook;
						g.ctx.entities.player.teleport({ x, y: 0, z });
						// Until the camera has settled on the heir.
						g.step(200);
						g.press('interact');
						g.step(2);
						g.press('interact', false);
						g.step(2);
					},
					[npc.x + dx, npc.z + dz],
				);
				const handle = await page.waitForFunction((who) => {
					const el = [...document.querySelectorAll<HTMLElement>('.hud-bark[data-anchor="world"]')].find((e) => e.textContent?.includes(who));
					if (!el || el.hidden || el.getAnimations().length) return null;
					const r = el.getBoundingClientRect();
					return { bubble: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, panelHidden: document.querySelector<HTMLElement>('#hud-teach')!.hidden };
				}, speaker);
				const { bubble, panelHidden } = (await handle.jsonValue()) as { bubble: Box; panelHidden: boolean };
				if (media) await page.screenshot({ path: `docs/pr-media/395/maren-${side}-${view.width}-200-${process.env.PR_MEDIA}.png` });
				const where = `${speaker}'s bubble, heir to the ${side}, ${JSON.stringify(bubble)}`;
				expect(panelHidden, `the controls panel is out of the way of ${where}`).toBe(true);
				expect(onScreen(bubble, view), where).toBe(true);
				for (const [name, box] of Object.entries(await hudBoxes(page))) {
					if (box) expect.soft(overlaps(bubble, box), `${where} over the ${name} ${JSON.stringify(box)}`).toBe(false);
				}
				// It waits with its time untouched and nothing ticked, and comes back when the bubble has gone. Once a size is enough for that.
				if (side !== 'south') continue;
				const held = await teach();
				expect(held).toMatchObject({ mode: 'controls', held: true });
				await page.evaluate(() => (window.__game as Hook).move(1, 0));
				await page.waitForTimeout(400);
				expect(await teach(), 'no time spent and no step ticked out of sight').toMatchObject({ left: held.left, tried: held.tried });
				await page.evaluate(() => (window.__game as Hook).move(0, 0));
				await expect(page.locator('.hud-bark[data-anchor="world"]')).toHaveCount(0, { timeout: 20_000 });
				await expect(page.locator('#hud-teach'), 'the panel is back once the bubble has gone').toBeVisible();
				const back = await teach();
				expect(back).toMatchObject({ mode: 'controls', held: false });
				expect(back.left).toBeGreaterThan(held.left - 5);
			}
		});
	}
}

type TeachState = { mode: string; held: boolean; left: number; tried: string[] };
const teachState = (page: Page) => page.evaluate(() => (window.__game as unknown as { hud: { teach: TeachState } }).hud.teach);

/** Stand the heir just south of Pip, camera settled, with the first-run panel up. */
async function standByPip(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
	await page.waitForFunction(() => document.querySelector<HTMLElement>('#minimap')?.dataset.visible !== 'true');
	await expect(page.locator('#hud-teach')).toBeVisible();
	const npc = (await page.evaluate(() => (window.__game as unknown as { story: { witnesses: { role: string; x: number; z: number }[] } }).story.witnesses)).find((w) => w.role === 'child')!;
	await page.evaluate(
		([x, z]) => {
			const g = window.__game as Hook;
			g.ctx.entities.player.teleport({ x, y: 0, z });
			g.step(200);
		},
		[npc.x, npc.z + 1.1],
	);
}

test('#395: the Use press that gets Pip talking is still ticked off, and shows struck through when the panel is back', async ({ page }) => {
	await standByPip(page, 'qa-395-use');
	expect((await teachState(page)).tried).toEqual([]);
	// A real key, as a player presses it: the bubble is up on the very frame the panel reads the press.
	await page.keyboard.down('KeyE');
	await expect(page.locator('.hud-bark[data-anchor="world"]')).toHaveCount(1);
	await page.keyboard.up('KeyE');
	await expect(page.locator('#hud-teach')).toBeHidden();
	expect(await teachState(page)).toMatchObject({ mode: 'controls', held: true, tried: ['interact'] });
	// Out of sight, nothing more is ticked.
	await page.keyboard.down('KeyJ');
	await page.waitForTimeout(300);
	await page.keyboard.up('KeyJ');
	expect((await teachState(page)).tried).toEqual(['interact']);
	await expect(page.locator('.hud-bark[data-anchor="world"]')).toHaveCount(0, { timeout: 20_000 });
	await expect(page.locator('#hud-teach')).toBeVisible();
	await expect(page.locator('#hud-teach [data-step="interact"]')).toHaveAttribute('data-done', 'true');
});

test('#395: with a note and a bubble up together, the controls panel is back only when both have gone', async ({ page }) => {
	await standByPip(page, 'qa-395-both');
	await page.keyboard.down('KeyE');
	await expect(page.locator('.hud-bark[data-anchor="world"]')).toHaveCount(1);
	await page.keyboard.up('KeyE');
	// Before the note: only the bubble holds the panel here.
	await expect(page.locator('#hud-teach')).toBeHidden();
	const { left } = await teachState(page);
	// A bubble is up for 7 s at most and the note for 5, so the note is shown again until the bubble goes.
	await page.evaluate(() => (window.__game as Hook).emit('note:shown', { text: 'Mind the troll.', author: 'Bryn' }));
	await expect(page.locator('#hud-note')).toBeVisible();
	const after = await page.evaluate(
		() =>
			new Promise<{ note: boolean; panel: boolean; teach: TeachState }>((done) => {
				const hidden = (id: string) => document.querySelector<HTMLElement>(id)!.hidden;
				const look = () => {
					// Kept fresh until the bubble goes, so a slow machine can't let the note go too in between.
					if (document.querySelector('.hud-bark[data-anchor="world"]')) {
						(window.__game as Hook).emit('note:shown', { text: 'Mind the troll.', author: 'Bryn' });
						requestAnimationFrame(look);
					} else done({ note: !hidden('#hud-note'), panel: !hidden('#hud-teach'), teach: (window.__game as unknown as { hud: { teach: TeachState } }).hud.teach });
				};
				look();
			}),
	);
	expect(after, 'the note outlasts the bubble and still holds the panel').toMatchObject({ note: true, panel: false, teach: { held: true, left } });
	await expect(page.locator('#hud-note')).toBeHidden({ timeout: 20_000 });
	await expect(page.locator('#hud-teach')).toBeVisible();
	expect(await teachState(page)).toMatchObject({ mode: 'controls', held: false });
});

for (const view of VIEWS) {
	for (const textScale of [1, 2]) {
		test(`L5: by generation 4 the minimap stays a corner glance, at ${view.width}x${view.height} and ${textScale * 100}% text`, async ({ page }) => {
			await page.setViewportSize(view);
			await bootGame(page, `qa-l5-${view.width}-${textScale}`, UNDRAWN);
			await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s, minimap: true, damageTaken: 0 }), textScale);
			await page.evaluate(
				({ known, flooded }) =>
					(window.__game as Hook).ctx.kingdom.update((s) => {
						s.generation = 4;
						for (const id of known) s.rooms[id] = { stateId: 'base', changedInGeneration: 0, visited: true, cleared: [], scuffs: [] };
						for (const id of flooded) s.rooms[id] = { stateId: 'flooded', changedInGeneration: 4, visited: true, cleared: [], scuffs: [] };
					}),
				{ known: KNOWN, flooded: FLOODED },
			);
			for (const room of ['willow-gate', 'ferry-landing']) {
				await page.evaluate((r) => window.__game!.do('enterRoom', r), room);
				// A room takes a few frames to open, and a busy machine draws only three or four a second.
				await expect.poll(() => page.evaluate(() => window.__game!.currentRoom), { timeout: 15_000 }).toBe(room);
				await expect(page.locator('#minimap')).toHaveAttribute('data-visible', 'true');
				await page.waitForTimeout(400);
				const { mm, em } = await page.evaluate(() => {
					const el = document.querySelector('#minimap')!;
					const r = el.getBoundingClientRect();
					return { mm: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, em: parseFloat(getComputedStyle(el).fontSize) };
				});
				await shot(page, view, `l5-${room}-${textScale * 100}`);
				// The rooms take at most 14% of the width and 19% of the height; the box adds its padding.
				expect(mm.width, `${room} width`).toBeLessThanOrEqual(view.width * 0.14 + em + 1);
				expect(mm.height, `${room} height`).toBeLessThanOrEqual(view.height * 0.19 + em + 1);
				if (room === 'willow-gate' && textScale === 1) {
					// The deep backwater by the east door, the one thing the note warns about, is clear of it.
					const backwater = await screenBox(page, corners({ x: 4, y: 0, z: -2.5 }, { x: 9, y: 0, z: -1 }));
					expect(overlaps(mm, backwater), `minimap ${JSON.stringify(mm)} over the backwater ${JSON.stringify(backwater)}`).toBe(false);
				}
			}
		});
	}
}
