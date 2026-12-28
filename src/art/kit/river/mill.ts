import { BoxGeometry, type BufferGeometry, CylinderGeometry, Group, TorusGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, type Parts, shape } from '../parts';
import type { Pane } from '../buildings/shapes';
import { parts, RIVER } from './common';
import { block, board, Faces, lashing, masonry, mounted, pebble, type Point, pole, turned } from './joinery';

export interface MillPiece {
	group: Group;
	/** The water wheel, its own mesh on a pivot at the axle (along z): turn it with `wheel.rotation.x`. */
	wheel: Group;
}

const DARK = 0x14100c;
const PLASTER = 0xd8c39a;

/** A squared timber from `a` to `b` on a wall facing `yaw`: points are [along, up] on the wall, `out` from the mill's centre. */
function timber(p: Parts, yaw: number, out: number, a: [number, number], b: [number, number], wide = 0.15, deep = 0.1): void {
	const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
	const u = (a[0] + b[0]) / 2;
	p.add(mounted(wide, len, deep), {
		color: PALETTE.timberDark,
		top: PALETTE.timber,
		tint: 0.1,
		at: [Math.sin(yaw) * out + Math.cos(yaw) * u, (a[1] + b[1]) / 2, Math.cos(yaw) * out - Math.sin(yaw) * u],
		rot: [0, yaw, -Math.atan2(b[0] - a[0], b[1] - a[1])],
	});
}

/** One shingle, a metre square and thick at its lower (+z) edge, lying on y = 0. Scaled to size; its underside is never seen. */
function shingle(kind: number): BufferGeometry {
	return shape(`river:shingle:${kind}`, () => {
		const skew = [0, 0.09, -0.07][kind]!;
		const a: Point = [-0.5, 0.2, -0.5];
		const b: Point = [-0.5, 1, 0.5 - skew];
		const c: Point = [0.5, 1, 0.5 + skew];
		const d: Point = [0.5, 0.2, -0.5];
		const [b0, c0]: [Point, Point] = [[b[0], 0, b[2]], [c[0], 0, c[2]]];
		return new Faces().quad(a, b, c, d).quad(b, b0, c0, c).build();
	});
}

const SHINGLES = [0xb89468, 0xa8845c, 0xc4a278, 0x967452, 0xaa9074];

