import type { Page } from '@playwright/test';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

interface Seen {
	at: string;
	labels: { text: string; owner: string }[];
	overlaps: string[];
}

test.use({ viewport: { width: 1280, height: 720 } });

/**
 * Every tell caption on screen, as pixel rects, checked against each other and against the
 * bank box, the signpost and the heir. Runs with every village room changed (#210).
 */
function look(page: Page, at: string, room: string, via: string | null, heir: [number, number] | null): Promise<Seen> {
	return page.evaluate(
		async ({ at, room, via, heir }) => {
			const g = window.__game as Any;
			g.do('enterRoom', room, via ?? undefined);
			if (via) {
				// The door they came in by keeps its label until they have walked off: go and come back to it.
				const { x, z } = g.ctx.entities.player.position;
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
				await new Promise((r) => setTimeout(r, 200));
				g.ctx.entities.player.teleport({ x, y: 0, z });
			}
			if (heir) g.ctx.entities.player.teleport({ x: heir[0], y: 0, z: heir[1] });
			// Let the camera settle and the captions and pins update.
			await new Promise((r) => setTimeout(r, 500));
			const cam = g.ctx.camera;
			const scene = g.ctx.scene;
			scene.updateMatrixWorld(true);
			cam.updateMatrixWorld();
			const W = 1280;
			const H = 720;
			const V = cam.position.clone();
			const toPx = (v: Any) => {
				const p = v.clone().project(cam);
				return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
			};
			const shown = (o: Any) => {
				for (let n = o; n; n = n.parent) if (!n.visible) return false;
				return true;
			};
			type Rect = { x0: number; y0: number; x1: number; y1: number };
			const right = V.clone().setFromMatrixColumn(cam.matrixWorld, 0);
			const up = V.clone().setFromMatrixColumn(cam.matrixWorld, 1);
			const labels: (Rect & { text: string; owner: string })[] = [];
			scene.traverse((o: Any) => {
				if (!o.isSprite || !o.userData.caption || !shown(o)) return;
				const c = o.getWorldPosition(V.clone());
				const s = o.getWorldScale(V.clone());
				const pts = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => toPx(c.clone().addScaledVector(right, (sx * s.x) / 2).addScaledVector(up, (sy * s.y) / 2))));
				const r = { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
				if (r.x1 < 0 || r.x0 > W || r.y1 < 0 || r.y0 > H) return;
				let owner = '';
				for (let n = o.parent; n && !owner; n = n.parent) if (/^(door|tell-board|tell-pin)/.test(n.name)) owner = n.name;
				labels.push({ ...r, text: o.userData.caption, owner });
			});
			/** Screen rect of an object's meshes, so a signpost's own captions don't count as the signpost. */
			const meshRect = (o: Any): Rect | null => {
				if (!o) return null;
				const xs: number[] = [];
				const ys: number[] = [];
				o.traverse((m: Any) => {
					if (!m.isMesh || !shown(m)) return;
					m.geometry.computeBoundingBox();
					const b = m.geometry.boundingBox;
					for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
						const p = toPx(V.clone().set(x, y, z).applyMatrix4(m.matrixWorld));
						xs.push(p.x);
						ys.push(p.y);
					}
				});
				return xs.length ? { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } : null;
			};
			/**
			 * The heir as drawn: upright on screen over its feet (player/upright.ts), 2.3 m tall and
			 * 1.1 m wide, with 0.4 m of floor in front. Its skinned meshes' bind-pose boxes don't follow the pose.
			 */
			const heirRect = (): Rect | null => {
				const h = g.ctx.entities.player?.position;
				if (!h) return null;
				const feet = toPx(V.clone().set(h.x, 0, h.z));
				const half = Math.abs(toPx(V.clone().set(h.x, 0, h.z).addScaledVector(right, 0.55)).x - feet.x);
				return { x0: feet.x - half, x1: feet.x + half, y0: toPx(V.clone().set(h.x, 2.3, h.z)).y, y1: toPx(V.clone().set(h.x, 0, h.z + 0.4)).y };
			};
			const things: [string, Rect | null][] = [
				['bank', meshRect(scene.getObjectByName('bank'))],
				['signpost', meshRect(scene.getObjectByName('tell-board'))],
				['heir', heirRect()],
			];
			// A couple of pixels' grace, so touching edges don't count.
			const hit = (a: Rect, b: Rect) => a.x0 + 2 < b.x1 && b.x0 + 2 < a.x1 && a.y0 + 2 < b.y1 && b.y0 + 2 < a.y1;
			const overlaps: string[] = [];
			// Door tell icons must stay off the heir too (#241 review).
			const heirBox = heirRect();
			scene.traverse((o: Any) => {
				if (o.name !== 'tell-icon-anchor' || !heirBox || !shown(o)) return;
				let door = '';
				for (let n = o.parent; n && !door; n = n.parent) if (/^door:/.test(n.name)) door = n.name;
				// The icon inside its halo, which turns to face the camera: a 1.2 m camera-facing square.
				const c = o.getWorldPosition(V.clone());
				const pts = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => toPx(c.clone().addScaledVector(right, sx * 0.6).addScaledVector(up, sy * 0.6))));
				const r = { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
				if (door && hit(r, heirBox)) overlaps.push(`the ${door} tell icon on the heir`);
			});
			labels.forEach((a, i) => {
				labels.slice(i + 1).forEach((b) => hit(a, b) && overlaps.push(`"${a.text}" (${a.owner}) on "${b.text}" (${b.owner})`));
				for (const [name, r] of things) if (r && hit(a, r)) overlaps.push(`"${a.text}" (${a.owner}) on the ${name}`);
			});
			return { at, labels: labels.map(({ text, owner }) => ({ text, owner })), overlaps };
		},
		{ at, room, via, heir },
	);
}

