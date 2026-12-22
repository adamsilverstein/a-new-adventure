import { type BufferGeometry, ConeGeometry, IcosahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { lumpy, Parts } from '../kit/parts';
import { Creature, type Point, tapered } from './shapes';

export interface RusherModel {
	/** Everything but the legs, feet at y = 0, facing +z. */
	body: BufferGeometry;
	outline: BufferGeometry;
	/** Left then right, each hanging from its hip (`HIP`, mirrored in x) so enemies/ can swing it. */
	legs: [BufferGeometry, BufferGeometry];
}

/** The right hip joint, metres. */
export const HIP: Point = [0.19, 0.42, -0.04];

const HIDE = 0x4b4f6b;
const HIDE_TOP = 0x6d7290;
const RUNT = 0x6f7390;
const RUNT_TOP = 0x9498b0;
const BELLY = 0x8a8798;
const MANE = 0x2c2e44;
const MANE_TIP = 0x8c90b4;
const BONE = 0xb8a88c;
const BONE_TIP = 0xf4ead0;
const DARK = 0x1c1c28;
const EYE = 0xffd670;
const STRAP = 0x6a4630;

/**
 * The rusher: a hunched, horned brute, about 1.4 m, with its head slung low and forward so the
 * way it faces reads from above. `runt` is the onboarding one: paler, stubby horns, no tusks or strap.
 */
export function rusherModel(runt = false, seed = 7): RusherModel {
	const c = new Creature(seed);
	const hide = runt ? RUNT : HIDE;
	const hideTop = runt ? RUNT_TOP : HIDE_TOP;

	// Barrel body, hump and a paler belly.
	c.mass(lumpy(new IcosahedronGeometry(0.39, 3), 0.05, seed), { color: hide, top: hideTop, at: [0, 0.66, -0.06], scale: [1, 0.92, 1.05] });
	c.mass(lumpy(new IcosahedronGeometry(0.29, 2), 0.06, seed + 1), { color: hide, top: hideTop, at: [0, 0.93, -0.12], scale: [1.15, 0.9, 1] });
	c.detail(new IcosahedronGeometry(0.29, 2), { color: BELLY, at: [0, 0.57, 0.12], scale: [0.95, 0.95, 0.9] });

	// Shaggy mane from the brow down the spine: rows of tufts lying back, longest on the hump.
	for (let row = 0; row < 8; row++) {
		const t = row / 7;
		const a = -0.35 + t * 1.95; // round the back, from over the head to the tail
		for (let i = -2; i <= 2; i++) {
			const side = i + (row % 2 ? 0.5 : 0);
			const len = (0.3 - Math.abs(t - 0.4) * 0.2 - Math.abs(side) * 0.035) * (0.85 + c.rng.next() * 0.3);
			const r = 0.5 - Math.abs(side) * 0.025;
			c.detail(new ConeGeometry(0.06, len, 4), {
				color: MANE,
				top: MANE_TIP,
				at: [side * 0.1, 0.7 + Math.cos(a) * r, -0.08 - Math.sin(a) * r],
				rot: [-a - 0.75, 0, -side * 0.18],
			});
		}
	}

	// Head: skull, brow, snout with nostrils, jaw, ears.
	c.mass(lumpy(new IcosahedronGeometry(0.23, 2), 0.04, seed + 2), { color: hide, top: hideTop, at: [0, 0.92, 0.27], scale: [1, 0.92, 1.05] });
	c.mass(tapered([[0, 0.88, 0.36], [0, 0.85, 0.5], [0, 0.82, 0.6]], 0.16, 0.11, 3, 8), { color: hide, top: hideTop });
	c.detail(new SphereGeometry(0.11, 8, 6), { color: 0x7a5a64, at: [0, 0.82, 0.59], scale: [1.05, 0.85, 0.45] });
	c.detail(new IcosahedronGeometry(0.13, 1), { color: BELLY, at: [0, 0.75, 0.42], scale: [0.95, 0.55, 1.25] });
	for (const s of [-1, 1]) {
		c.detail(new SphereGeometry(0.026, 6, 4), { color: DARK, at: [s * 0.045, 0.83, 0.632] });
		c.detail(new SphereGeometry(0.052, 8, 6), { color: DARK, at: [s * 0.115, 0.965, 0.445] });
		c.detail(new SphereGeometry(0.036, 8, 6), { color: EYE, tint: 0, at: [s * 0.118, 0.97, 0.472] });
		c.detail(tapered([[s * 0.03, 0.985, 0.49], [s * 0.12, 1.035, 0.47], [s * 0.21, 1.05, 0.38]], 0.035, 0.03, 3, 5), { color: MANE, top: hide });
		c.detail(new ConeGeometry(0.065, 0.2, 5), { color: hide, top: BELLY, at: [s * 0.27, 0.96, 0.2], rot: [-0.3, 0, -s * 1.25], scale: [1, 1, 0.5] });
		// Horns sweep out, then forward. The runt's are buds.
		const horn: Point[] = runt
			? [[s * 0.12, 1.06, 0.28], [s * 0.18, 1.17, 0.32], [s * 0.18, 1.24, 0.4]]
			: [[s * 0.12, 1.04, 0.26], [s * 0.29, 1.18, 0.27], [s * 0.33, 1.28, 0.44], [s * 0.24, 1.3, 0.64]];
		c.mass(tapered(horn, runt ? 0.055 : 0.075, 0.006, 7, 7), { color: BONE, top: BONE_TIP });
		if (!runt) {
			for (const [x, y, z, r] of [[0.17, 1.1, 0.26, 0.07], [0.24, 1.15, 0.262, 0.064]] as const) {
				c.detail(new TorusGeometry(r, 0.012, 4, 8), { color: 0x7a6a54, at: [s * x, y, z], rot: [0, Math.PI / 2, s * 0.65] });
			}
			c.detail(tapered([[s * 0.1, 0.76, 0.5], [s * 0.15, 0.79, 0.59], [s * 0.145, 0.88, 0.62]], 0.03, 0.004, 4, 5), { color: BONE, top: BONE_TIP });
		}
	}

	// Heavy arms, knuckles forward: shoulder fur, wrapped wrists, three claws each.
	for (const s of [-1, 1]) {
		c.mass(tapered([[s * 0.3, 0.86, 0], [s * 0.46, 0.62, 0.05], [s * 0.42, 0.34, 0.24]], 0.14, 0.085, 5, 8), { color: hide, top: hideTop });
		c.mass(lumpy(new IcosahedronGeometry(0.105, 1), 0.05, seed + 4), { color: hide, at: [s * 0.41, 0.28, 0.28] });
		for (let i = 0; i < 4; i++) {
			c.detail(new ConeGeometry(0.055, 0.2, 4), { color: MANE, top: MANE_TIP, at: [s * (0.37 + 0.03 * i), 0.92 - i * 0.055, -0.1 + i * 0.05], rot: [-0.9, 0, -s * (0.5 + i * 0.22)] });
		}
		for (const y of [0.38, 0.43]) c.detail(new TorusGeometry(0.098, 0.018, 5, 10), { color: STRAP, at: [s * 0.425, y, 0.225 - (y - 0.38) * 0.8], rot: [1.05, 0, 0] });
		for (let i = -1; i <= 1; i++) {
			const x = s * 0.41 + i * 0.055;
			c.detail(tapered([[x, 0.28, 0.35], [x, 0.24, 0.42], [x, 0.17, 0.44]], 0.026, 0.003, 3, 5), { color: BONE, top: BONE_TIP });
		}
	}

	// Tufted tail.
	c.detail(tapered([[0, 0.55, -0.42], [0, 0.5, -0.56], [0.05, 0.58, -0.66]], 0.045, 0.02, 4, 5), { color: hide });
	for (let i = 0; i < 4; i++) c.detail(new ConeGeometry(0.035, 0.16, 4), { color: MANE, top: MANE_TIP, at: [0.05, 0.64, -0.69], rot: [-0.5, (i / 4) * Math.PI * 2, 0.3] });

	// A studded strap slung over the shoulder.
	if (!runt) {
		c.detail(new TorusGeometry(0.4, 0.028, 5, 28), { color: STRAP, at: [0, 0.68, -0.04], rot: [0.12, 0, 0.75], scale: [1.02, 1, 1] });
	}

	const { body, outline } = c.build('art:rusher', 0.045);
	return { body, outline, legs: [leg(-1, hide, hideTop, seed), leg(1, hide, hideTop, seed)] };
}

/** One bent hind leg with a three-clawed foot, hip at the origin. */
function leg(s: number, hide: number, hideTop: number, seed: number): BufferGeometry {
	const p = new Parts(seed + 20 + s);
	p.add(tapered([[0, 0.06, 0], [s * 0.05, -0.12, 0.08], [s * 0.03, -0.26, -0.01], [s * 0.03, -0.37, 0.03]], 0.15, 0.065, 6, 8), { color: hide, top: hideTop });
	p.add(lumpy(new IcosahedronGeometry(0.1, 1), 0.04, seed), { color: hide, at: [s * 0.03, -0.365, 0.07], scale: [1, 0.5, 1.35] });
	for (let i = -1; i <= 1; i++) p.add(new ConeGeometry(0.027, 0.1, 5), { color: BONE, top: BONE_TIP, at: [s * 0.03 + i * 0.055, -0.385, 0.21], rot: [Math.PI / 2 + 0.15, 0, 0] });
	return p.build('art:rusher:leg').geometry;
}
