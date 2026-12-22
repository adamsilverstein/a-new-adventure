import { BoxGeometry, OctahedronGeometry } from 'three';
import { type Body, FAMILY } from './body';
import type { measure } from './rig';
import { loft, tube } from './shapes';
import { shade, type Skin } from './skin';
import { SWORD_AT, SWORD_ROT } from './sword';

type Side = 'L' | 'R';
/** The boots' turned-down lining. */
const CUFF = 0x94602f;
const SIDES: readonly Side[] = ['L', 'R'];

/** Sleeves, bracers and hands: the right closed on the sword's grip, the left open at the heir's side. */
export function addArms(skin: Skin, p: Body): void {
	const g = p.girth;
	const u = p.upperArm;
	const f = p.foreArm;
	const flesh = p.colors.skin;
	const tunic = p.colors.tunic;
	const leather = FAMILY.boots;
	for (const s of SIDES) {
		// +1 towards the outside of the arm.
		const out = s === 'L' ? 1 : -1;
		// Sleeve: full at the shoulder, creased above the elbow, turned back below it.
		const crease = (depth: number, turn: number) => (a: number) => 1 + depth * Math.cos(a * 3 + turn);
		const elbow = { bone: `LowerArm.${s}` as const, from: -u * 0.82, to: -u * 1.12 };
		skin.add(
			loft([
				{ y: 0.047 * g, rx: 0.024 * g, x: -out * 0.024 },
				{ y: 0.028 * g, rx: 0.052 * g, x: -out * 0.008 },
				{ y: -0.012, rx: 0.064 * g, k: crease(0.03, 0) },
				{ y: -u * 0.24, rx: 0.062 * g, k: crease(0.05, 0.8) },
				{ y: -u * 0.5, rx: 0.055 * g, k: crease(0.05, 1.8) },
				{ y: -u * 0.76, rx: 0.052 * g, k: crease(0.06, 3) },
				{ y: -u * 0.9, rx: 0.053 * g, k: crease(0.07, 4) },
				{ y: -u * 1.02, rx: 0.051 * g, k: crease(0.04, 5) },
				{ y: -u * 1.12, rx: 0.051 * g },
			], 9, true),
			{ bone: `UpperArm.${s}`, color: shade(tunic, 0.92), top: shade(tunic, 1.06), blend: elbow },
		);
		skin.add(loft([{ y: -f * 0.02, rx: 0.046 * g }, { y: -f * 0.05, rx: 0.057 * g }, { y: -f * 0.17, rx: 0.056 * g }, { y: -f * 0.2, rx: 0.042 * g }], 9), { bone: `LowerArm.${s}`, color: shade(tunic, 0.62) });

		// Forearm in a laced leather bracer.
		skin.add(loft([{ y: 0.01, rx: 0.036 * g }, { y: -f * 0.22, rx: 0.043 * g }, { y: -f * 0.45, rx: 0.041 * g }, { y: -f * 0.8, rx: 0.031 * g }, { y: -f * 1.02, rx: 0.028 * g, rz: 0.033 * g }], 7), { bone: `LowerArm.${s}`, color: flesh });
		skin.add(loft([{ y: -f * 0.44, rx: 0.044 * g }, { y: -f * 0.46, rx: 0.051 * g }, { y: -f * 0.68, rx: 0.046 * g }, { y: -f * 0.88, rx: 0.044 * g }, { y: -f * 0.91, rx: 0.034 * g }], 8), { bone: `LowerArm.${s}`, color: shade(leather, 0.9), top: shade(leather, 1.08) });
		for (const at of [0.54, 0.79]) {
			skin.add(loft([{ y: -f * at + 0.009, rx: 0.045 * g }, { y: -f * at + 0.006, rx: 0.054 * g }, { y: -f * at - 0.006, rx: 0.053 * g }, { y: -f * at - 0.009, rx: 0.044 * g }], 8), { bone: `LowerArm.${s}`, color: FAMILY.belt });
			skin.add(new BoxGeometry(0.012, 0.022, 0.022), { bone: `LowerArm.${s}`, color: FAMILY.gold, at: [out * 0.053 * g, -f * at, 0] });
		}

		if (s === 'L') openHand(skin, g, flesh);
		else swordHand(skin, g, flesh);
	}
}

