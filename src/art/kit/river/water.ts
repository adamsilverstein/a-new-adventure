import { BoxGeometry, BufferAttribute, BufferGeometry, Color, DodecahedronGeometry, Group, Mesh, type MeshLambertMaterial, PlaneGeometry } from 'three';
import { PALETTE } from '../../palette';
import { HOLE_WALL_INSET } from '../ground';
import { streamMaterial } from '../living/stream';
import { lumpy, Parts } from '../parts';
import { parts, RIVER, wrap } from './common';
import { Faces, limb, pebble, type Point } from './joinery';
import { addClump } from './plants';

/** Water surface heights below the floor (y = 0): open water and a wadeable ford. */
export const WATER_LEVEL = { deep: -0.22, shallow: -0.1 } as const;

export interface WaterPiece {
	group: Group;
	/** Which way the current runs, always toward the positive end: for `stream`'s map. */
	along: 'x' | 'z';
	/** Stones breaking the surface, from the piece's centre: foam gathers round them. */
	stones: { x: number; z: number; r: number }[];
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
	 * Where the earth lip goes. Default: all four sides. Leave out
	 * an edge another stretch of water continues past, so joined pieces read as
	 * one river with no wall between them.
	 */
	banks?: readonly WaterBank[];
	/** Stones showing in a ford, as a share of the usual scatter. Default 1. */
	stones?: number;
}

let deepWater: MeshLambertMaterial | null = null;
let fordWater: MeshLambertMaterial | null = null;

const fordMaterial = (): MeshLambertMaterial => (fordWater ??= streamMaterial({ deep: new Color(RIVER.shallow), rim: new Color(RIVER.ford) }));

/** The shallows' own water over any flat facets, for where they reach in over the deep (`living/shore`). The caller owns its geometry. */
export function fordSurface(corners: Float32Array): Mesh {
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(corners, 3));
	geometry.computeVertexNormals();
	const mesh = new Mesh(geometry, fordMaterial());
	mesh.name = 'kit:water:ford-edge';
	mesh.receiveShadow = true;
	mesh.userData.noCutaway = true;
	return mesh;
}

/**
 * A stretch of river filling a block: a dark earth lip dropping from the
 * floor and water well below it, moved and foamed by `streamMaterial`. Open
 * water is the darkest thing in a river room after a pit, so a gap over it
 * reads as a drop by value alone (#143). Faces point inward, like `pit`, so
 * nothing shows outside the room. Top of the lip at y = 0.
 */
export function water({ w, d, seed = 1, along, shallow = false, depth, burnt = false, banks, stones = 1 }: WaterOptions): WaterPiece {
	const p = new Parts(seed);
	const level = depth !== undefined ? -depth : shallow ? WATER_LEVEL.shallow : WATER_LEVEL.deep;
	const lipH = -level + 0.35;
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
	}
	const rocks: WaterPiece['stones'] = [];
	if (shallow) {
		// Stones breaking the surface: the ford's stepping line and a scatter of cobbles.
		const n = Math.max(stones > 0 ? 2 : 0, Math.round(((w * d) / 1.5) * stones));
		for (let i = 0; i < n; i++) {
			const s = 0.12 + p.rng.next() * 0.2;
			const x = (p.rng.next() - 0.5) * (w - 0.6);
			const z = (p.rng.next() - 0.5) * (d - 0.6);
			rocks.push({ x, z, r: s });
			p.add(lumpy(new DodecahedronGeometry(s, 0), 0.25, seed + i), {
				color: PALETTE.stoneDark,
				top: 0xb8b0a4,
				at: [x, level + s * 0.15, z],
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
	// A stretch between open ends may have neither bank nor stone.
	const fixed = p.build('kit:water:mesh');
	if (fixed.geometry.getAttribute('position')?.count) {
		fixed.castShadow = false;
		fixed.userData.noCutaway = true;
		// Only the walls of its trench, which a river run dry has no use for (ebb/).
		fixed.userData.trench = !shallow;
		group.add(fixed);
	}
	deepWater ??= streamMaterial({ deep: new Color(RIVER.deep), rim: new Color(RIVER.shallow) });
	const surface = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), shallow ? fordMaterial() : deepWater);
	surface.name = 'kit:water:surface';
	surface.position.y = level;
	surface.receiveShadow = true;
	surface.userData.noCutaway = true;
	group.add(surface);
	return { group, along: along ?? (w >= d ? 'x' : 'z'), stones: rocks };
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
			p.add(limb([[-l, 0.02, 0], [-l * 0.3, 0.07, 0.06], [l * 0.4, 0.05, -0.05], [l, 0.12, 0.03]], 0.075, 0.02, 5, 5), { color: 0x8a7a68, top: 0xcabca4, at: [x, y, z], rot });
			p.add(limb([[-l * 0.2, 0.08, 0.04], [0.05, 0.16, 0.16], [l * 0.35, 0.3, 0.2]], 0.04, 0.012, 3, 4), { color: 0x8a7a68, top: 0xcabca4, at: [x, y, z], rot });
		} else addClump(p, x, z, 0.75, false, 5, y);
	}
	for (let i = 0; i < 3 + n * 2; i++) {
		const [x, y, z] = spot(0.92);
		const r = (0.05 + p.rng.next() * 0.08) * (0.6 + small * 0.4);
		p.add(pebble(p.rng, r, r * 0.9, 6), { color: PALETTE.stoneDark, top: i % 2 ? PALETTE.stone : 0xb8b0a0, at: [x, y - 0.02, z] });
	}
	return wrap('kit:sandbar', p);
}
