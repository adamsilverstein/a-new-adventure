import { BoxGeometry, type BufferGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry, TorusGeometry } from 'three';
import { folded, tapered } from './creatures/shapes';
import { board, convex, hoop, prism, shade, turned } from './kit/joinery';
import { lumpy, Parts } from './kit/parts';
import { star } from './kit/props';
import { PALETTE } from './palette';

/**
 * Loot and the small things that fly about: coins, the coin sack, a fallen heir's cairn, the family
 * blade and crest, the bridge iron, bolts of fire, dizzy stars and what a smashed prop breaks into. Plain geometry, built fresh on each call, so the caller
 * owns it and disposes it. The sack and cairn are vertex-coloured, a flame is shaded in
 * white for its material to colour, and the rest take one colour from the caller's material.
 */

type V3 = [number, number, number];
const HALF = Math.PI / 2;

/**
 * A minted coin of radius `r`, its axis along y like a cylinder's: a raised rim and a star on each face.
 * The star gains points with size, so a bigger coin reads as worth more by shape as well.
 */
export function coinGeometry(r: number, thick = 0.05): BufferGeometry {
	const p = new Parts(1);
	const t = thick / 2;
	const dish = t * 0.45;
	const gold = { color: 0xffffff, tint: 0 };
	p.add(turned([[0.001, -dish], [r * 0.74, -dish], [r * 0.82, -t], [r * 0.95, -t], [r, -t * 0.5], [r, t * 0.5], [r * 0.95, t], [r * 0.82, t], [r * 0.74, dish], [0.001, dish]], 12), gold);
	const points = r > 0.2 ? 6 : r > 0.15 ? 5 : 4;
	for (const s of [-1, 1]) p.add(star(r * 0.58, r * 0.27, t * 0.9, points), { ...gold, at: [0, s * dish, 0], rot: [-s * HALF, 0, 0] });
	return bare(p.build('coin').geometry);
}

/** Without the vertex colours, for a material that has its own. */
function bare(geo: BufferGeometry): BufferGeometry {
	geo.deleteAttribute('color');
	return geo;
}

/** A bulging coin sack about `r` in radius, centred on its belly: gathered at a corded neck, patched, a seam down one side. */
export function sackGeometry(r: number): BufferGeometry {
	const p = new Parts(5);
	const hide = 0x8a6238;
	const k = (n: number) => n * r;
	const belly = turned([[0.001, k(-0.86)], [k(0.62), k(-0.8)], [k(0.92), k(-0.45)], [k(1), k(-0.05)], [k(0.9), k(0.36)], [k(0.68), k(0.6)]], 14, 0.03, 2);
	p.add(belly, { color: shade(hide, 0.62), top: hide, tint: 0.08 });
	// Gathers running up into the neck, and a pinched ruff above the cord.
	const pleated = (profile: [number, number][], depth: number) => folded(profile.map(([a, y]) => [k(a), k(y)]), 7, depth);
	p.add(pleated([[0.97, 0.28], [0.66, 0.68], [0.24, 0.9]], 0.05), { color: hide, top: shade(hide, 1.15), tint: 0.08 });
	p.add(turned([[k(0.2), k(0.88)], [k(0.36), k(1.17)], [0.001, k(1.0)]], 14, 0.12, 1), { color: shade(hide, 0.75), top: shade(hide, 1.5) });
	p.add(new TorusGeometry(k(0.23), k(0.055), 4, 9), { color: 0xd8bc84, at: [0, k(0.91), 0], rot: [HALF, 0, 0] });
	for (const s of [-1, 1]) p.add(tapered([[0, k(0.91), k(0.25)], [s * k(0.16), k(0.74), k(0.62)], [s * k(0.24), k(0.42), k(0.96)]], k(0.045), k(0.035), 4, 4), { color: 0xd8bc84 });
	// A patch, stitched on.
	const patch: V3 = [Math.sin(-0.75), 0.02, Math.cos(-0.75)];
	board(p, k(0.46), k(0.42), k(0.06), { color: 0xa87c4c, edge: 0xd8bc84, worn: k(0.05), vary: 0, at: [patch[0] * k(0.95), k(0.02), patch[2] * k(0.95)], rot: [0.05, -0.75, 0.15] });
	return p.build('sack').geometry;
}

