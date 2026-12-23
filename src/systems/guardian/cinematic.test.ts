import { describe, expect, it } from 'vitest';
import type { GenerationRecord } from '@core/kingdom';
import { ROOMS } from '../world/rooms';
import { BEATS, FLICKER_SWAPS_MS, SEAL_SHOT, SEAL_STAND, WAY, beatAt, flickerState, montageRooms, wayAt } from './cinematic';

const record = (generation: number, heirName: string, changes: GenerationRecord['changes']): GenerationRecord =>
	({ generation, heirName, cause: 'died', roomId: 'forest-edge', coinsBanked: 0, coinsLost: 0, changes }) as GenerationRecord;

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
	it('sets off after the burst and reaches the gate before the dioramas fade', () => {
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
		expect(beatAt(BEATS.montage)).toBe('montage');
		expect(beatAt(BEATS.fade)).toBe('fade');
		expect(beatAt(SEAL_SHOT.pushMs + SEAL_SHOT.holdMs)).toBe('return');
		expect(beatAt(BEATS.end)).toBe('done');
	});

	it('montages each changed room once, from its first state to its latest, latest last', () => {
		const rooms = montageRooms([
			record(1, 'Aldric', [
				{ roomId: 'forest-edge', from: 'base', to: 'scorched', reason: 'fought' },
				{ roomId: 'bramble-path', from: 'base', to: 'overgrown', reason: 'visited' },
			]),
			record(2, 'Nye', [{ roomId: 'forest-edge', from: 'scorched', to: 'regrown', reason: 'time' }]),
			record(3, 'Odo', undefined),
		]);
		expect(rooms.map((r) => [r.roomId, r.from, r.to, r.heirName])).toEqual([
			['bramble-path', 'base', 'overgrown', 'Aldric'],
			['forest-edge', 'base', 'regrown', 'Nye'],
		]);
	});

	it('keeps only the latest few, and skips a room changed back to where it began', () => {
		const changes = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((roomId) => ({ roomId, from: 'base', to: 'x', reason: 'died' as const }));
		expect(montageRooms([record(1, 'A', changes)], 5).map((r) => r.roomId)).toEqual(['c', 'd', 'e', 'f', 'g']);
		const back = montageRooms([record(1, 'A', [{ roomId: 'a', from: 'base', to: 'x', reason: 'died' }]), record(2, 'B', [{ roomId: 'a', from: 'x', to: 'base', reason: 'time' }])]);
		expect(back).toEqual([]);
	});

	it('swaps under 3 times a second, settles on the new state, and holds still when calm', () => {
		for (let i = 1; i < FLICKER_SWAPS_MS.length; i++) expect(FLICKER_SWAPS_MS[i]! - FLICKER_SWAPS_MS[i - 1]!).toBeGreaterThanOrEqual(334);
		expect(FLICKER_SWAPS_MS.length % 2).toBe(1);
		expect(flickerState(-1)).toBe('from');
		expect(flickerState(0)).toBe('from');
		expect([300, 640, 980].map((ms) => flickerState(ms))).toEqual(['to', 'from', 'to']);
		expect(flickerState(5000)).toBe('to');
		// Calm: one change and no flicker.
		expect([0, 300, 640, 980, 5000].map((ms) => flickerState(ms, true))).toEqual(['from', 'to', 'to', 'to', 'to']);
	});
});
