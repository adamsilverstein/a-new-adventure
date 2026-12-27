import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, SphereGeometry, TorusGeometry, Vector2 } from 'three';
import { folded, type Point } from '../creatures/shapes';
import { lumpy } from '../kit/parts';
import { PALETTE } from '../palette';
import { Figure } from './figure';

const SKIN = 0xe8b894;
const TANNED = 0xd9a077;
const LEATHER = 0x6a4630;
const LEATHER_DARK = 0x45301f;
const LINEN = 0xf2e6d0;
const LINEN_SHADE = 0xd2c0a0;
const IRON = 0x5c5a60;
const STEEL = 0xb9bcc4;
const SIDES = [-1, 1] as const;

/** Trousers and boots for a grown-up, the boots' tops folded over. */
function legs(f: Figure, o: { hip: number; apart: number; r: number; trousers: number; boot: number; bootTop: number; cuff: number }): void {
	for (const s of SIDES) {
		const x = s * o.apart;
		f.limb([[x * 0.85, o.hip, 0], [x, o.hip * 0.55, 0.025], [x * 1.05, 0.12, 0]], o.r, o.r * 0.74, { color: o.trousers }, 4, 7);
		f.rod([x * 1.05, 0.06, -0.005], [x * 1.02, o.bootTop, 0.005], o.r * 0.82, o.r * 0.98, { color: o.boot }, 8);
		f.rod([x * 1.02, o.bootTop - 0.05, 0.005], [x * 1.02, o.bootTop + 0.01, 0.005], o.r * 1.06, o.r * 1.18, { color: o.cuff }, 8);
		f.shoe(x * 1.05, 0, 1.12, { color: o.boot, top: o.cuff }, LEATHER_DARK);
	}
}

/** Old Maren: stooped under a knitted shawl, white bun, round spectacles, and a crooked stick. */
export function elder(): BufferGeometry {
	const f = new Figure(21);
	const dress = { color: 0x5f4580, top: 0x8a6cab };
	const shawl = { color: 0xc9b48c, top: 0xeadcbc };

	for (const s of SIDES) f.shoe(s * 0.09, 0.17, 0.95, { color: LEATHER }, LEATHER_DARK);
	f.add(folded([[0.27, 0.035], [0.25, 0.16]], 10, 0.06), { color: LINEN });
	const skirt: [number, number][] = [[0.285, 0.075], [0.255, 0.3], [0.2, 0.6], [0.16, 0.86]];
	f.add(folded(skirt, 10, 0.09), dress);
	f.trim(skirt, 10, 0.09, 0.11, 0.145, { color: 0xb79ad0 });
	// Apron with a pocket.
	f.panel([[0.318, 0.2], [0.27, 0.45], [0.205, 0.78], [0.19, 0.88]], 1.35, { color: LINEN_SHADE, top: LINEN }, 1);
	f.add(new BoxGeometry(0.12, 0.1, 0.02), { color: LINEN, at: [0.05, 0.52, 0.25], rot: [-0.19, 0.18, 0] });

	f.within([0, 0.84, 0], [0.16, 0, 0], 1, () => {
		f.turned([[0.155, 0], [0.165, 0.14], [0.17, 0.28], [0.12, 0.4], [0.05, 0.47]], dress);
		const knit: [number, number][] = [[0.275, 0.1], [0.255, 0.22], [0.2, 0.35], [0.075, 0.48]];
		f.add(folded(knit, 8, 0.08).scale(1, 1, 0.86), shawl);
		f.trim(knit, 8, 0.08, 0.125, 0.145, { color: 0xa8708a }, 0.86);
		f.trim(knit, 8, 0.08, 0.17, 0.205, { color: 0xa8708a }, 0.86);
		f.fringe(knit[0]!, 8, 0.08, 0xeadcbc, 0.86);
		f.bead([0, 0.36, 0.165], [0.034, 0.034, 0.02], { color: PALETTE.gold });
	});

	f.head({ at: [0, 1.428, 0.12], r: 0.118, rot: [0.02, 0, 0], skin: 0xe2ac8a, brow: 0xe8e0d4, wear: () => {
		f.hair(0xcfc8c0, 0xf4eee4, 1.62, -0.5, 4);
		// Parted in the middle and drawn back to a bun with a pin.
		for (const s of SIDES) f.limb([[s * 0.06, 0.92, 0.62], [s * 0.62, 0.62, 0.62], [s * 0.96, 0.05, 0.1]], 0.17, 0.12, { color: 0xddd5cb, top: 0xf6f0e6 }, 4, 6);
		f.add(lumpy(new IcosahedronGeometry(0.5, 2), 0.1, 9), { color: 0xd6cfc6, top: 0xf6f0e6, at: [0, 0.72, -0.85] });
		f.ring([0, 0.6, -0.68], [0, 0.5, -1], 0.4, 0.08, { color: 0xa8708a });
		f.rod([-0.62, 0.98, -0.85], [0.62, 0.6, -0.9], 0.04, 0.04, { color: PALETTE.gold }, 5);
		for (const s of SIDES) {
			f.ring([s * 0.35, 0.02, 1.02], [s * 0.2, 0, 1], 0.24, 0.032, { color: PALETTE.gold }, 10);
			f.rod([s * 0.58, 0.05, 0.96], [s * 0.96, 0.05, 0.05], 0.028, 0.028, { color: PALETTE.gold }, 4);
			f.limb([[s * 0.5, -0.62, 0.64], [s * 0.62, -0.35, 0.68]], 0.03, 0.02, { color: 0xb98468 }, 2, 4);
		}
		f.rod([-0.12, 0.04, 1.04], [0.12, 0.04, 1.04], 0.028, 0.028, { color: PALETTE.gold }, 4);
	} });

	// The stick, worn smooth where she holds it.
	const grip: Point = [-0.32, 0.93, 0.31];
	f.limb([[-0.34, 0.01, 0.33], [-0.31, 0.45, 0.32], grip, [-0.33, 1.16, 0.31], [-0.29, 1.28, 0.3], [-0.2, 1.27, 0.3], [-0.19, 1.19, 0.3]], 0.024, 0.026, { color: PALETTE.barkDark, top: 0x9a7048 }, 12, 6);
	for (const y of [0.34, 0.68]) f.bead([-0.325, y, 0.325], [0.032, 0.03, 0.032], { color: PALETTE.bark });
	const right = f.fist(grip, [0, 1, 0], [-0.3, 1.0, 0.02], SKIN);
	f.arm({ shoulder: [-0.17, 1.17, 0.07], elbow: [-0.3, 0.98, 0.06], wrist: right, r: 0.055, sleeve: dress, skin: SKIN, cuff: LINEN });
	const left: Point = [0.25, 0.96, 0.32];
	f.arm({ shoulder: [0.17, 1.17, 0.07], elbow: [0.3, 0.96, 0.08], wrist: left, r: 0.055, sleeve: dress, skin: SKIN, cuff: LINEN });
	f.hand(left, [-0.25, 0.1, 1], [0.1, -1, 0], -1, SKIN);
	return f.build('art:elder');
}

