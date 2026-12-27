import { describe, expect, it } from 'vitest';
import type { BlockDef, PropDef, RoomDef, RoomStateDef } from '../types';
import { FOREST_SETS, ROOMS } from '..';

const CELL = 0.25;
const HEIR_RADIUS = 0.4;
/** Shorter than the heir's 3.4 m dash, so a route that passes here has slack. */
const SAFE_DASH = 3;

type Point = { x: number; z: number };

const solid = (b: BlockDef) => b.kind !== 'gap' && b.kind !== 'water';

/** Distance from a point to a block's rectangle (0 inside). */
function rectDistance(b: { x: number; z: number; w: number; d: number }, p: Point): number {
	const dx = Math.max(Math.abs(p.x - b.x) - b.w / 2, 0);
	const dz = Math.max(Math.abs(p.z - b.z) - b.d / 2, 0);
	return Math.hypot(dx, dz);
}

function arrival(room: RoomDef, doorId: string): Point {
	const door = room.doors.find((d) => d.id === doorId)!;
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

const BREAKABLE: ReadonlySet<PropDef['kind']> = new Set(['pot', 'crate', 'barrel', 'bramble', 'rotten-log']);

/**
 * Shortest route in grid steps between two points of a room state (base by default),
 * for a heir that walks round every block and prop and, with `dash`, may also dash
 * straight over a gap. With `smash`, breakables are no obstacle. Null when there is no route.
 */
function route(room: RoomDef, from: Point, to: Point, dash: boolean, state: RoomStateDef = room.states.base, smash = false): number | null {
	const { blocks } = state;
	const props = smash ? state.props.filter((p) => !BREAKABLE.has(p.kind)) : state.props;
	const nx = Math.floor(room.size.width / CELL);
	const nz = Math.floor(room.size.depth / CELL);
	const centre = (i: number, j: number): Point => ({ x: -room.size.width / 2 + (i + 0.5) * CELL, z: -room.size.depth / 2 + (j + 0.5) * CELL });
	const inGap = (p: Point) => blocks.some((b) => b.kind === 'gap' && rectDistance(b, p) === 0);
	const free = (p: Point) =>
		Math.abs(p.x) < room.size.width / 2 - HEIR_RADIUS &&
		Math.abs(p.z) < room.size.depth / 2 - HEIR_RADIUS &&
		!blocks.some((b) => solid(b) && rectDistance(b, p) < HEIR_RADIUS) &&
		!props.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < HEIR_RADIUS + 0.45);
	// Each cell is asked about many times over (every dash looks along a row of them), so its answer is kept.
	// 0: not asked yet, 1: floor, 2: blocked, 3: gap.
	const kinds = new Uint8Array(nx * nz);
	const kind = (i: number, j: number): number => {
		if (i < 0 || j < 0 || i >= nx || j >= nz) return free(centre(i, j)) ? (inGap(centre(i, j)) ? 3 : 1) : 2;
		return (kinds[i * nz + j] ||= free(centre(i, j)) ? (inGap(centre(i, j)) ? 3 : 1) : 2);
	};
	const cell = (p: Point) => [Math.floor((p.x + room.size.width / 2) / CELL), Math.floor((p.z + room.size.depth / 2) / CELL)] as const;
	const [si, sj] = cell(from);
	const [ti, tj] = cell(to);
	const dist = new Map<number, number>([[si * nz + sj, 0]]);
	const queue: [number, number][] = [[si, sj]];
	for (let head = 0; head < queue.length; head++) {
		const [i, j] = queue[head]!;
		const here = dist.get(i * nz + j)!;
		if (i === ti && j === tj) return here;
		for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
			const next: [number, number][] = [[i + di, j + dj]];
			if (dash) {
				// Over a gap in one straight line, landing on floor within a safe dash.
				let overGap = false;
				for (let k = 2; k * CELL <= SAFE_DASH; k++) {
					const mid = kind(i + di * (k - 1), j + dj * (k - 1));
					if (mid === 2) break;
					overGap ||= mid === 3;
					if (overGap) next.push([i + di * k, j + dj * k]);
				}
			}
			for (const [a, b] of next) {
				if (a < 0 || b < 0 || a >= nx || b >= nz || dist.has(a * nz + b)) continue;
				if (kind(a, b) !== 1) continue;
				dist.set(a * nz + b, here + 1);
				queue.push([a, b]);
			}
		}
	}
	return null;
}

