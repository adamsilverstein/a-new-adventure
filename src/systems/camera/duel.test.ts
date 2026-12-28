import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { gamePose, posePosition } from './cinematic';
import { FOE_SIZE } from '@core/foes';
import { DUEL_FADE, DUEL_RANGE, frameDuel, holdHeir, OPEN, WIDEST } from './duel';
import { RIG } from './framing';

const stag = { height: 3.9, half: 1.4 };
const ASPECTS = [
	['desktop', 16 / 9],
	['phone', 844 / 390],
] as const;

/** Where a point lands on the screen, -1 to 1, with the camera the framing asks for. */
function onScreen(view: { x: number; z: number; distance: number }, aspect: number, at: Vector3): Vector3 {
	const camera = new PerspectiveCamera(RIG.fovDeg, aspect, 0.1, 200);
	const p = posePosition(gamePose({ x: view.x, y: 0, z: view.z }, view.distance));
	camera.position.set(p.x, p.y, p.z);
	camera.lookAt(view.x, 0, view.z);
	camera.updateMatrixWorld(true);
	return at.clone().project(camera);
}

describe('the framing of a fight with a guardian (#635)', () => {
	it.each(ASPECTS)('has the whole of it and the heir on a %s as the fight begins, and wherever it circles', (_, aspect) => {
		// The stag at the middle of its glade and the heir in from the south door; then all round it.
		const pairs = [{ heir: { x: 0, z: 10 }, foe: { x: 0, z: 0 } }];
		for (let a = 0; a < Math.PI * 2; a += 0.3) pairs.push({ heir: { x: 0, z: 0 }, foe: { x: Math.sin(a) * 6, z: Math.cos(a) * 6 } });
		for (const { heir, foe } of pairs) {
			const view = frameDuel(heir, heir, { ...foe, ...stag }, RIG, aspect);
			for (const p of [new Vector3(foe.x, 0, foe.z), new Vector3(foe.x - stag.half, stag.height, foe.z), new Vector3(foe.x + stag.half, stag.height, foe.z), new Vector3(heir.x, 0, heir.z), new Vector3(heir.x, 1.7, heir.z)]) {
				const s = onScreen(view, aspect, p);
				expect(Math.abs(s.x), JSON.stringify({ heir, foe, p })).toBeLessThan(0.95);
				expect(Math.abs(s.y), JSON.stringify({ heir, foe, p })).toBeLessThan(0.9);
			}
		}
	});

	it('leaves the camera alone while both are in the picture already', () => {
		expect(frameDuel({ x: 1, z: 2 }, { x: 1, z: 2 }, { x: 2, z: 0, ...stag }, RIG, 16 / 9)).toEqual({ x: 1, z: 2, distance: RIG.distance });
	});

	it('goes back to the heir once the widest picture is too small for both, though the guardian is in range', () => {
		const heir = { x: 0, z: 20 };
		const views = [7, 9, 11, 13].map((height) => frameDuel(heir, heir, { x: 0, z: 20 - DUEL_RANGE, height, half: 1.4 }, RIG, 16 / 9));
		expect(views[0]!.distance).toBeLessThan(RIG.distance * WIDEST);
		for (let i = 1; i < views.length; i++) expect(Math.abs(views[i]!.z - 20)).toBeLessThanOrEqual(Math.abs(views[i - 1]!.z - 20));
		expect(views.at(-1)).toEqual({ ...heir, distance: RIG.distance });
	});

	it.each(ASPECTS)('keeps the whole heir in the part of a %s that is clear, wherever both are and wherever the room holds the picture (#651)', (_, aspect) => {
		const clear = { top: 0.7, bottom: 0.48, left: 0.85, right: 0.85, thumbs: { left: 0.65, right: 0.5, below: 0.3 }, menu: { left: 0.55, above: 0.5 } };
		const heir = { x: 0, z: 0 };
		for (const focus of [heir, { x: 7, z: -6 }, { x: -7, z: 6 }]) {
			for (let d = 1; d < DUEL_FADE + 4; d += 0.5) {
				for (let a = 0; a < Math.PI * 2; a += 0.2) {
					const view = frameDuel(focus, heir, { x: Math.sin(a) * d, z: Math.cos(a) * d, ...stag }, RIG, aspect, clear);
					for (const p of [new Vector3(-0.5, 0, 0), new Vector3(0.5, 0, 0), new Vector3(-0.5, 1.8, 0), new Vector3(0.5, 1.8, 0)]) {
						const s = onScreen(view, aspect, p);
						const at = JSON.stringify({ focus, d, a, p, s });
						expect(s.y, at).toBeLessThan(clear.top);
						expect(s.y, at).toBeGreaterThan(-clear.bottom);
						const beside = onScreen(view, aspect, new Vector3(0, 0, 0)).y < -clear.thumbs.below ? clear.thumbs : clear;
						const left = onScreen(view, aspect, new Vector3(0, 1.8, 0)).y > clear.menu.above ? Math.min(clear.menu.left, beside.left) : beside.left;
						expect(s.x, at).toBeLessThan(beside.right);
						expect(s.x, at).toBeGreaterThan(-left);
					}
				}
			}
		}
	});

	it('takes up an heir on the run without a jolt, and never lets them past the edge (#651)', () => {
		const clear = { ...OPEN, bottom: 0.5 };
		const focus = { x: 0, z: 0 };
		const at = (z: number, soft: number) => holdHeir(focus, { x: 0, z }, RIG.distance, RIG, 16 / 9, clear, soft).z;
		const STEP = 0.07;
		let steepest = 0;
		for (let z = 0; z < 12; z += STEP) {
			const [a, b, c] = [at(z, 0.6), at(z + STEP, 0.6), at(z + 2 * STEP, 0.6)];
			steepest = Math.max(steepest, Math.abs(c - 2 * b + a));
			expect(a, `${z}`).toBeGreaterThanOrEqual(at(z, 0) - 1e-9);
		}
		// Stopping dead at the edge changes the picture's pace by the whole step at once.
		expect(steepest).toBeLessThan(STEP / 5);
	});

	describe.each(ASPECTS)('as the two draw apart, on a %s', (_, aspect) => {
		const HEIR = { x: 0, z: 0 };
		const STEP = 0.1;
		/** The framing with each guardian `d` metres off, all round the heir. */
		const each = (check: (form: string, a: number, view: (d: number) => ReturnType<typeof frameDuel>) => void) => {
			for (const [form, size] of Object.entries(FOE_SIZE)) {
				for (let a = 0; a < Math.PI * 2; a += 0.2) check(form, a, (d) => frameDuel(HEIR, HEIR, { x: Math.sin(a) * d, z: Math.cos(a) * d, ...size }, RIG, aspect));
			}
		};

		it('moves the picture no faster than twice the step that parted them', () => {
			each((form, a, view) => {
				for (let d = 2; d < DUEL_FADE + 2; d += STEP) {
					const [p, q] = [view(d), view(d + STEP)];
					const jump = Math.max(Math.hypot(q.x - p.x, q.z - p.z), Math.abs(q.distance - p.distance));
					expect(jump, `${form}, ${d.toFixed(1)} m off at ${a.toFixed(1)}`).toBeLessThan(STEP * 2);
				}
			});
		});

		it('is the usual picture once they are far apart', () => {
			each((_form, _a, view) => expect(view(DUEL_FADE + 0.01)).toEqual({ ...HEIR, distance: RIG.distance }));
		});

		it('loses no warning the usual picture shows: where a boulder lands on the heir, and a guardian already in sight', () => {
			/** The troll's boulder (guardian/ tuning.ts, `lob.hitRadius`). */
			const R = 1.2;
			const inSight = (s: Vector3) => Math.abs(s.x) < 1 && Math.abs(s.y) < 1;
			const usual = { ...HEIR, distance: RIG.distance };
			each((form, a, view) => {
				for (let d = DUEL_RANGE; d < DUEL_FADE; d += 0.5) {
					const seen = view(d);
					const points = [[R, 0], [-R, 0], [0, R], [0, -R]].map(([x, z]) => new Vector3(x, 0, z));
					points.push(new Vector3(Math.sin(a) * d, 0, Math.cos(a) * d), new Vector3(Math.sin(a) * d, FOE_SIZE[form]!.height, Math.cos(a) * d));
					for (const p of points) if (inSight(onScreen(usual, aspect, p))) expect(inSight(onScreen(seen, aspect, p)), `${form}, ${d} m off at ${a.toFixed(1)}: ${p.toArray()}`).toBe(true);
				}
			});
		});
	});
});
