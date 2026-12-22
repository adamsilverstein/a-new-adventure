import { BoxGeometry, type BufferGeometry, OctahedronGeometry } from 'three';
import { FAMILY } from './body';
import { loft, type Point, tube } from './shapes';
import { shade, type Skin } from './skin';

/** The heirloom sword in the right hand's space: held point-down and a little forward. */
export const SWORD_AT: Point = [0, -0.04, 0.01];
export const SWORD_ROT: Point = [-0.35, 0, 0];

/** Blade half-width, half-thickness and length. */
const W = 0.026;
const T = 0.009;
const BLADE = 0.62;

type Paint = (x: number, y: number, z: number) => number | undefined;
type Add = (geo: BufferGeometry, color: number, paint?: Paint) => void;

/** The heirloom in the right hand, tilted into the fist. */
export function addSword(skin: Skin): void {
	const c = Math.cos(SWORD_ROT[0]);
	const s = Math.sin(SWORD_ROT[0]);
	const add: Add = (geo, color, paint) => {
		skin.add(geo, {
			bone: 'Hand.R',
			color,
			tint: 0.03,
			at: SWORD_AT,
			rot: SWORD_ROT,
			// Painted in the sword's own space, before the tilt.
			paint: paint && ((x, y, z) => paint(x, (y - SWORD_AT[1]) * c + (z - SWORD_AT[2]) * s, (z - SWORD_AT[2]) * c - (y - SWORD_AT[1]) * s)),
		});
	};
	hilt(add);
	steel(add);
}

/** A wrapped grip, a wheel pommel with a red stone, and quillons curving towards the point. */
function hilt(add: Add): void {
	const gold = FAMILY.gold;

	// Grip: leather wound in ridges, gold ferrules at the ends.
	add(loft(Array.from({ length: 10 }, (_, i) => ({ y: 0.056 - i * 0.0125, rx: i % 2 ? 0.0175 : 0.0135 })), 7), FAMILY.belt);
	add(loft([{ y: 0.092, rx: 0.018, rz: 0.012 }, { y: 0.085, rx: 0.028, rz: 0.016 }, { y: 0.068, rx: 0.028, rz: 0.016 }, { y: 0.056, rx: 0.016, rz: 0.014 }], 8, true), gold);
	for (const s of [-1, 1]) add(new OctahedronGeometry(0.012, 0).scale(1, 1, 0.7).translate(0, 0.0765, s * 0.017), FAMILY.cape);

	// Guard: a block with a boss, quillons curving towards the point and flaring at their ends.
	add(new BoxGeometry(0.052, 0.03, 0.036).translate(0, -0.075, 0), gold);
	for (const s of [-1, 1]) {
		add(tube([[s * 0.02, -0.074, 0], [s * 0.055, -0.076, 0], [s * 0.085, -0.084, 0], [s * 0.106, -0.1, 0]], [0.013, 0.0105, 0.01, 0.015], 5), gold);
		add(new OctahedronGeometry(0.01, 0).translate(0, -0.075, s * 0.02), FAMILY.cape);
	}
}

/** The blade: bright bevels either side of a dark fuller that stops short of the point. */
function steel(add: Add): void {
	const section = (y: number, w: number, t: number, fuller: number): Point[] => [
		[w, y, 0], [w * 0.4, y, t], [0, y, t * fuller], [-w * 0.4, y, t], [-w, y, 0], [-w * 0.4, y, -t], [0, y, -t * fuller], [w * 0.4, y, -t],
	];
	const stations: [number, number, number, number][] = [[0, 1, 1, 0.45], [0.35, 0.94, 1, 0.45], [0.7, 0.86, 0.95, 0.5], [0.9, 0.78, 0.85, 1], [1.02, 0.5, 0.7, 1], [1.1, 0.02, 0.1, 1]];
	const rings = stations.map(([f, w, t, fuller]) => section(-0.08 - BLADE * f, W * w, T * t, fuller));
	add(blade(rings), FAMILY.blade, (x, y) => (Math.abs(x) < W * 0.35 && y > -0.08 - BLADE * 0.8 ? shade(FAMILY.blade, 0.62) : Math.abs(x) > W * 0.5 ? shade(FAMILY.blade, 1.45) : undefined));
}

/** `loft` wants ellipses, so shape its eight points into the blade's own section. */
function blade(rings: Point[][]): BufferGeometry {
	const geo = loft(rings.map((r) => ({ y: r[0]![1], rx: 1 })), 8);
	const pos = geo.getAttribute('position');
	// The loft runs from +z towards +x; start two points on, so the first section point is the +x edge.
	rings.forEach((ring, r) => ring.forEach((_, i) => pos.setXYZ(r * 8 + i, ...ring[(2 - i + 8) % 8]!)));
	return geo;
}
