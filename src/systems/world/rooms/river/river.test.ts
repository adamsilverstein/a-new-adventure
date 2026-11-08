import { describe, expect, it } from 'vitest';
import type { RoomDef } from '../types';
import { doorBlocked, reachableRooms, RIVER_ROOMS, RIVER_SETS, ROOMS, validateRooms } from '..';

/** Rooms reachable from `start` through doors that aren't barred, given seals and room states. */
function walkable(start: string, world: Parameters<typeof doorBlocked>[5], states: Record<string, string> = {}): Set<string> {
	const stateOf = (id: string) => states[id] ?? 'base';
	const seen = new Set<string>();
	const queue = [start];
	while (queue.length) {
		const id = queue.shift()!;
		if (seen.has(id)) continue;
		seen.add(id);
		for (const door of ROOMS[id]!.doors) {
			if (!doorBlocked(ROOMS, id, stateOf(id), door.id, stateOf(door.to), { stateOf, ...world })) queue.push(door.to);
		}
	}
	return seen;
}

describe('river stubs (M3a contracts, #264)', () => {
	it('has fifteen river rooms, split between the three teams', () => {
		expect(RIVER_ROOMS).toHaveLength(15);
		const sets = [...RIVER_SETS.a, ...RIVER_SETS.b, ...RIVER_SETS.c];
		expect(new Set(sets)).toEqual(new Set(RIVER_ROOMS.map((r) => r.id)));
		expect(sets).toHaveLength(15);
		for (const r of RIVER_ROOMS) {
			expect(r.area, r.id).toBe('river');
			expect(r.map!.y, r.id).toBeLessThanOrEqual(-10);
			expect(r.map!.y, r.id).toBeGreaterThanOrEqual(-14);
		}
	});

	it('keeps the data valid with the river in', () => {
		expect(validateRooms()).toEqual([]);
		expect(reachableRooms().has('river-seal')).toBe(true);
	});

	it('keeps the river sealed until the forest seal breaks', () => {
		const sealed = walkable('village', { sealBroken: () => false });
		expect(sealed.has('seal-stone')).toBe(true);
		expect([...sealed].some((id) => ROOMS[id]!.area === 'river')).toBe(false);
		const open = walkable('village', { sealBroken: (id) => id === 'seal-stone' });
		for (const r of RIVER_ROOMS) expect(open.has(r.id), r.id).toBe(true);
	});

	it('seals the door from both sides', () => {
		expect(doorBlocked(ROOMS, 'willow-gate', 'base', 'south', 'base')).toBe(true);
		expect(doorBlocked(ROOMS, 'seal-stone', 'base', 'river', 'base')).toBe(true);
		expect(doorBlocked(ROOMS, 'willow-gate', 'base', 'south', 'base', { sealBroken: () => true })).toBe(false);
	});

	it('bars the ferry in base, and opens the old ford when the bridge has fallen', () => {
		const broken = { sealBroken: () => true };
		expect(doorBlocked(ROOMS, 'willow-gate', 'base', 'ferry', 'base', broken)).toBe(true);
		const fallen = { stateOf: (id: string) => (id === 'ruined-bridge' ? 'fallen' : 'base') };
		// The ford's south end, from the toll house, is the shut way; its north end is open from the seal.
		expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'base', broken)).toBe(true);
		expect(doorBlocked(ROOMS, 'old-ford', 'base', 'south', 'base', broken)).toBe(true);
		expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'base', { ...broken, ...fallen })).toBe(false);
		expect(doorBlocked(ROOMS, 'old-ford', 'base', 'south', 'base', { ...broken, ...fallen })).toBe(false);
	});

	it('fails a barricaded river state that leaves a door open (#95)', () => {
		const room: RoomDef = {
			...ROOMS['reed-shallows']!,
			states: {
				base: ROOMS['reed-shallows']!.states.base,
				shut: { label: 'Shut', tell: { kind: 'barricaded', label: 'tell.barricaded' }, blocks: [], props: [], spawns: [], blockedDoors: ['east'] },
			},
		};
		const problems = validateRooms({ ...ROOMS, 'reed-shallows': room });
		expect(problems).toEqual(['reed-shallows/shut: barricaded tell on the west door, which this state leaves open']);
	});
});
