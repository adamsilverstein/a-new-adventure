import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { gamePose, posePosition } from './cinematic';
import { DUEL_FADE, DUEL_RANGE, FOE_SIZE, frameDuel, WIDEST } from './duel';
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

	it('keeps the heir when they are too far apart for both', () => {
		const heir = { x: 0, z: 20 };
		// Far enough north and south to need more than the widest, and still in its range.
		const view = frameDuel(heir, heir, { x: 0, z: 20 - DUEL_RANGE, height: 7, half: 1.4 }, RIG, 16 / 9);
		expect(view.distance).toBeCloseTo(RIG.distance * WIDEST);
		expect(onScreen(view, 16 / 9, new Vector3(0, 0, 20)).y).toBeGreaterThan(-0.9);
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
