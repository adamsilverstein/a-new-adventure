import { describe, expect, it } from 'vitest';
import { RIVER_SETS, ROOMS } from '../world/rooms';
import { RIVER_B1_NOTES } from './notes-river-b1';
import { RIVER_B2_NOTES } from './notes-river-b2';
import { STRINGS } from './notes';

const NOTES = { ...RIVER_B1_NOTES, ...RIVER_B2_NOTES };

describe('river set B notes (#276)', () => {
	it('has a note line for every changed state', () => {
		for (const id of RIVER_SETS.b) {
			for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
				expect(NOTES[`note.change.${id}.${stateId}`], `${id}/${stateId}`).toBeTruthy();
			}
		}
	});

	it('only names set B states that exist', () => {
		for (const key of Object.keys(NOTES)) {
			const [, , room, state] = key.split('.');
			expect(RIVER_SETS.b as readonly string[], key).toContain(room);
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
		}
	});

	it('registers them with the other notes', () => {
		for (const [key, line] of Object.entries(NOTES)) expect(STRINGS[key], key).toBe(line);
	});
});
