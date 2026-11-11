import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { RIVER_B1_NOTES } from './notes-river-b1';
import { STRINGS } from './notes';

const NOTES = RIVER_B1_NOTES;
const ROOMS_B1 = ['stepping-stones', 'heron-island', 'fishers-hut'];

describe('river set B notes, batch B1 (#276)', () => {
	it('has a note line for every changed state', () => {
		for (const id of ROOMS_B1) {
			for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
				expect(NOTES[`note.change.${id}.${stateId}`], `${id}/${stateId}`).toBeTruthy();
			}
		}
	});

	it('only names set B states that exist', () => {
		for (const key of Object.keys(NOTES)) {
			const [, , room, state] = key.split('.');
			expect(ROOMS_B1, key).toContain(room);
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
		}
	});

	it('registers them with the other notes', () => {
		for (const [key, line] of Object.entries(NOTES)) expect(STRINGS[key], key).toBe(line);
	});
});
