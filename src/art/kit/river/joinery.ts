import type { Rng } from '@core/rng';
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Vector2, Vector3 } from 'three';
import { tapered } from '../../creatures/shapes';
import type { Parts } from '../parts';

export type Point = [number, number, number];

/** Collects triangles into a geometry: the hand-cut boards, stones and leaves three has no primitive for. */
export class Faces {
	private readonly v: number[] = [];

	/** One triangle, counter-clockwise from outside. */
	tri(a: Point, b: Point, c: Point): this {
		this.v.push(...a, ...b, ...c);
		return this;
	}

	/** One quad, counter-clockwise from outside. */
	quad(a: Point, b: Point, c: Point, d: Point): this {
		return this.tri(a, b, c).tri(a, c, d);
	}

	/** One quad turned to face away from `inside`, whichever way round it is given. */
	outward(a: Point, b: Point, c: Point, d: Point, inside: Point): this {
		const n = new Vector3().subVectors(new Vector3(...c), new Vector3(...a)).cross(new Vector3().subVectors(new Vector3(...d), new Vector3(...b)));
		const mid = new Vector3(...a).add(new Vector3(...b)).add(new Vector3(...c)).add(new Vector3(...d)).multiplyScalar(0.25);
		return n.dot(mid.sub(new Vector3(...inside))) >= 0 ? this.quad(a, b, c, d) : this.quad(d, c, b, a);
	}

	/** One triangle turned to face away from `inside`. */
	point(a: Point, b: Point, c: Point, inside: Point): this {
		const v = new Vector3(...a);
		const n = new Vector3(...b).sub(v).cross(new Vector3(...c).sub(v));
		const mid = v.clone().add(new Vector3(...b)).add(new Vector3(...c)).divideScalar(3);
		return n.dot(mid.sub(new Vector3(...inside))) >= 0 ? this.tri(a, b, c) : this.tri(a, c, b);
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.v, 3));
		return g;
	}
}

type Ring = { y: number; scale: number };

/** Rings of one [x, z] outline stacked up y and closed at both ends. The outline runs clockwise on a plan with +z up the page. */
function stacked(outline: [number, number][], rings: Ring[], closed = true): BufferGeometry {
	const f = new Faces();
	const at = (r: Ring, i: number): Point => [outline[i % outline.length]![0] * r.scale, r.y, outline[i % outline.length]![1] * r.scale];
	const first = rings[0]!;
	const last = rings.at(-1)!;
	for (let k = 0; k < rings.length - 1; k++) {
		for (let i = 0; i < outline.length; i++) f.quad(at(rings[k]!, i), at(rings[k]!, i + 1), at(rings[k + 1]!, i + 1), at(rings[k + 1]!, i));
	}
	for (let i = 1; i < outline.length - 1; i++) {
		f.tri(at(last, 0), at(last, i), at(last, i + 1));
		if (closed) f.tri(at(first, 0), at(first, i + 1), at(first, i));
	}
	return f.build();
}

/** A cut block standing on y = 0: slightly out of square, its top edges chamfered by `bevel`. */
export function block(rng: Rng, w: number, h: number, d: number, bevel = 0.04, closed = true): BufferGeometry {
	const j = () => 1 - rng.next() * 0.1;
	const x = w / 2;
	const z = d / 2;
	const outline: [number, number][] = [
		[-x * j(), -z * j()],
		[-x * j(), z * j()],
		[x * j(), z * j()],
		[x * j(), -z * j()],
	];
	return stacked(outline, [{ y: 0, scale: 1 }, { y: h - bevel, scale: 1 }, { y: h, scale: 1 - (2 * bevel) / Math.min(w, d) }], closed);
}

/** A walling stone standing `proud` off y = 0, its face a little smaller than its back. */
function faced(rng: Rng, w: number, proud: number, d: number): BufferGeometry {
	const j = () => 0.94 + rng.next() * 0.06;
	const [x, z] = [w / 2, d / 2];
	const outline: [number, number][] = [[-x * j(), -z * j()], [-x * j(), z * j()], [x * j(), z * j()], [x * j(), -z * j()]];
	return stacked(outline, [{ y: 0, scale: 1 }, { y: proud, scale: 1 - 0.05 / Math.min(w, d) }], false);
}

