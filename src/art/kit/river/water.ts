import { BoxGeometry, CircleGeometry, Color, DodecahedronGeometry, Group, PlaneGeometry } from 'three';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import { HOLE_WALL_INSET } from '../ground';
import { lumpy, Parts } from '../parts';
import { parts, RIVER, wrap } from './common';
import { Faces, pebble, type Point } from './joinery';
import { addClump } from './plants';

/** Water surface heights below the floor (y = 0): open water and a wadeable ford. */
export const WATER_LEVEL = { deep: -0.22, shallow: -0.1 } as const;

/** Streaks repeat every this many metres along the flow, so sliding them by up to one period loops seamlessly. */
export const FLOW_PERIOD = 1.6;

export interface WaterPiece {
	group: Group;
	/** The current's streaks, their own mesh: slide them with `animateWater`. */
	flow: Group;
}

/**
 * One stretch of bank along a side of the water, in metres along that side
 * from its centre: x for `n` and `s`, z for `e` and `w`.
 */
export interface WaterBank {
	side: 'n' | 's' | 'e' | 'w';
	from: number;
	to: number;
}

export interface WaterOptions {
	w: number;
	d: number;
	seed?: number;
	/** Axis the current runs along. Default: the longer side. */
	along?: 'x' | 'z';
	/** A wadeable ford: higher, paler water with stones showing. */
	shallow?: boolean;
	/** Surface depth below the floor, overriding the default (deeper under the bridge: BRIDGE_WATER_DEPTH). */
	depth?: number;
	/** Ash and charred flecks drifting on it (a scorched bank upstream). */
	burnt?: boolean;
	/**
	 * Where the earth lip, margin and foam go. Default: all four sides. Leave out
	 * an edge another stretch of water continues past, so joined pieces read as
	 * one river with no wall between them.
	 */
	banks?: readonly WaterBank[];
	/** Stones showing in a ford, as a share of the usual scatter. Default 1. */
	stones?: number;
}

/**
 * A stretch of river filling a block: a dark earth lip dropping from the
 * floor, open water well below it, a paler margin and broken foam along the
 * banks. Open water is the darkest thing in a river room after a pit, so a
 * gap over it reads as a drop by value alone (#143). Faces point inward, like
 * `pit`, so nothing shows outside the room. Top of the lip at y = 0.
 */
