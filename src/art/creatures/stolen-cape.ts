import { type BufferGeometry, CylinderGeometry } from 'three';
import { FAMILY } from '../heir/body';
import { sheet } from '../heir/shapes';
import { shade } from '../heir/skin';
import { Parts } from '../kit/parts';
import { hull, type Point } from './shapes';

/** Down the cape from neck to hem: [height, distance out from the spine, half width, how far its sides come forward, how far they drop]. */
type Row = readonly [number, number, number, number, number];
/** Round a body standing straight: [height, radius, half angle from the back in degrees]. */
type Ring = readonly [number, number, number];

/** Off the rusher's shoulders, behind the horns: its head stays bare, or from the front it reads as a bonnet. */
const RUSHER: readonly Row[] = [
	[1.2, 0.14, 0.42, 0.24, 0.2],
	[1.2, 0.34, 0.47, 0.23, 0.18],
	[1.07, 0.56, 0.52, 0.22, 0.16],
	[0.82, 0.72, 0.55, 0.21, 0.14],
	[0.56, 0.8, 0.58, 0.2, 0.12],
	[0.32, 0.88, 0.61, 0.19, 0.1],
	[0.14, 1, 0.64, 0.18, 0.08],
];
/** Round the caster's shoulders to the clasp on its chest, or there is no red to see from the front. */
const CASTER: readonly Ring[] = [
	[1.38, 0.25, 165],
	[1.25, 0.43, 152],
	[1.07, 0.54, 118],
	[0.8, 0.58, 85],
	[0.5, 0.63, 70],
	[0.26, 0.68, 65],
	[0.1, 0.74, 62],
];
const CLASP: Point = [0, 1.31, 0.36];

const COLUMNS = 16;
/** A shade under the heir's own, so that at rest it is never taken for the red of a warning. */
const RED = shade(FAMILY.cape, 0.85);

export interface StolenCape {
	cloth: BufferGeometry;
	/** To go in with the body's own outline. */
	outline: BufferGeometry;
}

/** The cape of a fallen heir on the enemy that took it (#638): the family's red and gold, torn along the hem. Facing +z like the models. */
export function stolenCape(kind: 'rusher' | 'caster'): StolenCape {
	const rows = kind === 'caster' ? CASTER.length : RUSHER.length;
	const last = rows - 1;
	/** `out`: metres off the cloth, away from the body. */
	const at = (u: number, row: number, torn = 0, out = 0): Point => {
		const side = u * 2 - 1;
		const down = row / last;
		const fold = Math.cos(side * Math.PI * 3.5) * 0.045 * down + out;
		if (kind === 'caster') {
			const [y, r, degrees] = CASTER[row]!;
			const angle = (side * degrees * Math.PI) / 180;
			return [Math.sin(angle) * (r + fold), y + torn, -Math.cos(angle) * (r + fold)];
		}
		const [y, back, half, forward, drop] = RUSHER[row]!;
		return [side * half, Math.max(0.05, y - side * side * drop + torn + out * (1 - down)), side * side * forward - back - fold];
	};
	/** Every few folds the hem is torn up a way. */
	const tear = (u: number) => (Math.round(u * COLUMNS) % 5 === 2 ? 0.17 : Math.round(u * COLUMNS) % 3 === 1 ? 0.07 : 0);

	const p = new Parts(23);
	p.add(sheet(COLUMNS, last - 1, (u, v) => at(u, Math.round(v * (last - 1)))), { color: RED, tint: 0.05 });
	p.add(sheet(COLUMNS, 1, (u, v) => at(u, last - 1 + Math.round(v), v > 0.5 ? tear(u) : 0)), { color: shade(FAMILY.gold, 0.9), tint: 0.05 });
	if (kind === 'caster') p.add(new CylinderGeometry(0.075, 0.085, 0.04, 8), { color: FAMILY.gold, at: CLASP, rot: [Math.PI / 2, 0, 0] });

	// Two sheets that meet at the edges: a closed shape for the outline to follow.
	const shell = new Parts(1);
	for (const s of [1, -1]) {
		shell.add(
			sheet(COLUMNS, last, (u, v) => {
				const row = Math.round(v * last);
				const edge = u < 1e-6 || u > 1 - 1e-6 || row === 0 || row === last;
				return at(s > 0 ? u : 1 - u, row, 0, edge ? 0 : s * 0.02);
			}),
			{ color: 0 },
		);
	}
	const solid = shell.build('art:stolen-cape').geometry;
	const outline = hull(solid, 0.045);
	solid.dispose();
	return { cloth: p.build('art:stolen-cape').geometry, outline };
}
