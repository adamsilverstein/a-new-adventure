import { describe, expect, it } from 'vitest';
import { FOREST_SETS, ROOMS } from '../world/rooms';
import { FOREST_B_NOTES } from './notes-forest-b';

describe('forest set B notes', () => {
	it('has a note line for every changed state', () => {
		for (const id of FOREST_SETS.b) {
			for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
				expect(FOREST_B_NOTES[`note.change.${id}.${stateId}`], `${id}/${stateId}`).toBeTruthy();
			}
		}
	});

	it('only names states that exist', () => {
		for (const key of Object.keys(FOREST_B_NOTES)) {
			const [, , room, state] = key.split('.');
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
		}
	});
});
