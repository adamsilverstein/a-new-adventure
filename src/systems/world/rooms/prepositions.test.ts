import { registerPrepositions, registerStrings, t } from '@core/strings';
import { describe, expect, it } from 'vitest';
import { NAME_PREPOSITIONS, ROOM_PREPOSITIONS, ROOMS } from '.';

describe('room prepositions (#340)', () => {
	it('lists every room, so a new room has to choose one', () => {
		expect(Object.keys(ROOM_PREPOSITIONS).sort()).toEqual(Object.keys(ROOMS).sort());
		for (const room of Object.values(ROOMS)) expect(NAME_PREPOSITIONS[room.name], room.id).toBe(ROOM_PREPOSITIONS[room.id]);
	});

	it('gives every room its own preposition in the note, the family tree and the story lines', () => {
		// A stand-in name per room: the swap matches on the name key, not on what the name says.
		const names = Object.fromEntries(Object.values(ROOMS).map((r) => [r.name, `Place ${r.id}`]));
		registerStrings({ ...names, 'test.family.died': 'Fell in the {room}', 'test.elder': "{lastHeir}'s coins still lie in the {lastPlace}." });
		registerPrepositions(NAME_PREPOSITIONS);
		for (const room of Object.values(ROOMS)) {
			const prep = ROOM_PREPOSITIONS[room.id];
			const place = `place ${room.id}`;
			expect(t('test.family.died', { room: place })).toBe(`Fell ${prep} the ${place}`);
			expect(t('test.elder', { lastHeir: 'Hild', lastPlace: place })).toBe(`Hild's coins still lie ${prep} the ${place}.`);
		}
	});
});