test('tell labels: one per exit, at its own door, never on each other, the bank, the signpost or the heir (#210)', async ({ page }) => {
	test.setTimeout(180_000);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'tell-labels', 'renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Any;
		g.do('setSettings', { damageTaken: 0 });
		// Every village room changed, so every door off the square has a tell and a signpost arm.
		for (const [room, state] of [
			['well-yard', 'flooded'],
			['market-street', 'barricaded'],
			['pot-corridor', 'collapsed'],
		]) {
			const rec = g.ctx.kingdom.room(room);
			rec.stateId = state;
			rec.changedInGeneration = 1;
		}
	});
	const spots: [string, string, string | null, [number, number] | null][] = [
		['village start', 'village', null, null],
		['village by the bank', 'village', null, [-5.4, -1.8]],
		['village by the signpost', 'village', null, [-7, 2.5]],
		['village from the east door', 'village', 'east', null],
		['village from the north door', 'village', 'north', null],
		['village from the west door', 'village', 'west', null],
		['village west door', 'village', null, [-12.5, 1]],
		['village north door', 'village', null, [-1.5, -8.5]],
		['village east door', 'village', null, [12.5, 1]],
		['village middle', 'village', null, [0, 0]],
		['chapel from the south door', 'chapel', 'south', null],
		['well yard from the cellar', 'well-yard', 'south', null],
	];
	const seen: Seen[] = [];
	for (const [at, room, via, heir] of spots) seen.push(await look(page, at, room, via, heir));
	expect(seen.flatMap((s) => s.overlaps.map((o) => `${s.at}: ${o}`))).toEqual([]);
	// At most one label per tell on screen at a time.
	expect(seen.flatMap((s) => s.labels.filter((l, i) => s.labels.findIndex((m) => m.text === l.text) !== i).map((l) => `${s.at}: "${l.text}" twice`))).toEqual([]);
	// Labels sit at doors (or ride the screen edge for one), never on the signpost in the square.
	expect(seen.flatMap((s) => s.labels.filter((l) => !/^(door|tell-pin):/.test(l.owner)).map((l) => `${s.at}: "${l.text}" on ${l.owner}`))).toEqual([]);
	expect(seen.flatMap((s) => s.labels).length).toBeGreaterThan(5);
	expect(errors).toEqual([]);
});