/** A river stone on y = 0, widest below its middle, flat on top. */
export function pebble(rng: Rng, r: number, h: number, sides = 7): BufferGeometry {
	const outline = Array.from({ length: sides }, (_, i): [number, number] => {
		const a = (i / sides) * Math.PI * 2 + (rng.next() - 0.5) * 0.35;
		const k = r * (0.82 + rng.next() * 0.3);
		return [Math.sin(a) * k, Math.cos(a) * k];
	});
	return stacked(outline, [{ y: 0, scale: 0.74 }, { y: h * 0.42, scale: 1 }, { y: h, scale: 0.7 }]);
}

/** A sawn board along x, its top at y = 0. `chewed` breaks the ends back by up to that much. */
export function board(rng: Rng, len: number, thick: number, wide: number, chewed = 0.05): BufferGeometry {
	const e = () => len / 2 - rng.next() * chewed;
	const z = wide / 2;
	const m = (rng.next() - 0.5) * wide * 0.6;
	const n = (rng.next() - 0.5) * wide * 0.6;
	return stacked([[-e(), -z], [-e(), m], [-e(), z], [e(), z], [e(), n], [e(), -z]], [{ y: -thick, scale: 1 }, { y: 0, scale: 1 }]);
}

/**
 * A leaf, reed blade or hanging frond along `points`: a thin three-sided strip, so it shows from
 * both sides, `widths` wide at each point and pointed at the end. `side` runs across it, `ridge` out of its face.
 */
export function frond(points: Point[], widths: number[], side: Point, ridge: Point): BufferGeometry {
	const f = new Faces();
	const ring = points.map((p, i): [Point, Point, Point] => {
		const w = widths[i] ?? 0;
		const off = (k: number, l: number): Point => [p[0] + side[0] * k + ridge[0] * l, p[1] + side[1] * k + ridge[1] * l, p[2] + side[2] * k + ridge[2] * l];
		return [off(-w, 0), off(w, 0), off(0, w * 0.55)];
	});
	for (let i = 0; i < points.length - 1; i++) {
		const a = ring[i]!;
		const b = ring[i + 1]!;
		const p = points[i]!;
		const q = points[i + 1]!;
		const lift = ((widths[i] ?? 0) + (widths[i + 1] ?? 0)) * 0.09;
		const inside: Point = [(p[0] + q[0]) / 2 + ridge[0] * lift, (p[1] + q[1]) / 2 + ridge[1] * lift, (p[2] + q[2]) / 2 + ridge[2] * lift];
		for (let k = 0; k < 3; k++) {
			const l = (k + 1) % 3;
			if (widths[i + 1]) f.outward(a[k]!, a[l]!, b[l]!, b[k]!, inside);
			else f.point(a[k]!, a[l]!, q, inside);
		}
	}
	return f.build();
}

/** Rope wound round a post or spar: a short waisted collar. */
export function lashing(r: number, h = 0.09): CylinderGeometry {
	return new CylinderGeometry(r, r * 1.08, h, 5, 1, true);
}

/** A round pole along y. Leave it `open` where both ends are buried in something. */
export function pole(r: number, len: number, sides = 5, open = false): CylinderGeometry {
	return new CylinderGeometry(r * 0.9, r, len, sides, 1, open);
}

/** A box fixed to a wall behind it (-z), so it has no back. */
export function mounted(w: number, h: number, d: number): BufferGeometry {
	const [x, y, z] = [w / 2, h / 2, d / 2];
	const front: Point[] = [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]];
	const back = front.map((q): Point => [q[0], q[1], -z]);
	const f = new Faces().quad(front[0]!, front[1]!, front[2]!, front[3]!);
	for (let i = 0; i < 4; i++) f.quad(front[i]!, back[i]!, back[(i + 1) % 4]!, front[(i + 1) % 4]!);
	return f.build();
}

