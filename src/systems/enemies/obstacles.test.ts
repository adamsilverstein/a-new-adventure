import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { createBrain, stepBrain } from './ai';
import { BRAMBLE_RADIUS, blocksShot, buildObstacles, clearBramble, inBramble, resolveCircle, stepAround, type Detour, type Obstacles } from './obstacles';

const room = { size: { width: 10, depth: 8 } };
const state = {
	blocks: [
		{ kind: 'wall' as const, x: 0, z: 0, w: 2, d: 2 },
		{ kind: 'gap' as const, x: 3, z: 0, w: 1, d: 8 },
		{ kind: 'water' as const, x: -3, z: 0, w: 2, d: 2 },
		{ kind: 'tree' as const, x: 0, z: 3, w: 1, d: 1 },
	],
};

describe('enemy obstacles', () => {
	const o = buildObstacles(room, state);

	it('keeps circles inside the room', () => {
		expect(resolveCircle(o, 20, -20, 0.5)).toEqual({ x: 4.5, z: -3.5 });
	});

	it('pushes circles out of walls and gaps but not water', () => {
		const out = resolveCircle(o, 1.2, 0, 0.5);
		expect(out.x).toBeCloseTo(1.5);
		const inside = resolveCircle(o, 0.9, 0.1, 0.5);
		expect(inside.x).toBeCloseTo(1.5);
		expect(resolveCircle(o, 2.8, 2, 0.5).x).toBeCloseTo(2);
		expect(resolveCircle(o, -3, 0, 0.5)).toEqual({ x: -3, z: 0 });
	});

	it('forest trees block walking and shots like pillars', () => {
		expect(resolveCircle(o, 0.2, 3, 0.3).x).toBeCloseTo(0.8);
		expect(blocksShot(o, 0, 3)).toBe(true);
	});

	it('walls and room edges stop shots, gaps do not', () => {
		expect(blocksShot(o, 0, 0)).toBe(true);
		expect(blocksShot(o, 3, 0)).toBe(false);
		expect(blocksShot(o, 5.1, 0)).toBe(true);
		expect(blocksShot(o, -4, 3)).toBe(false);
	});

	it('treats trees like pillars: walked round and solid to shots', () => {
		const forest = buildObstacles(room, { blocks: [{ kind: 'tree' as const, x: 0, z: 0, w: 1, d: 1 }] });
		expect(resolveCircle(forest, 0.6, 0, 0.5).x).toBeCloseTo(1);
		expect(blocksShot(forest, 0, 0)).toBe(true);
	});
});

describe('enemies walk round long blocks (#139)', () => {
	/** Chase the heir from `start` through room data, as enemies/ does; true once it winds up a lunge. */
	function reaches(roomId: 'fallen-oak' | 'woodcutter-camp', start: { x: number; z: number }, heir: { x: number; z: number }, step = stepAround): boolean {
		const room = ROOMS[roomId]!;
		const o = buildObstacles(room, room.states.base!);
		const b = createBrain('rusher', start.x, start.z);
		let detour: Detour | null = null;
		for (let t = 0; t < 8; t += 1 / 60) {
			const from = { x: b.x, z: b.z };
			const actions = stepBrain(b, 1 / 60, heir);
			if (actions.some((a) => a.type === 'telegraph')) return true;
			const p: { x: number; z: number; detour: Detour | null } = b.state === 'chase' ? step(o, from, b, heir, b.tuning.radius, detour) : { ...resolveCircle(o, b.x, b.z, b.tuning.radius), detour: null };
			detour = p.detour;
			b.x = p.x;
			b.z = p.z;
		}
		return false;
	}
	const straight = (o: Obstacles, _from: { x: number; z: number }, to: { x: number; z: number }, _goal: unknown, r: number) => ({ ...resolveCircle(o, to.x, to.z, r), detour: null });

	it("gets round fallen-oak's trunk to a heir standing right behind it", () => {
		const start = { x: -1.5, z: 3 };
		const heir = { x: -1.5, z: -3 };
		expect(reaches('fallen-oak', start, heir, straight)).toBe(false);
		expect(reaches('fallen-oak', start, heir)).toBe(true);
	});

	it("gets round the woodcutter camp's fork, away from the end against the wall", () => {
		const start = { x: 2.2, z: -8.5 };
		const heir = { x: -2.2, z: -8.5 };
		expect(reaches('woodcutter-camp', start, heir, straight)).toBe(false);
		expect(reaches('woodcutter-camp', start, heir)).toBe(true);
	});

	it('leaves an open step alone', () => {
		const o = buildObstacles(room, state);
		expect(stepAround(o, { x: -4, z: 3 }, { x: -3.9, z: 3 }, { x: 0, z: 3 }, 0.5, null)).toEqual({ x: -3.9, z: 3, detour: null });
	});
});

describe('brambles slow enemies (#147)', () => {
	const props = [
		{ id: 'b1', kind: 'bramble' as const, x: 2, z: 2 },
		{ id: 'b2', kind: 'bramble' as const, x: -2, z: 2 },
		{ id: 'pot', kind: 'pot' as const, x: 0, z: -2 },
	];

	it('takes brambles from the props, skipping ones already broken, and nothing else', () => {
		const o = buildObstacles(room, { blocks: [], props }, ['b2']);
		expect(o.brambles.map((b) => b.id)).toEqual(['b1']);
		expect(inBramble(o, 2, 2 + BRAMBLE_RADIUS, 0.5)).toBe(true);
		expect(inBramble(o, -2, 2, 0.5)).toBe(false);
		expect(inBramble(o, 0, -2, 0.5)).toBe(false);
	});

	it('a bramble broken in play stops slowing, by prop id or combat id', () => {
		const o = buildObstacles(room, { blocks: [], props });
		clearBramble(o, 'room:b1');
		clearBramble(o, 'b2');
		expect(o.brambles).toEqual([]);
	});

	it('rooms without props have no brambles', () => {
		expect(buildObstacles(room, state).brambles).toEqual([]);
	});
});