/** Tobin: a stout grocer in a striped apron and flat cap, holding out a basket of loaves and apples. */
export function shopkeeper(): BufferGeometry {
	const f = new Figure(22);
	const shirt = { color: LINEN_SHADE, top: LINEN };
	const waistcoat = { color: 0x8f3f2e, top: 0xb5523b };
	const flat = 0.92;

	legs(f, { hip: 0.72, apart: 0.11, r: 0.085, trousers: 0x54412f, boot: LEATHER, bootTop: 0.24, cuff: 0x84593a });
	f.turned([[0.17, 0.62], [0.225, 0.72], [0.255, 0.9], [0.25, 1.04], [0.215, 1.2], [0.165, 1.32], [0.06, 1.41]], shirt, flat, 14);
	f.panel([[0.236, 0.74], [0.272, 0.9], [0.267, 1.04], [0.233, 1.2], [0.183, 1.32], [0.09, 1.395]], Math.PI * 2 - 1.1, waistcoat, flat, Math.PI, 14);
	// Striped apron, bib and strings.
	for (let i = -3; i <= 3; i++) {
		const colour = i % 2 ? 0x5f8a4a : LINEN;
		f.panel([[0.262, 0.42], [0.272, 0.64], [0.287, 0.92]], 0.27, { color: colour, tint: 0.03 }, flat, i * 0.268, 2);
		if (Math.abs(i) < 3) f.panel([[0.287, 0.92], [0.28, 1.06], [0.243, 1.22]], 0.2, { color: colour, tint: 0.03 }, flat, i * 0.198, 2);
	}
	f.belt(0.92, 0.288, 0.013, { color: LINEN }, flat, 3);
	for (const s of SIDES) {
		f.limb([[s * 0.1, 1.21, 0.2], [s * 0.1, 1.36, 0.1], [s * 0.05, 1.39, -0.07]], 0.016, 0.016, { color: LINEN }, 4, 5);
		f.bead([s * 0.055, 0.92, -0.28], [0.055, 0.032, 0.022], { color: LINEN }, [0, 0, s * 0.4]);
		f.limb([[s * 0.02, 0.92, -0.28], [s * 0.05, 0.8, -0.29], [s * 0.07, 0.7, -0.27]], 0.017, 0.012, { color: LINEN }, 2, 4);
		// Collar points.
		f.add(new BoxGeometry(0.085, 0.022, 0.06), { color: LINEN, at: [s * 0.05, 1.392, 0.085], rot: [0.75, s * 0.3, s * -0.35] });
	}
	f.bead([0, 1.368, 0.122], [0.028, 0.026, 0.02], { color: 0x5f8a4a });
	for (const s of SIDES) f.add(new ConeGeometry(0.032, 0.07, 5), { color: 0x5f8a4a, at: [s * 0.045, 1.365, 0.122], rot: [0, 0, s * 1.57] });

	f.head({ at: [0, 1.545, 0.045], r: 0.13, skin: 0xe6ae88, brow: 0x5a3a24, jaw: 1.18, wear: () => {
		f.hair(0x4a3020, 0x6a4630, 1.5, -0.5, 6);
		// A moustache with curled ends.
		for (const s of SIDES) f.limb([[0, -0.32, 1.02], [s * 0.3, -0.38, 0.98], [s * 0.56, -0.34, 0.82], [s * 0.66, -0.16, 0.74]], 0.13, 0.03, { color: 0x5a3a24, top: 0x7a5232 }, 4, 5);
		// Flat cap: a full crown pulled down over a stiff peak.
		f.add(lumpy(new SphereGeometry(1, 11, 6), 0.05, 12), { color: 0x94402c, top: 0xc9634a, at: [0, 0.74, -0.08], rot: [0.02, 0, 0], scale: [1.2, 0.42, 1.24] });
		f.add(new CylinderGeometry(1.04, 1.02, 0.2, 14), { color: 0x7a3324, at: [0, 0.56, -0.05], rot: [-0.06, 0, 0] });
		f.add(new CylinderGeometry(0.72, 0.72, 0.07, 12), { color: 0x7a3324, at: [0, 0.54, 0.74], rot: [0.12, 0, 0], scale: [1, 1, 0.72] });
		f.bead([0, 1.17, -0.08], [0.12, 0.07, 0.12], { color: 0x7a3324 });
	} });

	// The basket, held out in front.
	const c: Point = [0, 0.98, 0.47];
	f.within(c, [0, 0, 0], 1, () => {
		const weave = { color: 0x9a7038, top: PALETTE.straw };
		f.turned([[0.001, -0.1], [0.13, -0.1], [0.165, -0.02], [0.185, 0.05]], weave, 0.74, 14);
		for (const [y, r] of [[-0.085, 0.138], [-0.03, 0.166], [0.052, 0.19]] as const) f.belt(y, r, 0.013, { color: 0xb98a48 }, 0.74, 3);
		f.add(new CylinderGeometry(0.17, 0.17, 0.012, 10), { color: 0xb5523b, at: [0, 0.012, 0], scale: [1, 1, 0.72] });
		for (const [x, z, turn] of [[-0.075, -0.02, 0.5], [0.03, -0.045, -0.4]] as const) {
			f.within([x, 0.06, z], [0, turn, 0], 1, () => {
				f.add(new IcosahedronGeometry(1, 1), { color: 0xa8652c, top: 0xe0a458, scale: [0.054, 0.047, 0.104] });
				for (const d of [-0.04, 0, 0.04]) f.add(new BoxGeometry(0.05, 0.012, 0.012), { color: 0xf0d09a, at: [0, 0.043 - Math.abs(d) * 0.18, d], rot: [0, 0.5, 0] });
			});
		}
		for (const [x, z] of [[0.115, 0.03], [0.045, 0.07], [-0.02, 0.085]] as const) {
			f.bead([x, 0.052, z], [0.037, 0.035, 0.037], { color: 0xa82f24, top: 0xe06a44 });
			f.rod([x, 0.08, z], [x + 0.008, 0.103, z], 0.005, 0.004, { color: LEATHER_DARK }, 4);
		}
	});
	for (const s of SIDES) {
		const wrist = f.fist([s * 0.19, 1.03, 0.46], [0.1 * s, 0.15, 1], [s * 0.36, 0.97, 0.2], SKIN, 1.05);
		f.arm({ shoulder: [s * 0.215, 1.27, 0.01], elbow: [s * 0.34, 1.02, 0.1], wrist, r: 0.07, sleeve: shirt, skin: SKIN, rolled: true, cuff: LINEN });
	}
	return f.build('art:shopkeeper');
}