/** Fingers and thumb hanging loose, palm to the thigh. */
function openHand(skin: Skin, g: number, flesh: number): void {
	const o = { bone: 'Hand.L' as const, color: flesh, tint: 0.03 };
	skin.add(loft([{ y: 0.014, rx: 0.026 * g, rz: 0.029 * g }, { y: -0.02 * g, rx: 0.026 * g, rz: 0.04 * g }, { y: -0.052 * g, rx: 0.021 * g, rz: 0.045 * g }, { y: -0.068 * g, rx: 0.013 * g, rz: 0.038 * g }], 7, true), o);
	for (let i = 0; i < 4; i++) {
		// Index forward; the middle finger longest, and each more curled than the last.
		const z = (0.031 - i * 0.0205) * g;
		const long = [0.052, 0.06, 0.055, 0.043][i]! * g;
		const curl = (0.012 + i * 0.005) * g;
		skin.add(tube([[0, -0.054 * g, z], [0.002, -0.06 * g - long * 0.35, z * 1.08], [-curl * 0.5, -0.06 * g - long * 0.72, z * 1.1], [-curl * 1.6, -0.06 * g - long, z * 1.05]], [0.0115, 0.012, 0.0105, 0.007].map((r) => r * g), 5), o);
	}
	skin.add(tube([[-0.006, -0.012 * g, 0.026 * g], [-0.012 * g, -0.036 * g, 0.05 * g], [-0.017 * g, -0.066 * g, 0.056 * g], [-0.021 * g, -0.082 * g, 0.052 * g]], [0.014, 0.0145, 0.012, 0.008].map((r) => r * g), 5), o);
}

/** A fist closed round the grip, built in the sword's own space so it always holds it. */
function swordHand(skin: Skin, g: number, flesh: number): void {
	const o = { bone: 'Hand.R' as const, color: flesh, tint: 0.03 };
	const held = { ...o, at: SWORD_AT, rot: SWORD_ROT };
	// Wrist into the back of the hand, which lies on the outside of the grip.
	skin.add(loft([{ y: 0.016, rx: 0.027 * g, rz: 0.031 * g }, { y: -0.006, rx: 0.029 * g, rz: 0.036 * g, x: -0.004 }, { y: -0.034 * g, rx: 0.024 * g, rz: 0.042 * g, x: -0.016 }, { y: -0.068 * g, rx: 0.018 * g, rz: 0.036 * g, x: -0.02, z: 0.01 }, { y: -0.084 * g, rx: 0.01 * g, rz: 0.022 * g, x: -0.02, z: 0.016 }], 7, true), o);
	for (let i = 0; i < 4; i++) {
		const y = (0.027 - i * 0.0205) * g;
		const r = (i === 3 ? 0.0105 : 0.012) * g;
		skin.add(tube([[-0.028, y, 0.012], [-0.017, y, 0.031], [0.009, y - 0.001, 0.034], [0.028, y - 0.002, 0.014], [0.024, y - 0.002, -0.012], [0.008, y, -0.022]], [r, r * 1.12, r * 1.08, r, r * 0.95, r * 0.6], 5), held);
	}
	skin.add(tube([[-0.02, 0.018 * g, -0.018], [-0.002, 0.008 * g, -0.034], [0.02, -0.01 * g, -0.032], [0.034, -0.022 * g, -0.012]], [0.014, 0.0145, 0.0125, 0.008].map((r) => r * g), 5), held);
}