/**
 * Walk the heir at a door and, after every rendered frame, measure how much of each door caption
 * and icon covers the heir. `fps` throttles requestAnimationFrame, as a slow machine would (#249 review).
 */
for (const fps of [60, 7]) {
	test(`walking at a door, no tell caption or icon ever covers the heir, at ${fps} fps (#249)`, async ({ page }) => {
		test.setTimeout(120_000);
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.addInitScript((fps: number) => {
			const w = window as Any;
			const raf = window.requestAnimationFrame.bind(window);
			w.__frameHooks = [] as (() => void)[];
			let last = 0;
			window.requestAnimationFrame = (cb: FrameRequestCallback) =>
				raf(function tick(now: number) {
					// Throttled: wait out the frame, as a slower display would.
					if (now - last < 1000 / fps - 2) return raf(tick);
					last = now;
					cb(now);
					for (const h of w.__frameHooks) h();
				});
		}, fps);
		await bootGame(page, `tell-labels-walk-${fps}`, 'renderer=none');
		const worst = await page.evaluate(async () => {
			const g = window.__game as Any;
			g.do('setSettings', { damageTaken: 0 });
			for (const [room, state] of [
				['well-yard', 'flooded'],
				['market-street', 'barricaded'],
				['pot-corridor', 'collapsed'],
			]) {
				const rec = g.ctx.kingdom.room(room);
				rec.stateId = state;
				rec.changedInGeneration = 1;
			}
			const scene = g.ctx.scene;
			const cam = g.ctx.camera;
			type Rect = { x0: number; y0: number; x1: number; y1: number };
			const V = cam.position.clone();
			const ndc = (v: Any) => v.clone().project(cam);
			const box = (c: Any, hw: number, hh: number): Rect => {
				const right = V.clone().setFromMatrixColumn(cam.matrixWorld, 0);
				const up = V.clone().setFromMatrixColumn(cam.matrixWorld, 1);
				const ps = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ndc(c.clone().addScaledVector(right, sx * hw).addScaledVector(up, sy * hh))));
				return { x0: Math.min(...ps.map((p: Any) => p.x)), x1: Math.max(...ps.map((p: Any) => p.x)), y0: Math.min(...ps.map((p: Any) => p.y)), y1: Math.max(...ps.map((p: Any) => p.y)) };
			};
			const area = (r: Rect) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
			const shared = (a: Rect, b: Rect) => area({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) });
			// The heir as drawn (see heirRect above): upright over its feet, 2.3 m tall, 1.1 m wide, 0.4 m of floor in front.
			const heirBox = (): Rect => {
				const h = g.ctx.entities.player.position;
				const right = V.clone().setFromMatrixColumn(cam.matrixWorld, 0);
				const fx = ndc(V.clone().set(h.x, 0, h.z)).x;
				const half = Math.abs(ndc(V.clone().set(h.x, 0, h.z).addScaledVector(right, 0.55)).x - fx);
				return { x0: fx - half, x1: fx + half, y0: ndc(V.clone().set(h.x, 0, h.z + 0.4)).y, y1: ndc(V.clone().set(h.x, 2.3, h.z)).y };
			};
			let worst = 0;
			let frames = 0;
			const sample = () => {
				frames++;
				scene.updateMatrixWorld(true);
				cam.updateMatrixWorld();
				const heir = heirBox();
				scene.traverse((o: Any) => {
					let shown = true;
					for (let n = o; n; n = n.parent) if (!n.visible) shown = false;
					if (!shown) return;
					let r: Rect | null = null;
					if (o.isSprite && o.userData.caption && o.name === 'tell-caption') r = box(o.getWorldPosition(V.clone()), o.scale.x / 2, o.scale.y / 2);
					if (o.name === 'tell-icon-anchor') r = box(o.getWorldPosition(V.clone()), 0.6, 0.6);
					if (r && shared(r, heir) / area(r) > worst) {
						worst = shared(r, heir) / area(r);
						(window as Any).__worstAt = `${o.name} on ${o.parent?.parent?.name ?? ''} with the heir at ${g.ctx.entities.player.position.x.toFixed(2)},${g.ctx.entities.player.position.z.toFixed(2)}`;
					}
				});
			};
			// Walk up to each changed door from 6 m in, and stop at it.
			const walks: [number, number, number, number][] = [
				[-1.5, -4.5, 0, -1],
				[-9.5, 1, -1, 0],
				[9.5, 1, 1, 0],
			];
			for (const [x, z, mx, mz] of walks) {
				g.do('enterRoom', 'village');
				g.ctx.entities.player.teleport({ x, y: 0, z });
				await new Promise((r) => setTimeout(r, 400));
				(window as Any).__frameHooks.push(sample);
				g.move(mx, mz);
				const start = performance.now();
				await new Promise<void>((done) => {
					const check = () => (g.currentRoom !== 'village' || performance.now() - start > 4000 ? done() : setTimeout(check, 30));
					check();
				});
				g.move(0, 0);
				(window as Any).__frameHooks.length = 0;
			}
			return { worst, frames, at: (window as Any).__worstAt };
		});
		expect(worst.frames).toBeGreaterThan(10);
		// Nothing covers more than 2% of itself over the heir, on any frame.
		expect(worst.worst, worst.at).toBeLessThanOrEqual(0.02);
		expect(errors).toEqual([]);
	});
}