/** Widow Rowena: slim, in dark green with a black shawl over her hair, holding up one of her lamps. */
export function widow(): BufferGeometry {
	const f = new Figure(23);
	const dress = { color: 0x35564a, top: 0x5a8470 };
	const shawl = { color: 0x2a2630, top: 0x4c4656 };
	const lace = 0xb8aec0;

	for (const s of SIDES) f.shoe(s * 0.08, 0.17, 0.95, { color: 0x2e2a33 }, 0x1c1a20);
	f.add(folded([[0.28, 0.035], [0.26, 0.16]], 11, 0.06), { color: LINEN_SHADE });
	const skirt: [number, number][] = [[0.295, 0.08], [0.25, 0.34], [0.18, 0.7], [0.135, 0.96]];
	f.add(folded(skirt, 10, 0.1), dress);
	for (const y of [0.125, 0.165]) f.trim(skirt, 10, 0.1, y, y + 0.02, { color: 0x8fb09a });
	f.turned([[0.133, 0.94], [0.15, 1.1], [0.162, 1.24], [0.12, 1.34], [0.05, 1.41]], dress);
	f.belt(0.965, 0.14, 0.018, { color: 0x2e2a33 }, 0.9);
	for (let i = 0; i < 4; i++) f.bead([0, 1.04 + i * 0.06, 0.122 + i * 0.003], [0.012, 0.012, 0.01], { color: lace });

	// Shawl round the shoulders, crossed and pinned in front.
	const wrap: [number, number][] = [[0.265, 1.04], [0.245, 1.16], [0.2, 1.28], [0.08, 1.4]];
	f.add(folded(wrap, 8, 0.08).scale(1, 1, 0.8), shawl);
	f.trim(wrap, 8, 0.08, 1.06, 1.08, { color: lace }, 0.8);
	f.fringe(wrap[0]!, 8, 0.08, lace, 0.8);
	for (const s of SIDES) f.limb([[s * 0.12, 1.385, 0.07], [s * 0.055, 1.3, 0.185], [-s * 0.05, 1.18, 0.23]], 0.036, 0.024, { color: 0x4a4454, top: 0x6a6276 }, 4, 6);
	f.bead([0, 1.24, 0.24], [0.026, 0.03, 0.016], { color: 0xe6eef0 });

	f.head({ at: [0, 1.525, 0.035], r: 0.119, rot: [0.04, 0.08, 0], skin: 0xedc3a4, brow: 0x6a5a58, jaw: 0.92, wear: () => {
		f.hair(0x4e4448, 0x7a7074, 1.5, -0.42, 7);
		for (const s of SIDES) f.limb([[s * 0.04, 0.95, 0.5], [s * 0.55, 0.7, 0.66], [s * 0.9, 0.05, 0.36], [s * 0.84, -0.35, 0.3]], 0.15, 0.08, { color: 0x5e5458, top: 0x8a8086 }, 4, 5);
		// Headscarf set back from the brow, tied under the chin and hanging in a point behind.
		f.add(lumpy(new SphereGeometry(1.24, 12, 6, 0, Math.PI * 2, 0, 1.72), 0.04, 8), { ...shawl, at: [0, -0.02, -0.12], rot: [-0.72, 0, 0], scale: [0.94, 1, 1] });
		for (const s of SIDES) {
			f.limb([[0, 1.17, 0.3], [s * 0.74, 0.86, 0.26], [s * 1.1, 0.0, 0.12], [s * 0.72, -0.72, 0.28], [0, -1.02, 0.56]], 0.055, 0.07, { color: lace }, 8, 4);
			f.limb([[0, -1.02, 0.6], [s * 0.2, -1.3, 0.78]], 0.12, 0.05, { color: 0x3a3542 }, 2, 5);
		}
		f.add(new ConeGeometry(0.85, 1.5, 7), { ...shawl, at: [0, -0.75, -0.78], rot: [Math.PI + 0.1, 0, 0], scale: [1, 1, 0.45] });
	} });

	// Lamp held up by its ring, the other hand shading it.
	const top: Point = [-0.24, 1.13, 0.4];
	const right = f.fist(top, [1, 0, 0.2], [-0.34, 1.06, 0.12], SKIN);
	f.arm({ shoulder: [-0.17, 1.27, 0], elbow: [-0.32, 1.04, 0.08], wrist: right, r: 0.055, sleeve: dress, skin: SKIN, cuff: lace });
	f.within([top[0], 0, top[2]], [0, 0.2, 0], 1, () => {
		f.ring([0, 1.09, 0], [0, 0.1, 1], 0.045, 0.008, { color: IRON });
		f.add(new ConeGeometry(0.085, 0.07, 6), { color: IRON, top: 0x8a8890, at: [0, 1.025, 0] });
		f.add(new CylinderGeometry(0.056, 0.056, 0.13, 6), { color: 0xffc860, top: 0xfff0b0, tint: 0, at: [0, 0.925, 0] });
		f.add(new CylinderGeometry(0.075, 0.08, 0.03, 6), { color: IRON, at: [0, 0.85, 0] });
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * Math.PI * 2;
			f.rod([Math.sin(a) * 0.068, 0.86, Math.cos(a) * 0.068], [Math.sin(a) * 0.068, 1.0, Math.cos(a) * 0.068], 0.008, 0.008, { color: IRON }, 4);
		}
	});
	const left: Point = [0.09, 1.02, 0.29];
	f.arm({ shoulder: [0.17, 1.27, 0], elbow: [0.29, 1.03, 0.07], wrist: left, r: 0.055, sleeve: dress, skin: SKIN, cuff: lace });
	f.hand(left, [-1, 0.05, 0.45], [0.2, 0.7, 0.6], 1, SKIN);
	return f.build('art:widow');
}

