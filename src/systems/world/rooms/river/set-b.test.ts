import { describe, expect, it } from 'vitest';
import type { PropDef, PropKind, RoomDef } from '../types';
import { RIVER_SETS } from './index';
import { ROOMS, validateRooms } from '../index';

/**
 * Walkability checks for river set B, the islands (#268). A coarse grid stands in for the heir,
 * as in the forest set tests: a cell is open if a 0.4 m circle there touches no wall, block or
 * unbroken prop. Each room's intent (what must be dashed, what must be broken) sits on top.
 */

const HEIR = 0.4;
const CELL = 0.1;
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
const BREAKABLE = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'rotten-log', 'cracked-wall']);
const CHESTS = new Set<PropKind>(['chest', 'hidden-chest']);
const LOOT_KINDS = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'chest', 'hidden-chest']);
/** Footprint half-sizes, unrotated (x, z). */
const PROP_HALF: Partial<Record<PropKind, [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	chest: [0.5, 0.35],
	'hidden-chest': [0.5, 0.35],
	shrine: [0.6, 0.6],
	'cracked-wall': [1.5, 0.3],
};
/** Close enough to open a chest (interact radius 1.4 m), measured from the chest's centre. */
const CHEST_REACH = 1.2;

interface Walk {
	breaking?: boolean;
	/** Treat gaps as crossable (a dash; widths are capped by validateRooms). */
	dashing?: boolean;
}

function grid(room: RoomDef, opts: Walk) {
	const state = room.states.base;
	const { width, depth } = room.size;
	const nx = Math.round(width / CELL);
	const nz = Math.round(depth / CELL);
	const toX = (i: number) => -width / 2 + (i + 0.5) * CELL;
	const toZ = (j: number) => -depth / 2 + (j + 0.5) * CELL;
	const rects: { x: number; z: number; hw: number; hd: number; pad: number }[] = [];
	for (const b of state.blocks) {
		if (SOLID.has(b.kind)) rects.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, pad: HEIR });
		// The heir falls once their centre is 0.3 m into a gap.
		else if (b.kind === 'gap' && !opts.dashing) rects.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, pad: -0.3 });
	}
	for (const p of state.props) {
		if (opts.breaking && BREAKABLE.has(p.kind)) continue;
		const half = PROP_HALF[p.kind];
		if (half) rects.push({ x: p.x, z: p.z, hw: half[0], hd: half[1], pad: HEIR });
	}
	const edge = 0.25 + HEIR;
	const open = (x: number, z: number) =>
		Math.abs(x) < width / 2 - edge && Math.abs(z) < depth / 2 - edge && !rects.some((r) => Math.abs(x - r.x) < r.hw + r.pad && Math.abs(z - r.z) < r.hd + r.pad);
	const cells = new Uint8Array(nx * nz);
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells[j * nx + i] = open(toX(i), toZ(j)) ? 1 : 0;
	const index = (x: number, z: number) => {
		const i = Math.floor((x + width / 2) / CELL);
		const j = Math.floor((z + depth / 2) / CELL);
		return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1;
	};
	const flood = (x: number, z: number): Uint8Array => {
		const seen = new Uint8Array(nx * nz);
		const start = index(x, z);
		if (start < 0 || !cells[start]) return seen;
		const queue = [start];
		seen[start] = 1;
		while (queue.length) {
			const c = queue.pop()!;
			const i = c % nx;
			for (const n of [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, c - nx, c + nx]) {
				if (n >= 0 && n < cells.length && cells[n] && !seen[n]) {
					seen[n] = 1;
					queue.push(n);
				}
			}
		}
		return seen;
	};
	const near = (seen: Uint8Array, x: number, z: number, r: number) => {
		for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (seen[j * nx + i] && Math.hypot(toX(i) - x, toZ(j) - z) <= r) return true;
		return false;
	};
	return { flood, near, isOpen: (x: number, z: number) => cells[index(x, z)] === 1 };
}

/** Where the heir arrives through a door: 1.5 m inside it (world/geometry's arrivalPoint). */
function arrival(room: RoomDef, doorId: string): { x: number; z: number } {
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

function reaches(room: RoomDef, from: string, to: { x: number; z: number }, opts: Walk = {}, reach = 0.3): boolean {
	const g = grid(room, opts);
	const at = arrival(room, from);
	return g.near(g.flood(at.x, at.z), to.x, to.z, reach);
}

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
		const g = grid(room, {});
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
		// From the stone south of the chest's cross channel, the chest is out of reach on foot.
		const chest = prop(room, 'stone-chest');
		const g = grid(room, {});
		expect(g.near(g.flood(2.25, 0), chest.x, chest.z, CHEST_REACH)).toBe(false);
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