for (const [w, h] of [
	[960, 540],
	[640, 360],
] as const) {
	test(`edge pins keep clear of the minimap shown always, at ${w}x${h} (#249)`, async ({ page }) => {
		test.setTimeout(120_000);
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.setViewportSize({ width: w, height: h });
		await bootGame(page, `pins-minimap-${w}`, 'renderer=none');
		await page.evaluate(() => (window.__game as Any).do('setSettings', { minimap: true, damageTaken: 0 }));
		const seen = await page.evaluate(async () => {
			const g = window.__game as Any;
			const f = g.ctx.overlay.getBoundingClientRect();
			const map = g.ctx.overlay.querySelector('.minimap');
			const b = map.getBoundingClientRect();
			const box = { x0: (2 * (b.left - f.left)) / f.width - 1, x1: (2 * (b.right - f.left)) / f.width - 1, y0: 1 - (2 * (b.bottom - f.top)) / f.height, y1: 1 - (2 * (b.top - f.top)) / f.height };
			const hits: string[] = [];
			let pinned = 0;
			// Spots along the south and west of two wide rooms, so exits to the north and east ride the top-right edges.
			for (const [room, spots] of [
				['woodcutter-camp', [[-10, 7], [-5, 7], [0, 7], [-10, 0]]],
				['village', [[-12, 8], [-6, 8], [-12, 0]]],
				['forest-edge', [[-10, 6], [-10, 0], [0, 6]]],
			] as const) {
				for (const [x, z] of spots) {
					g.do('enterRoom', room);
					g.ctx.entities.player.teleport({ x, y: 0, z });
					await new Promise((r) => setTimeout(r, 350));
					const cam = g.ctx.camera;
					cam.updateMatrixWorld();
					g.ctx.scene.traverse((o: Any) => {
						if (!o.visible || !/^(exit|tell)-pin:/.test(o.name)) return;
						pinned++;
						const p = o.getWorldPosition(o.position.clone()).project(cam);
						// The pin's own size on screen, about 0.08 by 0.1 normalised.
						if (p.x + 0.08 > box.x0 && p.x - 0.08 < box.x1 && p.y + 0.1 > box.y0 && p.y - 0.1 < box.y1) hits.push(`${o.name} in ${room} at ${x},${z}`);
					});
				}
			}
			return { hits, pinned };
		});
		expect(seen.pinned).toBeGreaterThan(5);
		expect(seen.hits).toEqual([]);
		expect(errors).toEqual([]);
	});
}

