import { describe, expect, it } from 'vitest';
import type { PropDef, PropKind, RoomDef } from '../types';
import { FOREST_SETS } from './index';
import { ROOMS } from '../index';

/**
 * Walkability checks for forest set A (#53). A coarse grid stands in for the heir: a cell is
 * open if a 0.4 m circle there touches no wall, block or unbroken prop. Each room's design
 * intent (what must be dashed, what must be broken) is asserted on top.
 */

const HEIR = 0.4;
const CELL = 0.1;
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
const BREAKABLE = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'rotten-log', 'cracked-wall']);
const LOOT_KINDS = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'chest', 'hidden-chest']);
/** Footprint half-sizes, unrotated (x, z). */
const PROP_HALF: Partial<Record<PropKind, [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	bramble: [0.45, 0.45],
	chest: [0.5, 0.35],
	'hidden-chest': [0.5, 0.35],
	shrine: [0.6, 0.6],
	'rotten-log': [1.5, 0.35],
	'cracked-wall': [1.5, 0.3],
};

interface Walk {
	/** Break every breakable prop first. */
	breaking?: boolean;
	/** Treat gaps as crossable (a dash; widths are capped by validateRooms). */
	dashing?: boolean;
}

function grid(room: RoomDef, opts: Walk, stateId = 'base') {
	const state = room.states[stateId]!;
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
		if (!half) continue;
		const turned = Math.abs(Math.sin(p.rotation ?? 0)) > 0.5;
		const [hw, hd] = turned ? [half[1], half[0]] : half;
		rects.push({ x: p.x, z: p.z, hw, hd, pad: HEIR });
	}
	// Inner face of the boundary wall is 0.25 m in.
	const edge = 0.25 + HEIR;
	const open = (x: number, z: number) =>
		Math.abs(x) < width / 2 - edge &&
		Math.abs(z) < depth / 2 - edge &&
		!rects.some((r) => Math.abs(x - r.x) < r.hw + r.pad && Math.abs(z - r.z) < r.hd + r.pad);
	const cells = new Uint8Array(nx * nz);
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cells[j * nx + i] = open(toX(i), toZ(j)) ? 1 : 0;
	const index = (x: number, z: number) => {
		const i = Math.floor((x + width / 2) / CELL);
		const j = Math.floor((z + depth / 2) / CELL);
		return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1;
	};
	/** Cells reachable from (x, z). */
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
	/** Whether any reached cell is within `r` of (x, z). */
	const near = (seen: Uint8Array, x: number, z: number, r: number) => {
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) if (seen[j * nx + i] && Math.hypot(toX(i) - x, toZ(j) - z) <= r) return true;
		}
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

/** Can the heir walk from door `from` to within reach of a point (a door's arrival or a prop)? */
function reaches(room: RoomDef, from: string, to: { x: number; z: number }, opts: Walk = {}, reach = 0.3, stateId = 'base'): boolean {
	const g = grid(room, opts, stateId);
	const at = arrival(room, from);
	return g.near(g.flood(at.x, at.z), to.x, to.z, reach);
}

const prop = (room: RoomDef, id: string, stateId = 'base'): PropDef => {
	const p = room.states[stateId]!.props.find((q) => q.id === id);
	if (!p) throw new Error(`${room.id} has no prop ${id}`);
	return p;
};
/** Close enough to open a chest (interact radius 1.4 m), measured from the chest's edge. */
const CHEST_REACH = 1.2;