/**
 * A woodcutter: broad, bearded, in a checked shirt and braces, with an axe over the shoulder.
 * `second` is a fairer one in a green cap, leaning on the axe, for when two share a camp.
 */
export function woodcutter(second = false): BufferGeometry {
	const f = new Figure(second ? 25 : 24);
	const shirt = { color: 0x8a3024, top: 0xb24a36 };
	const check = 0x5c2019;
	const beard = second ? 0xa85a24 : 0x4a2e1c;
	const beardTop = second ? 0xd98a44 : 0x7a4e30;
	const wool = second ? { color: 0x4f6a34, top: 0x7f9a50 } : { color: 0x5a4632, top: 0x8a6e4e };
	const body: [number, number][] = [[0.17, 0.8], [0.2, 0.92], [0.225, 1.1], [0.24, 1.26], [0.2, 1.4], [0.075, 1.5]];

	legs(f, { hip: 0.84, apart: 0.12, r: 0.088, trousers: 0x5e4a34, boot: LEATHER_DARK, bootTop: 0.36, cuff: 0x7a5638 });
	f.turned(body, shirt, 0.74, 14);
	f.add(folded([[0.24, 0.7], [0.2, 0.86]], 7, 0.05).scale(1, 1, 0.8), { color: 0x7a2a20 });
	// Checks: dark bands round the shirt and down it.
	for (const [y, r] of [[1.02, 0.213], [1.13, 0.228], [1.24, 0.239], [1.35, 0.217]] as const) f.belt(y, r, 0.007, { color: check, tint: 0.02 }, 0.74, 3);
	for (let i = 0; i < 12; i++) f.panel(body.slice(1, 5).map(([r, y]) => [r + 0.005, y]), 0.1, { color: check, tint: 0.02 }, 0.74, (i / 12) * Math.PI * 2, 1);
	// Braces, belt and buckle.
	for (const s of SIDES) {
		f.limb([[s * 0.1, 0.92, 0.155], [s * 0.115, 1.2, 0.178], [s * 0.115, 1.4, 0.1], [s * 0.09, 1.42, -0.08], [s * 0.05, 1.18, -0.18], [s * 0.04, 0.92, -0.155]], 0.021, 0.021, { color: LEATHER }, 8, 4);
		f.bead([s * 0.1, 0.96, 0.168], [0.018, 0.018, 0.012], { color: PALETTE.gold });
	}
	f.belt(0.9, 0.203, 0.02, { color: LEATHER_DARK }, 0.76);
	f.add(new BoxGeometry(0.07, 0.055, 0.02), { color: PALETTE.gold, at: [0, 0.9, 0.172] });
	f.limb([[-0.09, 1.42, 0.08], [0, 1.4, 0.14], [0.09, 1.42, 0.08]], 0.032, 0.032, { color: 0xb24a36 }, 4, 5);

	f.head({ at: [0, 1.645, 0.035], r: 0.128, skin: TANNED, brow: beard, jaw: 1.1, wear: () => {
		f.hair(beard, beardTop, 1.66, -0.4, 5);
		// Full beard in locks, wider than the jaw, and a moustache over it.
		f.add(lumpy(new IcosahedronGeometry(1, 2), 0.1, 14), { color: beard, top: beardTop, at: [0, -0.74, 0.46], scale: [0.78, 0.62, 0.54] });
		for (let i = -3; i <= 3; i++) {
			const x = i * 0.21;
			const d = 1 - Math.abs(i) * 0.12;
			f.limb([[x, -0.72, 0.86 * d], [x * 1.05, -1.1, 0.98 * d], [x * 0.75, -1.5 + Math.abs(i) * 0.12, 0.84 * d]], 0.17, 0.025, { color: beard, top: beardTop }, 3, 4);
		}
		for (const s of SIDES) {
			f.limb([[0, -0.3, 1.03], [s * 0.34, -0.42, 0.98], [s * 0.58, -0.68, 0.74]], 0.12, 0.04, { color: beard, top: beardTop }, 3, 5);
			f.limb([[s * 0.9, 0.15, 0.3], [s * 0.86, -0.35, 0.42], [s * 0.62, -0.75, 0.55]], 0.14, 0.17, { color: beard }, 3, 5);
		}
		// Knitted cap with a rolled brim and a bobble.
		f.add(lumpy(new SphereGeometry(1.15, 12, 5, 0, Math.PI * 2, 0, 1.45), 0.03, 6), { ...wool, at: [0, 0.18, -0.06], rot: [-0.2, 0, 0], scale: [1, 1.05, 1] });
		f.add(new TorusGeometry(1.06, 0.16, 5, 12).rotateX(Math.PI / 2), { ...wool, at: [0, 0.42, -0.08], rot: [-0.2, 0, 0], scale: [1, 1.1, 1] });
		f.add(lumpy(new IcosahedronGeometry(0.24, 1), 0.2, 3), { color: LINEN_SHADE, top: LINEN, at: [0, 1.42, -0.3] });
	} });

	if (second) {
		// Axe head down on the grass, one hand over the other on the end of the haft.
		f.within([0, 0.02, 0.4], [0, 0, 0], 1, () => axe(f, 0.95));
		for (const s of SIDES) {
			const wrist: Point = [s * 0.085, 0.99 + (s > 0 ? 0.035 : 0), 0.345];
			f.hand(wrist, [-s * 0.75, -0.05, 0.6], [0, 1, 0.1], s, TANNED, 1.1);
			f.arm({ shoulder: [s * 0.235, 1.37, 0], elbow: [s * 0.36, 1.1, 0.12], wrist, r: 0.074, sleeve: shirt, skin: TANNED, rolled: true, cuff: 0xc4604a });
		}
	} else {
		// Axe over the shoulder, its edge to the sky.
		const grip: Point = [-0.26, 1.13, 0.33];
		f.within([-0.25, 1.62, -0.24], [-2.27, Math.PI, 0], 1, () => axe(f, 0.92));
		const wrist = f.fist(grip, [0, -0.64, 0.76], [-0.33, 0.95, 0.12], TANNED, 1.1);
		f.arm({ shoulder: [-0.235, 1.37, 0], elbow: [-0.35, 1.08, 0.06], wrist, r: 0.074, sleeve: shirt, skin: TANNED, rolled: true, cuff: 0xc4604a });
		// The other thumb hooked in his belt.
		const hip: Point = [0.255, 0.99, 0.12];
		f.arm({ shoulder: [0.235, 1.37, 0], elbow: [0.4, 1.12, -0.04], wrist: hip, r: 0.074, sleeve: shirt, skin: TANNED, rolled: true, cuff: 0xc4604a });
		f.hand(hip, [-0.75, -0.45, 0.45], [0.35, 0.1, 1], 1, TANNED, 1.1);
	}
	return f.build(second ? 'art:woodcutter-2' : 'art:woodcutter');
}

