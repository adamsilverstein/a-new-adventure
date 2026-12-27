import { describe, expect, it } from 'vitest';
import { Footfalls } from './footfalls';

/** Run north `metres` at 8.75 m/s, and say where each kick was. */
function run(metres: number, stride: number, feet = new Footfalls()) {
	const kicks: { x: number; z: number }[] = [];
	for (let z = 0; z <= metres; z += 8.75 / 60) feet.step({ x: 0, z: -z }, stride, (x, z) => kicks.push({ x, z }));
	return kicks;
}

describe('what the feet kick up at full stride (#640)', () => {
	it('is one kick a step, behind the heir and from each foot in turn', () => {
		const kicks = run(10, 1);
		expect(kicks).toHaveLength(5);
		kicks.forEach((k, i) => {
			expect(k.z).toBeGreaterThan(-(i + 1) * 1.7 - 0.2);
			expect(Math.sign(k.x)).toBe(i % 2 ? -Math.sign(kicks[0]!.x) : Math.sign(kicks[0]!.x));
		});
	});

	it('is nothing at the ordinary run or as the stride builds', () => {
		expect(run(10, 0)).toEqual([]);
		expect(run(10, 0.8)).toEqual([]);
	});

	it('is nothing for a leap to another place', () => {
		const feet = new Footfalls();
		const kicks: number[] = [];
		feet.step({ x: 0, z: 0 }, 1, () => kicks.push(1));
		feet.step({ x: 0, z: 20 }, 1, () => kicks.push(1));
		expect(kicks).toEqual([]);
	});
});