/** The two slopes of the roof, ridge along x: courses of shingles over dark boards, or what a fire left of them. */
function addRoof(p: Parts, len: number, span: number, rise: number, h: number, burnt: boolean): void {
	const slope = Math.hypot(span / 2, rise);
	const pitch = Math.atan2(rise, span / 2);
	const rows = Math.max(6, Math.min(8, Math.round(slope / 0.46)));
	const cols = Math.max(8, Math.min(11, Math.round(len / 0.54)));
	const [cw, ch] = [len / cols, slope / rows];
	for (const s of [-1, 1]) {
		const yaw = s > 0 ? 0 : Math.PI;
		/** A point `t` down the slope from the ridge and `n` off its face. */
		const on = (x: number, t: number, n: number): Point => [x, h + rise - t * Math.sin(pitch) + n * Math.cos(pitch), s * (t * Math.cos(pitch) + n * Math.sin(pitch))];
		// Rafters: their tails show under the eaves, and all of them once the roof has burned.
		const rafters = Math.max(5, Math.round(len / 1.1));
		for (let i = 0; i < rafters; i++) {
			const x = -len / 2 + 0.12 + (i * (len - 0.24)) / (rafters - 1);
			if (!burnt) {
				p.add(mounted(0.1, 0.12, 0.5), { color: PALETTE.timberDark, at: on(x, slope - 0.16, -0.14), rot: [pitch, yaw, 0] });
				continue;
			}
			const l = slope * (p.rng.next() < 0.3 ? 0.35 + p.rng.next() * 0.3 : 0.95);
			p.add(new BoxGeometry(0.1, 0.13, l), { color: PALETTE.timberDark, at: on(x, slope - l / 2, 0), rot: [pitch, yaw, 0] });
		}
		if (burnt) for (const f of [0.3, 0.55, 0.8]) p.add(new BoxGeometry(len * (0.55 + p.rng.next() * 0.4), 0.05, 0.09), { color: PALETTE.timberDark, at: on((p.rng.next() - 0.5) * len * 0.2, slope * f, 0.08), rot: [pitch, yaw, 0] });
		else p.add(new BoxGeometry(len - 0.08, 0.1, slope), { color: 0x4a3626, at: on(0, slope / 2, -0.05), rot: [pitch, yaw, 0] });
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				const x = -len / 2 + (c + 0.5) * cw;
				// A ragged patch low on one side is all that survives a fire.
				if (burnt && (r < rows * 0.45 || x > -len * 0.12 + Math.sin(r * 2.3) * 0.5 || p.rng.next() < 0.18)) continue;
				const mossy = !burnt && r > rows * 0.55 && p.rng.next() < 0.09;
				const tone = SHINGLES[Math.floor(p.rng.next() * SHINGLES.length)]!;
				p.add(shingle(Math.floor(p.rng.next() * 3)), {
					color: RIVER.shingleDark,
					top: mossy ? 0x9c9058 : tone,
					at: on(x + (r % 2 ? 0.1 : -0.1) * cw, (r + 0.55) * ch, 0.005),
					rot: [pitch, yaw, 0],
					scale: [cw * (0.86 + p.rng.next() * 0.1), 0.075 + p.rng.next() * 0.03, ch * (1.06 + p.rng.next() * 0.14)],
				});
			}
		}
		// Bargeboards up each gable.
		if (!burnt) for (const sx of [-1, 1]) p.add(new BoxGeometry(0.09, 0.26, slope + 0.1), { color: PALETTE.timberDark, top: PALETTE.timber, at: on(sx * (len / 2 + 0.03), slope / 2 + 0.03, -0.02), rot: [pitch, yaw, 0] });
	}
	if (burnt) {
		p.add(new BoxGeometry(len * 0.62, 0.14, 0.14), { color: PALETTE.timberDark, at: [-len * 0.17, h + rise + 0.02, 0], rot: [0, 0, 0.02] });
		return;
	}
	// Ridge caps, each lapping the next, and a finial over each gable.
	const caps = Math.round(len / 0.7);
	for (let i = 0; i < caps; i++) {
		const x = -len / 2 + ((i + 0.5) * len) / caps;
		for (const s of [-1, 1]) p.add(new BoxGeometry(len / caps + 0.04, 0.06, 0.32), { color: RIVER.shingleDark, top: SHINGLES[i % 5], at: [x, h + rise + 0.05 - (i % 2) * 0.02, s * 0.1], rot: [s * pitch, 0, 0.03] });
	}
	for (const sx of [-1, 1]) p.add(turned([[0.05, 0], [0.1, 0.24], [0.07, 0.36], [0, 0.52]], 5), { color: PALETTE.timberDark, top: PALETTE.timber, at: [sx * (len / 2 + 0.03), h + rise, 0] });
}

