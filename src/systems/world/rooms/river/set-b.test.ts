import { describe, expect, it } from 'vitest';
import type { BlockDef, PropDef, RoomDef, RoomStateDef } from '../types';
import { RIVER_SETS } from './index';
import { ROOMS, validateRooms } from '../index';
import { arrival, BREAKABLE, CHEST_REACH, CHESTS, dashesFrom, grid, LOOT_KINDS, reaches } from './set-b-walk';

/**
 * Walkability checks for river set B, the islands: base layouts (#268), then every changed state
 * (#276). The walk grid (set-b-walk.ts) stands in for the heir; each room's intent (what must be
 * dashed, what must be broken) sits on top, and each state's own intent in states-b1/b2.test.ts.
 */

const prop = (room: RoomDef, id: string): PropDef => {
	const p = room.states.base.props.find((q) => q.id === id);
	if (!p) throw new Error(`${room.id} has no prop ${id}`);
	return p;
};
const spawn = (room: RoomDef, id: string) => room.states.base.spawns.find((s) => s.id === id)!;

describe('river set B, the islands (#268)', () => {
	const rooms = RIVER_SETS.b.map((id) => ROOMS[id]!);
	const each = rooms.map((r) => [r.id, r] as const);

	it('keeps the room data valid', () => {
		expect(validateRooms().filter((p) => RIVER_SETS.b.some((id) => p.startsWith(id)))).toEqual([]);
	});

	it.each(each)('%s: every door reaches every other with a dash, and none without one', (_, room) => {
		for (const a of room.doors) {
			for (const b of room.doors) {
				if (a === b) continue;
				expect(reaches(room, a.id, arrival(room, b.id), { breaking: true, dashing: true }), `${a.id} -> ${b.id}`).toBe(true);
				// Set B is the dash route: every crossing takes at least one.
				expect(reaches(room, a.id, arrival(room, b.id), { breaking: true }), `${a.id} -> ${b.id} on foot`).toBe(false);
			}
		}
	});

	it.each(each)('%s: gaps stay as narrow as the forest stream (QA H3)', (_, room) => {
		for (const b of room.states.base.blocks.filter((x) => x.kind === 'gap' || x.kind === 'plank')) expect(Math.min(b.w, b.d), b.id).toBeLessThanOrEqual(1.5);
	});

	it.each(each)('%s: spawn and arrivals stand clear, and every chest and pot is reachable from either door (#215)', (_, room) => {
		const g = grid(room);
		expect(g.isOpen(room.spawn.x, room.spawn.z), 'spawn').toBe(true);
		for (const door of room.doors) {
			const at = arrival(room, door.id);
			expect(g.isOpen(at.x, at.z), `${door.id} arrival`).toBe(true);
		}
		const loot = room.states.base.props.filter((p) => LOOT_KINDS.has(p.kind) && (p.loot ?? 0) > 0);
		expect(loot.reduce((sum, p) => sum + (p.loot ?? 0), 0)).toBeGreaterThanOrEqual(10);
		expect(loot.some((p) => CHESTS.has(p.kind)), 'a chest').toBe(true);
		for (const door of room.doors) {
			for (const p of loot) expect(reaches(room, door.id, p, { breaking: true, dashing: true }, CHEST_REACH), `${door.id} -> ${p.id}`).toBe(true);
		}
	});

	it('stepping-stones: a perched caster on an islet, and a chest islet that takes another dash', () => {
		const room = ROOMS['stepping-stones']!;
		expect(room.states.base.blocks.filter((b) => b.kind === 'gap' && b.d === 16)).toHaveLength(3);
		const caster = spawn(room, 'islet-caster');
		expect(caster.perch).toBe(true);
		for (const door of ['west', 'east']) expect(reaches(room, door, caster, { dashing: true }, 0.3)).toBe(true);
		// From the stone south of the chest's cross channel, the chest is a dash away.
		const chest = prop(room, 'stone-chest');
		expect(grid(room).dashesTo({ x: 2.25, z: 0 }, chest, CHEST_REACH)).toBe(1);
	});

	it('heron-island: the shrine is open on the island, reached by a dash from either bank', () => {
		const room = ROOMS['heron-island']!;
		const shrine = prop(room, 'shrine');
		expect(shrine.kind).toBe('shrine');
		for (const door of ['west', 'north']) {
			expect(reaches(room, door, shrine, {}, 1.3)).toBe(false);
			expect(reaches(room, door, shrine, { dashing: true }, 1.3)).toBe(true);
		}
	});

	it("fishers-hut: the kingfisher chest is on the sandbar, a walk over the footbridge from the hut", () => {
		const room = ROOMS['fishers-hut']!;
		const chest = prop(room, 'kingfisher-chest');
		expect(chest.kind).toBe('chest');
		expect(reaches(room, 'south', chest, {}, CHEST_REACH)).toBe(true);
		const plank = room.states.base.blocks.find((b) => b.kind === 'plank')!;
		expect(plank.id).toBe('footbridge');
		// The fisher child's spot (W2-07) stays clear of props.
		for (const p of room.states.base.props) expect(Math.hypot(p.x + 2.5, p.z - 4.2), p.id).toBeGreaterThan(2);
	});

	it('weir: a crossfire pair at right angles over the south landing', () => {
		const room = ROOMS['weir']!;
		const perched = room.states.base.spawns.filter((s) => s.kind === 'caster' && s.perch);
		expect(perched.map((s) => s.id)).toEqual(['pond-caster', 'islet-caster']);
		// Seen from the middle of the landing, one fires from the north and one from the east.
		const landing = { x: 0.5, z: 2 };
		const [a, b] = perched.map((s) => ({ x: s.x - landing.x, z: s.z - landing.z }));
		const cos = (a!.x * b!.x + a!.z * b!.z) / (Math.hypot(a!.x, a!.z) * Math.hypot(b!.x, b!.z));
		expect(Math.abs(cos)).toBeLessThan(0.3);
		// Gaps keep the heir off both perches: neither is in walking reach from either door, and each is a dash away.
		for (const door of ['south', 'west']) {
			for (const s of perched) {
				expect(reaches(room, door, s, { breaking: true }, 1.5), `${door} -> ${s.id}`).toBe(false);
				expect(reaches(room, door, s, { breaking: true, dashing: true }, 1.5), `${door} -> ${s.id} dashing`).toBe(true);
			}
		}
	});

	it('weir: the willow shades whoever comes in from the west from the pond, and nothing on the landing', () => {
		const { blocks, spawns } = ROOMS['weir']!.states.base;
		const willow = blocks.find((b) => b.id === 'willow-bank')!;
		const pond = spawns.find((s) => s.id === 'pond-caster')!;
		/** Whether the straight line from the pond caster to a spot runs through the willow. */
		const shaded = (x: number, z: number) =>
			Array.from({ length: 101 }, (_, i) => i / 100).some((t) => Math.abs(pond.x + (x - pond.x) * t - willow.x) < willow.w / 2 && Math.abs(pond.z + (z - pond.z) * t - willow.z) < willow.d / 2);
		expect(shaded(-8.5, 0)).toBe(true);
		for (let x = -3; x <= 5; x += 0.5) for (let z = -1; z <= 7; z += 0.5) expect(shaded(x, z), `${x}, ${z}`).toBe(false);
	});

	it('otter-holt: both hidden chests sit behind cracked walls in the bank', () => {
		const room = ROOMS['otter-holt']!;
		for (const id of ['moth-chest', 'otter-chest']) {
			const chest = prop(room, id);
			expect(chest.kind).toBe('hidden-chest');
			for (const door of ['east', 'west']) {
				expect(reaches(room, door, chest, { dashing: true }, CHEST_REACH), `${door} -> ${id}`).toBe(false);
				expect(reaches(room, door, chest, { dashing: true, breaking: true }, CHEST_REACH), `${door} -> ${id} breaking`).toBe(true);
			}
		}
	});
});