/** A felling axe standing on its head, its edge to +z and `haft` metres tall. */
function axe(f: Figure, haft: number): void {
	f.limb([[0, 0, 0], [0, haft * 0.45, 0.012], [0, haft * 0.88, -0.008], [0, haft, 0.02]], 0.021, 0.024, { color: 0x9a6a3c, top: 0xc99a60 }, 6, 6);
	f.add(new BoxGeometry(0.05, 0.1, 0.085), { color: IRON, at: [0, 0.07, -0.01] });
	// The blade flares from the eye to a pale ground edge.
	const blade = new CylinderGeometry(0.105, 0.05, 0.12, 4, 1).rotateY(Math.PI / 4).scale(0.2, 1, 1).rotateX(Math.PI / 2);
	f.add(blade, { color: IRON, top: 0x7c7a84, at: [0, 0.07, 0.085] });
	f.add(new CylinderGeometry(0.112, 0.105, 0.035, 4, 1).rotateY(Math.PI / 4).scale(0.13, 1, 1).rotateX(Math.PI / 2), { color: STEEL, at: [0, 0.07, 0.16] });
	f.ring([0, 0.145, 0.002], [0, 1, 0], 0.024, 0.007, { color: LEATHER_DARK }, 6);
}

/** Hobb: a lean riverman in a long blue coat, high boots and a wide straw hat, with a rope over him and his pole. */
export function ferryman(): BufferGeometry {
	const f = new Figure(26);
	const coat = { color: 0x2f4a62, top: 0x55799a };
	const flat = 0.78;

	legs(f, { hip: 0.82, apart: 0.105, r: 0.076, trousers: 0x6e6248, boot: 0x4e3a2a, bootTop: 0.44, cuff: 0x8a6a48 });
	f.turned([[0.15, 0.78], [0.165, 0.92], [0.175, 1.14], [0.18, 1.24], [0.13, 1.36], [0.06, 1.45]], { color: LINEN_SHADE, top: LINEN }, flat, 12);
	// Coat, open down the front, its skirts in folds.
	f.panel([[0.275, 0.5], [0.245, 0.68], [0.19, 0.9], [0.198, 1.12], [0.21, 1.25], [0.165, 1.37], [0.08, 1.45]], Math.PI * 2 - 0.75, coat, flat, Math.PI, 14);
	f.panel([[0.283, 0.49], [0.278, 0.525]], Math.PI * 2 - 0.75, { color: 0x8fb0c4 }, flat, Math.PI, 14);
	for (const s of SIDES) {
		f.limb([[s * 0.1, 0.5, 0.2], [s * 0.075, 0.9, 0.145], [s * 0.082, 1.2, 0.162], [s * 0.085, 1.39, 0.08]], 0.02, 0.024, { color: 0x24394c }, 6, 5);
		f.add(new BoxGeometry(0.11, 0.045, 0.02), { color: 0x24394c, at: [s * 0.195, 0.74, 0.128], rot: [-0.25, s * 0.85, 0] });
		for (const y of [0.98, 1.09]) f.bead([s * 0.115, y, 0.143], [0.014, 0.014, 0.01], { color: PALETTE.gold });
	}
	f.belt(0.9, 0.196, 0.018, { color: LEATHER }, flat);
	f.add(new BoxGeometry(0.055, 0.045, 0.02), { color: IRON, at: [0, 0.9, 0.166] });
	// Red neckerchief.
	f.add(new TorusGeometry(0.075, 0.03, 5, 10).rotateX(Math.PI / 2), { color: 0xa8402f, at: [0, 1.43, 0.015] });
	f.add(new ConeGeometry(0.07, 0.12, 4), { color: 0xa8402f, top: 0xc9604a, at: [0, 1.36, 0.115], rot: [Math.PI - 0.3, 0, 0], scale: [1, 1, 0.4] });
	// Coil of rope, shoulder to hip.
	for (const [r, d] of [[0.262, 0], [0.272, 0.034], [0.256, -0.032]] as const) {
		f.add(new TorusGeometry(r, 0.018, 4, 13).rotateX(Math.PI / 2).scale(0.92, 1, 0.76).rotateZ(-0.82), { color: 0xa88a52, top: 0xd9bc80, at: [d * 0.7, 1.14 + d, 0] });
	}

	f.head({ at: [0, 1.6, 0.045], r: 0.122, skin: 0xcf9468, brow: 0xa8a098, wear: () => {
		f.hair(0x8a827a, 0xb8b0a6, 1.5, -0.62, 9);
		// Short grey beard.
		f.add(lumpy(new IcosahedronGeometry(1, 1), 0.09, 15), { color: 0x9a9288, top: 0xc4bcb0, at: [0, -0.72, 0.42], scale: [0.68, 0.46, 0.5] });
		for (let i = -2; i <= 2; i++) f.limb([[i * 0.2, -0.8, 0.84 - Math.abs(i) * 0.08], [i * 0.15, -1.22 + Math.abs(i) * 0.08, 0.76]], 0.15, 0.03, { color: 0x9a9288, top: 0xc4bcb0 }, 2, 5);
		for (const s of SIDES) f.limb([[0, -0.32, 1.02], [s * 0.42, -0.5, 0.88]], 0.09, 0.05, { color: 0xb8b0a6 }, 2, 5);
		// Straw hat tipped back, so his face shows from above.
		f.within([0, 0.42, -0.2], [-0.44, 0, 0], 1, () => {
			const straw = { color: 0x9a7e48, top: 0xdcc07c };
			f.add(new LatheGeometry([[1.85, -0.1], [1.5, 0.02], [1.02, 0.06], [0.96, 0.5], [0.74, 0.8], [0.001, 0.88]].map(([r, y]) => new Vector2(r, y)), 14), straw);
			f.add(new TorusGeometry(1.83, 0.05, 3, 14).rotateX(Math.PI / 2), { color: 0x8a6c3a, at: [0, -0.1, 0] });
			f.add(new TorusGeometry(1.42, 0.03, 3, 14).rotateX(Math.PI / 2), { color: 0x9a7e48, at: [0, 0.05, 0] });
			f.add(new CylinderGeometry(1.02, 1.07, 0.2, 14, 1, true), { color: 0x2f4a62, at: [0, 0.18, 0] });
		});
	} });

	// The pole: taller than he is, dark where the river wets it, shod in iron.
	const grip: Point = [-0.34, 1.16, 0.24];
	f.rod([-0.36, 0.1, 0.25], [-0.352, 0.62, 0.247], 0.026, 0.026, { color: 0x4a3826 }, 7);
	f.rod([-0.352, 0.62, 0.247], [-0.326, 2.12, 0.234], 0.026, 0.022, { color: 0x9a7a4c, top: 0xc4a470 }, 7);
	f.rod([-0.361, 0.005, 0.25], [-0.36, 0.13, 0.25], 0.016, 0.034, { color: IRON }, 7);
	for (const y of [1.02, 1.3]) f.ring([-0.342, y, 0.241], [0, 1, 0], 0.026, 0.009, { color: 0xd9bc80 }, 8);
	const right = f.fist(grip, [0.02, 1, 0], [-0.36, 1.05, 0], TANNED, 1.05);
	f.arm({ shoulder: [-0.2, 1.32, 0], elbow: [-0.35, 1.08, 0.02], wrist: right, r: 0.066, sleeve: coat, skin: TANNED, cuff: 0x8fb0c4 });
	const left: Point = [0.29, 0.86, 0.13];
	f.arm({ shoulder: [0.2, 1.32, 0], elbow: [0.31, 1.08, 0], wrist: left, r: 0.066, sleeve: coat, skin: TANNED, cuff: 0x8fb0c4 });
	f.hand(left, [-0.05, -1, 0.25], [1, 0, 0.2], -1, TANNED, 1.05);
	return f.build('art:ferryman');
}