/** A gable end facing `yaw` (±x): weathered boards of uneven length, a loft door with strap hinges and a king post above it. */
function addGable(p: Parts, sx: number, out: number, span: number, rise: number, h: number, burnt: boolean): void {
	const yaw = (sx * Math.PI) / 2;
	const n = Math.min(13, Math.round(span / 0.4));
	const bw = span / n;
	const back = new Faces();
	const x = sx * (out - 0.05);
	const [l, r, t]: [Point, Point, Point] = [[x, h, -span / 2], [x, h, span / 2], [x, h + rise, 0]];
	if (sx > 0) back.tri(l, t, r);
	else back.tri(l, r, t);
	// The far side too, so a burnt-out loft shows a wall and the roof has something to stand on.
	const [li, ri, ti]: [Point, Point, Point] = [[x - sx * 0.06, h, -span / 2], [x - sx * 0.06, h, span / 2], [x - sx * 0.06, h + rise, 0]];
	if (sx > 0) back.tri(li, ri, ti);
	else back.tri(li, ti, ri);
	p.add(back.build(), { color: 0x2e1c12 });
	for (let i = 0; i < n; i++) {
		const u = -span / 2 + (i + 0.5) * bw;
		const height = (e: number) => rise * (1 - Math.abs(e) / (span / 2));
		const top = Math.min(height(u - bw / 2), height(u + bw / 2)) + bw * 0.3 * (rise / (span / 2));
		if (top < 0.15 || (burnt && p.rng.next() < 0.3)) continue;
		const drop = 0.1 + p.rng.next() * 0.09;
		p.add(mounted(bw * 0.92, top + drop, 0.05 + p.rng.next() * 0.025), {
			color: [0x5e3a22, 0x6a4428, 0x523220][i % 3]!,
			top: [PALETTE.timber, 0x8a5a36, 0x74482a][i % 3],
			tint: 0.09,
			at: [sx * out, h + (top - drop) / 2, -Math.sin(yaw) * u],
			rot: [0, yaw, 0],
		});
	}
	const dy = h + rise * 0.24;
	p.add(mounted(0.86, 0.96, 0.06), { color: PALETTE.timberDark, at: [sx * (out + 0.05), dy, 0], rot: [0, yaw, 0] });
	for (const k of [-1, 0, 1]) p.add(mounted(0.22, 0.82, 0.05), { color: 0x8a5a36, top: 0xa8743e, at: [sx * (out + 0.08), dy, k * 0.235], rot: [0, yaw, 0] });
	for (const y of [-0.24, 0.24]) p.add(mounted(0.62, 0.07, 0.03), { color: 0x35302f, top: PALETTE.iron, at: [sx * (out + 0.115), dy + y, 0.04], rot: [0, yaw, 0] });
}

/** A four-pane window with open shutters and a sill, facing `yaw`, centred at [along, up] on the wall. */
function addWindow(p: Parts, yaw: number, out: number, u: number, y: number, w = 0.6, h = 0.62, shutters = true): void {
	const at = (du: number, dy: number, o: number): Point => [Math.sin(yaw) * (out + o) + Math.cos(yaw) * (u + du), y + dy, Math.cos(yaw) * (out + o) - Math.sin(yaw) * (u + du)];
	p.add(mounted(w + 0.16, h + 0.16, 0.08), { color: PALETTE.timberDark, top: PALETTE.timber, at: at(0, 0, 0.02), rot: [0, yaw, 0] });
	p.add(mounted(w, h, 0.03), { color: DARK, top: 0x3a4a50, at: at(0, 0, 0.055), rot: [0, yaw, 0] });
	p.add(mounted(0.05, h, 0.03), { color: PALETTE.timber, at: at(0, 0, 0.075), rot: [0, yaw, 0] });
	p.add(mounted(w, 0.05, 0.035), { color: PALETTE.timber, at: at(0, 0.02, 0.075), rot: [0, yaw, 0] });
	p.add(mounted(w + 0.3, 0.07, 0.2), { color: PALETTE.timber, top: 0xa8743e, at: at(0, -h / 2 - 0.1, 0.09), rot: [0, yaw, 0] });
	if (!shutters) return;
	for (const s of [-1, 1]) {
		p.add(mounted(w / 2, h + 0.08, 0.05), { color: 0x35553f, top: 0x5a8462, at: at(s * (w * 0.75 + 0.1), 0, 0.07), rot: [0, yaw + s * 0.22, 0] });
		p.add(mounted(w / 2 - 0.02, 0.06, 0.03), { color: 0x2c4634, at: at(s * (w * 0.75 + 0.1), 0.04, 0.105), rot: [0, yaw + s * 0.22, 0] });
	}
}

