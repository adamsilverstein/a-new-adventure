import { describe, expect, it } from 'vitest';
import { CINEMATIC_PITCH_DEG, Cinematic, gamePose, pathPose, posePosition } from './cinematic';
import { RIG, rigOffset } from './framing';

const request = { id: 'test', focus: { x: 2, y: 1, z: -3 }, distance: 2.5, pushMs: 1000, holdMs: 2000 };

describe('cinematic push-in', () => {
	it('starts at the game framing, holds the close-up, and ends exactly on the game framing', () => {
		const start = gamePose({ x: 0, y: 0, z: 0 });
		const cine = new Cinematic(request, start);
		expect(cine.pose(start)).toEqual(start);

		cine.advance(1000);
		expect(cine.pose(start)).toEqual({ focus: request.focus, pitchDeg: CINEMATIC_PITCH_DEG, distance: 2.5 });
		cine.advance(1999);
		expect(cine.pose(start).distance).toBe(2.5);

		// The heir hasn't moved, but the game camera may have: the return lands on wherever it is now.
		const live = gamePose({ x: 0.5, y: 0, z: 0.2 });
		cine.advance(500);
		const halfway = cine.pose(live);
		expect(halfway.distance).toBeGreaterThan(2.5);
		expect(halfway.distance).toBeLessThan(RIG.distance);
		cine.advance(10_000);
		expect(cine.done).toBe(true);
		expect(cine.pose(live)).toEqual(live);
	});

	it('eases in: slow at the start, the close-up reached only at the end of the push', () => {
		const start = gamePose({ x: 0, y: 0, z: 0 });
		const cine = new Cinematic(request, start);
		cine.advance(100);
		const early = RIG.distance - cine.pose(start).distance;
		cine.advance(400);
		const mid = RIG.distance - cine.pose(start).distance;
		expect(early / (RIG.distance - 2.5)).toBeLessThan(0.05);
		expect(mid / (RIG.distance - 2.5)).toBeCloseTo(0.5);
	});

	it('looks down as steeply as a request asks', () => {
		const start = gamePose({ x: 0, y: 0, z: 0 });
		const cine = new Cinematic({ ...request, pitchDeg: 36 }, start);
		cine.advance(1500);
		expect(cine.pose(start).pitchDeg).toBe(36);
	});

	it('places the game pose where the follow camera puts it', () => {
		const p = posePosition(gamePose({ x: 1, y: 0, z: 2 }));
		const o = rigOffset(RIG);
		expect(p.x).toBeCloseTo(1);
		expect(p.y).toBeCloseTo(o.y);
		expect(p.z).toBeCloseTo(2 + o.z);
	});

	it('skips to the return only when the request allows it and its time has come', () => {
		const start = gamePose({ x: 0, y: 0, z: 0 });
		const locked = new Cinematic(request, start);
		locked.advance(2500);
		locked.skip();
		expect(locked.pose(start).distance).toBe(2.5);

		const skippable = new Cinematic({ ...request, skipAfterMs: 2000 }, start);
		skippable.advance(1500);
		expect(skippable.skippable).toBe(false);
		skippable.skip();
		expect(skippable.pose(start).distance).toBe(2.5);
		skippable.advance(600);
		expect(skippable.skippable).toBe(true);
		skippable.skip();
		// The return still eases back over pushMs, then ends on the game framing.
		expect(skippable.pose(start).distance).toBe(2.5);
		expect(skippable.done).toBe(false);
		skippable.advance(request.pushMs);
		expect(skippable.done).toBe(true);
		expect(skippable.pose(start)).toEqual(start);
	});

	describe('on a path', () => {
		const key = (atMs: number, distance: number, yawDeg = 0) => ({ atMs, focus: { x: 0, y: 2, z: 0 }, distance, pitchDeg: 0, yawDeg });
		const path = [key(0, 9, 90), key(1000, 5), key(1000, 8), key(2000, 6)];
		const start = gamePose({ x: 0, y: 0, z: 0 });

		it('opens on its first pose, cuts where two keys share a time, and returns to the live framing', () => {
			const cine = new Cinematic({ ...request, pushMs: 500, holdMs: 1500, path }, start);
			expect(cine.pose(start).distance).toBe(9);
			// From the east: the camera is out along +x.
			expect(posePosition(cine.pose(start)).x).toBeCloseTo(9);
			cine.advance(999);
			expect(cine.pose(start).distance).toBeCloseTo(5, 1);
			cine.advance(2);
			expect(cine.pose(start).distance).toBeCloseTo(8, 1);
			cine.advance(1499);
			expect(cine.done).toBe(true);
			expect(cine.pose(start)).toEqual(start);
		});

		it('keeps its turn a hair before a key, where the easing rounds to all of the way', () => {
			const turned = [key(0, 9, 40), key(1150, 7, 40), key(4400, 6, 40)];
			expect(pathPose(turned, 1149.9999999999995).yawDeg).toBe(40);
			expect(pathPose([key(0, 9, 40), { ...key(1150, 7), yawDeg: undefined }], 1149.9999999999995)).not.toHaveProperty('yawDeg');
		});

		it('a skip sets off from where it has got to', () => {
			const cine = new Cinematic({ ...request, pushMs: 500, holdMs: 1500, skipAfterMs: 0, path }, start);
			cine.advance(500);
			const was = cine.pose(start);
			cine.skip();
			expect(cine.pose(start)).toEqual(was);
		});
	});
});
