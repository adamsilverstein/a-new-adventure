import { describe, expect, it } from 'vitest';
import { DANGER } from '@core/danger';
import { ROOMS, SPAWN_CLEARANCE, arrival, validateRooms, type RoomDef, type SpawnDef } from '.';
import { hiddenFrom, propGap } from './footprints';
import { DANGER_BODY_CAP, DANGER_SLOTS, bodiesOf, dangerSpawns } from './danger';

const SEEDS = Array.from({ length: 6 }, (_, i) => i * 7919 + 1);
const LEVELS = Array.from({ length: DANGER.max + 1 }, (_, i) => i);

interface Grown {
	room: RoomDef;
	stateId: string;
	level: number;
	seed: number;
	extra: SpawnDef[];
	/** The same room and seed one level down; none at level 0. */
	below: SpawnDef[] | null;
	at: string;
}

let grown: Grown[] | null = null;

/** Every room state at every level, for a spread of seeds. Worked out once, as it is most of this file's time. */
function everywhere(): readonly Grown[] {
	if (grown) return grown;
	grown = [];
	for (const room of Object.values(ROOMS))
		for (const stateId of Object.keys(room.states))
			for (const seed of SEEDS) {
				let below: SpawnDef[] | null = null;
				for (const level of LEVELS) {
					const extra = dangerSpawns(room, stateId, level, seed);
					grown.push({ room, stateId, level, seed, extra, below, at: `${room.id}/${stateId} level ${level} seed ${seed}` });
					below = extra;
				}
			}
	return grown;
}

