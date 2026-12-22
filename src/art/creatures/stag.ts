import { type BufferGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../palette';
import { lumpy } from '../kit/parts';
import { loft, type Section, spike } from './loft';
import { Creature, type Point, tapered } from './shapes';

export interface Limb {
	body: BufferGeometry;
	outline: BufferGeometry;
}

/** The parts of a deer, each with its pivot at the origin, facing +z. Units are the stag's: guardian/ scales each form. */
export interface DeerModel {
	torso: Limb;
	/** Hangs from `DEER.neck`; the head from its top, `DEER.head`. */
	neck: Limb;
	head: Limb;
	/** Antlers and eyes, in a mesh of their own so they can glow: cold while it fights, warm in mercy. Shares the head's pivot. */
	glow: Limb;
	/** Per leg, in `DEER.hips` order: from the hip to the knee (the hock behind), then down to the hoof. */
	legs: { upper: Limb; lower: Limb }[];
}

/** Joints, in the frame of the part each hangs from. The torso's own origin is `torso` above the ground. */
export const DEER = {
	torso: 1.15,
	neck: [0, 0.2, 0.7] as Point,
	head: [0, 0.72, 0] as Point,
	/** Fore left, fore right, hind left, hind right. */
	hips: [
		[0.22, -0.05, 0.5],
		[-0.22, -0.05, 0.5],
		[0.22, -0.05, -0.55],
		[-0.22, -0.05, -0.55],
	] as Point[],
	/** In the hip's frame. */
	foreKnee: [0, -0.52, 0.02] as Point,
	hock: [0, -0.52, -0.14] as Point,
};

const COAT = 0x6b4426;
const COAT_TOP = 0x9a6a3e;
const COAT_DARK = 0x4a2f1c;
const BELLY = 0xc9ad88;
const RUFF = 0x5a3a22;
const RUFF_TIP = 0xd8c09a;
const HOOF = 0x2a211b;
const HOOF_TOP = 0x584a3e;
const NOSE = 0x241a18;
const BONE = 0xb49c74;
const BONE_TIP = 0xf6ecd2;
const EYE = 0xfff4d8;
const VINE = 0x4a5a26;
const FERN = 0x3f7a34;
const FERN_TIP = 0x8cc04a;

const FAWN = 0xa0683a;
const FAWN_DARK = 0x7c4c28;
const FAWN_TOP = 0xc98c54;
const FAWN_BELLY = 0xf0dcbc;
const SPOT = 0xf8ecd4;

/** Outline thickness in model units, so both forms' come out at about 4 cm. */
const RIM = { stag: 0.03, fawn: 0.045 };

/** The other side's copy of a point. */
const flip = ([x, y, z]: Point, s: number): Point => [x * s, y, z];

/**
 * The Old Stag: the forest's oldest friend, with a deep chest, a grizzled ruff, a back gone to
 * moss, fern and mushrooms, and a crown of antlers wound with bramble.
 */
export function stagModel(seed = 21): DeerModel {
	return {
		torso: stagTorso(seed),
		neck: stagNeck(seed + 1),
		head: stagHead(seed + 2),
		glow: stagAntlers(seed + 3),
		legs: DEER.hips.map(([x], i) => (i < 2 ? foreleg(Math.sign(x), STAG_LEG, seed + 4) : hindleg(Math.sign(x), STAG_LEG, seed + 5))),
	};
}

/** The fawn who keeps the glade after it: leggy, big-eared and dappled, in a collar of bramble. */
export function fawnModel(seed = 31): DeerModel {
	return {
		torso: fawnTorso(seed),
		neck: fawnNeck(seed + 1),
		head: fawnHead(seed + 2),
		glow: fawnNubs(seed + 3),
		legs: DEER.hips.map(([x], i) => (i < 2 ? foreleg(Math.sign(x), FAWN_LEG, seed + 4) : hindleg(Math.sign(x), FAWN_LEG, seed + 5))),
	};
}

function stagTorso(seed: number): Limb {
	const c = new Creature(seed);
	const rng = c.rng;
	// Rump, tucked waist, deep ribs and chest in one skin, with the muscle of haunch and shoulder over it.
	const barrel: Section[] = [
		[-0.97, 0.1, 0.1, 0.1, 0.12],
		[-0.86, 0.07, 0.24, 0.22, 0.25],
		[-0.64, 0.05, 0.32, 0.31, 0.36],
		[-0.34, 0.03, 0.29, 0.31, 0.29],
		[-0.02, 0.0, 0.31, 0.32, 0.33],
		[0.3, 0.0, 0.35, 0.37, 0.41],
		[0.56, 0.04, 0.34, 0.39, 0.44],
		[0.78, 0.08, 0.25, 0.3, 0.36],
		[0.92, 0.1, 0.12, 0.14, 0.18],
	];
	c.mass(lumpy(loft(barrel, 12), 0.03, seed), { color: COAT, top: COAT_TOP });
	c.detail(loft([[-0.62, -0.14, 0.12, 0.1, 0.18], [-0.3, -0.12, 0.2, 0.1, 0.17], [0.1, -0.14, 0.23, 0.1, 0.24], [0.5, -0.18, 0.22, 0.1, 0.25], [0.8, -0.1, 0.1, 0.1, 0.16]], 8), { color: BELLY, top: COAT });
	for (const s of [-1, 1]) {
		c.mass(lumpy(new IcosahedronGeometry(0.27, 1), 0.06, seed + 1), { color: COAT, top: COAT_TOP, at: [s * 0.19, 0.0, -0.6], rot: [0.25, 0, 0], scale: [0.75, 1.15, 1.05] });
		c.mass(lumpy(new IcosahedronGeometry(0.24, 1), 0.06, seed + 2), { color: COAT, top: COAT_TOP, at: [s * 0.2, 0.06, 0.47], rot: [-0.3, 0, 0], scale: [0.75, 1.3, 0.95] });
		// Shaggy hair at the elbow.
		for (let i = 0; i < 4; i++) c.detail(...spike([s * 0.25, -0.1 - (i % 2) * 0.05, 0.26 + i * 0.06], [s * 0.3, -1, -0.5], 0.17 + rng.next() * 0.05, 0.05, COAT, COAT_DARK, 0.5));
	}

	// Pale rump under a short tail with a dark back.
	for (const s of [-1, 1]) for (let i = 0; i < 4; i++) c.detail(...spike([s * (0.05 + i * 0.035), 0.14 - i * 0.07, -0.93 + i * 0.012], [s * 0.35, -0.9, -0.6], 0.19, 0.06, BELLY, 0xf0e2c4, 0.6));
	c.detail(...spike([0, 0.2, -0.9], [0, -0.55, -1], 0.3, 0.085, COAT_DARK, COAT_TOP, 0.7));
	c.detail(...spike([0, 0.15, -0.91], [0, -0.8, -0.8], 0.27, 0.075, BELLY, 0xf0e2c4, 0.7));

	// Dark fur standing along the spine, clear of the moss.
	for (let i = 0; i < 8; i++) c.detail(...spike([(i % 2 ? 0.03 : -0.03), 0.31, -0.42 - i * 0.055], [0, 0.55, -1], 0.17, 0.05, COAT_DARK, COAT_TOP, 0.7));

	// The mantle of moss over the withers, hanging in ragged tongues down both sides.
	for (let i = 0; i < 6; i++) {
		const z = 0.55 - i * 0.17;
		c.detail(lumpy(new SphereGeometry(0.21, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.16, seed + 10 + i), { color: PALETTE.leafDark, top: i % 2 ? PALETTE.moss : 0x84ac44, at: [(i % 2 ? 0.05 : -0.05), 0.27 - i * 0.012, z], scale: [1.25, 0.72, 0.85] });
		for (const s of [-1, 1]) {
			for (let k = 0; k < 2; k++) {
				const long = 0.16 + rng.next() * 0.14;
				c.detail(...spike([s * (0.22 + k * 0.015), 0.27 - i * 0.008, z + (k - 0.5) * 0.09], [s * 0.5, -1, 0], long, 0.065, PALETTE.moss, PALETTE.leafDark, 0.55));
			}
		}
	}
	// Ferns arching out of it, a stand of mushrooms on the flank and a few white flowers.
	for (const [x, z, yaw] of [[0.13, 0.36, 0.9], [-0.15, 0.2, -1.2], [0.1, -0.06, 2.0], [-0.1, -0.22, -2.3], [0.02, 0.5, 0.1]] as const) fern(c, [x, 0.37, z], yaw, 0.34);
	for (const [x, y, z, r] of [[-0.25, 0.24, -0.02, 0.085], [-0.3, 0.17, 0.08, 0.06], [-0.27, 0.2, -0.13, 0.055], [0.26, 0.23, 0.26, 0.07], [0.3, 0.16, 0.17, 0.05]] as const) {
		c.detail(new CylinderGeometry(r * 0.3, r * 0.4, 0.12, 5), { color: 0xeaddc0, at: [x, y + 0.04, z], rot: [0, 0, -Math.sign(x) * 0.35] });
		c.detail(new SphereGeometry(r, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), { color: PALETTE.mushroom, top: 0xf09070, at: [x * 1.09, y + 0.085, z], rot: [0, 0, -Math.sign(x) * 0.35], scale: [1, 0.8, 1] });
	}
	for (const [x, z] of [[0.04, 0.28], [-0.09, 0.42], [0.12, 0.1], [-0.04, -0.12], [0.07, -0.3]] as const) flower(c, [x, 0.42, z]);

	// The back half of the ruff, so the neck's join never shows.
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * Math.PI * 2;
		c.detail(...spike([Math.sin(a) * 0.2, 0.17 + Math.cos(a) * 0.21, 0.74], [Math.sin(a) * 0.8, Math.cos(a) * 0.8 - 0.4, -0.25], 0.24, 0.075, RUFF, COAT_TOP, 0.6));
	}
	return c.build('art:stag:torso', RIM.stag);
}

function stagNeck(seed: number): Limb {
	const c = new Creature(seed);
	const rng = c.rng;
	// Laid along +z, then stood up: "up" becomes the nape, "down" the throat.
	const skin = loft([[-0.16, 0.0, 0.2, 0.2, 0.22], [0.05, 0.0, 0.23, 0.22, 0.27], [0.28, 0.01, 0.19, 0.18, 0.21], [0.52, 0.02, 0.145, 0.14, 0.15], [0.76, 0.02, 0.12, 0.13, 0.12]], 10).rotateX(-Math.PI / 2);
	c.mass(lumpy(skin, 0.03, seed), { color: COAT, top: COAT_TOP });
	// Its outline is one smooth bell, or every tuft would break the line.
	c.silhouette(loft([[-0.12, 0, 0.1, 0.1, 0.12], [-0.1, 0, 0.29, 0.25, 0.36], [0.1, 0, 0.3, 0.26, 0.35], [0.36, 0, 0.22, 0.2, 0.25], [0.6, 0.01, 0.14, 0.15, 0.15]], 10).rotateX(-Math.PI / 2));
	// The ruff: overlapping rows of hanging fur, longest at the throat, grizzled at the tips.
	for (let row = 0; row < 6; row++) {
		const y = 0.54 - row * 0.105;
		const r = 0.13 + row * 0.018;
		const n = 9 + row;
		for (let i = 0; i < n; i++) {
			const a = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
			const throat = (1 + Math.cos(a)) / 2;
			const len = (0.15 + throat * 0.17 + row * 0.012) * (0.85 + rng.next() * 0.3);
			c.detail(...spike([Math.sin(a) * r, y, Math.cos(a) * r * 1.08], [Math.sin(a) * 0.55, -1, Math.cos(a) * 0.55 + 0.1], len, 0.062, RUFF, throat > 0.35 ? RUFF_TIP : COAT_TOP, 0.55));
		}
	}
	// A dark mane down the nape.
	for (let i = 0; i < 7; i++) c.detail(...spike([(i % 2 ? 0.02 : -0.02), 0.66 - i * 0.095, -0.12 - i * 0.012], [0, 0.1, -1], 0.17, 0.05, COAT_DARK, COAT, 0.8));
	return c.build('art:stag:neck', RIM.stag);
}

function stagHead(seed: number): Limb {
	const c = new Creature(seed);
	face(c, { coat: COAT, top: COAT_TOP, pale: BELLY, long: 1, eye: 0.052 });
	for (const s of [-1, 1]) {
		// Heavy brow, and ears laid out and back.
		c.detail(tapered([[s * 0.05, 0.14, 0.24], [s * 0.12, 0.155, 0.17], [s * 0.17, 0.11, 0.06]], 0.032, 0.022, 3, 5), { color: COAT_DARK, top: COAT });
		ear(c, s, 0.27, COAT, COAT_TOP, 0xb08a68);
	}
	// A greybeard's chin, and a cap of moss and leaves round the antlers' roots.
	for (let i = 0; i < 6; i++) c.detail(...spike([(i % 3 - 1) * 0.045, -0.12, 0.32 - i * 0.045], [(i % 3 - 1) * 0.15, -1, -0.15], 0.17 + (i % 2) * 0.05, 0.036, 0xa89070, 0xf0e6d0, 0.7));
	c.detail(lumpy(new SphereGeometry(0.14, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0, 0.14, -0.03], scale: [1, 0.55, 1.05] });
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2;
		c.detail(...spike([Math.sin(a) * 0.1, 0.16, -0.03 + Math.cos(a) * 0.1], [Math.sin(a), 0.35, Math.cos(a)], 0.12, 0.04, FERN, FERN_TIP, 0.4));
	}
	// Bramble winding up each beam, with leaves, berries and a rag of moss hanging from the crown.
	for (const s of [-1, 1]) {
		const at = (t: number): Point => along(BEAM, t).map((v, k) => (k === 0 ? v * s : v)) as Point;
		const vine: Point[] = [];
		for (let i = 0; i <= 9; i++) {
			const [x, y, z] = at(0.04 + i * 0.078);
			const a = i * 1.9;
			vine.push([x + Math.cos(a) * 0.052, y, z + Math.sin(a) * 0.052]);
		}
		c.detail(tapered(vine, 0.016, 0.009, 15, 3), { color: VINE, top: PALETTE.bramble });
		vine.slice(1).forEach((p, i) => {
			c.detail(...spike(p, [Math.cos(i * 2.4), 0.5, Math.sin(i * 2.4)], 0.095, 0.036, FERN, FERN_TIP, 0.35));
			if (i % 3 === 1) c.detail(new OctahedronGeometry(0.022, 0), { color: PALETTE.mushroom, at: [p[0], p[1] - 0.03, p[2] + 0.02] });
		});
		for (const t of [0.45, 0.6, 0.72]) {
			const [x, y, z] = at(t);
			c.detail(...spike([x, y - 0.02, z], [0, -1, -0.05], 0.12 + t * 0.12, 0.035, PALETTE.moss, PALETTE.leafDark, 0.5));
		}
	}
	return c.build('art:stag:head', RIM.stag);
}

