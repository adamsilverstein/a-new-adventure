import type { SurpriseKind } from '@core/events';
import { describe, expect, it } from 'vitest';
import { isAdded } from '@core/danger';
import type { RoomStateId } from '@core/types';
import { AMBUSH_WAVES, DANGER_BODY_CAP, ROOMS, ambushWave, arrival, bodiesOf, fitsAmbush } from '../world/rooms';
import { floorSpots } from '../world/rooms/danger';
import { SURPRISE, isTight, mayAmbush, pickSurprise, roomsBefore } from './rules';
import { seatFor } from './seat';

const places = Object.values(ROOMS).flatMap((room) => (Object.keys(room.states) as RoomStateId[]).filter((s) => mayAmbush(room.id, s)).map((s) => ({ room, s })));

describe('where an ambush may spring', () => {
	it('is never the village, a teaching or gentle room, or one with a guardian, a tank, people, a seal or a stash in it', () => {
		expect(new Set(places.map((p) => p.room.area))).toEqual(new Set(['forest', 'river']));
		for (const { room, s } of places) {
			expect(room.gentle || room.onboarding).toBeFalsy();
			expect(room.states[s]!.npcs ?? []).toEqual([]);
			expect(['seal-stone', 'river-seal', 'old-shrine']).not.toContain(room.id);
			expect(room.states[s]!.spawns.some((e) => e.kind === 'guardian' || e.kind === 'tank')).toBe(false);
		}
	});

	it('is enough rooms in each region that every heir passes some', () => {
		for (const area of ['forest', 'river']) expect(new Set(places.filter((p) => p.room.area === area).map((p) => p.room.id)).size).toBeGreaterThanOrEqual(5);
	});
});

describe('where a runaway can hardly run', () => {
	it('is some of the rooms a surprise may come in, and never most of a region', () => {
		const tight = places.filter(({ room, s }) => isTight(room.id, s));
		expect(new Set(tight.map((p) => p.room.id))).toEqual(new Set(['mossy-bridge', 'ferry-landing', 'drowned-orchard', 'stepping-stones', 'heron-island', 'weir', 'bridge-foot']));
		// Each named state exists and may hold a surprise.
		expect(tight).toHaveLength(15);
	});
});

describe('the waves', () => {
	it('fit whole in every such room, out of reach of the heir, wherever they stand by a door', () => {
		for (const { room, s } of places) {
			const heirs = [{ x: 0, z: 0 }, ...room.doors.map((d) => arrival(room, d))];
			for (const heir of heirs) {
				AMBUSH_WAVES.forEach((waves, level) =>
					waves.forEach((kinds, wave) => {
						const spawns = ambushWave(room, s, level, wave, heir, 7);
						expect(spawns.map((e) => e.kind), `${room.id}/${s} level ${level} wave ${wave}`).toEqual(kinds);
						expect(bodiesOf(spawns)).toBeLessThanOrEqual(DANGER_BODY_CAP);
						for (const e of spawns) {
							expect(Math.hypot(e.x - heir.x, e.z - heir.z)).toBeGreaterThanOrEqual(4.5);
							const side = Math.max(Math.abs(e.from.x) - room.size.width / 2, Math.abs(e.from.z) - room.size.depth / 2);
							expect(side, 'out of the hedge').toBeCloseTo(-0.6);
							expect(isAdded(`${room.id}:${e.id}`)).toBe(true);
						}
					}),
				);
			}
		}
		// Ten seconds alone, and past the usual thirty on a busy machine.
	}, 60_000);

	it('comes over ground an enemy can walk to the heir on, wherever it may spring', () => {
		for (const { room, s } of places) {
			const state = room.states[s]!;
			const stands = floorSpots(room, state).filter((_, i) => i % 150 === 0);
			const sprung = stands.filter((heir) => fitsAmbush(room, s, heir));
			expect(sprung.length, `${room.id}/${s}`).toBeGreaterThan(0);
			for (const heir of sprung) {
				const ground = new Set(floorSpots(room, state, heir).map((p) => `${p.x},${p.z}`));
				for (const e of ambushWave(room, s, 3, 0, heir, 5)) expect(ground.has(`${e.x},${e.z}`), `${room.id}/${s}`).toBe(true);
			}
		}
	});

	it('comes at the same moment for the same heir, and not at the same one for every heir', () => {
		const waits = Array.from({ length: 12 }, (_, g) => roomsBefore(5, g + 1));
		expect(waits).toEqual(Array.from({ length: 12 }, (_, g) => roomsBefore(5, g + 1)));
		expect(new Set(waits).size).toBeGreaterThan(1);
		for (const [g, n] of waits.entries()) {
			const [least, most] = g ? SURPRISE.rooms : SURPRISE.firstRooms;
			expect(n >= least && n <= most).toBe(true);
		}
	});
});

