import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { folded, type Point } from '../creatures/shapes';
import { lumpy } from '../kit/parts';
import { PALETTE } from '../palette';
import { Figure, type Paint } from './figure';

const SKIN = 0xf0c09c;
const LEATHER = 0x7a5236;
const LEATHER_DARK = 0x45301f;
const LINEN = 0xf2e6d0;
const LINEN_SHADE = 0xd2c0a0;
const SIDES = [-1, 1] as const;

/** Hip height: a child's legs are short, with the head taking up more than a quarter of them. */
const HIP = 0.37;

/** Short breeches and bare shins, down to the ankle. */
function legs(f: Figure, breeches: Paint, knee = 0.24, skin = SKIN): void {
	for (const s of SIDES) {
		const x = s * 0.075;
		f.limb([[x, HIP + 0.02, 0], [x * 1.05, 0.2, 0.012], [x * 1.05, 0.05, 0]], 0.044, 0.031, { color: skin }, 3, 7);
		f.rod([x * 1.05, knee, 0.008], [x * 0.95, HIP + 0.06, 0], 0.064, 0.072, breeches, 8);
		f.ring([x * 1.05, knee, 0.008], [0, 1, 0], 0.056, 0.014, { color: breeches.top ?? breeches.color }, 8);
	}
}

