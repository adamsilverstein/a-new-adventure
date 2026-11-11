import { describe, expect, it } from 'vitest';
import type { RegionEvent, RoomRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId } from '@core/types';
import { ROOMS, type RoomDef } from '../world/rooms';
import { withRiverStandIns } from './river-stand-ins';
import { RIVER_TURN_ROOMS, chooseRiverTurn, planHandoff, riverTurnDue, type RiverTurn } from './region';
import { GUARDIAN_ROOMS, MAX_CHANGES, MIN_CHANGES, emptyDeeds, reservedState, type GuardianDeed, type RoomChange, type RoomDeeds } from './rules';

const record = (stateId: string, generation: number, visited = false): RoomRecord => ({ stateId, changedInGeneration: generation, visited, cleared: [], scuffs: [] });

describe('riverTurnDue', () => {
	it('comes every third generation after the family first reaches the river', () => {
		expect([4, 5, 6, 7, 8, 9, 10, 13].filter((g) => riverTurnDue(4, g))).toEqual([7, 10, 13]);
		expect(riverTurnDue(null, 9)).toBe(false);
		expect(riverTurnDue(4, 4)).toBe(false);
	});
});

describe('chooseRiverTurn', () => {
	const rooms = withRiverStandIns(ROOMS);
	const turn = (records: Record<RoomId, RoomRecord>, previous: RegionEvent[] = [], seed = 3, exclude: RoomId[] = []) =>
		chooseRiverTurn({ rooms, records, generation: 7, previous, exclude, rng: new Rng(seed).fork('region:7') });

	it('floods at most five river rooms, the same ones for the same seed', () => {
		for (let seed = 1; seed < 20; seed++) {
			const t = turn({}, [], seed)!;
			expect(t.event).toMatchObject({ area: 'river', kind: 'flood', generation: 7 });
			expect(t.changes).toHaveLength(RIVER_TURN_ROOMS);
			expect(t.event.rooms).toEqual(t.changes.map((c) => c.roomId));
			for (const c of t.changes) expect(c).toMatchObject({ from: 'base', stateId: 'high', reason: 'flood' });
			expect(turn({}, [], seed)).toEqual(t);
		}
		const picks = new Set(Array.from({ length: 20 }, (_, i) => turn({}, [], i + 1)!.event.rooms.join()));
		expect(picks.size).toBeGreaterThan(1);
	});

	it('silts the flooded rooms the next time, then floods again', () => {
		const first = turn({})!;
		const records = Object.fromEntries(first.changes.map((c) => [c.roomId, record(c.stateId, 7)]));
		const second = turn(records, [first.event])!;
		expect(second.event.kind).toBe('silt');
		expect(second.event.rooms.sort()).toEqual([...first.event.rooms].sort());
		for (const c of second.changes) expect(c).toMatchObject({ from: 'high', stateId: 'silt' });
		expect(turn(records, [first.event, second.event])!.event.kind).toBe('flood');
	});

	it('floods instead when nothing can silt, leaves out the rooms already changing, and is null when no room can move', () => {
		expect(turn({}, [{ area: 'river', kind: 'flood', generation: 4, rooms: [] }])!.event.kind).toBe('flood');
		const river = Object.values(rooms).filter((r) => r.area === 'river').map((r) => r.id);
		const t = turn({}, [], 3, river.slice(0, 10))!;
		for (const id of t.event.rooms) expect(river.slice(0, 10)).not.toContain(id);
		expect(turn({}, [], 3, river)).toBeNull();
		const baseOnly = Object.fromEntries(Object.entries(ROOMS).map(([id, r]) => [id, r.area === 'river' ? { ...r, states: { base: r.states.base } } : r]));
		expect(chooseRiverTurn({ rooms: baseOnly, records: {}, generation: 7, previous: [], exclude: [], rng: new Rng(1) })).toBeNull();
	});
});

