import { describe, expect, it } from 'vitest';
import type { NpcDef, PropDef, PropKind, RoomDef } from '../types';
import { doorBlocked, ROOMS, RIVER_SETS, validateRooms } from '..';
import { FERRY_LANDING_WITNESSES } from './ferry-landing';
import { MILL_RACE_WITNESSES } from './mill-race';

/**
 * Walkability checks for river set A (#267), on the forest set A grid (#53): a cell is open if a
 * 0.4 m circle there touches no wall, solid block or prop. Water and planks are floor; gaps take a dash.
 */

const HEIR = 0.4;
const CELL = 0.1;
const SOLID = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);
/** Blocks that stop a bolt (enemies/obstacles). */
const SHOT = new Set(['wall', 'pillar', 'tree']);
const LOOT_KINDS = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'chest', 'hidden-chest']);
const PROP_HALF: Partial<Record<PropKind, [number, number]>> = {
	pot: [0.3, 0.3],
	crate: [0.43, 0.43],
	barrel: [0.36, 0.36],
	chest: [0.5, 0.35],
	'hidden-chest': [0.5, 0.35],
};
/** Close enough to open a chest (interact radius 1.4 m), measured from the chest's edge. */
const CHEST_REACH = 1.2;

function grid(room: RoomDef, dashing: boolean) {
	const state = room.states.base;
	const { width, depth } = room.size;
	const nx = Math.round(width / CELL);
	const nz = Math.round(depth / CELL);
	const toX = (i: number) => -width / 2 + (i + 0.5) * CELL;
	const toZ = (j: number) => -depth / 2 + (j + 0.5) * CELL;
	const rects: { x: number; z: number; hw: number; hd: number; pad: number }[] = [];
	for (const b of state.blocks) {
		if (SOLID.has(b.kind)) rects.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, pad: HEIR });
	}
	// The heir falls once their centre is 0.3 m into the hole, taking touching gaps as one hole as world/build does.
	const gaps = dashing ? [] : state.blocks.filter((b) => b.kind === 'gap');
	const inGap = (x: number, z: number) => gaps.some((b) => Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);
	const fallen = (x: number, z: number) => [-0.3, 0, 0.3].every((dx) => [-0.3, 0, 0.3].every((dz) => inGap(x + dx, z + dz)));
	for (const p of state.props) {
		const half = PROP_HALF[p.kind];
		if (!half) continue;
		const turned = Math.abs(Math.sin(p.rotation ?? 0)) > 0.5;
		const [hw, hd] = turned ? [half[1], half[0]] : half;
		rects.push({ x: p.x, z: p.z, hw, hd, pad: HEIR });
	}
	const edge = 0.25 + HEIR;
	const open = (x: number, z: number) =>
		Math.abs(x) < width / 2 - edge && Math.abs(z) < depth / 2 - edge && !fallen(x, z) && !rects.some((r) => Math.abs(x - r.x) < r.hw + r.pad && Math.abs(z - r.z) < r.hd + r.pad);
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
	/** Reached cells within `r` of (x, z). */
	const near = (seen: Uint8Array, x: number, z: number, r: number) => {
		const out: { x: number; z: number }[] = [];
		for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (seen[j * nx + i] && Math.hypot(toX(i) - x, toZ(j) - z) <= r) out.push({ x: toX(i), z: toZ(j) });
		return out;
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

function reaches(room: RoomDef, from: string, to: { x: number; z: number }, dashing = false, reach = 0.3): boolean {
	const g = grid(room, dashing);
	const at = arrival(room, from);
	return g.near(g.flood(at.x, at.z), to.x, to.z, reach).length > 0;
}

const prop = (room: RoomDef, id: string): PropDef => {
	const p = room.states.base.props.find((q) => q.id === id);
	if (!p) throw new Error(`${room.id} has no prop ${id}`);
	return p;
};

/** Whether a straight shot from a to b clears every bolt-stopping block. */
function clearShot(room: RoomDef, a: { x: number; z: number }, b: { x: number; z: number }): boolean {
	const blocks = room.states.base.blocks.filter((k) => SHOT.has(k.kind));
	for (let t = 0; t <= 1; t += 0.02) {
		const x = a.x + (b.x - a.x) * t;
		const z = a.z + (b.z - a.z) * t;
		if (blocks.some((k) => Math.abs(x - k.x) < k.w / 2 && Math.abs(z - k.z) < k.d / 2)) return false;
	}
	return true;
}

const rooms = RIVER_SETS.a.map((id) => ROOMS[id]!);
const each = rooms.map((r) => [r.id, r] as const);

describe('river set A base layouts (#267)', () => {
	it('keeps the room data valid', () => {
		const ids = new Set<string>(RIVER_SETS.a);
		expect(validateRooms().filter((p) => ids.has(p.split(/[/.:]/)[0]!))).toEqual([]);
	});

	it.each(each)('%s: every door walks to every other without a dash, so chasers follow too (#139)', (_, room) => {
		for (const a of room.doors) {
			for (const b of room.doors) expect(reaches(room, a.id, arrival(room, b.id)), `${a.id} -> ${b.id}`).toBe(true);
		}
	});

	it.each(each)('%s: spawn and arrivals stand clear, and every chest opens from every door (#215)', (_, room) => {
		const g = grid(room, false);
		expect(g.isOpen(room.spawn.x, room.spawn.z), 'spawn').toBe(true);
		for (const door of room.doors) expect(g.isOpen(arrival(room, door.id).x, arrival(room, door.id).z), `${door.id} arrival`).toBe(true);
		const props = room.states.base.props;
		const loot = props.filter((p) => LOOT_KINDS.has(p.kind) && (p.loot ?? 0) > 0);
		expect(loot.reduce((sum, p) => sum + (p.loot ?? 0), 0)).toBeGreaterThanOrEqual(20);
		const chests = props.filter((p) => p.kind === 'chest' || p.kind === 'hidden-chest');
		expect(chests.length).toBeGreaterThanOrEqual(1);
		for (const door of room.doors) {
			for (const p of loot) expect(reaches(room, door.id, p, true, p.kind === 'chest' ? CHEST_REACH : 1), `${door.id} -> ${p.id}`).toBe(true);
		}
	});

	it.each(each)('%s: has a fight, with nothing spawning in a doorway', (_, room) => {
		const spawns = room.states.base.spawns;
		expect(spawns.length).toBeGreaterThan(0);
		// validateRooms holds the 6 m and 9 m door clearances; a swarm's idle cloud wants about 8 m.
		for (const s of spawns.filter((x) => x.kind === 'swarm')) {
			for (const door of room.doors) {
				const at = arrival(room, door.id);
				expect(Math.hypot(at.x - s.x, at.z - s.z), `${s.id} from ${door.id}`).toBeGreaterThanOrEqual(8);
			}
		}
	});

	it('willow-gate: the ferry jetty is the way to the ferry door, barred in base', () => {
		const room = ROOMS['willow-gate']!;
		expect(doorBlocked(ROOMS, 'willow-gate', 'base', 'ferry', 'base', { sealBroken: () => true })).toBe(true);
		const withoutJetty: RoomDef = {
			...room,
			states: { base: { ...room.states.base, blocks: [...room.states.base.blocks.filter((b) => b.id !== 'jetty'), { id: 'jetty-gap', kind: 'gap', x: -5, z: -5.25, w: 1.6, d: 1.5 }] } },
		};
		expect(reaches(withoutJetty, 'south', arrival(room, 'ferry'))).toBe(false);
		expect(reaches(room, 'south', arrival(room, 'ferry'))).toBe(true);
	});

	it('reed-shallows: a crossfire pair of perched casters at right angles, each a dash from the lanes', () => {
		const room = ROOMS['reed-shallows']!;
		const casters = room.states.base.spawns.filter((s) => s.kind === 'caster');
		expect(casters).toHaveLength(2);
		for (const c of casters) {
			expect(c.perch, c.id).toBe(true);
			expect(reaches(room, 'east', c, false, 1.5), `${c.id} walked to`).toBe(false);
			expect(reaches(room, 'east', c, true, 0.5), `${c.id} dashed to`).toBe(true);
		}
		// Somewhere on the walked lanes the two bolts come in at 90 degrees, give or take 15, with clear shots.
		const g = grid(room, false);
		const at = arrival(room, 'east');
		const lanes = g.near(g.flood(at.x, at.z), 0, 0, 30);
		const a = casters[0]!;
		const b = casters[1]!;
		const crossed = lanes.filter((p) => {
			const ax = a.x - p.x;
			const az = a.z - p.z;
			const bx = b.x - p.x;
			const bz = b.z - p.z;
			const cos = (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz));
			return Math.abs(cos) < Math.sin((15 * Math.PI) / 180) && clearShot(room, a, p) && clearShot(room, b, p);
		});
		expect(crossed.length).toBeGreaterThan(50);
	});

	it('mill-race: the miller\'s yard is over the footbridge, and the way through stays on the east bank', () => {
		const room = ROOMS['mill-race']!;
		const chest = prop(room, 'mill-chest');
		expect(reaches(room, 'east', chest, false, CHEST_REACH)).toBe(true);
		const noBridge: RoomDef = {
			...room,
			states: { base: { ...room.states.base, blocks: [...room.states.base.blocks.filter((b) => b.id !== 'race-bridge'), { id: 'race-mid', kind: 'gap', x: -3.25, z: 3.5, w: 1.5, d: 1.5 }] } },
		};
		expect(reaches(noBridge, 'east', chest, false, CHEST_REACH)).toBe(false);
		expect(reaches(noBridge, 'east', arrival(room, 'north'))).toBe(true);
	});

	it('ferry-landing: the ferry door is barred in base, across the jetty', () => {
		expect(doorBlocked(ROOMS, 'ferry-landing', 'base', 'ferry', 'base')).toBe(true);
		const room = ROOMS['ferry-landing']!;
		expect(room.states.base.blocks.find((b) => b.id === 'jetty')!.kind).toBe('plank');
	});

	it('drowned-orchard: one midge swarm, left at the river\'s seven', () => {
		const swarms = ROOMS['drowned-orchard']!.states.base.spawns.filter((s) => s.kind === 'swarm');
		expect(swarms).toHaveLength(1);
		expect(swarms[0]!.count).toBeUndefined();
	});

	it('toll-house: a sign by the east door warns of the toll ahead, and the ford is shut until the bridge falls', () => {
		const room = ROOMS['toll-house']!;
		// The toll post stands by the troll on ruined-bridge, not here.
		expect(room.states.base.props.some((p) => p.kind === 'toll-post')).toBe(false);
		const sign = room.tellBoard!;
		expect(Math.hypot(sign.x - arrival(room, 'east').x, sign.z - arrival(room, 'east').z)).toBeLessThan(4);
		expect(grid(room, false).isOpen(sign.x, sign.z)).toBe(true);
		expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'base')).toBe(true);
	});

	it('stands the witnesses clear of doors, props and blocks, ready for W2-07', () => {
		const withNpcs = (id: string, npcs: NpcDef[]): RoomDef => {
			const room = ROOMS[id]!;
			return { ...room, states: { base: { ...room.states.base, npcs } } };
		};
		const rooms = { ...ROOMS, 'mill-race': withNpcs('mill-race', MILL_RACE_WITNESSES), 'ferry-landing': withNpcs('ferry-landing', FERRY_LANDING_WITNESSES) };
		expect(validateRooms(rooms).filter((p) => p.includes('npc'))).toEqual([]);
		expect(MILL_RACE_WITNESSES.map((n) => n.role)).toContain('miller');
		expect(FERRY_LANDING_WITNESSES.map((n) => n.role)).toEqual(['ferryman']);
	});
});