/** Pip: orange tunic, feathered green cap, scuffed knees and a wooden sword, off to the forest one day. */
export function child(): BufferGeometry {
	const f = new Figure(31);
	const tunic = { color: 0xb86420, top: 0xe6943c };

	legs(f, { color: 0x5a4632, top: 0x7a6044 });
	for (const s of SIDES) {
		f.shoe(s * 0.08, 0, 0.86, { color: LEATHER }, LEATHER_DARK);
		f.rod([s * 0.079, 0.05, -0.005], [s * 0.079, 0.13, 0], 0.042, 0.05, { color: LEATHER }, 7);
		f.ring([s * 0.079, 0.13, 0], [0, 1, 0], 0.046, 0.013, { color: 0xa87a50 }, 8);
	}
	f.add(new BoxGeometry(0.04, 0.035, 0.012), { color: LINEN, at: [0.079, 0.195, 0.05], rot: [0, 0, 0.3] });
	f.add(folded([[0.17, 0.31], [0.14, 0.44], [0.118, 0.54]], 7, 0.08).scale(1, 1, 0.88), tunic);
	f.turned([[0.118, 0.5], [0.128, 0.6], [0.12, 0.68], [0.05, 0.76]], tunic, 0.86);
	f.belt(0.505, 0.124, 0.015, { color: LEATHER_DARK }, 0.9);
	f.bead([0, 0.505, 0.122], [0.024, 0.022, 0.012], { color: PALETTE.gold });
	// A patch, a pouch of pebbles, and a cape of old blanket: never the family's red.
	f.add(new BoxGeometry(0.055, 0.055, 0.012), { color: 0x6b8f3a, at: [0.065, 0.41, 0.128], rot: [-0.18, 0.4, 0.15] });
	f.add(lumpy(new IcosahedronGeometry(0.036, 1), 0.1, 2), { color: LEATHER, at: [-0.105, 0.46, 0.085] });
	f.add(folded([[0.17, 0.34], [0.15, 0.5], [0.125, 0.64], [0.06, 0.75]], 7, 0.08).scale(1, 1, 0.7), { color: 0xa8843c, top: 0xdcb868, at: [0, 0, -0.055] });
	f.ring([0, 0.735, 0.012], [0, 1, 0.2], 0.062, 0.022, { color: 0xdcb868 });

	f.head({ at: [0, 0.905, 0.02], r: 0.138, rot: [-0.04, 0.1, -0.05], skin: SKIN, brow: 0x7a4422, eyes: 1.3, jaw: 0.92, wear: () => {
		f.hair(0x7a4422, 0xa8663a, 1.7, -0.42, 21);
		for (const [x, turn] of [[-0.55, 0.3], [-0.2, 0.1], [0.15, -0.15], [0.5, -0.3]] as const) f.limb([[x, 0.72, 0.7], [x + turn * 0.3, 0.52, 0.93], [x + turn, 0.3, 0.9]], 0.16, 0.03, { color: 0x8a5028, top: 0xa8663a }, 3, 5);
		for (const s of SIDES) f.limb([[s * 0.95, 0.2, 0], [s * 1.12, -0.25, -0.1], [s * 1.28, -0.38, 0]], 0.16, 0.03, { color: 0x7a4422 }, 3, 5);
		// Peaked cap, turned up at the back, with a feather.
		const cap = { color: 0x55752c, top: 0x8cb04e };
		f.within([0, 0.52, -0.1], [-0.22, 0, 0], 1, () => {
			f.add(new LatheGeometry([[1.12, 0], [1.02, 0.36], [0.7, 0.7], [0.001, 0.92]].map(([r, y]) => new Vector2(r, y)), 11), cap);
			f.add(new CylinderGeometry(1.22, 1.1, 0.24, 12, 1, true), { color: 0x4a6826, at: [0, 0.05, -0.04] });
			f.add(new ConeGeometry(0.72, 0.85, 6), { color: 0x4a6826, at: [0, -0.03, 1.12], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.16] });
			f.limb([[1.04, 0.1, -0.1], [1.2, 0.75, -0.5], [1.0, 1.25, -1.0]], 0.035, 0.02, { color: LINEN }, 4, 4);
			f.add(new IcosahedronGeometry(1, 1), { color: 0xc4503a, top: 0xf0a070, at: [1.14, 0.86, -0.62], rot: [-0.75, 0, 0.05], scale: [0.05, 0.5, 0.17] });
		});
	} });

	// The sword: two bits of lath and string, held up high.
	const grip: Point = [-0.27, 0.72, 0.2];
	f.within(grip, [-0.3, -0.5, 0.3], 1, () => {
		const lath = { color: 0xb98a54, top: 0xe6c48c };
		f.rod([0, -0.07, 0], [0, 0.07, 0], 0.015, 0.015, { color: LEATHER }, 6);
		f.add(new BoxGeometry(0.036, 0.3, 0.014), { ...lath, at: [0, 0.22, 0] });
		f.add(new ConeGeometry(0.0255, 0.05, 4).rotateY(Math.PI / 4).scale(1, 1, 0.39), { color: 0xe6c48c, at: [0, 0.395, 0] });
		f.add(new BoxGeometry(0.13, 0.026, 0.024), { color: 0x9a6c3c, at: [0, 0.075, 0] });
		f.ring([0, 0.075, 0], [0.7, 0.7, 0], 0.022, 0.006, { color: LINEN }, 6);
	});
	const right = f.fist(grip, [-0.2, 1, 0.25], [-0.24, 0.6, 0.08], SKIN, 0.76);
	f.arm({ shoulder: [-0.115, 0.68, 0], elbow: [-0.225, 0.575, 0.05], wrist: right, r: 0.042, sleeve: tunic, skin: SKIN, cuff: LINEN });
	const hip: Point = [0.165, 0.52, 0.06];
	f.arm({ shoulder: [0.115, 0.68, 0], elbow: [0.25, 0.58, -0.02], wrist: hip, r: 0.042, sleeve: tunic, skin: SKIN, cuff: LINEN });
	f.hand(hip, [-0.7, -0.4, 0.55], [0.3, 0.1, 1], 1, SKIN, 0.76);
	return f.build('art:child');
}

