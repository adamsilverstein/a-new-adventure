import { describe, expect, it } from 'vitest';
import { RIVER_NOTES, RIVER_PLACES, RIVER_ROOMS, ROOMS } from '..';

const REASONS = ['died', 'fought', 'smashed', 'visited', 'time', 'spared', 'slain', 'paid', 'flood'];
const changed = RIVER_ROOMS.flatMap((room) => Object.keys(room.states).filter((s) => s !== 'base').map((stateId) => ({ room, stateId })));

describe('river state lines (#275)', () => {
	it('keys every note to a real room, state and deed', () => {
		for (const key of Object.keys(RIVER_NOTES)) {
			const [, , room, state, reason, ...rest] = key.split('.');
			expect(key.startsWith('note.change.'), key).toBe(true);
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
			if (reason) expect(REASONS, key).toContain(reason);
			expect(rest, key).toEqual([]);
		}
	});

	it('keys every place line to its own room and state, once each', () => {
		const keys = RIVER_PLACES.map((p) => p.key);
		expect(new Set(keys).size).toBe(keys.length);
		for (const p of RIVER_PLACES) {
			expect(ROOMS[p.room]!.states[p.state], p.key).toBeDefined();
			expect(p.key.startsWith(`story.place.${p.room}.${p.state}`), p.key).toBe(true);
		}
	});

	it('gives every changed river state a note, a first-sight place line and a later one', () => {
		for (const { room, stateId } of changed) {
			const at = `${room.id}/${stateId}`;
			expect(RIVER_NOTES[`note.change.${room.id}.${stateId}`], at).toBeDefined();
			const lines = RIVER_PLACES.filter((p) => p.room === room.id && p.state === stateId);
			expect(lines.filter((p) => p.changedNow).length, at).toBe(1);
			expect(lines.filter((p) => !p.changedNow).length, at).toBeGreaterThanOrEqual(1);
		}
	});
});
