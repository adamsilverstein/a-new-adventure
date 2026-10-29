import { describe, expect, it } from 'vitest';
import { CINEMATIC_PITCH_DEG, Cinematic, gamePose, posePosition } from './cinematic';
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
});