/** Tam, the miller's boy: dungarees and a floury fringe, a paper mill on a stick in one hand, waving with the other. */
export function millerChild(): BufferGeometry {
	const f = new Figure(32);
	const shirt = { color: 0xb8a478, top: 0xe2d2a6 };
	const denim = { color: 0x5f7444, top: 0x8ba064 };

	legs(f, denim, 0.13);
	for (const s of SIDES) f.shoe(s * 0.08, 0, 0.84, { color: LEATHER }, LEATHER_DARK);
	f.turned([[0.12, 0.34], [0.135, 0.42], [0.128, 0.54], [0.122, 0.62], [0.05, 0.71]], shirt, 0.86);
	f.turned([[0.09, 0.32], [0.14, 0.37], [0.143, 0.43], [0.136, 0.5]], denim, 0.88);
	f.panel([[0.14, 0.49], [0.137, 0.55], [0.134, 0.605]], 1.2, denim, 0.88);
	for (const s of SIDES) {
		f.limb([[s * 0.06, 0.595, 0.11], [s * 0.07, 0.68, 0.055], [s * 0.05, 0.66, -0.07], [s * 0.03, 0.49, -0.122]], 0.013, 0.013, { color: 0x7a8f5a }, 6, 4);
		f.bead([s * 0.06, 0.595, 0.12], [0.014, 0.014, 0.009], { color: PALETTE.gold });
	}
	f.add(new BoxGeometry(0.07, 0.05, 0.014), { color: 0x4f6338, at: [0, 0.545, 0.127], rot: [-0.05, 0, 0] });
	f.limb([[0.012, 0.565, 0.135], [0.02, 0.61, 0.14]], 0.008, 0.008, { color: LINEN }, 1, 4);
	for (const s of SIDES) f.add(new BoxGeometry(0.06, 0.016, 0.045), { color: 0xe2d2a6, at: [s * 0.036, 0.7, 0.05], rot: [0.7, s * 0.3, s * -0.3] });

	f.head({ at: [0, 0.855, 0.02], r: 0.138, rot: [-0.05, -0.08, 0.08], skin: SKIN, brow: 0xa85828, eyes: 1.3, jaw: 0.95, wear: () => {
		f.hair(0xa04e22, 0xd98044, 1.6, -0.4, 22);
		// Curls under a floppy cap, a few dusted with flour.
		for (let i = 0; i < 9; i++) {
			const a = (i / 9) * Math.PI * 2;
			const front = Math.cos(a);
			f.bead([Math.sin(a) * 0.93, 0.36 + front * 0.22, front * 0.86 - 0.06], [0.24, 0.24, 0.24], { color: 0xa85426, top: i % 3 ? 0xd98044 : 0xf0b078 }, [0.4 * i, i, 0]);
		}
		f.add(lumpy(new IcosahedronGeometry(1, 2), 0.06, 23), { color: 0x66794a, top: 0x9cb274, at: [0.1, 0.92, -0.2], rot: [-0.12, 0, -0.12], scale: [1.12, 0.42, 1.08] });
		f.add(new TorusGeometry(0.88, 0.12, 5, 13).rotateX(Math.PI / 2), { color: 0x55683c, at: [0, 0.72, -0.1], rot: [-0.18, 0, 0] });
		f.bead([0.12, 1.36, -0.26], [0.13, 0.1, 0.13], { color: 0x55683c });
		f.bead([-0.12, -0.02, 1.16], [0.07, 0.06, 0.05], { color: 0xfbf6ea, tint: 0 });
		for (const s of SIDES) for (const [x, y] of [[0.34, -0.14], [0.46, -0.1], [0.42, -0.22]] as const) f.dot([s * x, y, 0.89 - (x - 0.34) * 0.5], [0.025, 0.025, 0.02], { color: 0xc07a50, tint: 0 });
	} });

	// Paper mill: four folded sails on a pin.
	const grip: Point = [-0.235, 0.5, 0.21];
	f.rod([-0.23, 0.42, 0.2], [-0.27, 0.86, 0.26], 0.011, 0.009, { color: 0x9a6c3c }, 6);
	f.within([-0.27, 0.86, 0.275], [-0.35, 0.05, 0.3], 1, () => {
		for (let i = 0; i < 4; i++) {
			const a = (i / 4) * Math.PI * 2;
			const c = Math.cos(a);
			const s = Math.sin(a);
			const colour = i % 2 ? 0xf6ecd8 : 0xc9523c;
			f.add(new ConeGeometry(0.052, 0.12, 4).scale(1, 1, 0.3), { color: colour, tint: 0.03, at: [-s * 0.07 + c * 0.024, c * 0.07 + s * 0.024, 0.006], rot: [0, 0.35, a] });
		}
		f.bead([0, 0, 0.02], [0.017, 0.017, 0.017], { color: PALETTE.gold });
	});
	const right = f.fist(grip, [-0.09, 1, 0.13], [-0.23, 0.46, 0.05], SKIN, 0.76);
	f.arm({ shoulder: [-0.115, 0.625, 0], elbow: [-0.215, 0.47, 0.03], wrist: right, r: 0.042, sleeve: shirt, skin: SKIN, rolled: true });
	const wave: Point = [0.29, 0.76, 0.06];
	f.arm({ shoulder: [0.115, 0.625, 0], elbow: [0.25, 0.6, 0.03], wrist: wave, r: 0.042, sleeve: shirt, skin: SKIN, rolled: true });
	f.hand(wave, [0.3, 1, 0.05], [0, 0.1, -1], 1, SKIN, 0.84);
	return f.build('art:miller-child');
}