/** A `tapered` limb with its two ends closed, for one whose ends show. */
export function limb(points: Point[], from: number, to: number, segments = 3, sides = 5): BufferGeometry {
	const tube = tapered(points, from, to, segments, sides);
	const pos = tube.getAttribute('position');
	const at = (i: number): Point => [pos.getX(i), pos.getY(i), pos.getZ(i)];
	const f = new Faces();
	const index = tube.index!;
	for (let i = 0; i < index.count; i += 3) f.tri(at(index.getX(i)), at(index.getX(i + 1)), at(index.getX(i + 2)));
	for (const [ring, inner] of [[0, 1], [segments, segments - 1]] as const) {
		const start = ring * (sides + 1);
		for (let i = 1; i < sides - 1; i++) f.point(at(start), at(start + i), at(start + i + 1), at(inner * (sides + 1)));
	}
	tube.dispose();
	return f.build();
}

/** An open flower of five petals, cupped, facing up. Its underside is not drawn. */
export function blossom(r: number): BufferGeometry {
	const f = new Faces();
	const at = (i: number): Point => [Math.sin((i / 5) * Math.PI * 2) * r, r * 0.3, Math.cos((i / 5) * Math.PI * 2) * r];
	for (let i = 0; i < 5; i++) f.tri([0, 0, 0], at(i), at(i + 1));
	return f.build();
}

/** A turned shape from [radius, y] points, bottom to top. */
export function turned(profile: [number, number][], sides: number): LatheGeometry {
	return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides);
}

export interface Masonry {
	/** Outside size, the stones' faces included. */
	w: number;
	h: number;
	d: number;
	/** Centre of the base. */
	at: Point;
	/** Course height and usual stone length, metres. */
	course?: number;
	stone?: number;
	/** Lay no stones below this height: what stands under water. */
	from?: number;
	/** Sides to face with stone, by yaw in quarter turns from +z. Default all four. */
	sides?: readonly number[];
	/** Leave out stones for an opening: the side, distance along it from its centre, and height. */
	open?: (side: number, u: number, y: number) => boolean;
	/** Share of stones gone mossy. */
	moss?: number;
}

const STONES = [
	[0x5e564f, 0x9a8f86],
	[0x665d54, 0xa89c8e],
	[0x544d48, 0x8a8078],
	[0x6a5f52, 0xb0a28c],
] as const;

/** A wall of individual stones in staggered courses, standing proud of a dark mortar core. */
export function masonry(p: Parts, { w, h, d, at, course = 0.42, stone = 0.72, from = 0, sides = [0, 1, 2, 3], open, moss = 0.08 }: Masonry): void {
	const proud = 0.07;
	p.add(new BoxGeometry(w - proud, h, d - proud), { color: 0x4a423c, at: [at[0], at[1] + h / 2, at[2]] });
	const rows = Math.max(1, Math.round((h - from) / course));
	const ch = (h - from) / rows;
	for (const side of sides) {
		const run = side % 2 ? d : w;
		const out = (side % 2 ? w : d) / 2 - proud;
		const yaw = (side * Math.PI) / 2;
		for (let r = 0; r < rows; r++) {
			const y = from + (r + 0.5) * ch;
			let u = -run / 2;
			let first = (r + side) % 2 ? 0.6 : 1;
			while (u < run / 2 - 0.02) {
				let len = stone * first * (0.75 + p.rng.next() * 0.5);
				first = 1;
				if (run / 2 - u - len < stone * 0.4) len = run / 2 - u;
				const c = u + len / 2;
				u += len;
				const tone = STONES[Math.floor(p.rng.next() * STONES.length)]!;
				const mossy = p.rng.next() < moss;
				if (open?.(side, c, y)) continue;
				p.add(faced(p.rng, len - 0.015, proud + p.rng.next() * 0.04, ch - 0.015), {
					color: tone[0],
					top: mossy ? 0x7f8658 : tone[1],
					at: [at[0] + Math.sin(yaw) * out + Math.cos(yaw) * c, at[1] + y, at[2] + Math.cos(yaw) * out - Math.sin(yaw) * c],
					rot: [Math.PI / 2, yaw, 0],
				});
			}
		}
	}
}