/** The stones over a fallen heir, 1.1 m tall: a cairn with a strip of the family's cloth caught in it. */
export function cairnGeometry(): BufferGeometry {
	const p = new Parts(9);
	const rock = (r: number, at: V3, scale: V3, seed: number, detail = 1) =>
		p.add(lumpy(new IcosahedronGeometry(r, detail), 0.16, seed), { color: 0x67625e, top: 0xa8a198, at, scale, rot: [0, seed * 1.3, 0], tint: 0.09 });
	rock(0.45, [0, 0.2, 0], [1.05, 0.62, 0.9], 1);
	rock(0.34, [0.05, 0.53, 0.02], [1.08, 0.6, 0.95], 2);
	rock(0.25, [-0.03, 0.79, 0], [1.05, 0.62, 1], 3);
	rock(0.15, [0.02, 1, 0.01], [1.05, 0.75, 0.9], 4);
	for (const [a, r, s] of [[0.5, 0.52, 0.13], [1.7, 0.5, 0.17], [2.9, 0.48, 0.14], [4.2, 0.54, 0.16], [5.4, 0.5, 0.12]] as const) rock(s, [Math.sin(a) * r, s * 0.45, Math.cos(a) * r * 0.85], [1.15, 0.75, 1], 10 + Math.round(a * 3), 0);
	for (const [x, y, z, s] of [[-0.3, 0.38, 0.14, 0.12], [0.26, 0.66, -0.08, 0.1], [0.36, 0.12, 0.28, 0.12]] as const) p.add(lumpy(new IcosahedronGeometry(s, 0), 0.3, 7), { color: PALETTE.leafDark, top: PALETTE.moss, at: [x, y, z], scale: [1.4, 0.5, 1.1] });
	// The cloth, tied round the third stone and hanging down the front.
	p.add(hoop(0.262, 0, 0.07, 0.014, 9), { color: 0x7e1c1c, top: PALETTE.family, at: [-0.03, 0.79, 0] });
	for (const [x, len, lean] of [[-0.05, 0.34, -0.12], [0.03, 0.26, 0.16]] as const) board(p, 0.075, len, 0.014, { color: 0x7e1c1c, top: 0xc83838, edge: PALETTE.familyGold, vary: 0, at: [x - 0.03 + lean * 0.4, 0.79 - len / 2, 0.33], rot: [-0.24, 0, lean] });
	return p.build('cairn').geometry;
}

/** A stranger's grave by the road: a low heap of stones as long as a body, a flat one stood at its head, a scrap of a mustard cloak under them. */
export function graveGeometry(): BufferGeometry {
	const p = new Parts(31);
	const rock = (r: number, at: V3, scale: V3, seed: number) =>
		p.add(lumpy(new IcosahedronGeometry(r, 1), 0.17, seed), { color: 0x67625e, top: 0xa8a198, at, scale, rot: [0, seed * 1.7, 0], tint: 0.09 });
	for (let i = 0; i < 6; i++) for (const s of [-1, 1]) rock(0.17 + ((i * 5 + s) % 3) * 0.015, [-0.62 + i * 0.25, 0.07, s * (0.24 - Math.abs(i - 2.5) * 0.02)], [1.1, 0.7, 1], 3 + i * 2 + s);
	for (let i = 0; i < 5; i++) rock(0.19, [-0.5 + i * 0.25, 0.19 + (i % 2) * 0.02, (i % 2 ? 1 : -1) * 0.05], [1.15, 0.62, 1.1], 20 + i);
	board(p, 0.4, 0.78, 0.12, { color: 0x6f6a66, top: 0xb4ada4, edge: 0x8c867e, vary: 0.02, at: [-0.86, 0.34, 0], rot: [0.04, 1.2, 0.05] });
	board(p, 0.3, 0.34, 0.015, { color: 0x9a6c1e, top: 0xd9a640, edge: 0x6a4a18, vary: 0, at: [0.3, 0.1, 0.42], rot: [-1.25, 0.2, 0.1] });
	p.add(lumpy(new IcosahedronGeometry(0.12, 0), 0.3, 7), { color: PALETTE.leafDark, top: PALETTE.moss, at: [-0.6, 0.16, 0.26], scale: [1.4, 0.5, 1.1] });
	return p.build('grave').geometry;
}