interface Simulated {
	handoffs: { generation: number; changes: Required<RoomChange>[]; region: RiverTurn | null; guardian: GuardianDeed | null }[];
	reachedIn: number | null;
	records: Record<RoomId, RoomRecord>;
}

/**
 * Twenty heirs: the first three die in the village or forest, then each walks the
 * forest to the river, fights along the way, sometimes meets the troll, and dies
 * in the river. Decided by the seed, applied as generation/ applies a handoff.
 */
function simulate(rooms: Record<RoomId, RoomDef>, seed: number, generations = 20): Simulated {
	const records: Record<RoomId, RoomRecord> = {};
	const regionEvents: RegionEvent[] = [];
	const handoffs: Simulated['handoffs'] = [];
	const rng = new Rng(seed).fork('sim');
	const ids = (area: RoomDef['area']) => Object.values(rooms).filter((r) => r.area === area).map((r) => r.id);
	let reachedIn: number | null = null;
	for (let generation = 1; generation < generations; generation++) {
		const deeds: Record<RoomId, RoomDeeds> = {};
		const visit = (id: RoomId, extra: Partial<RoomDeeds> = {}) => (deeds[id] = { ...(deeds[id] ?? emptyDeeds()), visited: true, ...extra });
		const route = [...rng.shuffle(ids('village')).slice(0, 3), ...rng.shuffle(ids('forest')).slice(0, generation < 4 ? 4 : 6)];
		for (const id of route) visit(id, rng.next() < 0.4 ? { fought: rng.int(1, 3) } : {});
		let guardian: GuardianDeed | null = null;
		if (generation >= 4) {
			reachedIn ??= generation;
			const river = rng.shuffle(ids('river').filter((id) => id !== 'ruined-bridge')).slice(0, 5);
			for (const id of river) visit(id, rng.next() < 0.5 ? { fought: 1 } : {});
			if (rng.next() < 0.5) {
				guardian = rng.pick(['spared', 'slain', 'paid'] as const);
				visit('ruined-bridge', { guardian });
				for (const id of GUARDIAN_ROOMS.troll!) deeds[id] = { ...(deeds[id] ?? emptyDeeds()), guardian };
			}
			visit(rng.pick(river), { died: true });
		} else visit(rng.pick(route), { died: true });
		const next = generation + 1;
		const plan = planHandoff({ rooms, records, deeds, seed, generation: next, regionEvents, riverReachedIn: reachedIn });
		for (const id of Object.keys(deeds)) records[id] = { ...(records[id] ?? record('base', 0)), visited: true };
		for (const c of [...plan.changes, ...(plan.region?.changes ?? [])]) records[c.roomId] = { ...records[c.roomId]!, stateId: c.stateId, changedInGeneration: next };
		if (plan.region) regionEvents.push(plan.region.event);
		handoffs.push({ generation: next, ...plan, guardian });
	}
	return { handoffs, reachedIn, records };
}