for (const [w, h, textScale] of [
	[640, 360, 1],
	[960, 540, 1.5],
] as const) {
	test(`with a caption up, no edge pin lands on the heir, at ${w}x${h} and text ${textScale}x (#249)`, async ({ page }) => {
		test.setTimeout(180_000);
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await page.setViewportSize({ width: w, height: h });
		await bootGame(page, `pins-heir-${w}`, 'renderer=none');
		await page.evaluate((textScale) => (window.__game as Any).do('setSettings', { textScale, damageTaken: 0 }), textScale);
		const seen = await page.evaluate(async () => {
			const g = window.__game as Any;
			const seenRooms = new Set<string>();
			const queue = ['village'];
			const arrivals: [string, string][] = [];
			while (queue.length) {
				const room = queue.shift()!;
				if (seenRooms.has(room)) continue;
				seenRooms.add(room);
				g.do('enterRoom', room);
				for (const d of g.world.doors) {
					arrivals.push([room, d.id]);
					queue.push(d.to);
				}
			}
			const hits: string[] = [];
			let pinned = 0;
			// By hand, not by the clock: anything the heir was put down in pushes them clear, a cinematic (which
			// hides pins) runs out, and the camera snaps to where they ended up. The pins follow two frames later.
			const settle = async () => {
				g.step(20);
				for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
				for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
			};
			// Each arrival, then the middle of the room and partway towards its south wall, where the heir sits mid-screen.
			const spots = arrivals.flatMap(([room, via]) => [[room, via, null], [room, via, [0, 0]], [room, via, [0, 3]]] as [string, string, [number, number] | null][]);
			for (const [room, via, at] of spots) {
				g.do('enterRoom', room, via);
				if (at) g.ctx.entities.player.teleport({ x: at[0], y: 0, z: at[1] });
				// A caption up along the bottom, as a room's place line shows on entry.
				g.ctx.bus.emit('bark:show', { id: 'test-caption', text: 'The branches close overhead. Somewhere ahead, the seal is waiting.', speaker: null, position: null, durationMs: 60_000, channel: 'bark' });
				await settle();
				const cam = g.ctx.camera;
				cam.updateMatrixWorld();
				const V = cam.position.clone();
				const right = V.clone().setFromMatrixColumn(cam.matrixWorld, 0);
				const ndc = (v: Any) => v.clone().project(cam);
				const p = g.ctx.entities.player.position;
				const fx = ndc(V.clone().set(p.x, 0, p.z)).x;
				const half = Math.abs(ndc(V.clone().set(p.x, 0, p.z).addScaledVector(right, 0.55)).x - fx);
				const heir = { x0: fx - half, x1: fx + half, y0: ndc(V.clone().set(p.x, 0, p.z + 0.4)).y, y1: ndc(V.clone().set(p.x, 2.3, p.z)).y };
				g.ctx.scene.traverse((o: Any) => {
					if (!o.visible || !/^(exit|tell)-pin:/.test(o.name)) return;
					pinned++;
					const c = ndc(o.getWorldPosition(o.position.clone()));
					let box = { x0: c.x - 0.08, x1: c.x + 0.08, y0: c.y - 0.1, y1: c.y + 0.1 };
					// An exit's arrow has one size in pixels, smaller than a tell's icon and words, so it is measured as drawn.
					if (o.name.startsWith('exit-pin:')) {
						box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
						o.updateWorldMatrix(true, true);
						o.traverse((m: Any) => {
							const at = m.geometry?.attributes.position;
							for (let i = 0; at && i < at.count; i++) {
								const v = ndc(V.clone().fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld));
								box = { x0: Math.min(box.x0, v.x), x1: Math.max(box.x1, v.x), y0: Math.min(box.y0, v.y), y1: Math.max(box.y1, v.y) };
							}
						});
					}
					if (box.x1 > heir.x0 && box.x0 < heir.x1 && box.y1 > heir.y0 && box.y0 < heir.y1) hits.push(`${o.name} in ${room} from ${via}${at ? ` at ${at}` : ''}`);
				});
			}
			return { hits, pinned, arrivals: arrivals.length };
		});
		expect(seen.arrivals).toBeGreaterThan(40);
		expect(seen.pinned).toBeGreaterThan(20);
		expect(seen.hits).toEqual([]);
		expect(errors).toEqual([]);
	});
}

