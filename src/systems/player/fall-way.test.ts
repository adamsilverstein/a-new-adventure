import { describe, expect, it } from 'vitest';
import { fallWay, FALLEN_LENGTH } from './fall-way';

const north = { x: 0, z: -1 };
const clear = () => FALLEN_LENGTH;

describe('the way a dying heir drops (#637)', () => {
	it('is the way they face, with nothing there', () => {
		expect(fallWay(north, clear, [])).toEqual({ way: north, thrown: { x: 0, z: 0 } });
	});

	it('turns along a wall instead of into it', () => {
		const { way } = fallWay(north, (w) => (w.z < -0.1 ? 0.5 / -w.z : FALLEN_LENGTH), []);
		expect(way.z).toBeGreaterThan(-0.1);
		expect(Math.abs(way.x)).toBeCloseTo(1);
	});

	it('turns away from whoever stands in front', () => {
		const foe = { x: 0, z: -1.2, radius: 0.9 };
		const { way } = fallWay(north, clear, [foe]);
		expect(way.z).toBeGreaterThan(-0.1);
	});

	it('would sooner lie by a foe than in a wall', () => {
		const ring = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: Math.sin((i * Math.PI) / 4) * 1.4, z: Math.cos((i * Math.PI) / 4) * 1.4, radius: 0.6 }));
		expect(fallWay(north, (w) => (w.z < 0 ? 0.4 : FALLEN_LENGTH), ring).way.z).toBeGreaterThanOrEqual(-1e-9);
	});

	/** A river from `from` to `to` metres north of the heir, running east and west. */
	const river = (from: number, to: number) => (_x: number, z: number) => -z <= from || -z >= to;
	const open = () => Infinity;
	const far = () => Infinity;
	/** Wet spots under the body, feet to head. */
	const under = ({ way, thrown }: ReturnType<typeof fallWay>, dry: (x: number, z: number) => boolean) =>
		Array.from({ length: 20 }, (_, i) => i * 0.1).filter((m) => !dry(thrown.x + way.x * m, thrown.z + way.z * m));

	it('stays on the bank, off the water in front (#661)', () => {
		const dry = river(0.4, 4);
		const fall = fallWay(north, open, [], { dry, reach: far });
		expect(under(fall, dry)).toEqual([]);
		expect(fall.thrown).toEqual({ x: 0, z: 0 });
	});

	it('would sooner lie by a foe than in the water (#661)', () => {
		const dry = river(0.4, 4);
		const behind = [90, 135, 180, 225, 270].map((d) => ({ x: Math.sin((d * Math.PI) / 180) * 1.4, z: -Math.cos((d * Math.PI) / 180) * 1.4, radius: 0.6 }));
		expect(under(fallWay(north, open, behind, { dry, reach: far }), dry)).toEqual([]);
	});

	it('is thrown to the nearer bank from the middle of the shallows (#661)', () => {
		const dry = river(-1, 2.2);
		const fall = fallWay({ x: 1, z: 0 }, open, [], { dry, reach: far });
		expect(under(fall, dry)).toEqual([]);
		expect(fall.thrown.z).toBeGreaterThan(1);
		expect(fall.thrown.z).toBeLessThan(1.6);
	});

	it('is not thrown through a wall to reach dry ground (#661)', () => {
		const dry = river(-1, 2.2);
		const fall = fallWay({ x: 1, z: 0 }, open, [], { dry, reach: (w) => (w.z > 0.1 ? 0.5 / w.z : Infinity) });
		expect(under(fall, dry)).toEqual([]);
		expect(fall.thrown.z).toBeLessThan(0);
	});

	it('lies where they stood with no dry ground in reach (#661)', () => {
		expect(fallWay(north, open, [], { dry: () => false, reach: far })).toEqual({ way: north, thrown: { x: 0, z: 0 } });
	});
});