/** Trousers bloused into boots with turned-down cuffs, straps and proper soles. */
export function addLegs(skin: Skin, p: Body, m: ReturnType<typeof measure>): void {
	const g = p.girth;
	const cloth = FAMILY.trousers;
	const leather = FAMILY.boots;
	const { thigh, shin } = m;
	for (const s of SIDES) {
		const out = s === 'L' ? 1 : -1;
		const upper = `UpperLeg.${s}` as const;
		const lower = `LowerLeg.${s}` as const;
		const foot = `Foot.${s}` as const;
		const crease = (depth: number, turn: number) => (a: number) => 1 + depth * Math.cos(a * 3 + turn * out);
		skin.add(
			loft([
				{ y: 0.03, rx: 0.066 * g },
				{ y: -thigh * 0.25, rx: 0.07 * g, rz: 0.074 * g, k: crease(0.04, 0) },
				{ y: -thigh * 0.6, rx: 0.063 * g, rz: 0.066 * g, k: crease(0.05, 1.2) },
				{ y: -thigh * 0.86, rx: 0.059 * g, k: crease(0.06, 2.4) },
				{ y: -thigh, rx: 0.058 * g, k: crease(0.04, 3.2) },
				{ y: -thigh - shin * 0.14, rx: 0.058 * g, k: crease(0.06, 4) },
				{ y: -thigh - shin * 0.42, rx: 0.063 * g, k: crease(0.06, 5) },
				{ y: -thigh - shin * 0.54, rx: 0.052 * g },
			], 9),
			{ bone: upper, color: shade(cloth, 0.9), top: shade(cloth, 1.1), blend: { bone: lower, from: -thigh * 0.86, to: -thigh * 1.14 } },
		);
		// A leather patch keeps the knee full when it bends.
		skin.add(loft([{ y: 0.052 * g, rx: 0.02 * g, rz: 0.016 * g }, { y: 0.026 * g, rx: 0.043 * g, rz: 0.034 * g }, { y: -0.026 * g, rx: 0.044 * g, rz: 0.036 * g }, { y: -0.056 * g, rx: 0.022 * g, rz: 0.018 * g }], 7, true), { bone: lower, color: 0x6b4c36, at: [0, 0, 0.028 * g] });

		// Boot: shaft into the ankle, a folded cuff, two straps.
		skin.add(loft([{ y: -shin * 0.5, rx: 0.06 * g }, { y: -shin * 0.62, rx: 0.063 * g, rz: 0.066 * g }, { y: -shin * 0.82, rx: 0.057 * g, rz: 0.061 * g }, { y: -shin * 0.96, rx: 0.053 * g, rz: 0.06 * g }, { y: -shin * 1.08, rx: 0.05 * g, rz: 0.06 * g }], 9), {
			bone: lower,
			color: shade(leather, 0.88),
			top: leather,
			blend: { bone: foot, from: -shin * 0.92, to: -shin * 1.06 },
		});
		skin.add(loft([{ y: -shin * 0.47, rx: 0.058 * g }, { y: -shin * 0.45, rx: 0.071 * g }, { y: -shin * 0.585, rx: 0.079 * g, k: (a) => 1 + 0.05 * Math.cos(a * 5) }, { y: -shin * 0.6, rx: 0.06 * g }], 10), { bone: lower, color: CUFF, top: shade(CUFF, 1.08) });
		for (const at of [0.72, 0.87]) {
			const r = (at < 0.8 ? 0.065 : 0.06) * g;
			skin.add(loft([{ y: -shin * at + 0.01, rx: r * 0.9 }, { y: -shin * at + 0.007, rx: r, rz: r * 1.07 }, { y: -shin * at - 0.007, rx: r, rz: r * 1.07 }, { y: -shin * at - 0.01, rx: r * 0.9 }], 8), { bone: lower, color: FAMILY.belt });
			skin.add(new OctahedronGeometry(0.014, 0), { bone: lower, color: FAMILY.gold, at: [out * r, -shin * at, 0], scale: [0.6, 1, 1] });
		}
		boot(skin, foot, g, out, leather);
	}
}

/** Foot sections, heel to toe: [forward, half-width, top, shift towards the big toe]. */
const FOOT: [number, number, number, number][] = [[-0.056, 0.026, -0.01, 0], [-0.036, 0.042, 0.018, 0], [0.012, 0.042, 0.022, 0], [0.06, 0.047, -0.008, 0.003], [0.106, 0.05, -0.028, 0.006], [0.14, 0.04, -0.036, 0.01], [0.16, 0.02, -0.046, 0.012]];

function boot(skin: Skin, foot: `Foot.${Side}`, g: number, out: number, leather: number): void {
	const sole = -0.063;
	// Built standing up, then laid along the floor: loft y runs to the toe, loft z becomes down.
	const lay = (top: (y: number) => number, bottom: number, wide: number, long: number, k?: (a: number) => number) =>
		loft(FOOT.map(([z, w, t, shift]) => ({ y: z * long, rx: w * g * wide, rz: (top(t) - bottom) / 2, x: -out * shift * g, z: -(top(t) + bottom) / 2, k })), 8, true).rotateX(Math.PI / 2);
	skin.add(lay((t) => t, sole - 0.004, 1, 1), { bone: foot, color: shade(leather, 0.9), top: shade(leather, 1.05) });
	// Sole: a flat slab, darker and proud all round.
	const square = (a: number) => (Math.abs(Math.sin(a * 2)) > 0.5 ? 1.38 : 1);
	skin.add(lay(() => sole, -0.079, 1.13, 1.05, square), { bone: foot, color: shade(FAMILY.belt, 0.7) });
}