describe('a 20-generation kingdom across two regions', () => {
	const STAND_INS = withRiverStandIns(ROOMS);

	for (const [name, rooms] of [['the real rooms', ROOMS], ['the real rooms with stand-in river states', STAND_INS]] as const) {
		it(`moves every room forward along its chain and never by chance into a reserved state (${name})`, () => {
			for (let seed = 1; seed <= 15; seed++) {
				const { handoffs } = simulate(rooms, seed);
				const at: Record<RoomId, string> = {};
				for (const { generation, changes, region, guardian } of handoffs) {
					expect(changes.length, `seed ${seed}, generation ${generation}`).toBeLessThanOrEqual(MAX_CHANGES);
					if (generation <= 12) expect(changes.length, `seed ${seed}, generation ${generation}`).toBeGreaterThanOrEqual(MIN_CHANGES);
					const all = [...changes, ...(region?.changes ?? [])];
					expect(new Set(all.map((c) => c.roomId)).size).toBe(all.length);
					for (const c of all) {
						const def = rooms[c.roomId]!.states[c.stateId]!;
						expect(c.from).toBe(at[c.roomId] ?? 'base');
						expect(c.stateId).not.toBe('base');
						expect(def.from ?? ['base']).toContain(c.from);
						if (reservedState(def) && c.reason !== 'flood') expect(def.deeds).toContain(guardian);
						at[c.roomId] = c.stateId;
					}
				}
			}
		});
	}

	it('the real rooms keep the forest changing, and the river turns only rooms into their flood states', () => {
		// Once any river room has a flood state, the river's turn must actually fire.
		const floods = Object.values(ROOMS).some((r) => r.area === 'river' && Object.values(r.states).some((s) => s.deeds?.includes('flood')));
		for (let seed = 1; seed <= 10; seed++) {
			const { handoffs } = simulate(ROOMS, seed);
			const turned = handoffs.flatMap((h) => h.region?.changes ?? []);
			expect(turned.length > 0, `seed ${seed}: river turns`).toBe(floods);
			for (const c of turned) expect(ROOMS[c.roomId]!.states[c.stateId]!.deeds, `${c.roomId}/${c.stateId}`).toContain('flood');
			const forest = handoffs.flatMap((h) => h.changes).filter((c) => ROOMS[c.roomId]!.area === 'forest');
			expect(forest.length, `seed ${seed}`).toBeGreaterThan(10);
		}
	});

	for (const [name, rooms] of [['stand-ins', STAND_INS], ['the real rooms', ROOMS]] as const) {
		it(`the bridge answers every troll outcome at the next handoff while a state can (${name})`, () => {
			let answered = 0;
			for (let seed = 1; seed <= 15; seed++) {
				const { handoffs } = simulate(rooms, seed);
				let bridge = 'base';
				for (const { changes, guardian } of handoffs) {
					const moved = changes.find((c) => c.roomId === 'ruined-bridge');
					const answers = Object.entries(rooms['ruined-bridge']!.states).some(([, s]) => (s.from ?? ['base']).includes(bridge) && guardian && s.deeds?.includes(guardian));
					if (answers) {
						answered++;
						expect(changes[0]?.roomId === 'ruined-bridge' || changes[1]?.roomId === 'ruined-bridge').toBe(true);
						expect(moved!.reason).toBe(guardian);
						expect(changes.find((c) => c.roomId === 'bridge-foot')?.reason).toBe(guardian);
					} else expect(moved).toBeUndefined();
					if (moved) bridge = moved.stateId;
				}
			}
			expect(answered).toBeGreaterThan(10);
		});
	}

	it('turns the river every third generation after it is reached, at most five rooms, flood then silt', () => {
		for (let seed = 1; seed <= 15; seed++) {
			const { handoffs, reachedIn } = simulate(STAND_INS, seed);
			const turns = handoffs.filter((h) => h.region);
			expect(turns.map((h) => h.generation)).toEqual([7, 10, 13, 16, 19]);
			expect(reachedIn).toBe(4);
			expect(turns[0]!.region!.event.kind).toBe('flood');
			expect(turns[1]!.region!.event.kind).toBe('silt');
			for (const { region, changes } of turns) {
				expect(region!.changes.length).toBeLessThanOrEqual(RIVER_TURN_ROOMS);
				expect(region!.changes.length).toBeGreaterThan(0);
				for (const c of region!.changes) {
					expect(STAND_INS[c.roomId]!.area).toBe('river');
					expect(changes.map((x) => x.roomId)).not.toContain(c.roomId);
				}
			}
		}
	});

	it('gives the same seed the same kingdom, river\'s turns and all', () => {
		expect(simulate(STAND_INS, 21)).toEqual(simulate(STAND_INS, 21));
		expect(simulate(STAND_INS, 21).handoffs.map((h) => h.region?.event)).not.toEqual(simulate(STAND_INS, 22).handoffs.map((h) => h.region?.event));
	});
});
