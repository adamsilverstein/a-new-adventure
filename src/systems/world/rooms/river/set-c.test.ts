import { describe, expect, it } from 'vitest';
import type { BlockDef, PropKind, RoomDef } from '../types';
import { doorBlocked, MAX_DASH_GAP, ROOMS } from '..';
import { RIVER_SETS } from './index';
import { BRIDGE_DECK } from './ruined-bridge';

/**
 * River set C (#269, states #277): bridge-foot, ruined-bridge, old-ford and river-seal. A coarse grid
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
	/** Room state to walk. Default base. */
	state?: string;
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
	const state = room.states[opts.state ?? 'base']!;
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

	const roomStates = rooms.flatMap((r) => Object.keys(r.states).map((s) => [`${r.id}/${s}`, r, s] as const));

	it('has base and two changed states per room, twelve in all', () => {
		for (const room of rooms) expect(Object.keys(room.states), room.id).toHaveLength(3);
		expect(roomStates).toHaveLength(12);
	});

	it.each(roomStates)('%s: every open door reaches every other, and all its loot', (_, room, state) => {
		// A door another room's state can open counts as open: the old ford's south door, once the bridge falls.
		const open = room.doors.filter((d) => !room.states[state]!.blockedDoors?.includes(d.id) || d.openedBy || ROOMS[d.to]!.doors.find((b) => b.id === d.toDoor)?.openedBy);
		for (const a of open) {
			for (const b of open) expect(reaches(room, a.id, arrival(room, b.id), { state, breaking: true, dashing: true }), `${a.id} -> ${b.id}`).toBe(true);
			for (const p of room.states[state]!.props.filter((q) => LOOT_KINDS.has(q.kind))) {
				expect(reaches(room, a.id, p, { state, breaking: true, dashing: true }, p.kind === 'chest' ? CHEST_REACH : 0.9), `${a.id} -> ${p.id}`).toBe(true);
			}
		}
	});

	it.each(roomStates.filter(([, , s]) => s !== 'base'))('%s: has a tell and a prize chest of its own, open to walk up to', (_, room, state) => {
		const def = room.states[state]!;
		expect(def.tell).toBeTruthy();
		const prizes = def.props.filter((p) => p.prize);
		expect(prizes).toHaveLength(1);
		const prize = prizes[0]!;
		expect(prize.kind).toBe('chest');
		for (const other of Object.keys(room.states).filter((s) => s !== state)) expect(room.states[other]!.props.map((p) => p.id)).not.toContain(prize.id);
		// From the way in, without breaking anything (dashing where the state asks for it).
		const door = room.doors.find((d) => !def.blockedDoors?.includes(d.id))!;
		expect(reaches(room, door.id, prize, { state, dashing: true }, CHEST_REACH), `${door.id} -> ${prize.id}`).toBe(true);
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

		it('has one perched caster in sight of the crossing lane, and a tank on the far bank, in every state', () => {
			/** How far a caster sees (enemies/ `TUNING.caster.aggro`; tests/tank.test.ts checks it with the real number). */
			const SIGHT = 12;
			for (const [id, state] of Object.entries(room.states)) {
				expect(state.spawns.map((s) => s.kind).sort(), id).toEqual(['caster', 'tank']);
				const caster = state.spawns.find((s) => s.kind === 'caster')!;
				expect(caster.perch, id).toBe(true);
				expect(Math.hypot(caster.x + 5, caster.z - 0.5), id).toBeLessThan(SIGHT);
				const tank = state.spawns.find((s) => s.kind === 'tank')!;
				expect(tank.z, id).toBeLessThan(-4);
				// Off the lane, x -6.6 to -3.4, so the heir doesn't land on it.
				expect(tank.x, id).toBeGreaterThan(-2);
			}
		});
	});

	describe('the bridge chain (#277)', () => {
		const bridge = ROOMS['ruined-bridge']!;
		const foot = ROOMS['bridge-foot']!;
		const broken = { sealBroken: () => true };
		const bridgeIn = (state: string) => ({ ...broken, stateOf: (id: string) => (id === 'ruined-bridge' ? state : 'base') });

		it("answers the troll through generation/'s guardian deeds, and nothing else", () => {
			const chain = (room: RoomDef) => Object.fromEntries(Object.entries(room.states).filter(([id]) => id !== 'base').map(([id, s]) => [id, { deeds: s.deeds, from: s.from ?? ['base'], tell: s.tell!.kind }]));
			expect(chain(bridge)).toEqual({
				mended: { deeds: ['spared', 'paid'], from: ['base'], tell: 'mended' },
				fallen: { deeds: ['slain'], from: ['base', 'mended'], tell: 'collapsed-floor' },
			});
			expect(chain(foot)).toEqual({
				garden: { deeds: ['spared', 'paid'], from: ['base'], tell: 'mended' },
				cairn: { deeds: ['slain'], from: ['base', 'garden'], tell: 'collapsed-floor' },
			});
		});

		it('mended: the deck is whole bank to bank, and the troll and its post stay', () => {
			const mended = bridge.states.mended!;
			expect(mended.blocks.some((b) => b.kind === 'gap' || b.kind === 'plank')).toBe(false);
			expect(reaches(bridge, 'south', arrival(bridge, 'north'), { state: 'mended' })).toBe(true);
			expect(mended.spawns).toEqual(bridge.states.base.spawns);
			expect(mended.props.find((p) => p.id === 'toll-post')).toEqual(bridge.states.base.props.find((p) => p.id === 'toll-post'));
			expect(doorBlocked(ROOMS, 'ruined-bridge', 'mended', 'north', 'base', broken)).toBe(false);
		});

		it('fallen: no troll, no post, the north door barred from both sides, and the old ford open', () => {
			const fallen = bridge.states.fallen!;
			expect(fallen.spawns).toEqual([]);
			expect(fallen.props.some((p) => p.kind === 'toll-post')).toBe(false);
			expect(fallen.blockedDoors).toEqual(['north']);
			expect(doorBlocked(ROOMS, 'ruined-bridge', 'fallen', 'north', 'base', broken)).toBe(true);
			expect(doorBlocked(ROOMS, 'river-seal', 'base', 'south', 'fallen', bridgeIn('fallen'))).toBe(true);
			expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'base', bridgeIn('fallen'))).toBe(false);
			// The span is gone: even dashing, the stub never reaches the north bank.
			const w = walker(bridge, 'south', { state: 'fallen', dashing: true });
			expect(w.any((_, z) => z < 2)).toBe(false);
			expect(w.near(fallen.props.find((p) => p.prize)!, CHEST_REACH)).toBe(true);
		});

		it('bridge-foot: the garden and the cairn leave the way between the doors open, with no fight', () => {
			for (const state of ['garden', 'cairn']) {
				expect(foot.states[state]!.spawns, state).toEqual([]);
				for (const a of foot.doors) for (const b of foot.doors) expect(reaches(foot, a.id, arrival(foot, b.id), { state }), `${state} ${a.id} -> ${b.id}`).toBe(true);
			}
		});
	});

	describe('old-ford states (#277)', () => {
		const room = ROOMS['old-ford']!;
		const broken = { sealBroken: () => true };

		it('flooded: wider channels, still a dash each, and still shut until the bridge falls', () => {
			const flooded = room.states.flooded!;
			for (const id of ['channel-s', 'channel-n']) {
				const now = flooded.blocks.find((b) => b.id === id)!;
				const before = room.states.base.blocks.find((b) => b.id === id)!;
				expect(now.d, id).toBeGreaterThan(before.d);
				expect(now.d, id).toBeLessThanOrEqual(MAX_DASH_GAP);
			}
			expect(reaches(room, 'south', arrival(room, 'north'), { state: 'flooded' })).toBe(false);
			expect(reaches(room, 'south', arrival(room, 'north'), { state: 'flooded', dashing: true })).toBe(true);
			expect(reaches(room, 'north', arrival(room, 'south'), { state: 'flooded', dashing: true })).toBe(true);
			expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'flooded', broken)).toBe(true);
			expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'flooded', { ...broken, stateOf: (id) => (id === 'ruined-bridge' ? 'fallen' : 'base') })).toBe(false);
		});

		it('silted: low water follows the flood, opens the south door whatever the bridge, and is one dash', () => {
			expect(room.states.silted!.from).toEqual(['flooded']);
			expect(room.states.silted!.deeds).toEqual(['flood']);
			expect(room.states.flooded!.deeds).toEqual(['flood']);
			expect(doorBlocked(ROOMS, 'toll-house', 'base', 'ford', 'silted', broken)).toBe(false);
			expect(doorBlocked(ROOMS, 'old-ford', 'silted', 'south', 'base', broken)).toBe(false);
			expect(room.states.silted!.blocks.filter((b) => b.kind === 'gap')).toHaveLength(1);
			expect(reaches(room, 'south', arrival(room, 'north'), { state: 'silted' })).toBe(false);
			expect(reaches(room, 'south', arrival(room, 'north'), { state: 'silted', dashing: true })).toBe(true);
		});
	});

	describe('river-seal states (#277)', () => {
		const room = ROOMS['river-seal']!;

		it('the seal stays in reach from both doors in every state; the flood makes the bridge side a dash', () => {
			for (const state of Object.keys(room.states)) {
				const seal = room.states[state]!.props.find((p) => p.id === 'river-seal')!;
				for (const door of room.doors) expect(reaches(room, door.id, seal, { state, dashing: true }, 1.2), `${state} ${door.id}`).toBe(true);
			}
			const seal = room.states.flooded!.props.find((p) => p.id === 'river-seal')!;
			expect(reaches(room, 'south', seal, { state: 'flooded' }, 1.2)).toBe(false);
			expect(reaches(room, 'west', seal, { state: 'flooded' }, 1.2)).toBe(true);
			expect(reaches(room, 'west', seal, { state: 'overgrown' }, 1.2)).toBe(true);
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