/** Rooms by door steps from the village, so a room's way in is its door nearest home (as prizes.test.ts). */
function stepsFromVillage(): Record<string, number> {
	const steps: Record<string, number> = { village: 0 };
	const queue = ['village'];
	while (queue.length) {
		const id = queue.shift()!;
		for (const door of ROOMS[id]!.doors) {
			if (steps[door.to] !== undefined) continue;
			steps[door.to] = steps[id]! + 1;
			queue.push(door.to);
		}
	}
	return steps;
}

const coins = (props: PropDef[], kinds: Set<string>) => props.filter((p) => kinds.has(p.kind)).reduce((n, p) => n + (p.loot ?? 0), 0);
/** Paid every run: breakables come back, chests don't. */
const perRun = (s: RoomStateDef) => coins(s.props, BREAKABLE);
const once = (s: RoomStateDef) => perRun(s) + coins(s.props, CHESTS);
const inside = (p: { x: number; z: number }, b: BlockDef, margin: number) => Math.abs(p.x - b.x) < b.w / 2 + margin && Math.abs(p.z - b.z) < b.d / 2 + margin;
/** The first block taller than the heir on the straight line from `a` to `b`. */
function hiddenBy(a: { x: number; z: number }, b: { x: number; z: number }, blocks: BlockDef[]): BlockDef | undefined {
	const tall = blocks.filter((k) => (k.kind === 'wall' || k.kind === 'pillar' || k.kind === 'tree') && (k.h ?? 3) > 1.2);
	for (let t = 0; t <= 1; t += 0.02) {
		const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
		const hit = tall.find((k) => inside(p, k, 0));
		if (hit) return hit;
	}
	return undefined;
}
/** Fewest dashes between every pair of doors and from every door to every chest: what a flood must change. */
function routes(room: RoomDef, stateId: string): number[] {
	const state = room.states[stateId]!;
	const targets = [...room.doors.map((d) => arrival(room, d.id)), ...state.props.filter((p) => CHESTS.has(p.kind) && !p.prize)];
	return room.doors.flatMap((d) => targets.map((t) => dashesFrom(room, stateId, d.id, t, { breaking: true }, CHEST_REACH)));
}