/** Agnes: sturdy, sleeves rolled, in a floury apron and spotted kerchief, with a sack of flour on her shoulder. */
export function miller(): BufferGeometry {
	const f = new Figure(27);
	const dress = { color: 0xc4b698, top: LINEN };
	const cloth = { color: 0x8a6a4c, top: 0xb8906a };
	const flour = 0xfbf6ea;
	const flat = 0.86;

	for (const s of SIDES) f.shoe(s * 0.1, 0.18, 1, { color: LEATHER }, LEATHER_DARK);
	f.add(folded([[0.28, 0.035], [0.27, 0.16]], 9, 0.06), { color: 0xa8896a });
	f.add(folded([[0.31, 0.09], [0.28, 0.34], [0.225, 0.66], [0.17, 0.92]], 9, 0.09), dress);
	f.turned([[0.168, 0.9], [0.185, 1.06], [0.192, 1.18], [0.15, 1.31], [0.055, 1.39]], dress, flat);
	// Apron with a bib, dusted white where she wipes her hands.
	f.panel([[0.342, 0.2], [0.3, 0.45], [0.24, 0.7], [0.192, 0.93]], 1.75, cloth, 1);
	f.panel([[0.198, 0.92], [0.203, 1.06], [0.207, 1.19]], 1.05, cloth, flat);
	f.belt(0.935, 0.178, 0.02, { color: 0x6e5238 }, 0.9);
	for (const s of SIDES) {
		f.limb([[s * 0.095, 1.18, 0.155], [s * 0.13, 1.33, 0.03], [s * 0.1, 1.27, -0.145], [s * 0.05, 0.96, -0.165]], 0.015, 0.015, { color: 0x8a6a4c }, 6, 4);
		f.bead([s * 0.05, 0.935, -0.18], [0.05, 0.03, 0.02], { color: 0x8a6a4c }, [0, 0, s * 0.4]);
	}
	// Two floury handprints where she wipes her hands.
	for (const [x, turn] of [[-0.09, 0.35], [0.1, -0.3]] as const) {
		f.within([x, 0.6, 0.262 - Math.abs(x) * 0.2], [-0.17, x * 3.4, turn], 1, () => {
			f.bead([0, 0, 0], [0.03, 0.032, 0.007], { color: flour });
			for (let i = 0; i < 4; i++) f.dot([(i - 1.5) * 0.017, 0.05 - Math.abs(i - 1.5) * 0.006, -0.003], [0.007, 0.026, 0.006], { color: flour }, [0, 0, (1.5 - i) * 0.12]);
		});
	}
	f.panel([[0.2, 1.17], [0.16, 1.31], [0.1, 1.37]], 1.5, { color: LINEN }, flat, 0, 5);

	f.head({ at: [0, 1.515, 0.045], r: 0.124, rot: [0, 0, 0.08], skin: 0xe8b08a, brow: 0x8a4a24, jaw: 1.08, wear: () => {
		f.hair(0x8a4420, 0xc4703c, 1.55, -0.4, 10);
		for (const s of SIDES) f.limb([[s * 0.05, 0.86, 0.66], [s * 0.5, 0.72, 0.72], [s * 0.86, 0.25, 0.42]], 0.17, 0.09, { color: 0x9a5026, top: 0xc4703c }, 4, 6);
		// Kerchief knotted at the nape, with pale spots.
		f.add(lumpy(new SphereGeometry(1.2, 12, 5, 0, Math.PI * 2, 0, 1.5), 0.03, 11), { color: 0x94704e, top: 0xc49a70, at: [0, 0.04, -0.12], rot: [-0.55, 0, 0], scale: [0.97, 1.02, 1] });
		f.within([0, 0.04, -0.12], [-0.55, 0, 0], 1, () => {
			for (const [a, b] of [[0.3, 0.2], [0.75, 1.5], [0.75, -0.9], [0.8, 0.35], [0.7, 2.9], [1.15, 2.2], [1.15, -2.2], [1.1, 1.0], [1.1, -0.2]] as const) {
				f.dot([Math.sin(a) * Math.sin(b) * 1.15, Math.cos(a) * 1.21, Math.sin(a) * Math.cos(b) * 1.19], [0.11, 0.03, 0.11], { color: LINEN, tint: 0 }, [a, b, 0]);
			}
		});
		for (const s of SIDES) f.limb([[0, -0.3, -1.12], [s * 0.3, -0.62, -1.34], [s * 0.4, -0.98, -1.26]], 0.14, 0.05, { color: 0x94704e }, 3, 5);
		f.bead([0.5, -0.3, 0.78], [0.16, 0.1, 0.06], { color: flour, tint: 0 }, [0, 0.6, 0.4]);
	} });

	// Flour sack slumped over the shoulder, its tied neck hanging behind and its seam along the top.
	f.within([0.31, 1.37, -0.05], [-0.12, -0.1, 0], 1, () => {
		const sack = { color: 0xa88c62, top: 0xdcc69c };
		const slumped = lumpy(new IcosahedronGeometry(1, 2), 0.07, 16).scale(0.14, 0.13, 0.27);
		const p = slumped.getAttribute('position');
		// Both ends hang lower than the middle.
		for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - p.getZ(i) ** 2 * 1.5);
		f.add(slumped, sack);
		f.limb([[0, -0.09, -0.22], [0, -0.17, -0.29], [0, -0.26, -0.32]], 0.06, 0.055, sack, 2, 7);
		f.ring([0, -0.165, -0.285], [0, -0.8, -0.5], 0.052, 0.014, { color: LEATHER });
		f.add(new ConeGeometry(0.075, 0.09, 7, 1, true), { ...sack, at: [0, -0.235, -0.315], rot: [0.3, 0, 0] });
		f.limb([[0.02, 0.09, 0.2], [0.02, 0.137, 0.08], [0.02, 0.137, -0.08], [0.02, 0.09, -0.2]], 0.008, 0.008, { color: 0x9a7e54 }, 5, 4);
		// The mill's mark, a wheel, on the end that faces front.
		f.within([0, 0.028, 0.232], [-0.62, 0, 0], 1, () => {
			f.ring([0, 0, 0], [0, 0, 1], 0.042, 0.007, { color: 0xa84a34 }, 8);
			for (let i = 0; i < 2; i++) f.add(new BoxGeometry(0.078, 0.01, 0.01), { color: 0xa84a34, at: [0, 0, 0.001 * i], rot: [0, 0, 0.785 + i * 1.571] });
		});
	});
	const left: Point = [0.41, 1.32, 0.18];
	f.arm({ shoulder: [0.205, 1.25, 0.03], elbow: [0.41, 1.06, 0.17], wrist: left, r: 0.066, sleeve: dress, skin: SKIN, rolled: true });
	f.hand(left, [-0.35, 1, -0.05], [0.5, 0, 1], -1, SKIN, 1.05);
	const hip: Point = [-0.235, 0.98, 0.1];
	f.arm({ shoulder: [-0.2, 1.25, 0], elbow: [-0.38, 1.05, -0.05], wrist: hip, r: 0.066, sleeve: dress, skin: SKIN, rolled: true });
	f.hand(hip, [0.75, -0.4, 0.5], [-0.35, 0.1, 1], -1, SKIN, 1.05);
	return f.build('art:miller');
}

