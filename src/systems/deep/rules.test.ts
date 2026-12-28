import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { DEEP, deepAt, DEEPS, laneFor } from './rules';

describe('something under the jetty (#779)', () => {
	it('opens its eyes once it is there, and shuts them before it goes', () => {
		expect(deepAt(0)!.shown).toBe(0);
		expect(deepAt(0.6)!.eyes).toBe(0);
		expect(deepAt(DEEP.lasts / 2)).toMatchObject({ shown: 1, eyes: 1 });
		const shut = deepAt(DEEP.lasts - 0.69)!;
		expect(shut.eyes).toBe(0);
		expect(shut.shown).toBeGreaterThan(0.95);
		expect(deepAt(DEEP.lasts)).toBeNull();
	});

	it('swims in deep water, in every state of its rooms', () => {
		for (const [roomId, { lanes }] of Object.entries(DEEPS)) {
			for (const [stateId, state] of Object.entries(ROOMS[roomId]!.states)) {
				for (const lane of lanes) {
					expect(state!.blocks.some((b) => b.kind === 'gap' && Math.abs(b.x - lane) < b.w / 2 && b.d > b.w), `${roomId} ${stateId} at x ${lane}`).toBe(true);
				}
			}
		}
	});

	it('comes by the channel nearest the heir, and to nobody far from the water', () => {
		expect(laneFor('stepping-stones', -9)).toBe(-4.5);
		expect(laneFor('stepping-stones', 1.5)).toBe(0);
		expect(laneFor('stepping-stones', 9)).toBe(4.5);
		expect(laneFor('ferry-landing', 0)).toBe(7.05);
		expect(laneFor('ferry-landing', -6)).toBeNull();
		expect(laneFor('village', 0)).toBeNull();
	});
});
