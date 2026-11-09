import { describe, expect, it } from 'vitest';
import type { BlockDef, PropKind, RoomDef } from '../types';
import { doorBlocked, MAX_DASH_GAP, ROOMS } from '..';
import { RIVER_SETS } from './index';
import { BRIDGE_DECK } from './ruined-bridge';

/**
 * River set C (#269): bridge-foot, ruined-bridge, old-ford and river-seal. A coarse grid
 * stands in for the heir, as in the forest set tests: a cell is open if a 0.4 m circle
 * there touches no solid block or prop.
 */

const HEIR = 0.4;
const CELL = 0.1;
const SOLID = new Set<BlockDef['kind']>(['wall', 'pillar', 'platform', 'rubble', 'tree']);
const BREAKABLE = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'rotten-log', 'cracked-wall']);
const LOOT_KINDS = new Set<PropKind>(['pot', 'crate', 'barrel', 'bramble', 'chest', 'hidden-chest']);
const PROP_HALF: Partial<Record<PropKind, number>> = { pot: 0.3, crate: 0.43, barrel: 0.36, chest: 0.5, 'seal-stone': 0.6, 'toll-post': 0.3 };
/** Close enough to open a chest (interact radius 1.4 m), measured from the chest's edge. */
const CHEST_REACH = 1.2;

interface Walk {
	breaking?: boolean;
	dashing?: boolean;
	/** Plank ids the troll has broken: gaps now. */
	broken?: string[];
}

function arrival(room: RoomDef, doorId: string): { x: number; z: number } {
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

/** Cells reachable from door `from`, and whether any is within `reach` of a point. */
function walker(room: RoomDef, from: string, opts: Walk = {}) {
	const state = room.states.base;
	const { width, depth } = room.size;
	const nx = Math.round(width / CELL);
	const nz = Math.round(depth / CELL);
	const toX = (i: number) => -width / 2 + (i + 0.5) * CELL;
	const toZ = (j: number) => -depth / 2 + (j + 0.5) * CELL;
	const rects: { x: number; z: number; hw: number; hd: number; pad: number }[] = [];
	for (const b of state.blocks) {
		const gap = b.kind === 'gap' || (b.kind === 'plank' && opts.broken?.includes(b.id!));
		if (SOLID.has(b.kind)) rects.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, pad: HEIR });
		// The heir falls once their centre is 0.3 m into a gap.
		else if (gap && !opts.dashing) rects.push({ x: b.x, z: b.z, hw: b.w / 2, hd: b.d / 2, pad: -0.3 });
	}
	for (const p of state.props) {
		const half = PROP_HALF[p.kind];
		if (half === undefined || (opts.breaking && BREAKABLE.has(p.kind))) continue;
		rects.push({ x: p.x, z: p.z, hw: half, hd: half, pad: HEIR });
	}
	const edge = 0.25 + HEIR;
	const open = (x: number, z: number) =>
		Math.abs(x) < width / 2 - edge && Math.abs(z) < depth / 2 - edge && !rects.some((r) => Math.abs(x - r.x) < r.hw + r.pad && Math.abs(z - r.z) < r.hd + r.pad);
	const index = (x: number, z: number) => Math.floor((z + depth / 2) / CELL) * nx + Math.floor((x + width / 2) / CELL);
	const seen = new Uint8Array(nx * nz);
	const at = arrival(room, from);
	const start = index(at.x, at.z);
	expect(open(at.x, at.z), `${room.id} ${from} arrival is open`).toBe(true);
	const queue = [start];
	seen[start] = 1;
	while (queue.length) {
		const c = queue.pop()!;
		const i = c % nx;
		const j = (c - i) / nx;
		for (const [ni, nj] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) {
			const n = nj * nx + ni;
			if (ni < 0 || nj < 0 || ni >= nx || nj >= nz || seen[n] || !open(toX(ni), toZ(nj))) continue;
			seen[n] = 1;
			queue.push(n);
		}
	}
	const near = (p: { x: number; z: number }, r = 0.3) => {
		for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (seen[j * nx + i] && Math.hypot(toX(i) - p.x, toZ(j) - p.z) <= r) return true;
		return false;
	};
	const any = (test: (x: number, z: number) => boolean) => {
		for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (seen[j * nx + i] && test(toX(i), toZ(j))) return true;
		return false;
	};
	return { near, any };
}

