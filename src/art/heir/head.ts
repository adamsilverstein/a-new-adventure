import { IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { type Body, FAMILY } from './body';
import { lock, loft, type Point, smooth, tube } from './shapes';
import { shade, type Skin } from './skin';

const EYE_WHITE = 0xf4ead6;

const bump = (dx: number, dy: number, r: number) => Math.exp(-(dx * dx + dy * dy) / (r * r));

/** The face, as the skull's surface in a unit direction (head radii from the head's centre): brow, sockets, cheekbones and chin. `taper` is how far it draws in at the jaw. */
function skull(x: number, y: number, z: number, taper: number): Point {
	const jaw = smooth(-0.05, -0.95, y);
	const front = smooth(0.2, 0.85, z);
	let X = x * 0.92 * (1 - taper * jaw);
	let Y = y * 1.06;
	let Z = z;
	// Flatten the face a little, and lift the jaw towards the neck.
	Z -= 0.09 * front;
	if (z < 0 && y < -0.4) Y *= 0.86;
	for (const s of [-1, 1]) {
		Z -= 0.11 * front * bump(x - s * 0.36, y - 0.08, 0.2);
		const cheek = bump(x - s * 0.52, y + 0.22, 0.22) * front;
		X += s * 0.05 * cheek;
		Z += 0.06 * cheek;
	}
	Z += 0.06 * front * Math.exp(-(((y - 0.32) / 0.12) ** 2)) * smooth(0.75, 0.5, Math.abs(x));
	const chin = bump(x, y + 0.8, 0.32) * smooth(0, 0.4, z);
	Z += 0.17 * chin;
	Y -= 0.05 * chin;
	return [X, Y, Z];
}

/** Head, face, hair and beard. The hair is the age signal from above: a mop or crop, a tied-back mane, a bald crown in a white ring. */
export function addHead(skin: Skin, p: Body): void {
	const hr = p.headR;
	const { rng } = skin;
	const flesh = p.colors.skin;
	const hair = p.colors.hair;
	const old = p.age === 'old';
	const young = p.age === 'young';
	const { face: f } = p;
	const bearded = p.beard !== 'none' && p.beard !== 'moustache';
	/** From head units (radii from the head's centre) to the Head bone's space. */
	const at = (x: number, y: number, z: number): Point => [x * f.wide * hr, (y * f.tall + 0.95) * hr, z * hr + 0.01];
	const centre = at(0, 0, 0);

	const face = new IcosahedronGeometry(1, 4);
	const pos = face.getAttribute('position');
	const covered = p.hair !== 'ring';
	for (let i = 0; i < pos.count; i += 3) {
		// No skull under a full head of hair: those faces collapse and are dropped.
		const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
		const z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
		const hidden = covered && y > 0.15 && y > 0.72 + z * 0.75;
		for (let k = i; k < i + 3; k++) pos.setXYZ(k, ...(hidden ? centre : at(...skull(pos.getX(k), pos.getY(k), pos.getZ(k), f.taper))));
	}
	const blush = shade(flesh, 0.9);
	skin.add(face, {
		bone: 'Head',
		color: flesh,
		tint: 0.025,
		paint: (X, Y, Z) => {
			const x = X / hr / f.wide;
			const y = (Y / hr - 0.95) / f.tall;
			const z = (Z - 0.01) / hr;
			// The beard's root is painted on the jaw, so no skin shows between its locks.
			if (bearded && z > 0.05 && y < -0.28 - 0.3 * smooth(0.55, 0.2, Math.abs(x)) * (y > -0.62 ? 1 : 0)) return shade(hair, 0.8);
			return Math.abs(Math.abs(x) - 0.5) < 0.17 && Math.abs(y + 0.2) < 0.16 && z > 0.4 ? blush : undefined;
		},
	});

	// The family nose: long and high-bridged, its tip drooping over the lip, on some more than on others.
	const long = (FAMILY.nose / 0.8) * f.nose;
	const tip = (y: number) => f.droop * smooth(0.1, -0.36, y);
	const nose = [[0.32, 0.84, 0.06, 0.07], [0.08, 0.86, 0.085, 0.15], [-0.12, 0.88, 0.12, 0.25], [-0.26, 0.9, 0.165, 0.34], [-0.36, 0.9, 0.14, 0.29], [-0.4, 0.86, 0.08, 0.14]] as const;
	skin.add(loft(nose.map(([y, z, rx, rz]) => ({ y: ((y - tip(y)) * f.tall + 0.95) * hr, rx: rx * f.broad * hr, rz: rz * long * hr, z: z * hr + 0.01 })), 6, true), { bone: 'Head', color: shade(flesh, 0.93), top: flesh, tint: 0.02 });
	const eye = (young ? 1.2 : old ? 0.9 : 1) * f.eyes;
	for (const s of [-1, 1]) {
		skin.add(new OctahedronGeometry(hr * 0.09, 1), { bone: 'Head', color: shade(flesh, 0.9), at: at(s * 0.14 * f.broad, -0.3 - f.droop * 0.7, 0.98), scale: [0.8 * f.broad, 0.75, 1.3 * f.nose] });
		// Eye, iris and a heavy upper lid.
		skin.add(new SphereGeometry(hr, 8, 5), { bone: 'Head', color: EYE_WHITE, tint: 0, at: at(s * 0.35, 0.07, 0.79), scale: [0.16 * eye, 0.12 * eye, 0.09] });
		skin.add(new OctahedronGeometry(hr, 1), { bone: 'Head', color: f.iris, tint: 0, at: at(s * 0.34, 0.06, 0.85), scale: [0.082 * eye, 0.095 * eye, 0.05] });
		skin.add(tube([at(s * 0.17, 0.09, 0.84), at(s * 0.33, 0.07 + 0.1 * eye, 0.89), at(s * 0.54, 0.05, 0.75)], [0.03, 0.045, 0.03].map((r) => r * hr), 4), { bone: 'Head', color: shade(flesh, 0.78) });
		// The family brow: straight and heavy, angled up at the outer end.
		const b = p.brow * f.heavy;
		const up = f.slant;
		skin.add(tube([at(s * 0.12, young ? 0.32 : 0.27, 0.93), at(s * 0.34, young ? 0.36 : 0.33, 0.95), at(s * 0.52, 0.38 + up, 0.84), at(s * 0.64, 0.36 + up * 1.4, 0.7)], [0.05, 0.075, 0.06, 0.02].map((r) => r * hr * b), 4), { bone: 'Head', color: shade(hair, old ? 1 : 0.8) });
		// Ear: a rim round a shaded bowl.
		skin.add(new SphereGeometry(hr, 6, 4), { bone: 'Head', color: shade(flesh, 0.8), at: at(s * 0.89, -0.03, -0.05), scale: [0.06, 0.2, 0.14] });
		skin.add(tube([at(s * 0.86, -0.22, 0.06), at(s * 0.95, -0.17, -0.06), at(s * 1.0, 0.03, -0.19), at(s * 0.97, 0.17, -0.1), at(s * 0.88, 0.13, 0.06)], [0.05, 0.055, 0.05, 0.05, 0.035].map((r) => r * hr), 4), { bone: 'Head', color: flesh });
		if (old) {
			// Crow's feet and bags under the eyes.
			skin.add(tube([at(s * 0.2, -0.08, 0.86), at(s * 0.36, -0.12, 0.88), at(s * 0.52, -0.06, 0.78)], [0.015, 0.03, 0.015].map((r) => r * hr), 3), { bone: 'Head', color: shade(flesh, 0.75) });
		}
	}
	if (old) for (const y of [0.52, 0.64]) skin.add(tube([at(-0.34, y - 0.02, 0.76 - (y - 0.52) * 0.7), at(0, y + 0.02, 0.87 - (y - 0.52) * 0.8), at(0.34, y - 0.02, 0.76 - (y - 0.52) * 0.7)], [0.012, 0.026, 0.012].map((r) => r * hr), 3), { bone: 'Head', color: shade(flesh, 0.78) });
	// Mouth: a set line with a lower lip, turned up at the ends in the young.
	const smile = young ? 0.06 : 0.015;
	skin.add(tube([at(-0.24, -0.52 + smile, 0.78), at(0, -0.54, 0.91), at(0.24, -0.52 + smile, 0.78)], [0.015, 0.04, 0.015].map((r) => r * hr), 4), { bone: 'Head', color: 0x7a3a2c });
	if (!bearded) skin.add(tube([at(-0.14, -0.62, 0.82), at(0, -0.63, 0.89), at(0.14, -0.62, 0.82)], [0.02, 0.045, 0.02].map((r) => r * hr), 4), { bone: 'Head', color: shade(flesh, 0.82) });

	/** A point over the scalp: `a` round from the front, `b` down from the crown, `lift` clear of the skull. */
	const scalp = (a: number, b: number, lift: number): Point => {
		const r = 1.03 + lift;
		return at(Math.sin(b) * Math.sin(a) * 0.95 * r, Math.cos(b) * 1.07 * r, Math.sin(b) * Math.cos(a) * 1.02 * r);
	};
	const jitter = (by: number) => (rng.next() * 2 - 1) * by;
	const strand = (points: Point[], width: number, thick = 0.09, tip = 0.08) => {
		const last = points.length - 1;
		const widths = points.map((_, i) => width * hr * (i === last ? tip : i === 0 ? 0.6 : 1 - 0.35 * (i / last) ** 2));
		skin.add(lock(points, widths, thick * hr, centre), { bone: 'Head', color: shade(hair, 0.86 + rng.next() * 0.26) });
	};
	/** A lock lying from `b0` to `b1` down the scalp, its tip `flick` clear of the head and drifting round by `drift`. */
	const comb = (a: number, b0: number, b1: number, width: number, flick: number, drift = 0, lift = 0.03, tip = 0.08) =>
		strand([0, 0.3, 0.6, 0.85, 1].map((t) => scalp(a + drift * t * t, b0 + (b1 - b0) * t, lift + 0.05 * Math.sin(t * Math.PI) + flick * t ** 3)), width, 0.09, tip);
	/** How far down the hair hangs at `a`: short over the brow, longer at the sides, longest at the nape. */
	const fall = (a: number, brow: number, side: number, nape: number) => {
		const away = Math.abs(a) / Math.PI;
		return away < 0.5 ? brow + (side - brow) * smooth(0.12, 0.42, away) : side + (nape - side) * smooth(0.5, 1, away);
	};
	/** From under the nose out over the corners of the mouth, `l` times as wide as under a short beard. */
	const moustache = (l: number) => {
		for (const s of [-1, 1]) strand([at(0, -0.4, 0.98), at(s * 0.17 * l, -0.41, 1.0), at(s * 0.34 * l, -0.52, 0.88), at(s * 0.46 * l, -0.52 - 0.17 * l, 0.72)], 0.1 * l, 0.1);
	};
	const cap = (to: number) => skin.add(new SphereGeometry(hr * 1.02, 12, 5, 0, Math.PI * 2, 0, to), { bone: 'Head', color: shade(hair, 0.7), at: centre, rot: [-0.4, 0, 0], scale: [0.95 * f.wide, 1.07 * f.tall, 1.03] });

	if (p.hair === 'mop') {
		// A shock of hair from a whorl at the crown, every end its own way.
		cap(1.38);
		for (let i = 0; i < 17; i++) {
			const a = (i / 17) * Math.PI * 2 - Math.PI;
			comb(a, 0.75, fall(a, 1.2, 1.55, 2.05) + jitter(0.1), 0.24, 0.16 + rng.next() * 0.14, jitter(0.25));
		}
		for (let i = 0; i < 11; i++) comb((i / 11) * Math.PI * 2 + 0.2, 0.08, 1.02 + jitter(0.14), 0.26, 0.18 + rng.next() * 0.16, 0.45 + jitter(0.2), 0.09);
		for (const [a, lean] of [[0.4, 0.5], [-0.9, 0.55], [2.4, 0.6]] as const) strand([scalp(a, 0.1, 0.05), scalp(a, 0.2, 0.2), scalp(a, lean, 0.36)], 0.15);
	} else if (p.hair === 'crop') {
		// Short and neat: rows of locks laid like tiles, the front brushed up.
		cap(1.32);
		for (let i = 0; i < 18; i++) {
			const a = (i / 18) * Math.PI * 2 - Math.PI;
			comb(a, 0.85, fall(a, 0.98, 1.45, 2.0) + jitter(0.06), 0.2, 0.03, jitter(0.15), 0.02, 0.35);
		}
		for (let i = 0; i < 14; i++) {
			const a = ((i + 0.5) / 14) * Math.PI * 2 - Math.PI;
			comb(a, 0.4, fall(a, 0.86, 1.15, 1.4) + jitter(0.08), 0.21, 0.05, 0.15 + jitter(0.1), 0.05, 0.35);
		}
		for (let i = 0; i < 6; i++) comb((i / 6) * Math.PI * 1.4 + 1.1, 0.05, 0.85, 0.22, 0.06, 0.3, 0.08);
		// The front brushed up and back.
		for (let i = -2; i <= 2; i++) strand([scalp(i * 0.27, 0.95, 0.03), scalp(i * 0.27, 0.8, 0.17), scalp(i * 0.3, 0.5, 0.21), scalp(i * 0.36 + 0.1, 0.12, 0.13)], 0.19, 0.12);
	} else if (p.hair === 'curls') {
		// A thick head of curls, each its own size.
		cap(1.38);
		for (const [row, b, r] of [[1, 0.12, 0.34], [7, 0.46, 0.31], [11, 0.82, 0.29], [15, 1.16, 0.26], [13, 1.5, 0.27], [8, 1.84, 0.27]] as const) {
			for (let i = 0; i < row; i++) {
				const a = ((i + (row % 2) / 2) / row) * Math.PI * 2 + jitter(0.12);
				// Off the brow, and only at the back further down.
				if (b > 1 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < (b - 0.4) * 1.05) continue;
				const size = hr * r * (0.9 + rng.next() * 0.25);
				skin.add(new OctahedronGeometry(size, 1), { bone: 'Head', color: shade(hair, 0.84 + rng.next() * 0.28), at: scalp(a, b, 0.02), rot: [rng.next() * 3, rng.next() * 3, 0] });
			}
		}
	} else if (p.hair === 'loose') {
		// Parted over the brow and hanging to the shoulders.
		cap(1.3);
		for (const s of [-1, 1]) {
			for (let i = 0; i < 9; i++) {
				const a = s * (0.5 + i * 0.31);
				const back = smooth(1.2, 2.6, Math.abs(a));
				const low = -0.95 - 0.35 * back + jitter(0.08);
				const [x, , z] = [Math.sin(a) * 1.02, 0, Math.cos(a) * 1.02];
				const front = Math.min(z, 0.42);
				strand([at(s * 0.05, 1.1, 0.42 - i * 0.12), at(x * 0.62, 0.98, z * 0.62), at(x * 1.04, 0.42, Math.min(z, 0.72) * 1.05), at(x * 1.05, -0.2, front * 1.05), at(x * 1.02, low * 0.7, front - 0.06), at(x * 0.95 + jitter(0.06), low, front - 0.12)], 0.24, 0.1, 0.3);
			}
		}
		for (let i = 0; i < 4; i++) strand([at(0, 1.13, 0.1 - i * 0.2), at(jitter(0.2), 1.0, -0.55 - i * 0.1), at((i - 1.5) * 0.25, 0.35, -1.12), at((i - 1.5) * 0.28, -0.6, -1.12), at((i - 1.5) * 0.26, -1.2, -1.0)], 0.26, 0.1, 0.3);
	} else if (p.hair === 'tied' || p.hair === 'braid') {
		// Combed back from the hairline to a tail, held in a band of the family red.
		cap(1.28);
		const tie = [0, 0.12, -1.12] as const;
		for (let i = 0; i < 17; i++) {
			const a = (i / 16 - 0.5) * 4.4;
			const b = fall(a, p.hair === 'braid' ? 1.08 : 0.9, 1.4, 1.8);
			const from = [Math.sin(b) * Math.sin(a), Math.cos(b), Math.sin(b) * Math.cos(a)] as const;
			strand(
				[0, 0.2, 0.45, 0.7, 0.88, 1].map((t) => {
					const v = from.map((f, k) => f + (tie[k]! - f) * t);
					// Over the crown, not through it.
					if (Math.abs(a) < 1.3) v[1]! += Math.sin(t * Math.PI) * 0.75 * (1 - Math.abs(a) / 1.5);
					const r = (1.05 + 0.07 * Math.sin(t * Math.PI) + (i % 2) * 0.03) / Math.hypot(...v);
					return at(v[0]! * r * 0.95, v[1]! * r * 1.07, v[2]! * r * 1.03);
				}),
				0.2,
			);
		}
		if (p.hair === 'tied') {
			for (let i = 0; i < 6; i++) {
				const x = (i - 2.5) * 0.09;
				strand([at(x * 0.6, 0.12, -1.1), at(x * 1.5, -0.12, -1.34 - (i % 2) * 0.06), at(x * 1.7, -0.45, -1.38 - (i % 2) * 0.05), at(x * 1.2, -0.85 - (i % 3) * 0.07, -1.28)], 0.12, 0.1);
			}
			skin.add(new TorusGeometry(hr * 0.17, hr * 0.065, 4, 9), { bone: 'Head', color: FAMILY.cape, at: at(0, 0.12, -1.14), rot: [0.5, 0, 0] });
		} else {
			// Plaited, and brought forward over the shoulder.
			const plait = (t: number): Point => [0.34 + 0.4 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5), -0.1 - 1.75 * t, -1.0 + 1.75 * smooth(0.05, 0.75, t)];
			for (let i = 0; i < 9; i++) {
				const [x, y, z] = plait(i / 8);
				const size = hr * (0.2 - 0.008 * i);
				skin.add(new OctahedronGeometry(size, 1), { bone: 'Head', color: shade(hair, i % 2 ? 0.82 : 1.05), at: at(x + (i % 2 ? 0.05 : -0.05), y, z), scale: [1, 1.15, 0.9] });
			}
			const [x, y, z] = plait(1.02);
			skin.add(new TorusGeometry(hr * 0.09, hr * 0.05, 4, 7), { bone: 'Head', color: FAMILY.cape, at: at(x, y - 0.08, z), rot: [Math.PI / 2, 0, 0] });
			strand([at(x, y - 0.1, z), at(x, y - 0.24, z), at(x + 0.03, y - 0.4, z)], 0.1);
		}
		// Two strands have worked loose at the temples.
		for (const s of [-1, 1]) strand([scalp(s * 0.75, 0.95, 0.03), scalp(s * 0.95, 1.2, 0.09), scalp(s * 1.1, 1.55, 0.07), scalp(s * 1.05, 1.8, 0.1)], 0.09);
	} else {
		// Bald on top, a thick white ring round the sides and back.
		for (const [rows, b0, drop, lift] of [[17, 1.2, 0.72, 0.02], [14, 1.05, 0.5, 0.07]] as const) {
			for (let i = 0; i < rows; i++) {
				const a = 1.35 + (i / (rows - 1)) * (Math.PI * 2 - 2.7);
				comb(a, b0 + jitter(0.05), b0 + drop + jitter(0.08), 0.24, 0.14 + rng.next() * 0.1, jitter(0.2), lift);
			}
		}
		// The last few hairs, combed over.
		for (const x of [-0.12, 0.02, 0.15]) strand([at(x, 1.02, -0.4), at(x + 0.03, 1.12, -0.1), at(x + 0.1, 1.08, 0.25)], 0.035, 0.03);
	}

	const flowing = p.beard === 'long';
	if (p.beard !== 'none') moustache(p.beard === 'moustache' ? 1.12 : flowing ? 1.25 : 1);
	if (!bearded) return;
	/** A beard lock from the jaw at `a` round from the chin, hanging `drop` and tapering in by `gather`. */
	const whisker = (a: number, high: number, drop: number, gather: number, width: number, proud: number) => {
		const y = Math.cos(high);
		const n = Math.sqrt(1 - y * y);
		const [x0, y0, z0] = skull(n * Math.sin(a), y, n * Math.cos(a), f.taper);
		const end = x0 * (1 - gather) + jitter(0.03);
		strand(
			[
				at(x0 * 1.0, y0 + 0.08, z0 * 1.0),
				at(x0 * 1.08, y0 - drop * 0.3, z0 + proud),
				at((x0 + end) / 2, y0 - drop * 0.7, z0 + proud * 1.1),
				at(end, y0 - drop, z0 + proud * 0.5),
			],
			width,
			0.1,
			flowing ? 0.08 : 0.45,
		);
	};
	const drop = flowing ? 1.05 : p.beard === 'full' ? 0.46 : 0.24;
	for (let i = 0; i < 11; i++) {
		const a = (i / 10 - 0.5) * 2.7;
		const mid = 1 - Math.abs(a) / 1.35;
		whisker(a, 2.05 + 0.2 * mid, drop * (0.5 + 0.35 * mid), 0.3, 0.17, 0.08);
	}
	for (let i = 0; i < 8; i++) {
		const a = (i / 7 - 0.5) * 1.7;
		const mid = 1 - Math.abs(a) / 0.85;
		whisker(a, 2.3 + 0.12 * mid, drop * (0.7 + 0.45 * mid) + jitter(0.05), flowing ? 0.65 : 0.35, 0.18, flowing ? 0.2 : 0.12);
	}
	if (flowing) for (let i = 0; i < 5; i++) whisker((i / 4 - 0.5) * 0.8, 2.55, drop * (1.1 + 0.3 * (1 - Math.abs(i - 2) / 2)), 0.6, 0.18, 0.08);
}