describe('which surprise a life holds', () => {
	it('is never a traveller for the very first heir, and never the same as the last one', () => {
		for (let seed = 0; seed < 50; seed++) {
			expect(pickSurprise(seed, 1, null)).not.toBe('traveller');
			for (const last of ['ambush', 'traveller', 'runaway'] as const) for (let g = 2; g < 6; g++) expect(pickSurprise(seed, g, last)).not.toBe(last);
		}
	});

	it('is an ambush half the time, else a traveller or a runaway, with nothing to rule them out', () => {
		const picks = Array.from({ length: 1200 }, (_, i) => pickSurprise(i, 2, null));
		const share = (kind: string) => picks.filter((p) => p === kind).length / picks.length;
		expect(share('ambush')).toBeCloseTo(0.5, 1);
		expect(share('traveller')).toBeCloseTo(0.25, 1);
		expect(share('runaway')).toBeCloseTo(0.25, 1);
		expect(picks).toEqual(Array.from({ length: 1200 }, (_, i) => pickSurprise(i, 2, null)));
	});

	it('is never the same twice running, and brings each kind within six lives, with the river drawing back now and then', () => {
		for (const ebbs of [false, true])
			for (let seed = 1; seed <= 300; seed++) {
				const met: Record<string, number> = {};
				let last: SurpriseKind | null = null;
				for (let g = 1; g <= 40; g++) {
					// ebb/ takes a life of its own accord, never two running.
					const kind: SurpriseKind = ebbs && g % 5 === seed % 5 ? 'ebb' : pickSurprise(seed, g, last, met);
					expect(kind, `seed ${seed} life ${g}`).not.toBe(last);
					last = kind;
					met[kind] = g;
					for (const k of ['ambush', 'traveller', 'runaway']) expect(g - (met[k] ?? 0), `seed ${seed} life ${g} without ${k}`).toBeLessThanOrEqual(ebbs ? 6 : 5);
				}
			}
	});

	it('is an ambush or a runaway for the first heir', () => {
		expect(new Set(Array.from({ length: 60 }, (_, i) => pickSurprise(i, 1, null)))).toEqual(new Set(['ambush', 'runaway']));
	});

	it('is never a traveller while the last one still waits with a purse', () => {
		for (let seed = 0; seed < 50; seed++) for (const last of [null, 'ambush', 'runaway', 'ebb'] as const) expect(pickSurprise(seed, 9, last, {}, true)).not.toBe('traveller');
	});
});

describe('where the traveller sits', () => {
	const seats = places.map((p) => ({ ...p, seat: seatFor(p.room, p.s, 1, () => true) }));

	it('is on open floor, against something solid, clear of doors, enemies and anything to use', () => {
		for (const { room, s, seat } of seats) {
			if (!seat) continue;
			const state = room.states[s]!;
			const at = `${room.id}/${s}`;
			expect(floorSpots(room, state).some((p) => p.x === seat.x && p.z === seat.z), at).toBe(true);
			expect(state.blocks.some((b) => !['water', 'gap', 'plank'].includes(b.kind) && Math.abs(seat.x - b.x) <= b.w / 2 && seat.z > b.z && seat.z - b.z - b.d / 2 < 1.1), at).toBe(true);
			for (const d of room.doors) expect(Math.hypot(arrival(room, d).x - seat.x, arrival(room, d).z - seat.z), at).toBeGreaterThanOrEqual(3);
			for (const q of state.props) if (!['pot', 'crate', 'barrel'].includes(q.kind)) expect(Math.hypot(q.x - seat.x, q.z - seat.z), `${at} ${q.kind}`).toBeGreaterThanOrEqual(3);
			for (const e of state.spawns) expect(Math.hypot(e.x - seat.x, e.z - seat.z), at).toBeGreaterThanOrEqual(3);
		}
	});

	it('is in sight of an heir who crosses the room, never off in a corner', () => {
		for (const { room, s, seat } of seats) {
			if (!seat) continue;
			// Near enough to be on screen from the line between some two ways in, or from the only one.
			const doors = room.doors.map((d) => arrival(room, d));
			const line = doors.flatMap((a) => doors.flatMap((b) => Array.from({ length: 11 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 10, z: a.z + ((b.z - a.z) * i) / 10 }))));
			expect(Math.min(...line.map((p) => Math.hypot(p.x - seat.x, p.z - seat.z))), `${room.id}/${s}`).toBeLessThan(6.6);
		}
	});

	it('exists in enough rooms of each region that every heir passes some', () => {
		for (const area of ['forest', 'river']) expect(new Set(seats.filter((p) => p.seat && p.room.area === area).map((p) => p.room.id)).size, area).toBeGreaterThanOrEqual(4);
	});
});