const room = (id: string) => ROOMS[id]!;

describe('forest set B base layouts', () => {
	it('fills every set B room', () => {
		for (const id of FOREST_SETS.b) {
			const base = room(id).states.base;
			expect(base.blocks.length + base.props.length, id).toBeGreaterThan(0);
		}
	});

	it('links every door of every set B room on foot, without dashing or breaking anything', () => {
		for (const id of FOREST_SETS.b) {
			const r = room(id);
			const [first, ...rest] = r.doors;
			for (const door of rest) {
				expect(route(r, arrival(r, first!.id), arrival(r, door.id), false), `${id}: ${first!.id} to ${door.id}`).not.toBeNull();
			}
		}
	});

	it('makes the dash line through sunken-path much shorter than the walk round', () => {
		const r = room('sunken-path');
		const walk = route(r, arrival(r, 'south'), arrival(r, 'north'), false)!;
		const dash = route(r, arrival(r, 'south'), arrival(r, 'north'), true)!;
		expect(dash * 2.5).toBeLessThan(walk);
	});

	it('puts the hide and island chests behind a dash', () => {
		for (const [id, chest] of [
			['hunter-blind', 'hide-chest'],
			['sunken-path', 'island-chest'],
		] as const) {
			const r = room(id);
			const prop = r.states.base.props.find((p) => p.id === chest)!;
			// Stand just east of the chest (both face east).
			const at = { x: prop.x + 1, z: prop.z };
			expect(route(r, r.spawn, at, false), `${id} on foot`).toBeNull();
			expect(route(r, r.spawn, at, true), `${id} with a dash`).not.toBeNull();
		}
	});

	it('keeps old-shrine calm, with the stash chest on the path and clear in front', () => {
		const r = room('old-shrine');
		const { props, blocks, spawns } = r.states.base;
		expect(spawns).toEqual([]);
		const chest = props.find((p) => p.kind === 'stash-chest')!;
		expect(chest.id).toBe('stash-chest');
		// The kneel spot and the camera side (south) are open.
		for (const p of [{ x: chest.x, z: chest.z + 1.2 }, { x: chest.x - 1, z: chest.z + 1.2 }, { x: chest.x + 1, z: chest.z + 1.2 }]) {
			expect(blocks.filter(solid).every((b) => rectDistance(b, p) > 0.6)).toBe(true);
		}
		// Nothing tall between the chest and the camera.
		expect(blocks.filter((b) => solid(b) && Math.abs(b.x - chest.x) < 4 && b.z > chest.z && b.z < chest.z + 8 && (b.h ?? 3) > 1)).toEqual([]);
	});

	it('gives the guardian 6 m of open floor and a walk-away lane to the south door', () => {
		const r = room('guardian-glade');
		const { blocks, props, spawns } = r.states.base;
		expect(spawns.map((s) => s.kind)).toEqual(['guardian']);
		const g = spawns[0]!;
		for (const b of blocks) expect(rectDistance(b, g), b.id).toBeGreaterThanOrEqual(6);
		for (const p of props) expect(Math.hypot(p.x - g.x, p.z - g.z), p.id).toBeGreaterThanOrEqual(6);
		expect(route(r, { x: g.x, z: g.z + 1.5 }, arrival(r, 'south'), false)).not.toBeNull();
		expect(route(r, { x: g.x, z: g.z - 1.5 }, arrival(r, 'north'), false)).not.toBeNull();
	});

	it('has no enemies in the calm rooms', () => {
		for (const id of ['sunken-path', 'old-shrine', 'stag-approach', 'seal-stone']) expect(room(id).states.base.spawns, id).toEqual([]);
	});

	it('an heir who walks straight up the stag approach passes the end of the log', () => {
		const log = room('stag-approach').states.base.blocks.find((b) => b.id === 'fallen-log')!;
		expect(rectDistance(log, { x: 0, z: log.z })).toBeGreaterThan(HEIR_RADIUS + 0.1);
	});

	it('puts casters in hunter-blind out of reach of anything but a dash or a spell', () => {
		const r = room('hunter-blind');
		for (const s of r.states.base.spawns.filter((x) => x.kind === 'caster')) {
			expect(route(r, r.spawn, s, false), s.id).toBeNull();
			expect(route(r, r.spawn, s, true), s.id).not.toBeNull();
		}
	});

	it('puts the seal stone at the end of the aisle, with the river door sealed off to the side', () => {
		const r = room('seal-stone');
		expect(r.doors.map((d) => d.id)).toEqual(['south', 'river']);
		const river = r.doors.find((d) => d.id === 'river')!;
		expect(river.sealedBy).toBe('seal-stone');
		// Not in the north wall, which the seal-break shot looks straight at.
		expect(river.side).not.toBe('north');
		const seal = r.states.base.props.find((p) => p.kind === 'seal-stone')!;
		expect(route(r, r.spawn, { x: seal.x, z: seal.z + 1.2 }, false)).not.toBeNull();
	});

	const changed = FOREST_SETS.b.flatMap((id) => Object.entries(room(id).states).filter(([sid]) => sid !== 'base').map(([sid, st]) => [id, sid, st] as const));

	it('gives every set B room two changed states, each with a tell, a label and deeds', () => {
		for (const id of FOREST_SETS.b) expect(Object.keys(room(id).states).sort(), id).toHaveLength(3);
		for (const [id, sid, st] of changed) {
			expect(st.tell, `${id}/${sid}`).toBeDefined();
			expect(st.label.length, `${id}/${sid}`).toBeGreaterThan(0);
			expect(st.deeds?.length, `${id}/${sid}`).toBeGreaterThan(0);
		}
	});

	it('chains at least some second states from the first, so rooms can change twice', () => {
		const chained = changed.filter(([, , st]) => (st.from ?? ['base']).some((f) => f !== 'base'));
		expect(chained.length).toBeGreaterThanOrEqual(4);
	});

	it('links every door in every state, dashing and breaking what breaks', () => {
		for (const [id, sid, st] of changed) {
			const r = room(id);
			const [first, ...rest] = r.doors;
			for (const door of rest) {
				expect(route(r, arrival(r, first!.id), arrival(r, door.id), true, st, true), `${id}/${sid}: ${first!.id} to ${door.id}`).not.toBeNull();
			}
		}
	});

	it('keeps the set pieces in every state: stash chest, guardian spawn and its clear floor, seal stone', () => {
		const chest = room('old-shrine').states.base.props.find((p) => p.id === 'stash-chest');
		for (const st of Object.values(room('old-shrine').states)) expect(st.props.find((p) => p.id === 'stash-chest')).toEqual(chest);
		for (const st of Object.values(room('guardian-glade').states)) {
			expect(st.spawns).toEqual([{ id: 'old-stag', kind: 'guardian', x: 0, z: 0 }]);
			for (const b of st.blocks) expect(rectDistance(b, { x: 0, z: 0 }), b.id).toBeGreaterThanOrEqual(6);
			for (const p of st.props) expect(Math.hypot(p.x, p.z), p.id).toBeGreaterThanOrEqual(6);
		}
		for (const st of Object.values(room('seal-stone').states)) expect(st.props.find((p) => p.id === 'seal-stone')?.kind).toBe('seal-stone');
	});

	it('keeps the calm rooms calm in every state', () => {
		for (const id of ['sunken-path', 'old-shrine', 'stag-approach', 'seal-stone']) {
			for (const [sid, st] of Object.entries(room(id).states)) expect(st.spawns, `${id}/${sid}`).toEqual([]);
		}
	});
});
