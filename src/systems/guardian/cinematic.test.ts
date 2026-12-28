import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { BEATS, SEAL_SHOT, SEAL_STAND, WAY, beatAt, wayAt } from './cinematic';

describe('where the heir backs off to (#560)', () => {
	/** The heir's collider (player/). */
	const RADIUS = 0.4;

	it('is clear of everything built round both seals, whichever way they back off, in every state of the room', () => {
		for (const [roomId, sealId] of [['seal-stone', 'seal-stone'], ['river-seal', 'river-seal']] as const) {
			for (const [stateId, state] of Object.entries(ROOMS[roomId]!.states)) {
				const seal = state.props.find((p) => p.id === sealId)!;
				const reach = (x: number, z: number, w: number, d: number) => Math.hypot(Math.max(0, Math.abs(x - seal.x) - w / 2), Math.max(0, Math.abs(z - seal.z) - d / 2));
				for (const b of state.blocks) if (b.kind !== 'water' && b.kind !== 'plank') expect(reach(b.x, b.z, b.w, b.d), `${roomId}:${stateId} ${b.id}`).toBeGreaterThan(SEAL_STAND.clear + RADIUS);
				for (const p of state.props) if (p !== seal) expect(reach(p.x, p.z, 1, 1), `${roomId}:${stateId} ${p.id}`).toBeGreaterThan(SEAL_STAND.clear + RADIUS);
			}
		}
	});
});

describe('the way on after the break (#215)', () => {
	it('sets off after the burst and reaches the gate before the pieces drop', () => {
		expect(WAY.startMs).toBeGreaterThan(BEATS.light);
		expect(WAY.startMs + WAY.runMs).toBeLessThan(BEATS.fade);
		expect(wayAt(BEATS.light, null)).toEqual({ run: 0, glow: 0 });
		expect(wayAt(WAY.startMs + WAY.runMs / 2, null)).toEqual({ run: 0.5, glow: 1 });
		expect(wayAt(BEATS.fade, null)).toEqual({ run: 1, glow: 1 });
	});

	it('stays lit while the caption is up, then fades; a skip lights it all at once', () => {
		expect(wayAt(null, 0)).toEqual({ run: 1, glow: 1 });
		expect(wayAt(null, WAY.afterMs)).toEqual({ run: 1, glow: 1 });
		expect(wayAt(null, WAY.afterMs + WAY.fadeMs / 2).glow).toBeCloseTo(0.5);
		expect(wayAt(null, WAY.afterMs + WAY.fadeMs)).toEqual({ run: 1, glow: 0 });
		expect(wayAt(null, null)).toEqual({ run: 0, glow: 0 });
	});
});

describe('seal-break cinematic', () => {
	it('fits under 10 s, and the break lands before it can be skipped', () => {
		expect(BEATS.end).toBeLessThan(10_000);
		expect(SEAL_SHOT.skipAfterMs).toBe(2000);
		expect(BEATS.light).toBeLessThan(SEAL_SHOT.skipAfterMs);
		expect(beatAt(0)).toBe('push');
		expect(beatAt(BEATS.crack)).toBe('crack');
		expect(beatAt(BEATS.light)).toBe('light');
		expect(beatAt(BEATS.fade)).toBe('fade');
		expect(beatAt(SEAL_SHOT.pushMs + SEAL_SHOT.holdMs)).toBe('return');
		expect(beatAt(BEATS.end)).toBe('done');
	});
});
