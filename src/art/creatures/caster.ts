import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { lumpy } from '../kit/parts';
import { bell, Creature, folded, type Point, tapered } from './shapes';

export interface CasterModel {
	/** Feet at y = 0, facing +z, hands cupped round `CASTER_ORB`. */
	body: BufferGeometry;
	outline: BufferGeometry;
}

/** Centre of the charging orb between the hands. */
export const CASTER_ORB: Point = [0, 1.1, 0.7];

const ROBE = 0x3c477c;
const ROBE_TOP = 0x7383c6;
const MANTLE = 0x343d6e;
const MANTLE_TOP = 0x5c6bae;
const TRIM = 0x9fb4d8;
const SHADE = 0x0c0e1a;
const EYE = 0xdff4ff;
const HAND = 0x8f97b8;
const ROPE = 0x9a8a62;
const LEATHER = 0x5a3c28;

/** Robe and mantle outlines as [radius, y], hem first. */
const SKIRT: [number, number][] = [[0.45, 0.03], [0.37, 0.3], [0.28, 0.62], [0.21, 0.9], [0.24, 1.15], [0.13, 1.36]];
const CAPE: [number, number][] = [[0.43, 0.94], [0.37, 1.12], [0.26, 1.29], [0.13, 1.4]];

/** The caster: a hooded figure, about 1.9 m with its drooping hood, in a ragged robe and a rune-trimmed mantle. */
export function casterModel(seed = 11): CasterModel {
	const c = new Creature(seed);

	// Robe in deep folds to a torn hem, a darker underskirt showing through the tears.
	c.silhouette(bell([[0.44, 0.1], ...SKIRT.slice(1)], 0.13));
	c.detail(folded(SKIRT, 9, 0.13, 0.11), { color: ROBE, top: ROBE_TOP });
	c.detail(folded([[0.39, 0.01], [0.3, 0.4]], 9, 0.08), { color: SHADE });

	// Mantle over the shoulders, with a pale hem and a rune hanging in each fold.
	c.silhouette(bell(CAPE, 0.09, 0.3));
	c.detail(folded(CAPE, 8, 0.09, 0.05), { color: MANTLE, top: MANTLE_TOP });
	for (let i = 0; i < 16; i++) {
		const a = ((i + 0.5) / 16) * Math.PI * 2;
		c.detail(new BoxGeometry(0.13, 0.025, 0.018), { color: TRIM, at: [Math.sin(a) * 0.435, 0.985, Math.cos(a) * 0.435], rot: [-0.25, a, i % 2 ? 0.35 : -0.35] });
	}
	for (let i = 0; i < 8; i++) {
		const a = (i / 8) * Math.PI * 2;
		c.detail(new OctahedronGeometry(0.036, 0), { color: EYE, at: [Math.sin(a) * 0.435, 1.08, Math.cos(a) * 0.435], rot: [0, a, 0], scale: [0.8, 1.4, 0.4] });
	}

	// Hood: a cowl round a dark face, its point drooping behind.
	c.mass(lumpy(new IcosahedronGeometry(0.25, 2), 0.04, seed), { color: MANTLE, top: ROBE_TOP, at: [0, 1.52, -0.03], scale: [0.95, 1.05, 1] });
	c.mass(tapered([[0, 1.62, -0.06], [0, 1.82, -0.12], [0, 1.88, -0.3], [0.03, 1.76, -0.44]], 0.19, 0.015, 7, 8), { color: MANTLE_TOP, top: ROBE_TOP });
	c.detail(new TorusGeometry(0.17, 0.042, 6, 14), { color: MANTLE_TOP, top: TRIM, at: [0, 1.51, 0.15], rot: [-0.18, 0, 0], scale: [0.95, 1.15, 1] });
	c.detail(new SphereGeometry(0.17, 10, 8), { color: SHADE, tint: 0, at: [0, 1.5, 0.12], scale: [0.95, 1.1, 0.6] });
	for (const s of [-1, 1]) {
		c.detail(new OctahedronGeometry(0.036, 1), { color: EYE, tint: 0, at: [s * 0.065, 1.53, 0.215], rot: [0, 0, s * 0.35], scale: [1.35, 0.75, 0.7] });
	}
	// Clasp under the chin.
	c.detail(new CylinderGeometry(0.05, 0.05, 0.03, 8), { color: ROPE, at: [0, 1.3, 0.23], rot: [1.1, 0, 0] });
	c.detail(new OctahedronGeometry(0.03, 0), { color: EYE, at: [0, 1.31, 0.25] });

	// Wide sleeves, dark inside, and thin fingers cupped round the orb.
	for (const s of [-1, 1]) {
		c.mass(tapered([[s * 0.23, 1.22, 0.02], [s * 0.32, 1.08, 0.2], [s * 0.25, 1.05, 0.44]], 0.09, 0.14, 5, 9), { color: ROBE, top: ROBE_TOP });
		c.detail(new CylinderGeometry(0.12, 0.12, 0.01, 9), { color: SHADE, at: [s * 0.252, 1.05, 0.42], rot: [1.5, 0, s * 0.25] });
		c.detail(new TorusGeometry(0.137, 0.016, 4, 12), { color: TRIM, at: [s * 0.25, 1.05, 0.44], rot: [0, -s * 0.28, 0] });
		c.detail(tapered([[s * 0.25, 1.05, 0.38], [s * 0.23, 1.06, 0.54]], 0.045, 0.04, 2, 6), { color: HAND });
		c.detail(new IcosahedronGeometry(0.055, 1), { color: HAND, at: [s * 0.23, 1.06, 0.56], scale: [0.7, 1.1, 1.1] });
		for (let i = 0; i < 4; i++) {
			const y = 1.0 + i * 0.045;
			c.detail(tapered([[s * 0.23, y, 0.59], [s * 0.245, y + (i - 1.5) * 0.025, 0.69], [s * 0.17, y + (i - 1.5) * 0.035, 0.77]], 0.017, 0.006, 4, 5), { color: HAND });
		}
	}

	// Rope belt with hanging ends, a pouch, a spellbook and two vials.
	for (const y of [0.88, 0.915]) c.detail(new TorusGeometry(0.225, 0.022, 5, 18), { color: ROPE, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
	for (const [x, l] of [[0.05, 0.34], [0.1, 0.26]] as const) {
		c.detail(tapered([[x, 0.89, 0.22], [x + 0.01, 0.89 - l / 2, 0.31], [x, 0.89 - l, 0.36]], 0.015, 0.013, 3, 5), { color: ROPE });
		c.detail(new ConeGeometry(0.028, 0.07, 6), { color: ROPE, at: [x, 0.87 - l, 0.37] });
	}
	c.detail(lumpy(new IcosahedronGeometry(0.08, 1), 0.08, seed + 3), { color: LEATHER, at: [-0.24, 0.78, 0.17], scale: [1, 1.1, 0.8] });
	c.detail(new BoxGeometry(0.06, 0.2, 0.16), { color: LEATHER, at: [0.32, 0.76, 0.05], rot: [0, 0.1, 0.22] });
	c.detail(new BoxGeometry(0.045, 0.18, 0.165), { color: 0xe6dcc0, at: [0.32, 0.76, 0.055], rot: [0, 0.1, 0.22] });
	for (const z of [-0.12, -0.2]) {
		c.detail(new CylinderGeometry(0.022, 0.028, 0.1, 6), { color: 0x7fb4c8, at: [0.27, 0.79, z], rot: [0, 0, 0.2] });
		c.detail(new CylinderGeometry(0.015, 0.015, 0.03, 6), { color: ROPE, at: [0.258, 0.855, z], rot: [0, 0, 0.2] });
	}

	return c.build('art:caster', 0.045);
}