const reaches = (room: RoomDef, from: string, to: { x: number; z: number }, opts: Walk = {}, reach = 0.3) => walker(room, from, opts).near(to, reach);

describe('river set C', () => {
	const rooms = RIVER_SETS.c.map((id) => ROOMS[id]!);

	it.each(rooms.map((r) => [r.id, r] as const))('%s: every door reaches every other, and all its loot', (_, room) => {
		for (const a of room.doors) {
			for (const b of room.doors) expect(reaches(room, a.id, arrival(room, b.id), { breaking: true, dashing: true }), `${a.id} -> ${b.id}`).toBe(true);
			for (const p of room.states.base.props.filter((q) => LOOT_KINDS.has(q.kind))) {
				expect(reaches(room, a.id, p, { breaking: true, dashing: true }, p.kind === 'chest' ? CHEST_REACH : 0.9), `${a.id} -> ${p.id}`).toBe(true);
			}
		}
	});

	it('bridge-foot: the calm before, with a chest open to walk up to', () => {
		const room = ROOMS['bridge-foot']!;
		expect(room.states.base.spawns).toEqual([]);
		const chest = room.states.base.props.find((p) => p.kind === 'chest')!;
		for (const door of room.doors) expect(reaches(room, door.id, chest, {}, CHEST_REACH), door.id).toBe(true);
	});

	describe('ruined-bridge', () => {
		const room = ROOMS['ruined-bridge']!;
		const base = room.states.base;
		const troll = base.spawns.find((s) => s.id === 'troll')!;
		const planks = base.blocks.filter((b) => b.kind === 'plank');

		it("the troll's arena is the deck, and both banks are off it", () => {
			expect(troll.kind).toBe('guardian');
			expect(troll.arena).toEqual(BRIDGE_DECK);
			const inDeck = (p: { x: number; z: number }) => Math.abs(p.x - BRIDGE_DECK.x) <= BRIDGE_DECK.w / 2 && Math.abs(p.z - BRIDGE_DECK.z) <= BRIDGE_DECK.d / 2;
			expect(inDeck(troll)).toBe(true);
			expect(troll.z, 'south half of the deck').toBeGreaterThan(0);
			for (const door of room.doors) expect(inDeck(arrival(room, door.id)), door.id).toBe(false);
			// The toll post is paid from the south bank, reached from the door without setting foot on the deck.
			const post = base.props.find((p) => p.kind === 'toll-post')!;
			expect(post.id).toBe('toll-post');
			expect(inDeck(post)).toBe(false);
			expect(post.z).toBeGreaterThan(BRIDGE_DECK.d / 2);
			// Reached on the bank alone: with the deck's south end walled off, the post is still in reach.
			const bankOnly: RoomDef = { ...room, states: { base: { ...base, blocks: [...base.blocks, { kind: 'wall', x: 0, z: BRIDGE_DECK.d / 2 - 0.15, w: BRIDGE_DECK.w, d: 0.3 }] } } };
			expect(walker(bankOnly, 'south').near(post, 1)).toBe(true);
		});

		it('rails keep the heir on the deck: the river either side is out of reach', () => {
			const w = walker(room, 'south', { dashing: true });
			const offDeck = (x: number, z: number) => Math.abs(z) < BRIDGE_DECK.d / 2 - 0.5 && Math.abs(x) > BRIDGE_DECK.w / 2 + 0.1;
			expect(w.any(offDeck)).toBe(false);
		});

		it('has weak planks with ids, on the deck and dashable once broken', () => {
			expect(planks.length).toBeGreaterThanOrEqual(2);
			for (const p of planks) {
				expect(p.id).toBeTruthy();
				expect(Math.min(p.w, p.d)).toBeLessThanOrEqual(MAX_DASH_GAP);
				expect(Math.abs(p.x) + p.w / 2).toBeLessThanOrEqual(BRIDGE_DECK.w / 2);
			}
			// Planks are their own floor: none overlaps a gap.
			for (const p of planks) {
				for (const g of base.blocks.filter((b) => b.kind === 'gap')) {
					expect(Math.abs(p.x - g.x) < (p.w + g.w) / 2 && Math.abs(p.z - g.z) < (p.d + g.d) / 2, `${p.id} over ${g.id}`).toBe(false);
				}
			}
		});

		it('walks bank to bank whole; once the wide plank breaks, the way north is a dash', () => {
			expect(reaches(room, 'south', arrival(room, 'north'))).toBe(true);
			const wide = planks.find((p) => p.w >= BRIDGE_DECK.w)!;
			expect(reaches(room, 'south', arrival(room, 'north'), { broken: [wide.id!] })).toBe(false);
			expect(reaches(room, 'south', arrival(room, 'north'), { broken: planks.map((p) => p.id!), dashing: true })).toBe(true);
		});
	});

	describe('old-ford', () => {
		const room = ROOMS['old-ford']!;
		const base = room.states.base;

		it('is shut from the toll house until the bridge falls', () => {
			const broken = { sealBroken: () => true };
			expect(doorBlocked(ROOMS, 'old-ford', 'base', 'south', 'base', broken)).toBe(true);
			expect(doorBlocked(ROOMS, 'old-ford', 'base', 'south', 'base', { ...broken, stateOf: (id) => (id === 'ruined-bridge' ? 'fallen' : 'base') })).toBe(false);
			expect(ROOMS['toll-house']!.doors.find((d) => d.id === 'ford')!.openedBy).toEqual({ roomId: 'ruined-bridge', states: ['fallen'] });
		});

		it('takes dashing to cross, either way', () => {
			expect(reaches(room, 'south', arrival(room, 'north'))).toBe(false);
			expect(reaches(room, 'south', arrival(room, 'north'), { dashing: true })).toBe(true);
			expect(reaches(room, 'north', arrival(room, 'south'), { dashing: true })).toBe(true);
		});

		it('has a perched crossfire pair at right angles over the crossing', () => {
			const casters = base.spawns.filter((s) => s.kind === 'caster');
			expect(casters).toHaveLength(2);
			for (const c of casters) expect(c.perch, c.id).toBe(true);
			// From the middle of the crossing lane on the sandbar, their lines of fire meet at about 90 degrees.
			const at = { x: -5, z: 0.5 };
			const [a, b] = casters.map((c) => ({ x: c.x - at.x, z: c.z - at.z }));
			const cos = (a!.x * b!.x + a!.z * b!.z) / (Math.hypot(a!.x, a!.z) * Math.hypot(b!.x, b!.z));
			expect(Math.abs(cos)).toBeLessThan(0.1);
		});
	});

	describe('river-seal', () => {
		const room = ROOMS['river-seal']!;
		const base = room.states.base;

		it('holds the river seal, open to walk up to from both doors', () => {
			const seal = base.props.find((p) => p.kind === 'seal-stone')!;
			expect(seal.id).toBe('river-seal');
			for (const door of room.doors) expect(reaches(room, door.id, seal, {}, 1.2), door.id).toBe(true);
			expect(base.spawns).toEqual([]);
		});

		it('shows the castle portcullis on the north wall, and it is not a door', () => {
			const gate = base.blocks.find((b) => b.id === 'portcullis')!;
			expect(gate.z - gate.d / 2).toBeLessThanOrEqual(-room.size.depth / 2 + 0.5);
			expect(room.doors.some((d) => d.side === 'north')).toBe(false);
		});
	});
});