/** The family blade in its three metals, point down from a guard at the origin: 0.85 m of steel, gold fittings, a bound grip. */
export function bladeGeometry(): { steel: BufferGeometry; gold: BufferGeometry; grip: BufferGeometry } {
	const plain = { color: 0xffffff, tint: 0 };
	const steel = new Parts(1);
	// A flat diamond in section, narrowing to a point, a fuller down each face.
	const section = (w: number, d: number, y: number): V3[] => [[-w, y, 0], [0, y, d], [w, y, 0], [0, y, -d]];
	const rings = [section(0.05, 0.016, -0.03), section(0.042, 0.014, -0.6), section(0.034, 0.012, -0.76)];
	const tip: V3 = [0, -0.895, 0];
	const faces: V3[][] = [];
	rings.forEach((a, i) => {
		const b = rings[i + 1];
		for (let j = 0; j < 4; j++) faces.push(b ? [a[j]!, a[(j + 1) % 4]!, b[(j + 1) % 4]!, b[j]!] : [a[j]!, a[(j + 1) % 4]!, tip]);
	});
	steel.add(convex(faces), plain);
	for (const s of [-1, 1]) steel.add(new BoxGeometry(0.014, 0.46, 0.006), { ...plain, at: [0, -0.28, s * 0.0155] });
	const gold = new Parts(1);
	board(gold, 0.11, 0.065, 0.075, { ...plain, edge: 0xffffff, vary: 0 });
	for (const s of [-1, 1]) {
		gold.add(tapered([[s * 0.04, 0, 0], [s * 0.12, 0.004, 0], [s * 0.18, -0.03, 0]], 0.024, 0.015, 4, 6), plain);
		gold.add(new OctahedronGeometry(0.028, 0), { ...plain, at: [s * 0.185, -0.035, 0] });
	}
	gold.add(turned([[0.02, 0.215], [0.044, 0.23], [0.05, 0.25], [0.036, 0.272], [0.014, 0.28], [0.016, 0.295], [0.001, 0.3]], 8), plain);
	gold.add(hoop(0.026, 0.045, 0.02, 0.008, 7), plain);
	const grip = new Parts(1);
	grip.add(new CylinderGeometry(0.023, 0.026, 0.19, 7, 1, true), { ...plain, at: [0, 0.125, 0] });
	for (let i = 0; i < 6; i++) grip.add(new TorusGeometry(0.026, 0.006, 3, 7), { ...plain, at: [0, 0.065 + i * 0.026, 0], rot: [HALF, 0.22, 0] });
	return { steel: bare(steel.build('steel').geometry), gold: bare(gold.build('gold').geometry), grip: bare(grip.build('grip').geometry) };
}

/**
 * A bolt of fire flying towards +z: a faceted coal one unit in radius, as far as it hurts, with
 * tongues of flame streaming behind. Shaded in white, darker down the tongues, so one geometry
 * serves every colour of bolt.
 */
export function flameGeometry(): BufferGeometry {
	const p = new Parts(3);
	p.add(lumpy(new IcosahedronGeometry(1, 1), 0.07, 4), { color: 0xd8d8d8, top: 0xffffff, tint: 0.12 });
	// Each tongue's gradient runs along y, so it is laid out upright and then turned back.
	const tongue = (a: number, out: number, length: number, r: number) => {
		const lick = tapered([[0, 0, 0], [0, length * 0.55, out * 0.5], [0, length, out * 0.2]], r, 0.02, 4, 5);
		p.add(lick, { color: 0xffffff, top: 0x7a7a7a, tint: 0.1, at: [Math.sin(a) * out, Math.cos(a) * out, -0.35], rot: [-HALF, 0, 0] });
	};
	tongue(0, 0, 2.3, 0.62);
	for (let i = 0; i < 6; i++) tongue(i * 1.047 + 0.3, 0.55, i % 2 ? 1.25 : 1.75, 0.36);
	return p.build('flame').geometry;
}