describe('river set B changed states (#276)', () => {
	const steps = stepsFromVillage();
	const changed = RIVER_SETS.b.flatMap((id) => {
		const room = ROOMS[id]!;
		return Object.keys(room.states)
			.filter((s) => s !== 'base')
			.map((stateId) => [`${id}/${stateId}`, room, stateId] as const);
	});

	it('authors at most two states per room on top of base (15-m3-brief, Generational states)', () => {
		for (const id of RIVER_SETS.b) expect(Object.keys(ROOMS[id]!.states).length, id).toBeLessThanOrEqual(3);
	});

	it.each(changed)('%s: every open door reaches every other, with dashes no longer than the heir can make', (_, room, stateId) => {
		const barred = room.states[stateId]!.blockedDoors ?? [];
		const open = room.doors.filter((d) => !barred.includes(d.id));
		for (const a of open) {
			for (const b of open) {
				if (a !== b) expect(dashesFrom(room, stateId, a.id, arrival(room, b.id), { breaking: true }), `${a.id} -> ${b.id}`).toBeLessThan(Infinity);
			}
		}
	});

	it.each(changed)('%s: gaps stay at 1.5 m, and the spawn and arrivals stand clear', (_, room, stateId) => {
		const state = room.states[stateId]!;
		for (const b of state.blocks.filter((x) => x.kind === 'gap' || x.kind === 'plank')) expect(Math.min(b.w, b.d), b.id).toBeLessThanOrEqual(1.5);
		const g = grid(room, stateId);
		expect(g.isOpen(room.spawn.x, room.spawn.z), 'spawn').toBe(true);
		for (const door of room.doors) {
			const at = arrival(room, door.id);
			expect(g.isOpen(at.x, at.z), `${door.id} arrival`).toBe(true);
		}
	});

	it.each(changed)('%s: every chest, prize and pot is reachable from every door (#215)', (_, room, stateId) => {
		const state = room.states[stateId]!;
		for (const door of room.doors.filter((d) => !(state.blockedDoors ?? []).includes(d.id))) {
			for (const p of state.props.filter((q) => LOOT_KINDS.has(q.kind) && (q.loot ?? 0) > 0)) {
				expect(dashesFrom(room, stateId, door.id, p, { breaking: true }, CHEST_REACH), `${door.id} -> ${p.id}`).toBeLessThan(Infinity);
			}
		}
	});

	it.each(changed)('%s: keeps the base chests and the shrine, so item finds still land', (_, room, stateId) => {
		const ids = new Set(room.states[stateId]!.props.map((p) => p.id));
		for (const p of room.states.base.props.filter((q) => CHESTS.has(q.kind) || q.kind === 'shrine')) expect(ids.has(p.id), p.id).toBe(true);
	});

	it.each(changed)('%s: has a prize of its own, in view from the way in, and pays more than base (QA H2)', (_, room, stateId) => {
		const state = room.states[stateId]!;
		const base = room.states.base;
		const before = (state.from ?? ['base']).map((f) => room.states[f]!);
		const prizes = state.props.filter((p) => p.prize);
		expect(prizes).toHaveLength(1);
		const p = prizes[0]!;
		expect(p.kind).toBe('chest');
		expect(p.id.startsWith('prize-'), p.id).toBe(true);
		expect(p.loot ?? 0).toBeGreaterThanOrEqual(10);
		for (const s of [base, ...before]) expect(s.props.map((q) => q.id)).not.toContain(p.id);
		expect(perRun(state)).toBeGreaterThanOrEqual(perRun(base));
		expect(once(state)).toBeGreaterThan(once(base));
		// On open floor, clear of other props.
		expect(Math.abs(p.x)).toBeLessThan(room.size.width / 2 - 1);
		expect(Math.abs(p.z)).toBeLessThan(room.size.depth / 2 - 1);
		for (const b of state.blocks) expect(inside(p, b, 0.8), `on ${b.id ?? b.kind}`).toBe(false);
		for (const q of state.props.filter((q) => q !== p)) expect(Math.hypot(q.x - p.x, q.z - p.z), `next to ${q.id}`).toBeGreaterThan(1.2);
		// Within the follow camera's first view from the door nearest home, with nothing tall in the way.
		const door = [...room.doors].sort((a, b) => (steps[a.to] ?? 99) - (steps[b.to] ?? 99))[0]!;
		const at = arrival(room, door.id);
		expect(Math.abs(p.x - at.x)).toBeLessThanOrEqual(9);
		expect(Math.abs(p.z - at.z)).toBeLessThanOrEqual(7);
		expect(hiddenBy(at, p, state.blocks)?.id).toBeUndefined();
	});

	it.each(changed)('%s: a river-turn state floods or silts, and changes the dash routes, not just the look', (_, room, stateId) => {
		const state = room.states[stateId]!;
		if (!state.deeds?.includes('flood')) return;
		expect(state.deeds, 'the river turn alone').toEqual(['flood']);
		expect(['flooded', 'silted']).toContain(state.tell!.kind);
		// Silt is what a flood leaves: it follows a flooded state, never base.
		if (state.tell!.kind === 'silted') for (const f of state.from ?? ['base']) expect(room.states[f]!.tell?.kind, `from ${f}`).toBe('flooded');
		const after = routes(room, stateId);
		for (const f of state.from ?? ['base']) {
			const changedRoutes = routes(room, f).some((n, i) => n !== after[i]);
			const changedGround = grid(room, f, { breaking: true }).regions() !== grid(room, stateId, { breaking: true }).regions();
			expect(changedRoutes || changedGround, `routes from ${f}`).toBe(true);
		}
	});
});
