import { describe, expect, it } from 'vitest';
import { FOREST_SETS, ROOMS } from '../world/rooms';
import { FOREST_A_NOTES } from './notes-forest-a';

describe('forest set A notes', () => {
	it('has a note line for every changed state', () => {
		for (const id of FOREST_SETS.a) {
			for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
				expect(FOREST_A_NOTES[`note.change.${id}.${stateId}`], `${id}/${stateId}`).toBeTruthy();
			}
		}
	});

	it('only names states that exist', () => {
		for (const key of Object.keys(FOREST_A_NOTES)) {
			const [, , room, state] = key.split('.');
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
		}
	});
});
