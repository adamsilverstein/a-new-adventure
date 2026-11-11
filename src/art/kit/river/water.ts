import { BoxGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, PlaneGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, Parts } from '../parts';
import { parts, RIVER, wrap } from './common';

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
}

/**
 * A stretch of river filling a block: a dark earth lip dropping from the
 * floor, open water well below it, a paler margin and broken foam along the
 * banks. Open water is the darkest thing in a river room after a pit, so a
 * gap over it reads as a drop by value alone (#143). Faces point inward, like
 * `pit`, so nothing shows outside the room. Top of the lip at y = 0.
 */
export function water({ w, d, seed = 1, along, shallow = false, depth, burnt = false, banks }: WaterOptions): WaterPiece {
	const p = new Parts(seed);
	const level = depth !== undefined ? -depth : shallow ? WATER_LEVEL.shallow : WATER_LEVEL.deep;
	const lipH = -level + 0.35;
	const flat = (x: number, z: number, sw: number, sd: number, y: number, color: number, tint = 0.02) =>
		p.add(new PlaneGeometry(sw, sd).rotateX(-Math.PI / 2), { color, at: [x, level + y, z], tint });
	flat(0, 0, w, d, 0, shallow ? RIVER.shallow : RIVER.deep, 0.03);
	// A paler margin where the bed shelves up to the bank.
	const m = Math.min(0.55, Math.min(w, d) * 0.2);
	const margin = shallow ? RIVER.ford : RIVER.shallow;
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
		const edge = sign * (ns ? d : w) / 2;
		// The lip: an inward-facing earth wall from the floor down past the surface.
		const ry = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[side];
		p.add(new PlaneGeometry(len, lipH, Math.max(1, Math.round(len)), 1), { color: 0x1a120c, top: RIVER.mud, at: ns ? [c, -lipH / 2, edge] : [edge, -lipH / 2, c], rot: [0, ry, 0], tint: 0.05 });
		const inset = edge - sign * (m / 2);
		if (ns) flat(c, inset, len, m, 0.004, margin);
		else flat(inset, c, m, len, 0.004, margin);
		// Broken foam along the bank.
		const at = edge - sign * 0.1;
		let t = from + 0.1;
		while (t < to - 0.3) {
			const end = Math.min(to - 0.1, t + 0.3 + p.rng.next() * 0.7);
			const mid = (t + end) / 2;
			if (ns) flat(mid, at, end - t, 0.07, 0.008, RIVER.foam);
			else flat(at, mid, 0.07, end - t, 0.008, RIVER.foam);
			t = end + 0.15 + p.rng.next() * 0.5;
		}
	}
	if (shallow) {
		// Stones breaking the surface: the ford's stepping line and a scatter of cobbles.
		const n = Math.max(3, Math.round((w * d) / 1.5));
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

	// The current: streak lanes across the stream, each repeating every FLOW_PERIOD along it.
	const alongX = (along ?? (w >= d ? 'x' : 'z')) === 'x';
	const len = alongX ? w : d;
	const across = (alongX ? d : w) - 2 * m;
	const f = new Parts(seed + 1);
	const lanes = Math.max(1, Math.floor(across / 0.4));
	for (let j = 0; j < lanes; j++) {
		const c = -across / 2 + (j + 0.5) * (across / lanes) + (f.rng.next() - 0.5) * 0.15;
		const offset = f.rng.next() * FLOW_PERIOD;
		const sl = 0.35 + f.rng.next() * 0.45;
		// From a period upstream to the downstream edge: streaks past either edge sit under the floor, behind the lip.
		for (let t = -len / 2 - FLOW_PERIOD + offset; t < len / 2; t += FLOW_PERIOD) {
			const mid = t + sl / 2;
			f.add(new BoxGeometry(alongX ? sl : 0.04, 0.004, alongX ? 0.04 : sl), { color: RIVER.streak, at: alongX ? [mid, level + 0.012, c] : [c, level + 0.012, mid], tint: 0.08 });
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

/** A silt bar left by falling water: a low sandy mound with driftwood and a few reeds. */
export function sandbar({ w, d, seed = 1 }: { w: number; d: number; seed?: number }): Group {
	const p = parts(seed);
	p.add(lumpy(new SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0.12, seed), { color: RIVER.siltDark, top: RIVER.silt, at: [0, 0, 0], scale: [w, 0.5, d] });
	const n = Math.max(2, Math.round((w * d) / 3));
	for (let i = 0; i < n; i++) {
		const x = (p.rng.next() - 0.5) * w * 0.6;
		const z = (p.rng.next() - 0.5) * d * 0.6;
		if (p.rng.next() < 0.5) {
			p.add(new CylinderGeometry(0.06, 0.08, 0.8 + p.rng.next() * 0.8, 5), { color: 0x8a7a68, top: 0xb8a890, at: [x, 0.16, z], rot: [0, p.rng.next() * 3, Math.PI / 2] });
		} else {
			for (let k = 0; k < 4; k++) p.add(new ConeGeometry(0.03, 0.5 + p.rng.next() * 0.3, 3, 1, true), { color: RIVER.reed, top: RIVER.reedTop, at: [x + (k - 1.5) * 0.05, 0.4, z], rot: [(k - 1.5) * 0.12, 0, (k - 1.5) * 0.1] });
		}
	}
	return wrap('kit:sandbar', p);
}
