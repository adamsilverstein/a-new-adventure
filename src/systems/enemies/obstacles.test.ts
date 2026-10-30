import { describe, expect, it } from 'vitest';
import { blocksShot, buildObstacles, resolveCircle } from './obstacles';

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