/** The right antler's main beam: out and back, then round to the front like cupped hands. */
const BEAM: Point[] = [[0.07, 0.13, -0.02], [0.2, 0.34, -0.12], [0.42, 0.55, -0.17], [0.58, 0.8, -0.08], [0.56, 1.02, 0.08]];

/** A point `t` of the way along a polyline of evenly weighted spans. */
function along(line: Point[], t: number): Point {
	const f = Math.min(line.length - 1.001, Math.max(0, t * (line.length - 1)));
	const a = line[Math.floor(f)]!;
	const b = line[Math.floor(f) + 1]!;
	const k = f - Math.floor(f);
	return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function stagAntlers(seed: number): Limb {
	const c = new Creature(seed);
	for (const s of [-1, 1]) {
		c.mass(tapered(BEAM.map((p) => flip(p, s)), 0.052, 0.012, 8, 6), { color: BONE, top: BONE_TIP });
		// The rough burr at the root.
		c.detail(lumpy(new CylinderGeometry(0.07, 0.078, 0.05, 7), 0.2, seed), { color: BONE, top: BONE_TIP, at: [s * 0.075, 0.14, -0.02], rot: [0, 0, -s * 0.5] });
		const tines: [Point[], number][] = [
			[[[0.09, 0.18, -0.03], [0.16, 0.25, 0.14], [0.15, 0.4, 0.26]], 0.034],
			[[[0.22, 0.36, -0.12], [0.3, 0.42, 0.06], [0.28, 0.57, 0.15]], 0.032],
			[[[0.42, 0.55, -0.17], [0.55, 0.57, -0.06], [0.66, 0.7, 0.02]], 0.03],
			[[[0.36, 0.5, -0.16], [0.4, 0.64, -0.3], [0.44, 0.82, -0.32]], 0.028],
			[[[0.57, 0.78, -0.09], [0.71, 0.88, -0.1], [0.78, 1.03, -0.05]], 0.028],
			[[[0.58, 0.84, -0.06], [0.5, 0.98, -0.18], [0.47, 1.12, -0.17]], 0.026],
		];
		for (const [line, r] of tines) c.mass(tapered(line.map((p) => flip(p, s)), r, 0.005, 4, 4), { color: BONE, top: BONE_TIP });
		eye(c, s, 0.05);
	}
	return c.build('art:stag:antlers', RIM.stag * 0.7);
}

function fawnTorso(seed: number): Limb {
	const c = new Creature(seed);
	const barrel: Section[] = [
		[-0.9, 0.12, 0.08, 0.08, 0.1],
		[-0.8, 0.09, 0.2, 0.18, 0.2],
		[-0.6, 0.06, 0.27, 0.26, 0.28],
		[-0.3, 0.04, 0.23, 0.25, 0.21],
		[0.02, 0.03, 0.25, 0.25, 0.25],
		[0.32, 0.03, 0.28, 0.27, 0.32],
		[0.58, 0.06, 0.26, 0.28, 0.32],
		[0.76, 0.1, 0.18, 0.21, 0.25],
		[0.86, 0.12, 0.08, 0.1, 0.12],
	];
	c.mass(lumpy(loft(barrel, 10), 0.025, seed), { color: FAWN, top: FAWN_TOP });
	c.detail(loft([[-0.55, -0.1, 0.1, 0.08, 0.13], [-0.1, -0.09, 0.17, 0.08, 0.15], [0.4, -0.12, 0.18, 0.08, 0.19], [0.74, -0.04, 0.08, 0.08, 0.13]], 8), { color: FAWN_BELLY, top: FAWN });
	for (const s of [-1, 1]) {
		c.mass(lumpy(new IcosahedronGeometry(0.22, 1), 0.05, seed + 1), { color: FAWN, top: FAWN_TOP, at: [s * 0.17, 0.02, -0.57], rot: [0.25, 0, 0], scale: [0.72, 1.15, 1.05] });
		c.mass(lumpy(new IcosahedronGeometry(0.19, 1), 0.05, seed + 2), { color: FAWN, top: FAWN_TOP, at: [s * 0.17, 0.05, 0.48], rot: [-0.3, 0, 0], scale: [0.72, 1.3, 0.95] });
	}
	// Dapples in broken rows down each side of a darker spine.
	for (const s of [-1, 1]) {
		for (let row = 0; row < 3; row++) {
			for (let i = 0; i < 6 - row; i++) {
				const z = -0.62 + row * 0.09 + i * 0.21 + (c.rng.next() - 0.5) * 0.05;
				const a = 0.42 + row * 0.42;
				const [w, up, y] = skinAt(barrel, z);
				c.detail(new OctahedronGeometry(0.046 - row * 0.005, 0), { color: SPOT, tint: 0.03, at: [s * Math.sin(a) * w * 0.99, y + Math.cos(a) * up * 0.99, z], rot: [0, 0, -s * a], scale: [1, 0.5, 1.35] });
			}
		}
	}
	for (let i = 0; i < 9; i++) c.detail(...spike([0, 0.28, 0.5 - i * 0.14], [0, 0.12, -1], 0.19, 0.04, FAWN_DARK, FAWN, 0.5));
	// The tail is up, a white flag: it is warier than the stag was.
	for (const [x, l] of [[0, 0.33], [-0.05, 0.26], [0.05, 0.26]] as const) c.detail(...spike([x, 0.17, -0.82], [x * 4, 1, -0.3], l, 0.065, FAWN_BELLY, 0xffffff, 0.8));
	c.detail(...spike([0, 0.18, -0.77], [0, 1, -0.3], 0.25, 0.06, FAWN, FAWN_TOP, 0.7));
	for (const s of [-1, 1]) for (let i = 0; i < 2; i++) c.detail(...spike([s * (0.05 + i * 0.04), 0.1 - i * 0.07, -0.86], [s * 0.3, -1, -0.5], 0.15, 0.05, FAWN_BELLY, 0xffffff, 0.6));
	return c.build('art:fawn:torso', RIM.fawn);
}

/** Half width, height above the centre, and the centre's height of a loft at `z`. */
function skinAt(sections: Section[], z: number): [number, number, number] {
	const i = Math.max(1, sections.findIndex((s) => s[0] >= z));
	const a = sections[i - 1]!;
	const b = sections[i]!;
	const k = (z - a[0]) / (b[0] - a[0]);
	return [a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[1] + (b[1] - a[1]) * k];
}

function fawnNeck(seed: number): Limb {
	const c = new Creature(seed);
	const skin = loft([[-0.14, 0.0, 0.15, 0.15, 0.17], [0.05, 0.0, 0.16, 0.15, 0.19], [0.3, 0.01, 0.115, 0.115, 0.125], [0.74, 0.01, 0.095, 0.1, 0.09]], 9).rotateX(-Math.PI / 2);
	c.mass(lumpy(skin, 0.025, seed), { color: FAWN, top: FAWN_TOP });
	// Pale throat and downy chest.
	for (let i = 0; i < 9; i++) c.detail(...spike([((i % 3) - 1) * 0.055, 0.5 - i * 0.055, 0.09 + i * 0.008], [((i % 3) - 1) * 0.2, -1, 0.3], 0.15, 0.045, FAWN_BELLY, SPOT, 0.55));
	for (let i = 0; i < 5; i++) c.detail(...spike([0, 0.62 - i * 0.11, -0.09 - i * 0.008], [0, 0.1, -1], 0.1, 0.034, COAT, FAWN_TOP, 0.8));
	// A collar of bramble, thorns out: the forest looking after its own.
	for (const [phase, y] of [[0, 0.1], [2.1, 0.14]] as const) {
		const ring: Point[] = [];
		for (let i = 0; i <= 12; i++) {
			const a = phase + (i / 12) * Math.PI * 2;
			ring.push([Math.sin(a) * 0.185, y + Math.sin(a * 3) * 0.03 - Math.cos(a) * 0.05, Math.cos(a) * 0.2]);
		}
		c.detail(tapered(ring, 0.021, 0.019, 13, 3), { color: VINE, top: PALETTE.bramble });
		for (let i = 0; i < 12; i++) {
			const [x, py, z] = ring[i]!;
			const leaf = i % 2 === 0;
			c.detail(...spike([x, py, z], [x * 5, leaf ? 0.5 : 0.15, z * 5], leaf ? 0.12 : 0.075, leaf ? 0.042 : 0.014, leaf ? FERN : PALETTE.thorn, leaf ? FERN_TIP : 0xe0b890, leaf ? 0.4 : 1));
		}
	}
	for (const a of [0.4, -0.7, 2.6]) flower(c, [Math.sin(a) * 0.2, 0.12, Math.cos(a) * 0.215]);
	return c.build('art:fawn:neck', RIM.fawn);
}

function fawnHead(seed: number): Limb {
	const c = new Creature(seed);
	face(c, { coat: FAWN, top: FAWN_TOP, pale: FAWN_BELLY, long: 0.82, eye: 0.068 });
	for (const s of [-1, 1]) {
		ear(c, s, 0.37, FAWN, FAWN_TOP, 0xf0c0a0);
		c.detail(tapered([[s * 0.05, 0.16, 0.2], [s * 0.12, 0.165, 0.14], [s * 0.165, 0.12, 0.05]], 0.02, 0.014, 3, 4), { color: COAT });
	}
	for (let i = 0; i < 5; i++) c.detail(...spike([(i - 2) * 0.03, 0.17, 0.04], [(i - 2) * 0.12, 0.6, -0.8], 0.13, 0.034, COAT, FAWN_TOP, 0.7));
	return c.build('art:fawn:head', RIM.fawn);
}

/** Two velvet nubs: its antlers have barely started. */
function fawnNubs(seed: number): Limb {
	const c = new Creature(seed);
	for (const s of [-1, 1]) {
		c.mass(tapered([[s * 0.07, 0.13, -0.02], [s * 0.1, 0.22, -0.04], [s * 0.115, 0.31, 0]], 0.036, 0.018, 4, 6), { color: BONE, top: BONE_TIP });
		c.detail(tapered([[s * 0.1, 0.22, -0.04], [s * 0.12, 0.27, 0.03]], 0.018, 0.008, 2, 5), { color: BONE, top: BONE_TIP });
		eye(c, s, 0.06);
	}
	return c.build('art:fawn:nubs', RIM.fawn * 0.7);
}

interface Face {
	coat: number;
	top: number;
	pale: number;
	/** Muzzle length, against the stag's. */
	long: number;
	/** Eye socket radius. */
	eye: number;
}

/** Skull, muzzle, jaw and eye sockets, the crown at about y 0.17 and the nose at z 0.55 for the stag. */
function face(c: Creature, { coat, top, pale, long, eye: socket }: Face): void {
	const z = (v: number) => (v > 0.1 ? 0.1 + (v - 0.1) * long : v);
	c.mass(
		loft([[-0.17, 0.02, 0.09, 0.1, 0.1], [-0.07, 0.02, 0.155, 0.15, 0.15], [0.08, 0.02, 0.155, 0.15, 0.14], [z(0.22), -0.01, 0.11, 0.12, 0.1], [z(0.38), -0.05, 0.082, 0.085, 0.07], [z(0.5), -0.06, 0.082, 0.075, 0.06], [z(0.56), -0.06, 0.05, 0.05, 0.04]], 10),
		{ color: coat, top },
	);
	// Pale muzzle and jaw, a dark nose with nostrils, and the line of the mouth.
	c.detail(loft([[0.02, -0.08, 0.09, 0.04, 0.07], [z(0.3), -0.11, 0.075, 0.04, 0.045], [z(0.5), -0.11, 0.062, 0.03, 0.03]], 8), { color: pale, top: coat });
	c.detail(loft([[z(0.42), -0.05, 0.088, 0.045, 0.05], [z(0.52), -0.06, 0.086, 0.05, 0.05], [z(0.57), -0.06, 0.05, 0.035, 0.035]], 8), { color: pale });
	c.detail(lumpy(new SphereGeometry(0.05, 6, 4), 0.05, 1), { color: NOSE, top: 0x54423c, at: [0, -0.03, z(0.57)], scale: [1.15, 0.8, 0.7] });
	for (const s of [-1, 1]) {
		c.detail(new OctahedronGeometry(0.014, 0), { color: 0x0c0808, at: [s * 0.032, -0.035, z(0.57) + 0.032] });
		c.detail(new SphereGeometry(socket, 6, 4), { color: NOSE, at: [s * 0.118, 0.07, 0.15], scale: [0.6, 0.85, 1.1] });
		// Cheekbone.
		c.detail(new IcosahedronGeometry(0.075, 0), { color: coat, top, at: [s * 0.095, -0.03, 0.1], scale: [0.7, 0.8, 1.3] });
	}
}

/** The lit part of an eye, over the socket `face` leaves. */
function eye(c: Creature, s: number, r: number): void {
	c.detail(new OctahedronGeometry(r * 0.8, 1), { color: EYE, tint: 0, at: [s * 0.135, 0.078, 0.165], scale: [0.6, 0.75, 1] });
}

/** A leaf-shaped ear held out to the side, darker at the rim, pink inside. */
function ear(c: Creature, s: number, length: number, coat: number, top: number, inside: number): void {
	const out: Point = [s * 0.95, 0.32, -0.22];
	const at = (t: number): Point => [s * 0.12 + out[0] * length * t, 0.09 + out[1] * length * t, -0.06 + out[2] * length * t];
	c.mass(new OctahedronGeometry(1, 1), { color: coat, top, at: at(0.55), rot: [0, s * 0.23, s * 0.32], scale: [length * 0.52, length * 0.24, 0.035] });
	const [x, y, z] = at(0.52);
	c.detail(new OctahedronGeometry(1, 1), { color: inside, at: [x + s * 0.004, y, z + 0.018], rot: [0, s * 0.23, s * 0.32], scale: [length * 0.38, length * 0.14, 0.03] });
}

/** An arching frond with leaflets down both sides, rooted at `at`. */
function fern(c: Creature, at: Point, yaw: number, length: number): void {
	const sx = Math.sin(yaw);
	const sz = Math.cos(yaw);
	const p = (t: number): Point => [at[0] + sx * length * t, at[1] + length * (0.95 * t - 0.75 * t * t), at[2] + sz * length * t];
	c.detail(tapered([p(0), p(0.5), p(1)], 0.012, 0.004, 4, 3), { color: FERN });
	for (let i = 1; i <= 5; i++) {
		const t = i / 6;
		for (const s of [-1, 1]) c.detail(...spike(p(t), [sz * s + sx * 0.6, 0.15, -sx * s + sz * 0.6], length * 0.38 * (1.15 - t), 0.03, FERN, FERN_TIP, 0.35));
	}
}

function flower(c: Creature, at: Point): void {
	c.detail(new OctahedronGeometry(0.032, 0), { color: 0xf8f4e8, at, scale: [1.3, 0.6, 1.3] });
	c.detail(new OctahedronGeometry(0.015, 0), { color: 0xf0c040, at: [at[0], at[1] + 0.018, at[2]] });
}

interface LegLook {
	coat: number;
	top: number;
	/** Cannon and fetlock. */
	shin: number;
	/** Thickness against the stag's. */
	girth: number;
	rim: number;
	/** Long hair over the hooves. */
	feathered: boolean;
}
const STAG_LEG: LegLook = { coat: COAT, top: COAT_TOP, shin: COAT_DARK, girth: 1, rim: RIM.stag, feathered: true };
const FAWN_LEG: LegLook = { coat: FAWN, top: FAWN_TOP, shin: 0x8a5630, girth: 0.78, rim: RIM.fawn, feathered: false };

function foreleg(s: number, l: LegLook, seed: number): { upper: Limb; lower: Limb } {
	const g = l.girth;
	const [, ky, kz] = DEER.foreKnee;
	const upper = new Creature(seed);
	upper.mass(tapered([[-s * 0.03, 0.1, 0], [0, -0.14, -0.04], [0, -0.34, 0], [0, ky, kz]], 0.15 * g, 0.056 * g, 5, 7), { color: l.coat, top: l.top });
	const lower = new Creature(seed + 1);
	lower.mass(lumpy(new IcosahedronGeometry(0.072 * g, 0), 0.05, seed), { color: l.coat, top: l.top, scale: [0.95, 1.15, 1] });
	lower.mass(tapered([[0, 0, 0], [0, -0.22, -0.005], [0, -0.42, 0]], 0.05 * g, 0.04 * g, 2, 6), { color: l.shin, top: l.coat });
	hoof(lower, -0.42, 0, -1.1 - ky, l, seed);
	return { upper: upper.build('art:deer:foreleg', l.rim), lower: lower.build('art:deer:shin', l.rim) };
}

function hindleg(s: number, l: LegLook, seed: number): { upper: Limb; lower: Limb } {
	const g = l.girth;
	const [, hy, hz] = DEER.hock;
	const upper = new Creature(seed);
	// A heavy thigh to the stifle, then back down the gaskin to the hock.
	upper.mass(tapered([[-s * 0.02, 0.12, -0.02], [s * 0.01, -0.1, 0.05], [0, -0.28, 0.02], [0, hy, hz]], 0.2 * g, 0.054 * g, 6, 7), { color: l.coat, top: l.top });
	const lower = new Creature(seed + 1);
	lower.mass(lumpy(new IcosahedronGeometry(0.07 * g, 0), 0.05, seed), { color: l.coat, top: l.top, at: [0, 0.01, -0.012], scale: [0.85, 1.1, 1.15] });
	lower.mass(tapered([[0, 0, 0], [0, -0.22, 0.03], [0, -0.42, 0.06]], 0.05 * g, 0.041 * g, 2, 6), { color: l.shin, top: l.coat });
	hoof(lower, -0.42, 0.06, -1.1 - hy, l, seed);
	return { upper: upper.build('art:deer:thigh', l.rim), lower: lower.build('art:deer:hock', l.rim) };
}

/** Fetlock, pastern and a cloven hoof from the shin's end at (`y`, `z`) down to `floor`. */
function hoof(c: Creature, y: number, z: number, floor: number, l: LegLook, seed: number): void {
	const g = l.girth;
	const h = 0.085;
	c.mass(new IcosahedronGeometry(0.055 * g, 0), { color: l.shin, top: l.coat, at: [0, y, z] });
	c.mass(tapered([[0, y, z], [0, floor + h * 0.7, z + 0.04]], 0.043 * g, 0.05 * g, 1, 6), { color: l.shin });
	for (const s of [-1, 1]) {
		c.detail(lumpy(new CylinderGeometry(0.034 * g, 0.05 * g, h, 5), 0.04, seed), { color: HOOF, top: HOOF_TOP, at: [s * 0.032 * g, floor + h / 2, z + 0.055], rot: [-0.22, 0, 0], scale: [0.72, 1, 1.45] });
		c.detail(...spike([s * 0.025, floor + h + 0.02, z - 0.03], [s * 0.3, -1, -0.8], 0.05, 0.018, HOOF, HOOF_TOP));
	}
	if (!l.feathered) return;
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		c.detail(...spike([Math.sin(a) * 0.035, y + 0.015, z + Math.cos(a) * 0.035], [Math.sin(a) * 0.4, -1, Math.cos(a) * 0.4 - 0.1], 0.13, 0.034, l.shin, RUFF_TIP, 0.6));
	}
}
