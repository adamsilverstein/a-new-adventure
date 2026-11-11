import { describe, expect, it } from 'vitest';
import { PRIZES, ROOMS } from '.';
import type { BlockDef, DoorDef, PropDef, RoomDef, RoomStateDef } from './types';

const BREAKABLE = new Set(['pot', 'crate', 'barrel', 'bramble', 'rotten-log', 'cracked-wall']);
const CHESTS = new Set(['chest', 'hidden-chest']);
const coins = (props: PropDef[], kinds: Set<string>) => props.filter((p) => kinds.has(p.kind)).reduce((n, p) => n + (p.loot ?? 0), 0);
/** Paid every run: breakables come back, chests don't. */
const perRun = (s: RoomStateDef) => coins(s.props, BREAKABLE);
const once = (s: RoomStateDef) => perRun(s) + coins(s.props, CHESTS);

/** Rooms by door steps from the village, so a room's way in is its door nearest home. */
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

function arrival(room: RoomDef, door: DoorDef): { x: number; z: number } {
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

const inside = (p: { x: number; z: number }, b: BlockDef, margin: number) => Math.abs(p.x - b.x) < b.w / 2 + margin && Math.abs(p.z - b.z) < b.d / 2 + margin;

/** Does the straight line from `a` to `b` pass through a block that hides what's behind it? */
function blocked(a: { x: number; z: number }, b: { x: number; z: number }, blocks: BlockDef[]): BlockDef | undefined {
	const tall = blocks.filter((k) => (k.kind === 'wall' || k.kind === 'pillar' || k.kind === 'tree') && (k.h ?? 3) > 1.2);
	for (let t = 0; t <= 1; t += 0.02) {
		const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
		const hit = tall.find((k) => inside(p, k, 0));
		if (hit) return hit;
	}
	return undefined;
}

const steps = stepsFromVillage();
// River states carry their prizes in their own room files (M3a), so the table below is forest only.
const changed = Object.values(ROOMS)
	.filter((r) => r.area === 'forest' || r.area === 'river')
	.flatMap((room) => Object.keys(room.states).filter((s) => s !== 'base').map((stateId) => ({ room, stateId, state: room.states[stateId]! })));

describe('detour prizes (QA H2)', () => {
	it('covers every changed forest and river state', () => {
		expect(changed.filter((c) => c.room.area === 'forest').length).toBeGreaterThanOrEqual(30);
		expect(changed.filter((c) => c.room.area === 'river').length).toBeGreaterThanOrEqual(8);
	});

	for (const { room, stateId, state } of changed) {
		describe(`${room.id}/${stateId}`, () => {
			const base = room.states.base;
			const before = (state.from ?? ['base']).map((f) => room.states[f]!);
			const prizes = state.props.filter((p) => p.prize);

			it('pays at least base, every run and in all', () => {
				expect(perRun(state)).toBeGreaterThanOrEqual(perRun(base));
				expect(once(state)).toBeGreaterThan(once(base));
			});

			it('has a prize of its own: a chest that is new in this state', () => {
				expect(prizes).toHaveLength(1);
				const [p] = prizes;
				expect(p!.kind).toBe('chest');
				expect(p!.loot ?? 0).toBeGreaterThanOrEqual(10);
				for (const s of [base, ...before]) expect(s.props.map((q) => q.id)).not.toContain(p!.id);
			});

			it('adds nothing on a block or on top of another prop', () => {
				for (const p of PRIZES[room.id]?.[stateId] ?? []) {
					for (const b of state.blocks) expect(inside(p, b, 0.6), `${p.id} on ${b.id ?? b.kind}`).toBe(false);
					for (const q of state.props.filter((q) => q !== p)) expect(Math.hypot(q.x - p.x, q.z - p.z), `${p.id} next to ${q.id}`).toBeGreaterThan(0.9);
				}
			});

			it('sits on open floor, in view from the door the heir comes in by', () => {
				const p = prizes[0]!;
				expect(Math.abs(p.x)).toBeLessThan(room.size.width / 2 - 1);
				expect(Math.abs(p.z)).toBeLessThan(room.size.depth / 2 - 1);
				for (const b of state.blocks) expect(inside(p, b, 0.8), `on ${b.id ?? b.kind}`).toBe(false);
				const own = new Set([p.id, ...(PRIZES[room.id]?.[stateId] ?? []).map((q) => q.id)]);
				for (const q of state.props.filter((q) => !own.has(q.id))) expect(Math.hypot(q.x - p.x, q.z - p.z), `next to ${q.id}`).toBeGreaterThan(1.2);

				const open = room.doors.filter((d) => !(base.blockedDoors ?? []).includes(d.id));
				const door = open.sort((a, b) => (steps[a.to] ?? 99) - (steps[b.to] ?? 99))[0]!;
				const at = arrival(room, door);
				// Within the follow camera's first view from the doorway (about 21 x 15 m of ground), not at its edge.
				expect(Math.abs(p.x - at.x)).toBeLessThanOrEqual(9);
				expect(Math.abs(p.z - at.z)).toBeLessThanOrEqual(7);
				expect(blocked(at, p, state.blocks)?.id).toBeUndefined();
			});
		});
	}
});