/** A sack of flour, its neck tied. */
function addSack(p: Parts, at: Point, size: number, seed: number, rot: Point = [0, 0, 0]): void {
	p.add(lumpy(turned([[0, 0], [0.8, 0.03], [1.02, 0.5], [0.86, 1.15], [0.24, 1.48], [0.2, 1.56], [0.42, 1.82], [0, 1.74]], 6), 0.07, seed), { color: RIVER.burlap, top: 0xe8d8b0, tint: 0.08, at, rot, scale: [size, size, size * 0.85] });
	p.add(lashing(0.25, 0.12), { color: 0x6a4c34, at: [at[0], at[1] + 1.52 * size * Math.cos(rot[2]), at[2]], rot, scale: [size, size, size] });
}

/**
 * The mill on the mill-race: a ground floor of coursed stone, a timber-framed upper storey under a
 * steep shingle roof, a flume and an overshot wheel on its front (+z) face, right of the door,
 * turning towards the camera. The wheel and flume stand just outside the footprint, over the race,
 * so put the footprint's +z edge on the water. Burnt (a `fought` state), the roof is gone to bare
 * rafters and a patch of shingles, and the wheel has lost paddles.
 */
export function mill({ w = 5, d = 4, h = 3.6, seed = 1, burnt = false }: { w?: number; d?: number; h?: number; seed?: number; burnt?: boolean } = {}): MillPiece {
	const p = parts(seed, burnt);
	const h1 = h * 0.48;
	const doorX = -w * 0.3;
	const panes: Pane[] = [];
	// Ground storey: coursed stone, left open where the door goes and plain at the back, which stands to the trees.
	masonry(p, { w, h: h1, d, at: [0, 0, 0], sides: [0, 1, 3], course: 0.5, stone: Math.max(0.9, w * 0.2), open: (side, u, y) => side === 0 && Math.abs(u - doorX) < 0.62 && y < 1.7 });

	// Upper storey: plaster panels in a braced frame, standing out over the stone on joist ends.
	const [uw, ud] = [w - 0.08, d - 0.08];
	p.add(new BoxGeometry(uw - 0.08, h - h1, ud - 0.08), { color: PALETTE.plasterShade, top: PLASTER, at: [0, h1 + (h - h1) / 2, 0], tint: 0.03 });
	const [y0, y1] = [h1 + 0.12, h - 0.02];
	for (let side = 0; side < 4; side++) {
		const yaw = (side * Math.PI) / 2;
		const run = side % 2 ? ud : uw;
		const out = (side % 2 ? uw : ud) / 2;
		const bays = Math.max(2, Math.min(4, Math.round(run / 1.25)));
		for (let i = 0; i <= bays; i++) {
			const u = -run / 2 + 0.07 + (i * (run - 0.14)) / bays;
			timber(p, yaw, out, [u, y0], [u, y1], i % bays ? 0.13 : 0.2, i % bays ? 0.1 : 0.14);
		}
		// Braces in the end bays lean in to the middle.
		const bay = (run - 0.14) / bays;
		for (const s of [-1, 1]) timber(p, yaw, out - 0.01, [s * (run / 2 - 0.12), y0 + 0.05], [s * (run / 2 - bay), y1 - 0.12], 0.12, 0.08);
		timber(p, yaw, out - 0.005, [-run / 2, y1 - 0.08], [run / 2, y1 - 0.08], 0.16, 0.12);
		// None at the back or the far end, which the camera never sees.
		if (side === 0) addWindow(p, yaw, out + 0.02, doorX, h1 + (h - h1) * 0.56, 0.56, Math.min(0.62, (h - h1) * 0.36));
		if (side === 0) panes.push({ x: doorX, y: h1 + (h - h1) * 0.56, z: out + 0.02 + 0.09, w: 0.56, h: Math.min(0.62, (h - h1) * 0.36) });
		// The flume's end turns to the camera at the mill-race: two windows between its posts, clear of the wheel.
		if (side === 1) {
			for (const s of [-1, 1]) {
				const [u, y, wide, tall] = [(s * bay) / 2, h1 + (h - h1) * 0.56, 0.56, Math.min(0.62, (h - h1) * 0.36)];
				addWindow(p, yaw, out + 0.02, u, y, wide, tall, false);
				panes.push({ x: out + 0.02 + 0.09, y, z: -u, w: wide, h: tall, yaw });
			}
		}
		const joists = side === 2 ? 0 : Math.min(5, Math.round(run));
		for (let i = 0; i < joists; i++) {
			const u = -run / 2 + ((i + 0.5) * run) / joists;
			p.add(mounted(0.13, 0.13, 0.16), { color: 0x3a2416, top: PALETTE.timberDark, at: [Math.sin(yaw) * (out + 0.08) + Math.cos(yaw) * u, h1 - 0.03, Math.cos(yaw) * (out + 0.08) - Math.sin(yaw) * u], rot: [0, yaw, 0] });
		}
	}
	p.add(new BoxGeometry(w + 0.12, 0.13, d + 0.12), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h1 + 0.1, 0] });

	// Door: planks on strap hinges under a stone lintel, with a worn step.
	const dz = d / 2;
	p.add(mounted(1.2, 1.7, 0.06), { color: PALETTE.timberDark, at: [doorX, 0.85, dz - 0.03] });
	for (let i = 0; i < 4; i++) p.add(mounted(0.235, 1.56, 0.05), { color: 0x6a4028, top: i % 2 ? 0x8a5a36 : 0x9a663c, at: [doorX - 0.36 + i * 0.24, 0.8, dz + 0.02] });
	for (const y of [0.4, 1.25]) p.add(mounted(0.8, 0.08, 0.03), { color: 0x35302f, top: PALETTE.iron, at: [doorX - 0.08, y, dz + 0.055] });
	p.add(new TorusGeometry(0.065, 0.016, 4, 8), { color: PALETTE.iron, at: [doorX + 0.34, 0.85, dz + 0.07] });
	p.add(block(p.rng, 1.5, 0.12, 0.45, 0.03), { color: PALETTE.stoneDark, top: 0xb8ac9c, at: [doorX, 0, dz + 0.24] });

	const span = d + 0.8;
	const len = w + 0.7;
	const rise = span * 0.6;
	addRoof(p, len, span, rise, h, burnt);
	for (const sx of [-1, 1]) addGable(p, sx, w / 2 - 0.02, span - 0.3, rise - 0.18, h, burnt);

	// Hoist beam from the -x gable, with a sack on its rope.
	const by = h + rise * 0.52;
	const hx = -w / 2 - 0.75;
	p.add(new BoxGeometry(1.1, 0.16, 0.16), { color: PALETTE.timberDark, top: PALETTE.timber, at: [-w / 2 - 0.42, by, 0] });
	p.add(new BoxGeometry(0.62, 0.1, 0.1), { color: PALETTE.timberDark, at: [-w / 2 - 0.26, by - 0.24, 0], rot: [0, 0, -0.7] });
	p.add(new CylinderGeometry(0.11, 0.11, 0.07, 8), { color: PALETTE.iron, at: [hx, by - 0.14, 0], rot: [Math.PI / 2, 0, 0] });
	p.add(new CylinderGeometry(0.018, 0.018, 0.85, 4), { color: RIVER.rope, at: [hx, by - 0.6, 0] });
	addSack(p, [hx, by - 1.52, 0], 0.32, seed + 3);

	// A dressed millstone leaning by the wall, and sacks waiting at the door.
	const lean = Math.PI / 2 - 0.25;
	const [mx, mz] = [-w / 2 - 0.3, d * 0.2];
	p.add(turned([[0, -0.1], [0.52, -0.1], [0.57, -0.06], [0.57, 0.06], [0.52, 0.1], [0.13, 0.1], [0.12, 0.02], [0, 0.02]], 10), { color: 0x8e8880, top: 0xcac2b6, at: [mx, 0.55, mz], rot: [0, 0, lean] });
	for (let i = 0; i < 6; i++) {
		const f = new BoxGeometry(0.33, 0.012, 0.03);
		f.translate(0.33, 0.1, 0.04);
		f.rotateY((i / 6) * Math.PI * 2);
		p.add(f, { color: 0x6e665e, at: [mx, 0.55, mz], rot: [0, 0, lean] });
	}
	addSack(p, [doorX - 0.95, -0.02, dz + 0.42], 0.3, seed);
	addSack(p, [doorX + 0.86, -0.02, dz + 0.4], 0.31, seed + 1);

	// The race side: a flume on a braced trestle from +x feeding the wheel from above, and the axle's bearing.
	const r = Math.min(h * 0.5, w * 0.24);
	const wx = w * 0.18;
	const wz = d / 2 + 0.45;
	const wy = r - 0.45;
	const flumeY = wy + r + 0.2;
	const fl = w / 2 - wx + 1.2;
	const fx = wx + fl / 2 - 0.1;
	for (const s of [-1, 0, 1]) p.add(board(p.rng, fl, 0.08, 0.2, 0.05), { color: PALETTE.timberDark, top: PALETTE.timber, at: [fx, flumeY + 0.04, wz + s * 0.2] });
	for (const s of [-1, 1]) for (const k of [0, 1]) p.add(new BoxGeometry(fl - k * 0.06, 0.13, 0.05), { color: PALETTE.timberDark, top: 0x8a5a36, at: [fx, flumeY + 0.05 + k * 0.135, wz + s * (0.31 + k * 0.012)] });
	p.add(new BoxGeometry(fl - 0.1, 0.06, 0.5), { color: RIVER.shallow, at: [fx, flumeY + 0.09, wz], keep: true });
	const ties = Math.max(3, Math.round(fl / 0.8));
	for (let i = 0; i < ties; i++) {
		const x = fx - fl / 2 + 0.12 + (i * (fl - 0.24)) / (ties - 1);
		p.add(new BoxGeometry(0.08, 0.08, 0.82), { color: PALETTE.timberDark, top: PALETTE.timber, at: [x, flumeY + 0.27, wz] });
		for (const s of [-1, 1]) p.add(new BoxGeometry(0.08, 0.36, 0.05), { color: PALETTE.timberDark, at: [x, flumeY + 0.1, wz + s * 0.37] });
	}
	const legs = flumeY + 0.4;
	const tx = w / 2 + 1.0;
	for (const s of [-1, 1]) {
		p.add(new BoxGeometry(0.14, legs, 0.14), { color: 0x3a2416, top: PALETTE.timber, at: [tx, legs / 2 - 0.45, wz + s * 0.36], rot: [-s * 0.06, 0, 0] });
		p.add(new BoxGeometry(0.08, Math.hypot(legs * 0.5, 0.75), 0.06), { color: PALETTE.timberDark, at: [tx + s * 0.09, legs * 0.42 - 0.3, wz], rot: [s * Math.atan2(0.75, legs * 0.5), 0, 0] });
		p.add(new BoxGeometry(0.07, 0.6, 0.07), { color: PALETTE.timberDark, at: [tx - 0.22, flumeY - 0.24, wz + s * 0.34], rot: [0, 0, 0.75] });
	}
	// All of it kept within 0.11 m of the wall: the wheel's inner rim turns at 0.13.
	p.add(block(p.rng, 0.62, 0.45, 0.18, 0.03), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [wx, wy - 0.62, d / 2 + 0.01] });
	p.add(new BoxGeometry(0.44, 0.34, 0.15), { color: PALETTE.timberDark, top: PALETTE.timber, at: [wx, wy, d / 2 + 0.025] });
	p.add(new BoxGeometry(0.5, 0.07, 0.17), { color: PALETTE.iron, at: [wx, wy + 0.19, d / 2 + 0.02] });
	for (let i = 0; i < 3; i++) p.add(pebble(p.rng, 0.17 + p.rng.next() * 0.1, 0.24), { color: PALETTE.stoneDark, top: i % 2 ? PALETTE.stone : PALETTE.moss, at: [w / 2 + 0.15 + i * 0.4, -0.02, d / 2 + 0.2] });

	const group = new Group();
	group.name = 'kit:mill';
	group.add(p.build('kit:mill:mesh'));

	// The wheel, built around its axle along x.
	const q = parts(seed + 1, burnt);
	addWheel(q, r, burnt);
	const wheel = new Group();
	wheel.name = 'wheel';
	wheel.position.set(wx, wy, wz);
	wheel.rotation.order = 'YXZ';
	wheel.rotation.y = Math.PI / 2;
	wheel.add(q.build('kit:mill:wheel'));
	group.add(wheel);
	group.userData.panes = burnt ? [] : panes;
	return { group, wheel };
}