/** A stranger off the road: a mustard cloak with its hood down, a bandaged brow, and an arm held across sore ribs. */
export function traveller(): BufferGeometry {
	const f = new Figure(28);
	const cloak = { color: 0x9a6c1e, top: 0xd9a640 };
	const shirt = { color: 0x5d6a5a, top: 0x8a9a84 };
	const flat = 0.8;

	legs(f, { hip: 0.82, apart: 0.105, r: 0.078, trousers: 0x5a4c40, boot: LEATHER, bootTop: 0.4, cuff: 0x8a6446 });
	f.turned([[0.16, 0.78], [0.17, 0.92], [0.18, 1.12], [0.185, 1.24], [0.13, 1.36], [0.06, 1.44]], shirt, flat, 12);
	f.belt(0.9, 0.182, 0.02, { color: LEATHER_DARK }, flat);
	f.add(new BoxGeometry(0.055, 0.045, 0.02), { color: IRON, at: [0, 0.9, 0.156] });
	// Cloak, open down the front and short enough to walk in, clasped at the neck.
	f.panel([[0.3, 0.52], [0.262, 0.78], [0.225, 1.02], [0.232, 1.22], [0.18, 1.36], [0.085, 1.44]], Math.PI * 2 - 1.05, cloak, flat, Math.PI, 14);
	f.panel([[0.308, 0.51], [0.3, 0.555]], Math.PI * 2 - 1.05, { color: 0x6a4a18 }, flat, Math.PI, 14);
	f.bead([0, 1.375, 0.125], [0.03, 0.03, 0.018], { color: STEEL });
	// The hood, lying round the shoulders.
	f.add(lumpy(new TorusGeometry(0.135, 0.058, 6, 12).rotateX(Math.PI / 2), 0.08, 12), { ...cloak, at: [0, 1.4, -0.03], rot: [-0.25, 0, 0], scale: [1, 0.9, 0.95] });
	f.add(lumpy(new IcosahedronGeometry(0.12, 1), 0.1, 13), { ...cloak, at: [0, 1.36, -0.17], scale: [1, 0.85, 0.6] });

	f.head({ at: [0, 1.58, 0.04], r: 0.122, rot: [0.1, 0.1, 0.05], skin: 0xc98d62, brow: 0x2e211a, wear: () => {
		f.hair(0x2e211a, 0x5a4030, 1.6, -0.42, 6);
		for (const s of SIDES) f.limb([[s * 0.1, 0.88, 0.62], [s * 0.62, 0.62, 0.62], [s * 0.95, 0.05, 0.25]], 0.17, 0.08, { color: 0x3a2a20, top: 0x5a4030 }, 4, 5);
		// Bandage round the brow, tied behind.
		f.add(new CylinderGeometry(1.1, 1.08, 0.3, 14, 1, true), { color: LINEN, top: LINEN, at: [0, 0.52, -0.02], rot: [-0.2, 0, 0.08], scale: [0.95, 1, 1.03] });
		f.dot([0.42, 0.56, 1.0], [0.15, 0.1, 0.03], { color: 0xa24a38, tint: 0 }, [0, 0.4, 0]);
		for (const s of SIDES) f.limb([[0, 0.3, -1.12], [s * 0.22, -0.05, -1.24], [s * 0.26, -0.4, -1.16]], 0.09, 0.05, { color: LINEN_SHADE }, 3, 4);
	} });

	// One arm across the ribs, the other hand resting on it.
	const ribs: Point = [0.02, 1.06, 0.225];
	f.arm({ shoulder: [-0.2, 1.3, 0], elbow: [-0.31, 1.06, 0.08], wrist: ribs, r: 0.064, sleeve: shirt, skin: TANNED, cuff: LINEN_SHADE });
	f.hand(ribs, [1, 0.05, -0.15], [0, 0, 1], 1, 0xc98d62, 1.05);
	const lap: Point = [0.17, 0.95, 0.2];
	f.arm({ shoulder: [0.2, 1.3, 0], elbow: [0.31, 1.05, 0.05], wrist: lap, r: 0.064, sleeve: shirt, skin: TANNED, cuff: LINEN_SHADE });
	f.hand(lap, [-0.9, -0.25, 0.2], [0.1, 0.3, 1], -1, 0xc98d62, 1.05);
	return f.build('art:traveller');
}