export function water({ w, d, seed = 1, along, shallow = false, depth, burnt = false, banks, stones = 1 }: WaterOptions): WaterPiece {
	const p = new Parts(seed);
	const level = depth !== undefined ? -depth : shallow ? WATER_LEVEL.shallow : WATER_LEVEL.deep;
	const lipH = -level + 0.35;
	const surface = shallow ? RIVER.shallow : RIVER.deep;
	const flat = (x: number, z: number, sw: number, sd: number, y: number, color: number, tint = 0.02) =>
		p.add(new PlaneGeometry(sw, sd).rotateX(-Math.PI / 2), { color, at: [x, level + y, z], tint });
	flat(0, 0, w, d, 0, surface, 0.03);
	// A paler margin where the bed shelves up to the bank, in two steps so it doesn't read as a kerb.
	const m = Math.min(0.55, Math.min(w, d) * 0.2);
	const margin = shallow ? RIVER.ford : RIVER.shallow;
	const shelf = new Color(margin).lerp(new Color(surface), 0.55).getHex();
	const sides = banks ?? [
		{ side: 'n', from: -w / 2, to: w / 2 },
		{ side: 's', from: -w / 2, to: w / 2 },
		{ side: 'w', from: -d / 2, to: d / 2 },
		{ side: 'e', from: -d / 2, to: d / 2 },
	];
	for (const { side, from, to } of sides) {
		const len = to - from;
		if (len <= 0.01) continue;
		const c = (from + to) / 2;
		const ns = side === 'n' || side === 's';
		const sign = side === 'n' || side === 'w' ? -1 : 1;
		const edge = (sign * (ns ? d : w)) / 2;
		// The lip: an inward-facing earth wall from the floor down past the surface.
		const ry = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side];
		// A touch inside the edge, so it never shares a plane with the side of the floor slab (#435).
		const lip = edge - sign * HOLE_WALL_INSET;
		p.add(new PlaneGeometry(len, lipH, Math.max(1, Math.round(len)), 1), { color: 0x1a120c, top: RIVER.mud, at: ns ? [c, -lipH / 2, lip] : [lip, -lipH / 2, c], rot: [0, ry, 0], tint: 0.05 });
		const band = (offset: number, width: number, color: number, y: number) => {
			const at = edge - sign * (offset + width / 2);
			if (ns) flat(c, at, len, width, y, color);
			else flat(at, c, width, len, y, color);
		};
		band(0, m * 0.45, margin, 0.004);
		band(m * 0.45, m * 0.55, shelf, 0.003);
		// Foam caught against the bank: a broken froth line hugging the edge, never a ruled one.
		const froth = new Color(RIVER.foam).lerp(new Color(surface), 0.45).getHex();
		let t = from + 0.05 + p.rng.next() * 0.2;
		while (t < to - 0.05) {
			const r = 0.025 + p.rng.next() * 0.04;
			const at = edge - sign * (0.03 + r + p.rng.next() * p.rng.next() * 0.14);
			p.add(new CircleGeometry(r, 5).rotateX(-Math.PI / 2), { color: p.rng.next() < 0.4 ? RIVER.foam : froth, at: ns ? [t, level + 0.008, at] : [at, level + 0.008, t], scale: ns ? [2.4, 1, 1] : [1, 1, 2.4], tint: 0.05 });
			t += 0.1 + p.rng.next() * p.rng.next() * 0.7;
		}
	}
	if (shallow) {
		// Stones breaking the surface: the ford's stepping line and a scatter of cobbles.
		const n = Math.max(stones > 0 ? 2 : 0, Math.round(((w * d) / 1.5) * stones));
		for (let i = 0; i < n; i++) {
			const s = 0.12 + p.rng.next() * 0.2;
			p.add(lumpy(new DodecahedronGeometry(s, 0), 0.25, seed + i), {
				color: PALETTE.stoneDark,
				top: 0xb8b0a4,
				at: [(p.rng.next() - 0.5) * (w - 0.6), level + s * 0.15, (p.rng.next() - 0.5) * (d - 0.6)],
				scale: [1.3, 0.7, 1],
			});
		}
	}
	if (burnt) {
		const n = Math.round(w * d * 0.8);
		for (let i = 0; i < n; i++) {
			p.add(new BoxGeometry(0.1 + p.rng.next() * 0.2, 0.01, 0.05 + p.rng.next() * 0.08), {
				color: p.rng.next() < 0.5 ? 0x4a4440 : 0x1e1814,
				at: [(p.rng.next() - 0.5) * (w - 0.3), level + 0.012, (p.rng.next() - 0.5) * (d - 0.3)],
				rot: [0, p.rng.next() * 3, 0],
			});
		}
	}
	const group = new Group();
	group.name = 'kit:water';
	const mesh = p.build('kit:water:mesh');
	mesh.castShadow = false;
	mesh.userData.noCutaway = true;
	group.add(mesh);

	// The current: lanes of faint streaks, each lane's pattern repeating every FLOW_PERIOD along it.
	const banked = (side: WaterBank['side']) => {
		const full = side === 'n' || side === 's' ? w : d;
		return sides.filter((b) => b.side === side).reduce((n, b) => n + (b.to - b.from), 0) >= full - 0.01;
	};
	// Run the current between banked ends where the given banks allow, so its streaks never slide out past an open edge.
	const xClosed = banked('w') && banked('e');
	const zClosed = banked('n') && banked('s');
	const alongX = (along ?? (xClosed !== zClosed ? (xClosed ? 'x' : 'z') : w >= d ? 'x' : 'z')) === 'x';
	const len = alongX ? w : d;
	const [upOpen, downOpen] = alongX ? [!banked('w'), !banked('e')] : [!banked('n'), !banked('s')];
	const across = (alongX ? d : w) - 2 * m;
	const f = new Parts(seed + 1);
	const lanes = Math.max(1, Math.floor(across / 0.5));
	const tone = (k: number) => new Color(surface).lerp(new Color(RIVER.streak), k).getHex();
	for (let j = 0; j < lanes; j++) {
		if (lanes > 1 && f.rng.next() < 0.25) continue;
		const c = -across / 2 + (j + 0.5) * (across / lanes) + (f.rng.next() - 0.5) * 0.15;
		const offset = f.rng.next() * FLOW_PERIOD;
		// Two streaks per period, of different lengths and a little apart, so a lane reads as ripples, not road markings.
		const pattern = [0, 1].map(() => ({ at: f.rng.next() * FLOW_PERIOD * 0.8, sl: 0.2 + f.rng.next() * 0.4, side: (f.rng.next() - 0.5) * 0.18, wide: 0.025 + f.rng.next() * 0.035, color: tone(0.35 + f.rng.next() * 0.3) }));
		// From a period upstream to the downstream edge: streaks past a banked end sit under the floor, behind the lip.
		// An open end has no lip to hide them, so they stop short of it.
		const first = upOpen ? -len / 2 : -len / 2 - FLOW_PERIOD;
		for (let t = first + offset; t < len / 2; t += FLOW_PERIOD) {
			for (const s of pattern) {
				const t0 = t + s.at;
				if (upOpen && t0 < -len / 2) continue;
				if (downOpen && t0 + s.sl + FLOW_PERIOD > len / 2) continue;
				if (t0 > len / 2) continue;
				const mid = t0 + s.sl / 2;
				const lat = c + s.side;
				f.add(new BoxGeometry(alongX ? s.sl : s.wide, 0.004, alongX ? s.wide : s.sl), { color: s.color, at: alongX ? [mid, level + 0.012, lat] : [lat, level + 0.012, mid], tint: 0.04 });
			}
		}
	}
	const flow = new Group();
	flow.name = 'flow';
	flow.userData.axis = alongX ? 'x' : 'z';
	const streaks = f.build('kit:water:flow');
	streaks.castShadow = false;
	streaks.receiveShadow = false;
	streaks.userData.noCutaway = true;
	flow.add(streaks);
	group.add(flow);
	return { group, flow };
}