/** A square-section ring round the x axis at `x`, in straight-sided felloes. */
function felloes(x: number, r: number, deep: number, wide: number, n: number): BufferGeometry {
	const f = new Faces();
	const at = (i: number, rr: number, dx: number): Point => [x + dx, Math.cos((i / n) * Math.PI * 2) * rr, Math.sin((i / n) * Math.PI * 2) * rr];
	for (let i = 0; i < n; i++) {
		const m = at(i + 0.5, r - deep / 2, 0);
		const w = wide / 2;
		f.outward(at(i, r, -w), at(i + 1, r, -w), at(i + 1, r, w), at(i, r, w), m);
		f.outward(at(i, r - deep, -w), at(i + 1, r - deep, -w), at(i + 1, r - deep, w), at(i, r - deep, w), m);
		for (const s of [-1, 1]) f.outward(at(i, r, s * w), at(i + 1, r, s * w), at(i + 1, r - deep, s * w), at(i, r - deep, s * w), m);
	}
	return f.build();
}

/** Two rims on eight spokes a side, a banded hub on an iron axle, and bucket paddles pegged between them. */
function addWheel(q: Parts, r: number, burnt: boolean): void {
	for (const x of [-0.27, 0.27]) {
		q.add(felloes(x, r + 0.04, 0.17, 0.08, 16), { color: PALETTE.timberDark, top: PALETTE.timber, tint: 0.12 });
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2;
			const spoke = new BoxGeometry(0.06, r - 0.2, 0.1);
			spoke.translate(0, (r - 0.2) / 2 + 0.1, 0);
			q.add(spoke, { color: 0x8a5a36, top: 0x9a663c, at: [x, 0, 0], rot: [a, 0, 0] });
		}
		// Iron straps where the felloes meet.
		for (let i = 0; i < 8; i++) {
			const a = ((i + 0.5) / 8) * Math.PI * 2;
			q.add(new BoxGeometry(0.1, 0.19, 0.06), { color: PALETTE.iron, at: [x, Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05)], rot: [a, 0, 0] });
		}
		q.add(new CylinderGeometry(0.225, 0.225, 0.06, 8), { color: PALETTE.iron, at: [x * 0.72, 0, 0], rot: [0, 0, Math.PI / 2] });
	}
	q.add(new CylinderGeometry(0.2, 0.2, 0.62, 8), { color: PALETTE.timberDark, top: PALETTE.timber, rot: [0, 0, Math.PI / 2] });
	q.add(pole(0.08, 0.86, 6), { color: PALETTE.iron, rot: [0, 0, Math.PI / 2] });
	const paddles = 16;
	for (let i = 0; i < paddles; i++) {
		if (burnt && q.rng.next() < 0.45) continue;
		const a = (i / paddles) * Math.PI * 2;
		const face = new BoxGeometry(0.5, 0.27, 0.05);
		// The bucket's lip, canted forward to hold the water.
		const lip = new BoxGeometry(0.5, 0.17, 0.04);
		lip.rotateX(1.0);
		lip.translate(0, 0.09, 0.09);
		for (const [g, top] of [[face, 0xa8743e], [lip, 0x8a5a36]] as const) {
			g.translate(0, r - 0.1, 0);
			q.add(g, { color: 0x6a4028, top, tint: 0.1, rot: [a, 0, 0] });
		}
	}
}