/** Minnow: barefoot in a teal smock and big yellow hat, plaits sticking out, with a rod and her one fish. */
export function fisherChild(): BufferGeometry {
	const f = new Figure(33);
	const smock = { color: 0x3a736f, top: 0x66aaa2 };
	const hat = { color: 0xc09424, top: 0xf0cc58 };

	legs(f, { color: 0x9a8258, top: 0xc4ac7c }, 0.2);
	for (const s of SIDES) {
		f.within([s * 0.08, 0, 0], [0, s * 0.25, 0], 1, () => {
			f.add(new IcosahedronGeometry(1, 1), { color: SKIN, at: [0, 0.03, 0.035], scale: [0.034, 0.026, 0.065] });
			for (let i = 0; i < 4; i++) f.dot([(i - 1.5) * 0.016, 0.016, 0.098 - Math.abs(i - 1) * 0.006], [0.012, 0.015, 0.017], { color: SKIN });
		});
	}
	f.add(folded([[0.17, 0.28], [0.145, 0.42], [0.125, 0.56]], 7, 0.08).scale(1, 1, 0.88), smock);
	f.turned([[0.126, 0.53], [0.126, 0.6], [0.115, 0.65], [0.05, 0.715]], smock, 0.86);
	f.add(new TorusGeometry(0.165, 0.01, 4, 16).rotateX(Math.PI / 2).scale(1, 1, 0.88), { color: 0xb8e0d8, at: [0, 0.325, 0] });
	f.add(new BoxGeometry(0.13, 0.07, 0.014), { color: 0x2f625e, at: [0, 0.42, 0.138], rot: [-0.18, 0, 0] });
	f.limb([[-0.03, 0.45, 0.142], [-0.04, 0.49, 0.15], [-0.02, 0.5, 0.15]], 0.007, 0.006, { color: LINEN }, 3, 4);
	f.ring([0, 0.695, 0.01], [0, 1, 0.15], 0.06, 0.02, { color: LINEN });
	// A shell on a string.
	f.bead([0, 0.62, 0.115], [0.02, 0.022, 0.012], { color: 0xf0b8a0 });

	f.head({ at: [0, 0.85, 0.02], r: 0.138, rot: [-0.02, 0.06, -0.04], skin: 0xdca47c, brow: 0x5a3420, eyes: 1.3, jaw: 0.9, wear: () => {
		f.hair(0x4a2a1a, 0x6e4228, 1.66, -0.42, 24);
		for (const s of SIDES) {
			f.limb([[s * 0.04, 0.62, 0.8], [s * 0.42, 0.48, 0.84], [s * 0.84, 0.05, 0.5]], 0.14, 0.07, { color: 0x5a3420, top: 0x6e4228 }, 4, 5);
			// Plaits, in three knots and a ribbon.
			for (const [i, r] of [0.2, 0.18, 0.15].entries()) f.bead([s * (1.06 + i * 0.16), -0.36 - i * 0.24, -0.02 + i * 0.05], [r, r * 1.05, r], { color: 0x4a2a1a, top: 0x7a4a2e });
			f.ring([s * 1.45, -0.98, 0.1], [s * 0.4, -1, 0.1], 0.1, 0.05, { color: 0xd8604a }, 7);
			f.add(new ConeGeometry(0.13, 0.26, 5), { color: 0x5a3420, at: [s * 1.5, -1.14, 0.12], rot: [0, 0, s * 0.3] });
		}
		// Straw hat, tipped right back.
		f.within([0, 0.42, -0.2], [-0.38, 0, 0], 1, () => {
			f.add(new LatheGeometry([[1.72, -0.16], [1.4, 0.02], [1.02, 0.06], [0.98, 0.42], [0.72, 0.74], [0.001, 0.84]].map(([r, y]) => new Vector2(r, y)), 14), hat);
			f.add(new TorusGeometry(1.7, 0.05, 4, 14).rotateX(Math.PI / 2), { color: 0xa87c1c, at: [0, -0.16, 0] });
			f.add(new CylinderGeometry(1.03, 1.08, 0.2, 12, 1, true), { color: 0xd8604a, at: [0, 0.17, 0] });
		});
	} });

	// Rod over the shoulder with the line trailing from its tip: a stick, string and a cork.
	const grip: Point = [-0.21, 0.56, 0.23];
	f.limb([[-0.205, 0.47, 0.34], grip, [-0.225, 0.8, -0.06], [-0.24, 1.08, -0.44]], 0.014, 0.006, { color: 0x7a5432, top: 0xb98a54 }, 7, 5);
	f.limb([[-0.24, 1.075, -0.435], [-0.24, 0.92, -0.47], [-0.235, 0.74, -0.45]], 0.0045, 0.0045, { color: LINEN }, 3, 4);
	f.bead([-0.235, 0.72, -0.45], [0.02, 0.028, 0.02], { color: 0xc9523c, top: LINEN });
	const right = f.fist(grip, [0, 0.62, -0.75], [-0.22, 0.5, 0.06], 0xdca47c, 0.76);
	f.arm({ shoulder: [-0.112, 0.63, 0], elbow: [-0.225, 0.5, 0.05], wrist: right, r: 0.042, sleeve: smock, skin: 0xdca47c, cuff: 0xb8e0d8 });
	// Her fish, held up for all to see.
	const hold: Point = [0.27, 0.66, 0.2];
	const left = f.fist(hold, [1, 0, -0.2], [0.24, 0.56, 0.06], 0xdca47c, 0.76);
	f.arm({ shoulder: [0.112, 0.63, 0], elbow: [0.23, 0.5, 0.03], wrist: left, r: 0.042, sleeve: smock, skin: 0xdca47c, cuff: 0xb8e0d8 });
	f.rod([0.27, 0.665, 0.2], [0.27, 0.57, 0.215], 0.005, 0.005, { color: LINEN_SHADE }, 4);
	f.within([0.27, 0.47, 0.22], [0, -0.5, 0], 1, () => {
		const scales = { color: 0x7fa0b4, top: 0xc4d8dc };
		f.add(new SphereGeometry(1, 8, 6), { ...scales, scale: [0.026, 0.1, 0.045] });
		f.add(new ConeGeometry(0.05, 0.065, 4).scale(0.25, 1, 1), { color: 0x5f8298, at: [0, -0.115, 0] });
		f.add(new ConeGeometry(0.03, 0.06, 4).scale(0.25, 1, 1), { color: 0x5f8298, at: [0, 0.0, -0.05], rot: [0.9, 0, 0] });
		for (const s of SIDES) f.bead([s * 0.02, 0.062, 0.014], [0.008, 0.01, 0.01], { color: 0x1c1410, tint: 0 });
		f.ring([0, 0.035, 0], [0, 1, 0], 0.028, 0.004, { color: 0x5f8298 }, 7);
	});
	return f.build('art:fisher-child');
}
