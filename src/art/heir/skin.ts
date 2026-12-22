import { Rng } from '@core/rng';
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { BONES, type BoneName, type Rig } from './rig';
import { type Point, smooth } from './shapes';

const BONE_INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i])) as Record<BoneName, number>;

/** Up to four bones and their shares, summing to 1. */
export type Weights = [BoneName, number][];

export interface SkinOptions {
	/** The part is placed in this bone's space, and follows it alone unless `blend` or `weigh` says otherwise. */
	bone: BoneName;
	color: number;
	/** Colour at the part's top: a soft vertical gradient from `color` at its bottom. */
	top?: number;
	/** Per-face brightness jitter, 0-1. */
	tint?: number;
	at?: Point;
	rot?: Point;
	scale?: Point;
	/** Weight ramps from `bone` to `blend.bone` as local Y goes from `from` to `to`. */
	blend?: { bone: BoneName; from: number; to: number };
	/** Weights at a point in the bone's space, for cloth that follows several bones. */
	weigh?: (x: number, y: number, z: number) => Weights;
	/** Recolour the face centred here in the bone's space: hems, beards, blushes. */
	paint?: (x: number, y: number, z: number) => number | undefined;
}

/** A colour made brighter (k > 1) or darker (k < 1), its hue kept. */
export const shade = (hex: number, k: number) => {
	const c = new Color(hex).multiplyScalar(k);
	return c.setRGB(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)).getHex();
};

/**
 * Collects an heir's parts into one skinned, vertex-coloured geometry in the bind pose. The kit's
 * `Parts` with bone weights: faces own their vertices, so each can take its own shade.
 */
export class Skin {
	readonly rng: Rng;
	private readonly positions: number[] = [];
	private readonly colours: number[] = [];
	private readonly indices: number[] = [];
	private readonly weights: number[] = [];

	constructor(
		private readonly rig: Rig,
		seed: number,
	) {
		this.rng = new Rng(seed >>> 0);
	}

	add(geo: BufferGeometry, o: SkinOptions): this {
		const local = new Matrix4().compose(
			new Vector3(...(o.at ?? [0, 0, 0])),
			new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')),
			new Vector3(...(o.scale ?? [1, 1, 1])),
		);
		geo.applyMatrix4(local);
		const pos = geo.getAttribute('position');
		geo.computeBoundingBox();
		const { min, max } = geo.boundingBox!;
		const span = Math.max(1e-6, max.y - min.y);
		const bind = this.rig.bones[o.bone].matrixWorld;
		const bottom = new Color();
		const top = new Color(o.top ?? o.color);
		const count = geo.index ? geo.index.count : pos.count;
		const tri = [new Vector3(), new Vector3(), new Vector3()] as const;
		const ab = new Vector3();
		const ac = new Vector3();
		for (let t = 0; t < count; t += 3) {
			tri.forEach((v, k) => v.fromBufferAttribute(pos, geo.index ? geo.index.getX(t + k) : t + k));
			// Tips and poles collapse to a point: skip the empty faces.
			if (ab.subVectors(tri[1], tri[0]).cross(ac.subVectors(tri[2], tri[0])).lengthSq() < 1e-16) continue;
			const k = 1 + (this.rng.next() * 2 - 1) * (o.tint ?? 0.05);
			const painted = o.paint?.((tri[0].x + tri[1].x + tri[2].x) / 3, (tri[0].y + tri[1].y + tri[2].y) / 3, (tri[0].z + tri[1].z + tri[2].z) / 3);
			bottom.setHex(painted ?? o.color);
			for (const v of tri) {
				const f = painted === undefined ? (v.y - min.y) / span : 0;
				this.colours.push((bottom.r + (top.r - bottom.r) * f) * k, (bottom.g + (top.g - bottom.g) * f) * k, (bottom.b + (top.b - bottom.b) * f) * k);
				this.weigh(v, o);
				v.applyMatrix4(bind);
				this.positions.push(v.x, v.y, v.z);
			}
		}
		geo.dispose();
		return this;
	}

	private weigh(v: Vector3, o: SkinOptions): void {
		let shares: Weights = [[o.bone, 1]];
		if (o.weigh) shares = o.weigh(v.x, v.y, v.z);
		else if (o.blend) {
			const w = smooth(o.blend.from, o.blend.to, v.y);
			shares = [[o.bone, 1 - w], [o.blend.bone, w]];
		}
		for (let i = 0; i < 4; i++) {
			const share = shares[i];
			this.indices.push(share ? BONE_INDEX[share[0]] : 0);
			this.weights.push(share ? share[1] : 0);
		}
	}

	/**
	 * Merge the parts, faces ordered from the heir's back to the front. The grandfather's ghost is
	 * see-through and writes no depth, so what is drawn last shows on top: his sash, not his cape's lining.
	 */
	build(): BufferGeometry {
		const p = this.positions;
		const depth = Float32Array.from({ length: p.length / 9 }, (_, t) => p[t * 9 + 2]! + p[t * 9 + 5]! + p[t * 9 + 8]!);
		const order = Uint32Array.from(depth, (_, t) => t).sort((a, b) => depth[a]! - depth[b]!);
		/** `values` with `n` numbers a face, in that order. */
		const sorted = <A extends Float32Array | Uint16Array>(values: number[], n: number, out: A): A => {
			order.forEach((t, to) => {
				for (let i = 0; i < n; i++) out[to * n + i] = values[t * n + i]!;
			});
			return out;
		};
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(sorted(p, 9, new Float32Array(p.length)), 3));
		geometry.setAttribute('color', new BufferAttribute(sorted(this.colours, 9, new Float32Array(this.colours.length)), 3));
		geometry.setAttribute('skinIndex', new BufferAttribute(sorted(this.indices, 12, new Uint16Array(this.indices.length)), 4));
		geometry.setAttribute('skinWeight', new BufferAttribute(sorted(this.weights, 12, new Float32Array(this.weights.length)), 4));
		geometry.computeVertexNormals();
		geometry.computeBoundingSphere();
		return geometry;
	}
}
