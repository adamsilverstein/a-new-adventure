import { BoxGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { type Body, FAMILY } from './body';
import type { measure } from './rig';
import { loft, type Point, type Ring, sheet, smooth, tube } from './shapes';
import { shade, type Skin, type Weights } from './skin';

type Measure = ReturnType<typeof measure>;

/** Half-depth of the body at the belt. Close to the chest's, so the front hangs upright: a front that leans in washes out in the rim from the game's camera. */
const depth = (p: Body) => Math.max(p.waistR * 0.8, p.chestR * 0.75);

/** The tunic body as rings in the Spine bone's space, belt to neck, square across the shoulders. */
function torso(p: Body, m: Measure): Ring[] {
	const wr = p.waistR;
	const cr = p.chestR;
	const top = m.chestOff + m.neckY;
	const shoulder = m.chestOff + m.shoulderY;
	const slope = top - shoulder;
	const across = Math.max(cr * 1.06, p.shoulderW * 0.98);
	// Cloth bloused over the belt, its folds gone by the chest.
	const folds = (by: number) => (a: number) => 1 + by * Math.cos(a * 9 + 0.5) + by * 0.5 * Math.cos(a * 4);
	const deep = depth(p);
	return [
		{ y: -0.055, rx: wr * 1.06, rz: deep * 0.93, k: folds(0.03) },
		{ y: -0.01, rx: wr * 1.14, rz: deep, k: folds(0.045) },
		{ y: top * 0.2, rx: wr * 1.12, rz: deep * 0.98, k: folds(0.035) },
		{ y: top * 0.45, rx: (wr + cr) * 0.555, rz: Math.max(deep, (wr + cr) * 0.38), k: folds(0.015) },
		{ y: top * 0.68, rx: cr * 1.1, rz: cr * 0.77 },
		{ y: shoulder - slope * 0.5, rx: across, rz: cr * 0.68 },
		{ y: shoulder + slope * 0.3, rx: across * 0.84, rz: cr * 0.58 },
		{ y: shoulder + slope * 0.75, rx: across * 0.52, rz: cr * 0.48 },
		{ y: shoulder + slope * 1.1, rx: 0.05, rz: 0.05 },
	];
}

/** The tunic's half-widths at `y`, for things worn over it. */
function girthAt(rings: Ring[], y: number): { rx: number; rz: number } {
	let i = 0;
	while (i < rings.length - 2 && y > rings[i + 1]!.y) i++;
	const a = rings[i]!;
	const b = rings[i + 1]!;
	const t = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
	return { rx: a.rx + (b.rx - a.rx) * t, rz: a.rz! + (b.rz! - a.rz!) * t };
}

/** Weights for anything lying on the tunic, in the Spine bone's space: hips at the belt, chest at the top. */
const followBody = (m: Measure) => (_x: number, y: number): Weights => {
	const chest = smooth(m.chestOff * 0.6, m.chestOff * 1.3, y);
	const hips = smooth(0.02, -0.05, y);
	return [['Spine', 1 - chest - hips], ['Chest', chest], ['Hips', hips]];
};

/** Tunic, belt, sash and collar. */
export function addClothes(skin: Skin, p: Body, m: Measure): void {
	const wr = p.waistR;
	const cr = p.chestR;
	const tunic = p.colors.tunic;
	const trim = shade(tunic, 0.6);
	const rings = torso(p, m);
	const body = followBody(m);
	skin.add(loft(rings, 18), { bone: 'Spine', color: shade(tunic, 0.92), top: shade(tunic, 1.06), weigh: body });
	// Three toggles down the front, clear of the sash.
	for (const f of [0.12, 0.27, 0.42]) {
		const y = (m.chestOff + m.neckY) * f;
		skin.add(new OctahedronGeometry(0.013, 0), { bone: 'Spine', color: 0xc08a4a, at: [-0.012, y, girthAt(rings, y).rz * 1.03 + 0.004], scale: [1, 1.2, 0.7], weigh: body });
	}

	// Skirt in deep folds with a dark hem. It follows the thighs, so a stride or a kneel lifts it instead of poking through.
	const pleats = (by: number) => (a: number) => 1 + by * Math.cos(a * 8);
	const thick = depth(p) - wr * 0.8;
	skin.add(
		loft([
			{ y: 0.075, rx: wr * 1.05, rz: wr * 0.78 + thick },
			{ y: 0.02, rx: wr * 1.14, rz: wr * 0.88 + thick, k: pleats(0.03) },
			{ y: -0.08, rx: wr * 1.33, rz: wr * 1.04 + thick, k: pleats(0.055) },
			{ y: -0.172, rx: wr * 1.48, rz: wr * 1.17 + thick, k: pleats(0.075) },
			{ y: -0.2, rx: wr * 1.52, rz: wr * 1.21 + thick, k: pleats(0.08) },
		], 32),
		{
			bone: 'Hips',
			color: shade(tunic, 0.88),
			top: tunic,
			paint: (_x, y) => (y < -0.172 ? trim : undefined),
			weigh: (x, y) => {
				const legs = 0.62 * smooth(-0.01, -0.2, y);
				const left = smooth(-m.hipW, m.hipW, x);
				return [['Hips', 1 - legs], ['UpperLeg.L', legs * left], ['UpperLeg.R', legs * (1 - left)]];
			},
		},
	);

	// Belt: a thick strap with a gold buckle, its tongue hanging, a pouch on one hip and a small knife on the other.
	const bx = wr * 1.18;
	const bz = depth(p) * 1.08;
	skin.add(loft([{ y: 0.085, rx: bx - 0.012, rz: bz - 0.012 }, { y: 0.08, rx: bx + 0.012, rz: bz + 0.012 }, { y: 0.04, rx: bx + 0.012, rz: bz + 0.012 }, { y: 0.035, rx: bx - 0.012, rz: bz - 0.012 }], 18), { bone: 'Hips', color: FAMILY.belt });
	const front = bz + 0.02;
	for (const y of [0.034, 0.086]) skin.add(new BoxGeometry(0.076, 0.013, 0.016), { bone: 'Hips', color: FAMILY.gold, at: [0, y, front] });
	for (const x of [-0.032, 0.032]) skin.add(new BoxGeometry(0.013, 0.05, 0.015), { bone: 'Hips', color: FAMILY.gold, at: [x, 0.06, front] });
	skin.add(new BoxGeometry(0.044, 0.009, 0.012), { bone: 'Hips', color: shade(FAMILY.gold, 1.3), at: [0.01, 0.06, front + 0.008] });
	skin.add(new BoxGeometry(0.026, 0.12, 0.01), { bone: 'Hips', color: shade(FAMILY.belt, 1.15), at: [0.058, 0.0, front + 0.004], rot: [-0.2, 0.2, 0.12] });
	/** A place on the belt, `a` round from the front, and the way it faces. */
	const hung = (a: number, y: number, out: number): { at: Point; rot: Point } => ({ at: [Math.sin(a) * (bx + out), y, Math.cos(a) * (bz + out)], rot: [0, a, 0] });
	const leather = shade(FAMILY.boots, 1.05);
	skin.add(new IcosahedronGeometry(0.05, 1), { bone: 'Hips', color: shade(leather, 0.85), top: leather, ...hung(1.05, 0.005, 0.034), scale: [1, 1.05, 0.65] });
	skin.add(new BoxGeometry(0.08, 0.042, 0.052), { bone: 'Hips', color: shade(leather, 0.7), ...hung(1.05, 0.036, 0.034) });
	skin.add(new OctahedronGeometry(0.011, 0), { bone: 'Hips', color: FAMILY.gold, ...hung(1.05, 0.014, 0.068) });
	const knife = hung(-0.75, -0.02, 0.028);
	skin.add(loft([{ y: 0.05, rx: 0.018, rz: 0.012 }, { y: -0.05, rx: 0.015, rz: 0.01 }, { y: -0.095, rx: 0.004 }], 5, true), { bone: 'Hips', color: shade(FAMILY.belt, 1.4), ...knife });
	skin.add(loft([{ y: 0.115, rx: 0.014 }, { y: 0.1, rx: 0.011 }, { y: 0.06, rx: 0.012 }, { y: 0.05, rx: 0.02 }], 5, true), { bone: 'Hips', color: shade(FAMILY.trousers, 1.25), ...knife });

	// Heirloom sash, shoulder to hip, lying on the tunic in two folds, so the family colour also shows from the front.
	const lean = 0.7;
	const mid = m.chestOff + m.neckY * 0.3;
	const over = (a: number): Point => {
		let y = mid;
		for (let i = 0; i < 8; i++) y = Math.min(m.chestOff + m.shoulderY + 0.012, Math.max(0.03, mid - lean * girthAt(rings, y).rx * Math.sin(a)));
		const g = girthAt(rings, y);
		return [Math.sin(a) * (g.rx + 0.006), y, Math.cos(a) * (g.rz + 0.008)];
	};
	const across: [number, number][] = [[-0.036, -0.004], [-0.02, 0.016], [0, 0.007], [0.02, 0.016], [0.036, -0.004]];
	const band = (u: number, w: number, t: number): Point => {
		const a = u * Math.PI * 2;
		const [x, y, z] = over(a);
		// Lay the width up the body, and slide it inwards where the band crosses the shoulder.
		return [x + Math.sin(a) * t + w * lean * 0.71, y + w * 0.76, z + Math.cos(a) * t];
	};
	const sash = { bone: 'Spine' as const, color: FAMILY.cape, tint: 0.08, weigh: body };
	skin.add(sheet(26, 4, (u, v) => band(u, ...across[Math.round(v * 4)]!)), sash);
	// A lining under it: the grandfather's ghost shows through one layer, and the red must hold (#173).
	skin.add(sheet(26, 1, (u, v) => band(u, (v - 0.5) * 0.066, -0.001)), sash);

	// Cowl collar in the family red, falling in soft folds round the neck, pinned with the heirloom brooch.
	const neck = m.neckY * 0.98;
	const cowl = (depth: number, turn: number) => (a: number) => 1 + depth * Math.cos(a * 5 + turn);
	const cx = cr * 0.72;
	const cz = cr * 0.55;
	skin.add(
		loft([
			{ y: neck - 0.05, rx: cx * 1.12, rz: cz * 1.22, k: cowl(0.05, 0) },
			{ y: neck - 0.028, rx: cx * 1.22, rz: cz * 1.34, k: cowl(0.05, 0) },
			{ y: neck - 0.004, rx: cx * 1.04, rz: cz * 1.12, k: cowl(0.04, 0.6) },
			{ y: neck + 0.004, rx: cx * 1.06, rz: cz * 1.14, k: cowl(0.04, 0.9) },
			{ y: neck + 0.03, rx: cx * 0.86, rz: cz * 0.94, k: cowl(0.04, 1.4) },
			{ y: neck + 0.012, rx: cx * 0.6, rz: cz * 0.66 },
		], 15),
		{ bone: 'Chest', color: shade(FAMILY.cape, 0.9), top: shade(FAMILY.cape, 1.08), tint: 0.08 },
	);
	const size = 0.6 + 0.36 * p.girth;
	const pin: { bone: 'Chest'; at: Point; rot: Point } = { bone: 'Chest', at: [0, neck - 0.028, cz * 1.34 + 0.008], rot: [1.25, 0, 0] };
	skin.add(new CylinderGeometry(0.026, 0.034, 0.018, 9), { ...pin, color: FAMILY.gold, scale: [size, 1, size] });
	skin.add(new OctahedronGeometry(0.017 * size, 0), { ...pin, at: [0, neck - 0.024, cz * 1.34 + 0.018], color: shade(FAMILY.cape, 1.25) });
}

/** The family cape, gold at the hem: the biggest surface the camera sees. It hangs from the shoulders in folds that deepen towards the hem. */
export function addCape(skin: Skin, p: Body, m: Measure): void {
	const cr = p.chestR;
	const length = m.shoulderY + m.spineOff + m.chestOff + m.thigh * p.cape;
	const top = m.shoulderY + 0.05;
	// Swung back against the hunch, so the old heir's cape falls straight.
	const hunch = p.posture.spine + p.posture.chest;
	const gold = 0.045 / length;
	/** Heights down the cape: over the shoulders, then to the hem, the last band the gold. */
	const rows = [0, 0.05, 0.13, 0.27, 0.45, 0.64, 0.82, 1 - gold, 1];
	const cloth = (u: number, v: number): Point => {
		const f = rows[Math.round(v * (rows.length - 1))]!;
		const half = 1.12 + 0.24 * smooth(0, 0.35, f);
		const a = Math.PI + half - u * half * 2;
		// Gathered at the neck, out over the shoulders, then down.
		const drape = f < 0.05 ? 0.6 : 0.86 + 0.7 * f;
		const fold = Math.cos((u - 0.5) * Math.PI * 2 * 4.5);
		const r = cr * drape * (1 + (0.02 + 0.075 * f) * fold);
		// The hunched back carries the hang away from the collar: bring the top edge back to it.
		const reach = hunch * 0.26 * (1 - smooth(0, 0.1, f));
		return [Math.sin(a) * r * 1.25, -length * f + 0.008 * f * fold, Math.cos(a) * r * 0.9 + reach];
	};
	const hang = { bone: 'Chest' as const, at: [0, top, -0.02 - hunch * 0.22] as Point, rot: [-hunch * 0.8, 0, 0] as Point, blend: { bone: 'Cape' as const, from: top - 0.12, to: top - length * 0.7 } };
	const columns = 27;
	const red = sheet(columns, rows.length - 2, (u, v) => cloth(u, (v * (rows.length - 2)) / (rows.length - 1)));
	skin.add(red, { ...hang, color: shade(FAMILY.cape, 0.94), top: shade(FAMILY.cape, 1.04), tint: 0.04 });
	skin.add(sheet(columns, 1, (u, v) => cloth(u, (v + rows.length - 2) / (rows.length - 1))), { ...hang, color: FAMILY.gold });
	// Gold cords down the open edges, and a clasp on each shoulder.
	for (const u of [0, 1]) {
		const edge = [1, 2, 3, 4, 5, 6, 7].map((r) => cloth(u, r / (rows.length - 1)));
		skin.add(tube(edge, edge.map(() => 0.008), 3), { ...hang, color: FAMILY.gold });
		skin.add(new CylinderGeometry(0.018 * p.girth, 0.025 * p.girth, 0.016, 8), { bone: 'Chest', color: FAMILY.gold, at: [(u ? 1 : -1) * cr * 0.8, m.neckY * 0.98 - 0.02, cr * 0.42], rot: [0.9, 0, (u ? -1 : 1) * 0.5] });
	}
}
