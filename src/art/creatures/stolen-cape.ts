import type { BufferGeometry } from 'three';
import { FAMILY } from '../heir/body';
import { sheet } from '../heir/shapes';
import { Parts } from '../kit/parts';
import type { Point } from './shapes';

/** The line the middle of the cape takes from the neck to the hem, and half its width there: [y, z, half width]. */
type Drape = readonly (readonly [number, number, number])[];

/** Over the rusher's hump and off its back, trailing. It was cut for somebody smaller. */
const RUSHER: Drape = [
	[1.17, 0.14, 0.24],
	[1.36, -0.06, 0.36],
	[1.34, -0.34, 0.44],
	[1.08, -0.62, 0.5],
	[0.72, -0.78, 0.55],
	[0.36, -0.88, 0.6],
	[0.14, -1.0, 0.63],
];
/** Straight down the caster's back, from under the hood's point. */
const CASTER: Drape = [
	[1.36, -0.18, 0.24],
	[1.27, -0.36, 0.36],
	[1.05, -0.48, 0.44],
	[0.78, -0.54, 0.48],
	[0.5, -0.6, 0.53],
	[0.26, -0.66, 0.58],
	[0.1, -0.74, 0.62],
];

const COLUMNS = 14;

/**
 * The cape of a fallen heir on the enemy that took it (#638): the family's red with its gold hem, torn along the
 * edge. Facing +z like the models it goes on.
 */
export function stolenCape(kind: 'rusher' | 'caster'): BufferGeometry {
	const drape = kind === 'caster' ? CASTER : RUSHER;
	const last = drape.length - 1;
	const cloth = (u: number, row: number, torn = 0): Point => {
		const [y, z, half] = drape[row]!;
		const side = u * 2 - 1;
		const down = row / last;
		const fold = Math.cos(side * Math.PI * 3.5) * 0.045 * down;
		// The sides fall away from the back and come forward round it.
		return [side * half, Math.max(0.05, y - side * side * 0.2 * (1 - down * 0.6) + torn), z + side * side * (0.24 - 0.06 * down) - fold];
	};
	/** Every third fold of the hem is torn up a way. */
	const tear = (u: number) => (Math.round(u * COLUMNS) % 5 === 2 ? 0.17 : Math.round(u * COLUMNS) % 3 === 1 ? 0.07 : 0);
	const p = new Parts(23);
	p.add(sheet(COLUMNS, last - 1, (u, v) => cloth(u, Math.round(v * (last - 1)), 0)), { color: FAMILY.cape, tint: 0.05 });
	p.add(sheet(COLUMNS, 1, (u, v) => cloth(u, last - 1 + Math.round(v), v > 0.5 ? tear(u) : 0)), { color: FAMILY.gold, tint: 0.05 });
	return p.build('art:stolen-cape').geometry;
}
