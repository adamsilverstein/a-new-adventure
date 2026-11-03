import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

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