/**
 * Slide the current's streaks: call each frame with the room's clock. The
 * pattern repeats every FLOW_PERIOD, so the slide loops without a jump.
 */
export function animateWater(piece: WaterPiece, t: number, speed = 0.5): void {
	const s = (((t * speed) % FLOW_PERIOD) + FLOW_PERIOD) % FLOW_PERIOD;
	if (piece.flow.userData.axis === 'x') piece.flow.position.x = s;
	else piece.flow.position.z = s;
}

/** A silt bar left by falling water: a rippled sandy mound with driftwood, pebbles and a few reeds. */
export function sandbar({ w, d, seed = 1 }: { w: number; d: number; seed?: number }): Group {
	const p = parts(seed);
	// Rings from the waterline in, each a ripple the water left: a wet dark skirt, then dry sand.
	const sides = 16;
	const edge = Array.from({ length: sides }, () => 0.9 + p.rng.next() * 0.1);
	const rings: [number, number][] = [[1, -0.02], [0.86, 0.07], [0.8, 0.055], [0.62, 0.15], [0.55, 0.135], [0.34, 0.22], [0, 0.24]];
	const at = (k: number, i: number): Point => {
		const a = (i / sides) * Math.PI * 2;
		const [r, y] = rings[k]!;
		const e = r * (r ? edge[i % sides]! : 1);
		return [(Math.sin(a) * w * e) / 2, y, (Math.cos(a) * d * e) / 2];
	};
	for (let k = 0; k < rings.length - 1; k++) {
		const f = new Faces();
		for (let i = 0; i < sides; i++) {
			if (k === rings.length - 2) f.tri(at(k, i), at(k, i + 1), at(k + 1, i));
			else f.quad(at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i));
		}
		p.add(f.build(), { color: k ? 0xb8a678 : RIVER.siltDark, top: k ? 0xd4c69a : RIVER.silt, tint: 0.05 });
	}
	/** The sand's height at a share of the way out to the edge. */
	const sand = (r: number) => 0.24 * (1 - r) ** 0.8;
	const spot = (reach: number): [number, number, number] => {
		const a = p.rng.next() * Math.PI * 2;
		const r = reach * Math.sqrt(p.rng.next());
		return [(Math.sin(a) * w * r) / 2, sand(r), (Math.cos(a) * d * r) / 2];
	};
	const n = Math.max(2, Math.round((w * d) / 3));
	const small = Math.min(1, Math.min(w, d));
	for (let i = 0; i < n; i++) {
		const [x, y, z] = spot(0.55);
		if (i % 2 === 0) {
			// Driftwood: a bleached, crooked limb with a snapped side branch.
			const l = (0.45 + p.rng.next() * 0.35) * small;
			const rot: Point = [0, p.rng.next() * 3, 0];
			p.add(tapered([[-l, 0.02, 0], [-l * 0.3, 0.07, 0.06], [l * 0.4, 0.05, -0.05], [l, 0.12, 0.03]], 0.075, 0.02, 5, 5), { color: 0x8a7a68, top: 0xcabca4, at: [x, y, z], rot });
			p.add(tapered([[-l * 0.2, 0.08, 0.04], [0.05, 0.16, 0.16], [l * 0.35, 0.3, 0.2]], 0.04, 0.012, 3, 4), { color: 0x8a7a68, top: 0xcabca4, at: [x, y, z], rot });
		} else addClump(p, x, z, 0.75, false, 5, y);
	}
	for (let i = 0; i < 3 + n * 2; i++) {
		const [x, y, z] = spot(0.92);
		const r = (0.05 + p.rng.next() * 0.08) * (0.6 + small * 0.4);
		p.add(pebble(p.rng, r, r * 0.9, 6), { color: PALETTE.stoneDark, top: i % 2 ? PALETTE.stone : 0xb8b0a0, at: [x, y - 0.02, z] });
	}
	return wrap('kit:sandbar', p);
}