for (const textScale of [1, 2]) {
	test(`door labels and a fallen heir's name can be read on the smallest phone, at text ${textScale}x (#801)`, async ({ page }) => {
		test.setTimeout(120_000);
		await page.setViewportSize({ width: 568, height: 320 });
		await bootGame(page, `labels-small-${textScale}`, 'renderer=none');
		const seen = await page.evaluate(async (textScale) => {
			const g = window.__game as Any;
			g.do('setSettings', { textScale, damageTaken: 0 });
			for (const [room, state] of [['forest-edge', 'overgrown'], ['ember-hollow', 'cleared']]) Object.assign(g.ctx.kingdom.room(room), { stateId: state, changedInGeneration: 1 });
			g.ctx.kingdom.update((k: Any) => {
				k.generation = 2;
				k.relics.push({ id: 'relic-small', roomId: 'village', position: { x: 2, y: 0, z: 2 }, coins: 114, generation: 1, heirName: 'Aldric' });
			});
			const cam = g.ctx.camera;
			const out: { text: string; height: number; inside: boolean }[] = [];
			/** Every sign up now: how tall its smallest letters are in pixels, and whether all of it is on screen. */
			const read = () => {
				cam.updateMatrixWorld();
				g.ctx.scene.updateMatrixWorld(true);
				g.ctx.scene.traverse((o: Any) => {
					if (!o.isSprite) return;
					for (let n = o; n; n = n.parent) if (!n.visible) return;
					const relic = Math.abs(o.scale.x / o.scale.y - 3.6 / 0.99) < 0.01 && !o.userData.caption;
					if (!o.userData.caption && !relic) return;
					const V = cam.position.clone();
					const p = o.getWorldPosition(V.clone()).applyMatrix4(cam.matrixWorldInverse);
					const e = cam.projectionMatrix.elements;
					// A pin's words are drawn larger with their pin.
					const size = o.getWorldScale(V.clone());
					const [x, y] = [(p.x * e[0]) / -p.z, ((p.y + size.y * (0.5 - o.center.y)) * e[5]) / -p.z];
					const [hw, hh] = [(size.x * e[0]) / -p.z / 2, (size.y * e[5]) / -p.z / 2];
					out.push({ text: o.userData.caption ?? 'relic', height: hh * 320 * (relic ? 0.26 / 0.99 : 0.5), inside: Math.abs(x) + hw <= 1.001 && Math.abs(y) + hh <= 1.001 });
				});
			};
			const wait = () => new Promise((r) => setTimeout(r, 700));
			g.do('enterRoom', 'village');
			g.ctx.entities.player.teleport({ x: 0, y: 0, z: 3.5 });
			await wait();
			read();
			g.do('enterRoom', 'bramble-path');
			// By its west and east doors, 3 m off.
			for (const x of [-8, 8]) {
				g.ctx.entities.player.teleport({ x, y: 0, z: 0 });
				await wait();
				read();
			}
			return out;
		}, textScale);
		expect(seen.map((s) => s.text)).toEqual(expect.arrayContaining(['relic', 'Overgrown', 'Cleared']));
		for (const s of seen) {
			expect(s.inside, s.text).toBe(true);
			expect(s.height, s.text).toBeGreaterThanOrEqual(12.5 * Math.min(textScale, 1.6));
		}
	});
}