describe('dangerSpawns', () => {
	it('adds nothing anywhere at level 0', () => {
		for (const { level, extra, at } of everywhere()) if (level === 0) expect(extra, at).toEqual([]);
	});

	it('keeps the teaching rooms, willow-gate, the guardians and every quiet room as they are at every level', () => {
		for (const id of ['village', 'pot-corridor', 'dash-gap', 'cracked-wall', 'willow-gate', 'guardian-glade', 'ruined-bridge', 'old-shrine', 'fishers-hut'])
			for (const stateId of Object.keys(ROOMS[id]!.states)) expect(dangerSpawns(ROOMS[id]!, stateId, DANGER.max, 1), `${id}/${stateId}`).toEqual([]);
		for (const { room, stateId, extra, at } of everywhere()) if (room.states[stateId]!.spawns.length === 0) expect(extra, at).toEqual([]);
	});

	it('is the same for the same seed, and moves for another', () => {
		const camp = ROOMS['woodcutter-camp']!;
		expect(dangerSpawns(camp, 'base', 3, 42)).toEqual(dangerSpawns(camp, 'base', 3, 42));
		expect(new Set(SEEDS.map((s) => JSON.stringify(dangerSpawns(camp, 'base', 3, s)))).size).toBeGreaterThan(SEEDS.length / 2);
	});

	it('only ever adds to the level below', () => {
		for (const { extra, below, at } of everywhere()) if (below) expect(extra.slice(0, below.length), at).toEqual(below);
	});

	it('passes the checks authored spawns do: clear of doors, blocks, props, people and each other', () => {
		for (const { room, stateId, extra, at } of everywhere()) {
			if (!extra.length) continue;
			const state = room.states[stateId]!;
			const { width, depth } = room.size;
			const spawns = [...state.spawns, ...extra];
			// The room alone, for speed: its doors then lead nowhere, which isn't what's asked here.
			const problems = validateRooms({ [room.id]: { ...room, states: { base: { ...state, spawns } } } }).filter((p) => p.includes('spawn'));
			expect(problems, at).toEqual([]);
			expect(new Set(spawns.map((s) => s.id)).size, at).toBe(spawns.length);
			for (const s of extra) {
				expect(Math.abs(s.x) <= width / 2 - 1 && Math.abs(s.z) <= depth / 2 - 1, `${at} ${s.id} inside`).toBe(true);
				for (const b of state.blocks) if (b.kind !== 'water') expect(Math.max(Math.abs(s.x - b.x) - b.w / 2, Math.abs(s.z - b.z) - b.d / 2), `${at} ${s.id} off ${b.id ?? b.kind}`).toBeGreaterThanOrEqual(0.5);
				for (const p of state.props) expect(propGap(p, s), `${at} ${s.id} off ${p.id}`).toBeGreaterThanOrEqual(0.6);
				for (const n of state.npcs ?? []) expect(Math.hypot(s.x - n.x, s.z - n.z), `${at} ${s.id} off ${n.id}`).toBeGreaterThanOrEqual(2);
				for (const o of spawns) if (o !== s) expect(Math.hypot(s.x - o.x, s.z - o.z), `${at} ${s.id} off ${o.id}`).toBeGreaterThanOrEqual(1.5);
			}
		}
	});

	it('never fills a room past the busiest one authored', () => {
		for (const { room, stateId, extra, at } of everywhere()) if (extra.length) expect(bodiesOf([...room.states[stateId]!.spawns, ...extra]), at).toBeLessThanOrEqual(DANGER_BODY_CAP);
	});

	it('keeps off the whole of a long prop, not just its middle', () => {
		const oak = ROOMS['fallen-oak']!;
		const log = oak.states.base.props.find((p) => p.kind === 'rotten-log')!;
		for (const seed of [1884104155, ...Array.from({ length: 300 }, (_, i) => i + 1)])
			for (const s of dangerSpawns(oak, 'base', DANGER.max, seed)) expect(Math.abs(s.x - log.x) < 1.5 + 0.5 && Math.abs(s.z - log.z) < 0.35 + 0.5, `seed ${seed} ${s.id}`).toBe(false);
	});

	it('never starts one behind an unbroken wall', () => {
		// The holts in the bank open only through their cracked walls. Without its tank, so that something is added.
		const holt = ROOMS['otter-holt']!;
		const state = { ...holt.states.cleared!, spawns: holt.states.cleared!.spawns.filter((s) => s.kind !== 'tank') };
		const room = { ...holt, states: { base: state } };
		let added = 0;
		for (let seed = 1; seed <= 200; seed++)
			for (const s of dangerSpawns(room, 'base', DANGER.max, seed)) {
				added++;
				expect(s.z, `seed ${seed} ${s.id} at ${s.x}, ${s.z}`).toBeGreaterThan(-5.2);
			}
		expect(added).toBeGreaterThan(0);
	});

	it('starts them in sight of the doors: never hidden from every one, and not behind the prize in the overgrown blind', () => {
		for (const { room, stateId, extra, at } of everywhere()) {
			const state = room.states[stateId]!;
			const doors = room.doors.filter((d) => !state.blockedDoors?.includes(d.id)).map((d) => arrival(room, d));
			for (const s of extra) expect(doors.every((d) => hiddenFrom(state, d, s)), `${at} ${s.id}`).toBe(false);
		}
		const blind = ROOMS['hunter-blind']!;
		const chests = blind.states.overgrown!.props.filter((p) => p.kind.includes('chest'));
		for (let seed = 1; seed <= 300; seed++)
			for (const s of dangerSpawns(blind, 'overgrown', DANGER.max, seed))
				for (const c of chests) expect(Math.abs(s.x - c.x) < 0.8 && c.z - s.z > 0 && c.z - s.z < 1.6, `seed ${seed} ${s.id} behind ${c.id}`).toBe(false);
	});

	it('leaves a room with a tank as authored at every level', () => {
		for (const room of Object.values(ROOMS)) {
			if (!room.states.base.spawns.some((s) => s.kind === 'tank')) continue;
			for (const stateId of Object.keys(room.states)) expect(dangerSpawns(room, stateId, DANGER.max, 1), `${room.id}/${stateId}`).toEqual([]);
		}
	});

	it('keeps the tank rules when a slot asks for one: 7 m from doors, one to a room (#570)', () => {
		const slots = { ...DANGER_SLOTS, river: [[], [{ kinds: ['tank'] }, { kinds: ['tank'] }]] } as const;
		const mill = { ...ROOMS['mill-race']!, dangerDelay: 0 };
		for (let seed = 1; seed <= 20; seed++) {
			const spawns = dangerSpawns(mill, 'base', 1, seed, slots);
			expect(spawns.map((s) => s.kind), `seed ${seed}`).toEqual(['tank']);
			for (const door of mill.doors) {
				const at = arrival(mill, door);
				expect(Math.hypot(at.x - spawns[0]!.x, at.z - spawns[0]!.z), `seed ${seed}, ${door.id}`).toBeGreaterThanOrEqual(SPAWN_CLEARANCE.tank);
			}
		}
	});

	it('holds a hot room back by its delay', () => {
		const bridge = ROOMS['mossy-bridge']!;
		expect(dangerSpawns(bridge, 'base', bridge.dangerDelay!, 1)).toEqual([]);
		expect(dangerSpawns(bridge, 'base', bridge.dangerDelay! + 1, 1)).toEqual(dangerSpawns({ ...bridge, dangerDelay: 0 }, 'base', 1, 1));
	});

	it.each(['mill-race', 'reed-shallows'])('adds nobody to a first fight on the river until the kingdom is past its first seal (#611, #628): %s', (id) => {
		const room = ROOMS[id]!;
		for (const stateId of Object.keys(room.states)) for (const seed of SEEDS) expect(dangerSpawns(room, stateId, 1, seed), stateId).toEqual([]);
		expect(dangerSpawns(room, 'base', 2, 1)).not.toEqual([]);
	});

	it('mixes: a slot takes the kind the room has fewest of', () => {
		const slots = { ...DANGER_SLOTS, river: [[], [{ kinds: ['caster', 'rusher'] }]] } as const;
		const mill = { ...ROOMS['mill-race']!, dangerDelay: 0 };
		expect(dangerSpawns(mill, 'base', 1, 1, slots).map((s) => s.kind)).toEqual(['caster']);
		const casters = { ...mill, states: { base: { ...mill.states.base, spawns: mill.states.base.spawns.map((s) => ({ ...s, kind: 'caster' as const })) } } };
		expect(dangerSpawns(casters, 'base', 1, 1, slots).map((s) => s.kind)).toEqual(['rusher']);
	});

	it('grows every fight in the forest and on the river by the cap, most by two or more', () => {
		for (const area of ['forest', 'river']) {
			const fights = Object.values(ROOMS).filter((r) => r.area === area && !r.gentle && !r.states.base.spawns.some((s) => s.kind === 'tank') && r.states.base.spawns.length > 0 && r.states.base.spawns.every((s) => s.kind !== 'guardian'));
			const least = (rooms: RoomDef[]) => rooms.map((r) => Math.min(...SEEDS.map((seed) => dangerSpawns(r, 'base', DANGER.max, seed).length)));
			expect(Math.min(...least(fights)), area).toBeGreaterThanOrEqual(1);
			// Stepping stones is all water, with one spot for most seeds. Rooms held back grow less on purpose.
			expect(least(fights.filter((r) => !r.dangerDelay)).filter((n) => n < 2).length, area).toBeLessThanOrEqual(1);
		}
	});

	it('takes a new enemy kind from the table alone', () => {
		const slots = { ...DANGER_SLOTS, forest: [[], [{ kinds: ['weak-rusher' as const] }]] };
		expect(dangerSpawns(ROOMS['woodcutter-camp']!, 'base', 1, 1, slots).map((s) => s.kind)).toEqual(['weak-rusher']);
	});
});
