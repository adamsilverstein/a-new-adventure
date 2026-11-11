import { describe, expect, it } from 'vitest';
import { RIVER_NOTES, RIVER_PLACES, RIVER_ROOMS, ROOMS } from '..';
import type { RoomDef } from '../types';
import { gatherContent, prize, type RiverRoomContent } from './content';

const REASONS = ['died', 'fought', 'smashed', 'visited', 'time', 'spared', 'slain', 'paid', 'flood'];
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
