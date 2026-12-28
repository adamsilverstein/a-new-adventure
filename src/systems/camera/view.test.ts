import type { View } from '@core/entities';
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { type CameraPose, gamePose, posePosition } from './cinematic';
import { type Clear, OPEN } from './duel';
import { RIG } from './framing';
import { Viewing, viewPose } from './view';

const ASPECTS = [
	['desktop', 16 / 9],
	['phone', 844 / 390],
] as const;

function onScreen(pose: CameraPose, aspect: number, at: Vector3): Vector3 {
	const camera = new PerspectiveCamera(RIG.fovDeg, aspect, 0.1, 200);
	const p = posePosition(pose);
	camera.position.set(p.x, p.y, p.z);
	camera.lookAt(pose.focus.x, pose.focus.y, pose.focus.z);
	camera.updateMatrixWorld(true);
	return at.clone().project(camera);
}

/** A river's chase: low and close, the way ahead on the left. */
const chase = (x: number): View => ({ pitchDeg: 36, distance: 12.5, lead: -1.5, z: -4.9, beside: { x, z: -6.5, height: 3, half: 2 } });

describe('a view asked of the camera', () => {
	it.each(ASPECTS)('has the heir and the whole of what is beside them in the picture on a %s', (_, aspect) => {
		for (let heir = -8; heir < 8; heir += 1) {
			for (const gap of [1, 3, 6, 9]) {
				const wave = Math.min(9.5, heir + gap);
				const pose = viewPose(chase(wave), { x: heir, z: -6 }, aspect, 20);
				for (const p of [new Vector3(heir, 0, -6), new Vector3(heir, 1.7, -6), new Vector3(wave, 0, -6.5), new Vector3(wave, 3, -6.5)]) {
					const s = onScreen(pose, aspect, p);
					expect(Math.abs(s.x), JSON.stringify({ heir, wave, p })).toBeLessThan(1);
					expect(Math.abs(s.y), JSON.stringify({ heir, wave, p })).toBeLessThan(0.95);
				}
			}
		}
	});

	it.each(ASPECTS)('leaves the heir room to run away from what is beside them on a %s, however far off it is', (_, aspect) => {
		for (let heir = -9; heir < 8; heir += 1) {
			for (const gap of [1, 5, 9, 14, 18]) {
				const wave = Math.min(9.5, heir + gap);
				const pose = viewPose({ ...chase(wave), ahead: 0.55 }, { x: heir, z: -6 }, aspect, 20);
				const s = onScreen(pose, aspect, new Vector3(heir, 0.9, -6));
				expect(s.x, JSON.stringify({ heir, wave })).toBeGreaterThan(-0.65);
				// Its front edge at least.
				expect(onScreen(pose, aspect, new Vector3(wave - 2, 1.5, -6.5)).x, JSON.stringify({ heir, wave })).toBeLessThan(1);
			}
		}
	});

	it.each(ASPECTS)('holds on to what is further off than a duel would, in a wide room on a %s', (_, aspect) => {
		for (const gap of [12, 14, 16, 18]) {
			const pose = viewPose({ ...chase(gap), ahead: 0.55 }, { x: 0, z: -6 }, aspect);
			expect(onScreen(pose, aspect, new Vector3(gap - 2, 1.5, -6.5)).x, `${gap}`).toBeLessThan(1);
		}
	});

	it.each(ASPECTS)('never jumps as what is beside them comes from far off on a %s', (_, aspect) => {
		let was: CameraPose | null = null;
		for (let wave = 12; wave > -7; wave -= 0.125) {
			const pose = viewPose({ ...chase(wave), ahead: 0.55 }, { x: -7, z: -6 }, aspect, 20);
			if (was) for (const d of [pose.focus.x - was.focus.x, pose.focus.z - was.focus.z, pose.distance - was.distance]) expect(Math.abs(d), `${wave}`).toBeLessThan(0.3);
			was = pose;
		}
	});

	it('eases over and back with no jump, and lands on the usual pose exactly', () => {
		const viewing = new Viewing();
		const usual = gamePose({ x: 0, y: 0, z: 0 });
		let was = posePosition(usual);
		let last = usual;
		const step = (view: View | null) => {
			last = viewing.blend(usual, view, { x: 0, z: -5 }, 16 / 9, 1 / 60, 20);
			const now = posePosition(last);
			expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.35);
			was = now;
		};
		for (let i = 0; i < 120; i++) step(chase(6));
		expect(last.pitchDeg).toBeCloseTo(36, 1);
		for (let i = 0; i < 120; i++) step(null);
		expect(last).toBe(usual);
	});

	it("is there from the first frame where it is the room's own picture", () => {
		const outlook: View = { pitchDeg: 28, distance: 20, lead: 0, z: 0, beside: null };
		const viewing = new Viewing();
		const pose = viewing.blend(gamePose({ x: 0, y: 0, z: 5 }, RIG.distance), outlook, { x: 0, z: 6 }, 844 / 390, 1 / 60, 16, OPEN);
		expect(pose.pitchDeg).toBe(28);
		expect(pose.distance).toBe(20);
	});

	it("looks further south for an heir the controls would cover in the room's own picture", () => {
		const outlook: View = { pitchDeg: 28, distance: 20, lead: 0, z: 0, beside: null };
		const heir = { x: 0, z: 6.5 };
		const aspect = 568 / 320;
		const feet = (clear: Clear) => onScreen(viewPose(outlook, heir, aspect, 16, clear), aspect, new Vector3(0, 0, heir.z)).y;
		expect(feet(OPEN)).toBeLessThan(-0.44);
		expect(feet({ ...OPEN, bottom: 0.44 })).toBeGreaterThan(-0.44);
	});
});