/** The family crest over a stash: a bevelled ring about 0.37 in radius facing z, six points round it. */
export function crestGeometry(): BufferGeometry {
	const p = new Parts(1);
	const plain = { color: 0xffffff, tint: 0 };
	p.add(turned([[0.235, 0], [0.26, -0.05], [0.33, -0.05], [0.35, 0], [0.33, 0.05], [0.26, 0.05], [0.235, 0]], 18), { ...plain, rot: [HALF, 0, 0] });
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		p.add(new OctahedronGeometry(0.06, 0), { ...plain, at: [Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0], rot: [0, 0, -a], scale: [0.8, 1.25, 0.8] });
	}
	return bare(p.build('crest').geometry);
}

/** The bar across a locked crest, along x: a strap of iron with a rivet at each end. */
export function crestBarGeometry(): BufferGeometry {
	const p = new Parts(1);
	const plain = { color: 0xffffff, tint: 0 };
	p.add(prism([[0.045, 0.03], [0.045, -0.03], [0, -0.05], [-0.045, -0.03], [-0.045, 0.03], [0, 0.05]], 0.62), plain);
	for (const s of [-1, 1]) p.add(new OctahedronGeometry(0.065, 0), { ...plain, at: [s * 0.3, 0, 0.02] });
	return bare(p.build('crest-bar').geometry);
}

/** The bridge iron: a forged tie bar 0.6 long on x, drawn out to an eye at one end and a wedged cross-head at the other. */
export function bridgeIronGeometry(): BufferGeometry {
	const p = new Parts(1);
	const plain = { color: 0xffffff, tint: 0 };
	const c = (r: number): [number, number][] => [[r, r * 0.5], [r * 0.5, r], [-r * 0.5, r], [-r, r * 0.5], [-r, -r * 0.5], [-r * 0.5, -r], [r * 0.5, -r], [r, -r * 0.5]];
	p.add(prism(c(0.045), 0.6), plain);
	for (const x of [-0.12, 0.02, 0.16]) p.add(prism(c(0.058), 0.035), { ...plain, at: [x, 0, 0] });
	// The eye, hammered thicker where it joins the bar.
	p.add(new TorusGeometry(0.12, 0.04, 6, 12), { ...plain, at: [0.4, 0, 0] });
	p.add(tapered([[0.2, 0, 0], [0.3, 0, 0]], 0.045, 0.062, 1, 6), plain);
	// The cross-head, thickest at the middle, with the wedge that holds it on.
	for (const s of [-1, 1]) p.add(tapered([[-0.3, 0, 0], [-0.3, 0, s * 0.12]], 0.066, 0.05, 1, 6), plain);
	for (const s of [-1, 1]) p.add(new OctahedronGeometry(0.056, 0), { ...plain, at: [-0.3, 0, s * 0.12] });
	p.add(prism([[0.02, 0.09], [0.02, -0.08], [-0.02, -0.08], [-0.02, 0.09]], 0.05), { ...plain, at: [-0.345, 0, 0] });
	return bare(p.build('bridge-iron').geometry);
}

/** A star that circles a dazed head, 0.1 in radius, facing +z. */
export function dizzyStarGeometry(): BufferGeometry {
	const p = new Parts(1);
	for (const s of [0, Math.PI]) p.add(star(0.1, 0.045, 0.035), { color: 0xffffff, tint: 0, rot: [0, s, 0] });
	return bare(p.build('dizzy-star').geometry);
}

/** What flies off when something breaks, by what it was made of. */
export type ShardKind = 'pot' | 'crate' | 'stone' | 'bone';