describe('forest set A', () => {
	const rooms = FOREST_SETS.a.map((id) => ROOMS[id]!);

	const states = rooms.flatMap((r) => Object.keys(r.states).map((s) => [`${r.id}/${s}`, r, s] as const));

	it.each(states)('%s: every door reaches every other, breaking and dashing as needed', (_, room, stateId) => {
		for (const a of room.doors) {
			for (const b of room.doors) {
				expect(reaches(room, a.id, arrival(room, b.id), { breaking: true, dashing: true }, 0.3, stateId), `${a.id} -> ${b.id}`).toBe(true);
			}
		}
	});

	it.each(states)('%s: spawn and arrivals stand clear, and the loot is all reachable', (_, room, stateId) => {
		const g = grid(room, {}, stateId);
		expect(g.isOpen(room.spawn.x, room.spawn.z), 'spawn').toBe(true);
		for (const door of room.doors) {
			const at = arrival(room, door.id);
			expect(g.isOpen(at.x, at.z), `${door.id} arrival`).toBe(true);
		}
		const loot = room.states[stateId]!.props.filter((p) => LOOT_KINDS.has(p.kind) && (p.loot ?? 0) > 0);
		expect(loot.reduce((sum, p) => sum + (p.loot ?? 0), 0)).toBeGreaterThanOrEqual(10);
		const from = room.doors[0]!.id;
		for (const p of loot) expect(reaches(room, from, p, { breaking: true, dashing: true }, 1.2, stateId), p.id).toBe(true);
	});

	it.each(rooms.map((r) => [r.id, r] as const))('%s: two changed states, each with a tell, deeds and a chain back to base', (_, room) => {
		const changed = Object.entries(room.states).filter(([id]) => id !== 'base');
		expect(changed).toHaveLength(2);
		for (const [id, state] of changed) {
			expect(state.tell, id).toBeDefined();
			expect(state.label.length, id).toBeGreaterThan(0);
			expect(state.deeds?.length, id).toBeGreaterThan(0);
			// Walk the chain back: it must reach base without a loop.
			const seen = new Set<string>();
			let at: string[] = [id];
			while (!at.includes('base')) {
				expect(at.some((s) => seen.has(s)), `${id} loops`).toBe(false);
				for (const s of at) seen.add(s);
				at = at.flatMap((s) => room.states[s]!.from ?? ['base']);
			}
		}
	});

	it('chains at least half the rooms, so the forest keeps changing past a second visit', () => {
		const chained = rooms.filter((r) => Object.values(r.states).some((s) => s.from?.some((f) => f !== 'base')));
		expect(chained.length).toBeGreaterThanOrEqual(4);
	});

	it.each(rooms.map((r) => [r.id, r] as const))('%s: has a fight or something to find', (_, room) => {
		const s = room.states.base;
		const fights = s.spawns.length > 0;
		const secrets = s.props.some((p) => ['bramble', 'rotten-log', 'hidden-chest', 'chest', 'shrine'].includes(p.kind));
		expect(fights || secrets).toBe(true);
	});

	it('forest-edge: the grove cache is behind the hedge, the way east is open', () => {
		const room = ROOMS['forest-edge']!;
		expect(reaches(room, 'south', arrival(room, 'east'))).toBe(true);
		expect(reaches(room, 'south', prop(room, 'grove-barrel'), {}, 0.9)).toBe(false);
		expect(reaches(room, 'south', prop(room, 'grove-barrel'), { breaking: true }, 0.9)).toBe(true);
	});

	it('bramble-path: the north lane walks through, the south lane chest is behind brambles', () => {
		const room = ROOMS['bramble-path']!;
		expect(reaches(room, 'west', arrival(room, 'east'))).toBe(true);
		expect(reaches(room, 'west', prop(room, 'thicket-chest'), {}, CHEST_REACH)).toBe(false);
		expect(reaches(room, 'west', prop(room, 'thicket-chest'), { breaking: true }, CHEST_REACH)).toBe(true);
	});

	it('ember-hollow: the Ember chest is open to walk up to, the north exit is behind brambles', () => {
		const room = ROOMS['ember-hollow']!;
		expect(prop(room, 'ember-chest').kind).toBe('chest');
		// It glints, and the hollow's sides stay low, so the open mouth reads from the camera (#215).
		expect(prop(room, 'ember-chest').glint).toBe(true);
		for (const id of ['hollow-w', 'hollow-e']) expect(room.states.base!.blocks.find((b) => b.id === id)!.h).toBeLessThanOrEqual(1.2);
		expect(reaches(room, 'west', prop(room, 'ember-chest'), {}, CHEST_REACH)).toBe(true);
		expect(reaches(room, 'west', arrival(room, 'north'))).toBe(false);
		expect(reaches(room, 'west', arrival(room, 'north'), { breaking: true })).toBe(true);
	});

	it('mossy-bridge: the west door and the island each take a dash', () => {
		const room = ROOMS['mossy-bridge']!;
		expect(reaches(room, 'south', arrival(room, 'west'))).toBe(false);
		expect(reaches(room, 'south', arrival(room, 'west'), { dashing: true })).toBe(true);
		expect(reaches(room, 'south', prop(room, 'island-chest'), {}, CHEST_REACH)).toBe(false);
		expect(reaches(room, 'south', prop(room, 'island-chest'), { dashing: true }, CHEST_REACH)).toBe(true);
		// The gaps stay narrower than the M1 dash gap the QA pass found too tight (H3).
		for (const b of room.states.base.blocks.filter((x) => x.kind === 'gap')) expect(Math.min(b.w, b.d)).toBeLessThanOrEqual(1.5);
	});

	it('woodcutter-camp: both branches open from the east door', () => {
		const room = ROOMS['woodcutter-camp']!;
		expect(room.states.base.blockedDoors).toContain('shortcut');
		expect(reaches(room, 'east', arrival(room, 'north-east'))).toBe(true);
		expect(reaches(room, 'east', arrival(room, 'north-west'))).toBe(true);
	});

	it('fallen-oak: the chest is only reachable through the rotten log', () => {
		const room = ROOMS['fallen-oak']!;
		expect(reaches(room, 'south', arrival(room, 'north'))).toBe(true);
		const chest = prop(room, 'oak-chest');
		expect(reaches(room, 'south', chest, {}, CHEST_REACH)).toBe(false);
		expect(reaches(room, 'north', chest, {}, CHEST_REACH)).toBe(false);
		expect(reaches(room, 'south', chest, { breaking: true }, CHEST_REACH)).toBe(true);
	});

	it('swarm-hive: one swarm by the hive, and the nook is behind brambles', () => {
		const room = ROOMS['swarm-hive']!;
		expect(room.states.base.spawns.filter((s) => s.kind === 'swarm')).toHaveLength(1);
		expect(reaches(room, 'south', prop(room, 'nook-barrel'), {}, 0.9)).toBe(false);
		expect(reaches(room, 'south', prop(room, 'nook-barrel'), { breaking: true }, 0.9)).toBe(true);
	});

	it('mushroom-ring: the shrine is open to walk up to, the nook chest is behind a bramble', () => {
		const room = ROOMS['mushroom-ring']!;
		expect(reaches(room, 'south', prop(room, 'shrine'), {}, 1.3)).toBe(true);
		expect(reaches(room, 'south', prop(room, 'nook-chest'), {}, CHEST_REACH)).toBe(false);
		expect(reaches(room, 'south', prop(room, 'nook-chest'), { breaking: true }, CHEST_REACH)).toBe(true);
	});
});

