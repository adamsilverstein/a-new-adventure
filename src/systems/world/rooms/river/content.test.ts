import { describe, expect, it } from 'vitest';
import { RIVER_NOTES, RIVER_PLACES, RIVER_PRIZES, RIVER_ROOMS, ROOMS } from '..';
import type { RoomDef } from '../types';
import { gatherContent, prize, type RiverRoomContent } from './content';

const changed = RIVER_ROOMS.flatMap((room) => Object.keys(room.states).filter((s) => s !== 'base').map((stateId) => ({ room, stateId })));

describe('gatherContent', () => {
	const room = (id: string): RoomDef => ({ ...RIVER_ROOMS[0]!, id });
	const content: RiverRoomContent = {
		prizes: { reeds: [prize('reed-cache', 1, 2)] },
		notes: { 'note.change.fake-room.reeds': 'Reeds grew over the fake room.' },
		places: [{ state: 'reeds', key: 'story.place.fake-room.reeds', text: 'Reeds everywhere.', changedNow: true }],
	};

	it('takes each module\'s content export and tags place lines with their room', () => {
		const got = gatherContent([
			{ room: room('fake-room'), module: { content } },
			{ room: room('plain-room'), module: { plainRoom: room('plain-room') } },
		]);
		expect(got.prizes).toEqual({ 'fake-room': { reeds: [{ id: 'prize-reed-cache', kind: 'chest', x: 1, z: 2, loot: 15, prize: true }] } });
		expect(got.notes).toEqual(content.notes);
		expect(got.places).toEqual([{ ...content.places![0], room: 'fake-room' }]);
	});

	it('gives empty tables when no room exports content', () => {
		expect(gatherContent([{ room: room('plain-room'), module: {} }])).toEqual({ prizes: {}, notes: {}, places: [] });
	});
});

/**
 * A state every deed of which is a guardian's outcome. generation/ reaches it only through one of
 * those (its `reservedState`), and that outcome is the change's reason, so a note per deed covers it.
 * Any other state can come by a deed it doesn't list (the heir's strongest), and needs the base note.
 */
const GUARDIAN_DEEDS = ['spared', 'paid', 'slain'];
const answersOnlyTheGuardian = (room: RoomDef, stateId: string): boolean => {
	const deeds = room.states[stateId]!.deeds ?? [];
	return deeds.length > 0 && deeds.every((d) => GUARDIAN_DEEDS.includes(d));
};

describe('river state lines (#275)', () => {
	it('keys every prize to a changed state its room has', () => {
		for (const [room, byState] of Object.entries(RIVER_PRIZES)) {
			for (const state of Object.keys(byState)) {
				expect(state, `${room}/${state}`).not.toBe('base');
				expect(ROOMS[room]?.states[state], `${room}/${state}`).toBeDefined();
			}
		}
	});

	it('keys every note to a changed state its room has, and any deed to one that state lists', () => {
		for (const key of Object.keys(RIVER_NOTES)) {
			// A guardian deed that changed no room (#340): its room and one of the guardian deeds.
			if (key.startsWith('note.deed.')) {
				const [, , room, deed, ...rest] = key.split('.');
				expect(ROOMS[room!], key).toBeDefined();
				expect(['spared', 'slain', 'paid'], key).toContain(deed);
				// And the room answers that deed in one of its states, so a typo'd room can't slip in.
				expect(Object.values(ROOMS[room!]!.states).some((st) => st.deeds?.includes(deed as never)), key).toBe(true);
				expect(rest, key).toEqual([]);
				continue;
			}
			const [, , room, state, deed, ...rest] = key.split('.');
			expect(key.startsWith('note.change.'), key).toBe(true);
			expect(state, key).not.toBe('base');
			const def = ROOMS[room!]?.states[state!];
			expect(def, key).toBeDefined();
			if (deed) expect(def!.deeds ?? [], key).toContain(deed);
			expect(rest, key).toEqual([]);
		}
	});

	it('keys every place line to a state its room has, once each', () => {
		const keys = RIVER_PLACES.map((p) => p.key);
		expect(new Set(keys).size).toBe(keys.length);
		for (const p of RIVER_PLACES) {
			expect(ROOMS[p.room]!.states[p.state], p.key).toBeDefined();
			expect(p.key, p.key).toMatch(new RegExp(`^story\\.place\\.${p.room}\\.${p.state}(-\\d+)?$`));
		}
	});

	it('gives every changed river state a note, a first-sight place line and a later one', () => {
		for (const { room, stateId } of changed) {
			const at = `${room.id}/${stateId}`;
			const base = `note.change.${room.id}.${stateId}`;
			if (answersOnlyTheGuardian(room, stateId)) {
				// One note per outcome, and no base note: it would never show.
				for (const deed of room.states[stateId]!.deeds!) expect(RIVER_NOTES[`${base}.${deed}`], `${at}: ${deed}`).toBeDefined();
				expect(RIVER_NOTES[base], base).toBeUndefined();
			} else expect(RIVER_NOTES[base], at).toBeDefined();
			const lines = RIVER_PLACES.filter((p) => p.room === room.id && p.state === stateId);
			expect(lines.filter((p) => p.changedNow).length, at).toBe(1);
			expect(lines.filter((p) => !p.changedNow).length, at).toBeGreaterThanOrEqual(1);
		}
	});
});