for (const [w, h, textScale] of [
	[568, 320, 1],
	[568, 320, 2],
	[844, 390, 2],
] as const) {
	test(`every changed door says what changed, once and whole, as the heir walks up to it, at ${w}x${h} and text ${textScale}x`, async ({ page }) => {
		test.setTimeout(300_000);
		await page.setViewportSize({ width: w, height: h });
		await bootGame(page, `labels-doors-${w}-${textScale}`, 'renderer=none');
		// Each room's first change that a door tells of.
		const changes = Object.values(ROOMS).flatMap((r) => {
			const change = Object.entries(r.states).find(([id, s]) => id !== 'base' && s.tell);
			return change ? [[r.id, change[0]]] : [];
		});
		const doors = Object.values(ROOMS).flatMap((r) => r.doors.filter((d) => (d.side === 'east' || d.side === 'west') && changes.some(([id]) => id === d.to)).map((d) => ({ room: r.id, door: d.id, inward: d.side === 'east' ? -1 : 1 })));
		const wrong = await page.evaluate(async ({ textScale, changes, doors }) => {
			const g = window.__game as Any;
			g.do('setSettings', { textScale, damageTaken: 0 });
			const out: string[] = [];
			const cam = g.ctx.camera;
			for (const { room, door, inward } of doors) {
				for (const [id, state] of changes) Object.assign(g.ctx.kingdom.room(id), { stateId: id === room ? 'base' : state, changedInGeneration: 1 });
				g.do('enterRoom', room, door);
				const { x, z } = g.ctx.entities.player.position;
				for (const off of [0, 2, 3.5]) {
					// Not by the door they came in by: that one stays quiet.
					g.do('enterRoom', room);
					g.ctx.entities.player.teleport({ x: x + inward * off, y: 0, z });
					g.step(20);
					for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
					for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
					cam.updateMatrixWorld();
					g.ctx.scene.updateMatrixWorld(true);
					const e = cam.projectionMatrix.elements;
					const words: { mine: boolean; box: number[] }[] = [];
					g.ctx.scene.traverse((o: Any) => {
						if (!o.isSprite || !o.userData.caption) return;
						let owner = '';
						for (let n = o; n; n = n.parent) {
							if (!n.visible) return;
							owner ||= /^(?:door|tell-pin):(.*)/.exec(n.name)?.[1] ?? '';
						}
						const p = o.getWorldPosition(o.position.clone()).applyMatrix4(cam.matrixWorldInverse);
						const size = o.getWorldScale(o.position.clone());
						const [hw, hh] = [(size.x * e[0]) / -p.z / 2, (size.y * e[5]) / -p.z / 2];
						const [cx, cy] = [(p.x * e[0]) / -p.z, (p.y * e[5]) / -p.z + hh * (1 - 2 * o.center.y)];
						words.push({ mine: owner === door, box: [cx - hw, cy - hh, cx + hw, cy + hh] });
					});
					const at = `${room} ${door} at ${off} m`;
					const mine = words.filter((s) => s.mine);
					if (mine.length !== 1) out.push(`${at}: ${mine.length} labels, ${words.length} in all`);
					if (words.some(({ box }) => box.some((v) => Math.abs(v) > 1.001))) out.push(`${at}: cut off`);
					words.forEach(({ box: a }, i) => words.slice(i + 1).forEach(({ box: b }) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]! && out.push(`${at}: one on another`)));
				}
			}
			return out;
		}, { textScale, changes, doors });
		expect(doors.length).toBeGreaterThan(25);
		expect(wrong).toEqual([]);
	});
}