/** Three shapes of shard, each about 1 m across to scale down: curved sherds, split boards, chipped stone, bones. */
export function shardGeometries(kind: ShardKind): BufferGeometry[] {
	const make = (build: (p: Parts) => void) => {
		const p = new Parts(1);
		build(p);
		return bare(p.build('shard').geometry);
	};
	const plain = { color: 0xffffff, tint: 0 };
	switch (kind) {
		case 'pot': {
			// A piece of a pot's wall: curved, thick, broken to a different edge each time.
			const sherd = (top: number[], bottom: number[]) =>
				make((p) => {
					const at = (i: number, y: number, r: number): V3 => [Math.sin((i / (top.length - 1) - 0.5) * 1.5) * r, y, Math.cos((i / (top.length - 1) - 0.5) * 1.5) * r - 0.65];
					for (let i = 0; i + 1 < top.length; i++) {
						const [a, b, c, d] = [[i, bottom[i]!], [i + 1, bottom[i + 1]!], [i + 1, top[i + 1]!], [i, top[i]!]] as [[number, number], [number, number], [number, number], [number, number]];
						const o = [a, b, c, d].map(([n, y]) => at(n, y, 0.75));
						const n = [a, b, c, d].map(([m, y]) => at(m, y, 0.6));
						p.add(convex([o, n, ...[0, 1, 2, 3].map((j) => [o[j]!, o[(j + 1) % 4]!, n[(j + 1) % 4]!, n[j]!])]), plain);
					}
				});
			return [sherd([0.25, 0.5, 0.3, 0.45], [-0.3, -0.45, -0.5, -0.2]), sherd([0.1, 0.45, 0.2], [-0.15, -0.35, -0.4]), sherd([0.3, 0.2, 0.42, 0.05], [0, -0.3, -0.2, -0.12])];
		}
		case 'crate': {
			// Boards split along the grain, their ends in splinters.
			const split = (l: number, w: number, t: number, ends: number[]) =>
				make((p) => {
					const n = ends.length / 2;
					for (let i = 0; i < n; i++) {
						const [z0, z1] = [-w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n];
						const [a, b] = [-l / 2 + ends[i * 2]! * l, l / 2 - ends[i * 2 + 1]! * l];
						const box = (x: number, z: number, y: number): V3 => [x, y, z];
						// Each strip runs to a slanted point.
						const s = 0.14 * l;
						const up = [box(a, z0, t), box(a + s, z1, t), box(b, z1, t), box(b - s, z0, t)];
						const down = up.map(([x, , z]): V3 => [x, -t, z]);
						p.add(convex([up, down, ...[0, 1, 2, 3].map((j) => [up[j]!, up[(j + 1) % 4]!, down[(j + 1) % 4]!, down[j]!])]), plain);
					}
				});
			return [split(1.2, 0.5, 0.07, [0, 0.1, 0.12, 0, 0.04, 0.2]), split(1, 0.36, 0.08, [0.1, 0, 0, 0.18]), split(1.3, 0.22, 0.07, [0, 0.05])];
		}
		case 'stone':
			return [
				make((p) => p.add(lumpy(new IcosahedronGeometry(0.58, 0), 0.3, 3), { ...plain, scale: [1, 0.8, 0.9] })),
				make((p) => p.add(lumpy(new IcosahedronGeometry(0.58, 0), 0.35, 8), { ...plain, scale: [1.05, 0.5, 0.8] })),
				make((p) => p.add(lumpy(new BoxGeometry(0.85, 0.45, 0.7), 0.3, 5), plain)),
			];
		case 'bone': {
			const bone = (l: number, r: number) =>
				make((p) => {
					p.add(prism([[r, 0], [0, r], [-r, 0], [0, -r]], l), plain);
					for (const s of [-1, 1]) for (const z of [-1, 1]) p.add(new OctahedronGeometry(r * 1.7, 0), { ...plain, at: [(s * l) / 2, 0, z * r * 1.1] });
				});
			return [bone(0.8, 0.12), bone(0.55, 0.14), make((p) => p.add(lumpy(new IcosahedronGeometry(0.42, 0), 0.25, 4), { ...plain, scale: [1.1, 0.6, 0.8] }))];
		}
	}
}
