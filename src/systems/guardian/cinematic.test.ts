import { describe, expect, it } from 'vitest';
import type { GenerationRecord } from '@core/kingdom';
import { BEATS, SEAL_SHOT, beatAt, flickerState, montageRooms } from './cinematic';

const record = (generation: number, heirName: string, changes: GenerationRecord['changes']): GenerationRecord =>
	({ generation, heirName, cause: 'died', roomId: 'forest-edge', coinsBanked: 0, coinsLost: 0, changes }) as GenerationRecord;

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

	it('flickers between the states, then settles on the one the family left', () => {
		expect(flickerState(-1)).toBe('from');
		expect(flickerState(0)).toBe('from');
		const seen = new Set([100, 300, 500, 650, 750, 830].map(flickerState));
		expect(seen).toEqual(new Set(['from', 'to']));
		expect(flickerState(1000)).toBe('to');
		expect(flickerState(5000)).toBe('to');
	});
});