describe('forest set A states', () => {
	it('woodcutter-camp: every changed state opens the shortcut home', () => {
		const room = ROOMS['woodcutter-camp']!;
		for (const id of ['cleared', 'scorched']) {
			expect(room.states[id]!.blockedDoors ?? []).not.toContain('shortcut');
			expect(reaches(room, 'east', arrival(room, 'shortcut'), {}, 0.3, id)).toBe(true);
		}
	});

	it('fallen-oak: the sawn cut walks straight through, until brambles fill it', () => {
		const room = ROOMS['fallen-oak']!;
		const direct = (stateId: string) => {
			const g = grid(room, {}, stateId);
			return [-2.5, -1.5, -0.5].some((x) => g.isOpen(x, 0));
		};
		expect(direct('base')).toBe(false);
		expect(direct('cleared')).toBe(true);
		expect(direct('overgrown')).toBe(false);
		expect(reaches(room, 'south', arrival(room, 'north'), {}, 0.3, 'overgrown')).toBe(false);
	});

	it('mossy-bridge: flooded fords the island on foot; collapsed adds a second channel with a ford round it', () => {
		const room = ROOMS['mossy-bridge']!;
		expect(reaches(room, 'south', prop(room, 'island-chest', 'flooded'), {}, 1.2, 'flooded')).toBe(true);
		expect(reaches(room, 'south', arrival(room, 'west'), {}, 0.3, 'collapsed')).toBe(false);
		// From the west door to the main channel's bank on foot, round the second channel by its ford.
		expect(reaches(room, 'west', { x: -6.5, z: -3 }, {}, 0.3, 'collapsed')).toBe(true);
		for (const b of room.states.collapsed!.blocks.filter((x) => x.kind === 'gap')) expect(Math.min(b.w, b.d)).toBeLessThanOrEqual(1.5);
	});

	it('mushroom-ring: no cap stands on the path through the ring, but for the giant one that closes it (#801)', () => {
		const room = ROOMS['mushroom-ring']!;
		for (const [stateId, state] of Object.entries(room.states)) {
			const onPath = state.blocks.filter((b) => /cap-/.test(b.id ?? '') && Math.abs(b.x) - b.w / 2 < HEIR).map((b) => b.id);
			expect(onPath, stateId).toEqual(stateId === 'overgrown' ? ['giant-cap-270'] : []);
		}
	});

	it('mushroom-ring: the giant ring only opens to the south', () => {
		const room = ROOMS['mushroom-ring']!;
		const caps = room.states.overgrown!.blocks.filter((b) => b.id?.startsWith('giant-cap-'));
		expect(caps).toHaveLength(11);
		// Caps 30 degrees apart, edge to edge closer than the heir is wide; the one missing cap is the south way in.
		for (let i = 0; i < caps.length - 1; i++) {
			const [a, b] = [caps[i]!, caps[i + 1]!];
			if (Number(b.id!.split('-')[2]) - Number(a.id!.split('-')[2]) !== 30) continue;
			expect(Math.hypot(a.x - b.x, a.z - b.z) - a.w, `${a.id} to ${b.id}`).toBeLessThan(2 * HEIR);
		}
		expect(reaches(room, 'south', prop(room, 'shrine', 'overgrown'), {}, 1.3, 'overgrown')).toBe(true);
	});
});
