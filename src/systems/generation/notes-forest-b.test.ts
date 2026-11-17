import { describe, expect, it } from 'vitest';
import { FOREST_SETS, ROOMS } from '../world/rooms';
import { GUARDIAN_HEIRS } from './notes';
import { FOREST_B_NOTES } from './notes-forest-b';

describe('forest set B notes', () => {
	it('has a note line for every changed state', () => {
		for (const id of FOREST_SETS.b) {
			for (const stateId of Object.keys(ROOMS[id]!.states).filter((s) => s !== 'base')) {
				expect(FOREST_B_NOTES[`note.change.${id}.${stateId}`], `${id}/${stateId}`).toBeTruthy();
			}
		}
	});

	it('only names states that exist, and deeds of a guardian in its own room', () => {
		for (const key of Object.keys(FOREST_B_NOTES)) {
			// A guardian deed that changed no room (#360): the room the guardian keeps, a deed it can end on, and its later form.
			if (key.startsWith('note.deed.')) {
				const [, , room, deed, form, ...rest] = key.split('.');
				const keeper = ROOMS[room!]?.states.base?.spawns.find((sp) => sp.kind === 'guardian');
				expect(keeper, key).toBeDefined();
				expect(['spared', 'slain'], key).toContain(deed);
				if (form) expect(form, key).toBe(GUARDIAN_HEIRS[keeper!.id]);
				expect(rest, key).toEqual([]);
				continue;
			}
			const [, , room, state] = key.split('.');
			expect(ROOMS[room!]?.states[state!], key).toBeDefined();
		}
	});
});
