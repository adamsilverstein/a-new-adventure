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

/** Scratch for `Skin.add`, reused so a build of hundreds of parts leaves no garbage. */
const AT = new Vector3();
const EULER = new Euler();
const TURN = new Quaternion();
const SCALE = new Vector3();
const LOCAL = new Matrix4();
const BOTTOM = new Color();
const TOP = new Color();
/** The current part's vertices in its bone's space. */
let near = new Float32Array(3 * 1024);
/** Their z in the bind pose. */
let farZ = new Float64Array(1024);

/** Room for one heir; the arrays grow if a part needs more. */
const FACES = 8192;

function grown<A extends Float32Array | Uint16Array | Uint32Array>(from: A, length: number): A {
	if (length <= from.length) return from;
	const to = new (from.constructor as new (n: number) => A)(Math.max(length, from.length * 2));
	to.set(from);
	return to;
}

/**
 * Collects an heir's parts into one skinned, vertex-coloured geometry in the bind pose. The kit's
 * `Parts` with bone weights: faces own their vertices, so each can take its own shade.
 *
 * Runs in the frame a scene shows an heir, so parts go straight into typed arrays: each source
 * vertex is posed and weighed once, however many faces share it.
 */
export class Skin {
	readonly rng: Rng;
	private vertices = 0;
	private positions = new Float32Array(FACES * 3);
	private indices = new Uint16Array(FACES * 4);
	private weights = new Float32Array(FACES * 4);
	private faces = 0;
	private corners = new Uint32Array(FACES * 3);
	private colours = new Float32Array(FACES * 9);
	/** The face drawn in each place, once built. */
	private order: ArrayLike<number> = [];
	/** Three times each face's mean z in the bind pose. */
	private depths = new Float32Array(FACES);

	constructor(
		private readonly rig: Rig,
		seed: number,
	) {
		this.rng = new Rng(seed >>> 0);
	}

	add(geo: BufferGeometry, o: SkinOptions): this {
		const source = geo.getAttribute('position').array;
		const n = source.length / 3;
		const index = geo.index?.array;
		const count = index ? index.length : n;
		const first = this.vertices;
		this.vertices += n;
		this.positions = grown(this.positions, this.vertices * 3);
		this.indices = grown(this.indices, this.vertices * 4);
		this.weights = grown(this.weights, this.vertices * 4);
		const mostFaces = this.faces + count / 3;
		this.corners = grown(this.corners, mostFaces * 3);
		this.colours = grown(this.colours, mostFaces * 9);
		this.depths = grown(this.depths, mostFaces);
		if (farZ.length < n) {
			near = new Float32Array(n * 3);
			farZ = new Float64Array(n);
		}

		const { at, rot, scale } = o;
		LOCAL.compose(
			at ? AT.set(at[0], at[1], at[2]) : AT.set(0, 0, 0),
			TURN.setFromEuler(rot ? EULER.set(rot[0], rot[1], rot[2], 'YXZ') : EULER.set(0, 0, 0, 'YXZ')),
			scale ? SCALE.set(scale[0], scale[1], scale[2]) : SCALE.set(1, 1, 1),
		);
		const l = LOCAL.elements;
		const b = this.rig.bones[o.bone].matrixWorld.elements;
		const { positions, corners, colours } = this;
		let minY = Infinity;
		let maxY = -Infinity;
		for (let i = 0; i < n; i++) {
			const j = i * 3;
			const sx = source[j]!;
			const sy = source[j + 1]!;
			const sz = source[j + 2]!;
			near[j] = l[0]! * sx + l[4]! * sy + l[8]! * sz + l[12]!;
			near[j + 1] = l[1]! * sx + l[5]! * sy + l[9]! * sz + l[13]!;
			near[j + 2] = l[2]! * sx + l[6]! * sy + l[10]! * sz + l[14]!;
			const x = near[j]!;
			const y = near[j + 1]!;
			const z = near[j + 2]!;
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
			const to = (first + i) * 3;
			positions[to] = b[0]! * x + b[4]! * y + b[8]! * z + b[12]!;
			positions[to + 1] = b[1]! * x + b[5]! * y + b[9]! * z + b[13]!;
			farZ[i] = b[2]! * x + b[6]! * y + b[10]! * z + b[14]!;
			positions[to + 2] = farZ[i]!;
			this.weigh(first + i, x, y, z, o);
		}

		const span = Math.max(1e-6, maxY - minY);
		const tint = o.tint ?? 0.05;
		const { paint } = o;
		TOP.setHex(o.top ?? o.color);
		let hex = o.color;
		BOTTOM.setHex(hex);
		for (let t = 0; t < count; t += 3) {
			const i0 = index ? index[t]! : t;
			const i1 = index ? index[t + 1]! : t + 1;
			const i2 = index ? index[t + 2]! : t + 2;
			const x0 = near[i0 * 3]!;
			const y0 = near[i0 * 3 + 1]!;
			const z0 = near[i0 * 3 + 2]!;
			const x1 = near[i1 * 3]!;
			const y1 = near[i1 * 3 + 1]!;
			const z1 = near[i1 * 3 + 2]!;
			const x2 = near[i2 * 3]!;
			const y2 = near[i2 * 3 + 1]!;
			const z2 = near[i2 * 3 + 2]!;
			// Tips and poles collapse to a point: skip the empty faces.
			const nx = (y1 - y0) * (z2 - z0) - (z1 - z0) * (y2 - y0);
			const ny = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
			const nz = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
			if (nx * nx + ny * ny + nz * nz < 1e-16) continue;
			const k = 1 + (this.rng.next() * 2 - 1) * tint;
			const painted = paint?.((x0 + x1 + x2) / 3, (y0 + y1 + y2) / 3, (z0 + z1 + z2) / 3);
			if ((painted ?? o.color) !== hex) BOTTOM.setHex((hex = painted ?? o.color));
			const c = this.faces * 9;
			for (let v = 0; v < 3; v++) {
				// Painted faces are flat: no gradient.
				const f = painted === undefined ? ((v === 0 ? y0 : v === 1 ? y1 : y2) - minY) / span : 0;
				colours[c + v * 3] = (BOTTOM.r + (TOP.r - BOTTOM.r) * f) * k;
				colours[c + v * 3 + 1] = (BOTTOM.g + (TOP.g - BOTTOM.g) * f) * k;
				colours[c + v * 3 + 2] = (BOTTOM.b + (TOP.b - BOTTOM.b) * f) * k;
			}
			corners[this.faces * 3] = first + i0;
			corners[this.faces * 3 + 1] = first + i1;
			corners[this.faces * 3 + 2] = first + i2;
			this.depths[this.faces++] = farZ[i0]! + farZ[i1]! + farZ[i2]!;
		}
		geo.dispose();
		return this;
	}

	private weigh(vertex: number, x: number, y: number, z: number, o: SkinOptions): void {
		const { indices, weights } = this;
		const to = vertex * 4;
		if (o.weigh) {
			const shares = o.weigh(x, y, z);
			for (let i = 0; i < shares.length; i++) {
				indices[to + i] = BONE_INDEX[shares[i]![0]];
				weights[to + i] = shares[i]![1];
			}
			return;
		}
		const w = o.blend ? smooth(o.blend.from, o.blend.to, y) : 0;
		indices[to] = BONE_INDEX[o.bone];
		weights[to] = 1 - w;
		if (!o.blend) return;
		indices[to + 1] = BONE_INDEX[o.blend.bone];
		weights[to + 1] = w;
	}

	/** Faces added so far. */
	get count(): number {
		return this.faces;
	}

	/** `built`, less the faces added from `from` up to `to`. It shares the rest. */
	without(built: BufferGeometry, from: number, to: number): BufferGeometry {
		const kept: number[] = [];
		for (let at = 0; at < this.faces; at++) if (this.order[at]! < from || this.order[at]! >= to) kept.push(at * 3, at * 3 + 1, at * 3 + 2);
		const less = new BufferGeometry();
		for (const [name, attribute] of Object.entries(built.attributes)) less.setAttribute(name, attribute);
		less.setIndex(kept);
		less.boundingBox = built.boundingBox;
		less.boundingSphere = built.boundingSphere;
		return less;
	}

	/**
	 * Merge the parts, faces ordered from the heir's back to the front. The grandfather's ghost is
	 * see-through and writes no depth, so what is drawn last shows on top: his sash, not his cape's lining.
	 */
	build(): BufferGeometry {
		const { faces, corners, positions, colours, indices, weights } = this;
		const order = (this.order = backToFront(this.depths, faces));
		const position = new Float32Array(faces * 9);
		const normal = new Float32Array(faces * 9);
		const color = new Float32Array(faces * 9);
		const skinIndex = new Uint16Array(faces * 12);
		const skinWeight = new Float32Array(faces * 12);
		for (let to = 0; to < faces; to++) {
			const face = order[to]!;
			const p = to * 9;
			const c = face * 9;
			for (let i = 0; i < 9; i++) color[p + i] = colours[c + i]!;
			for (let v = 0; v < 3; v++) {
				const from = corners[face * 3 + v]!;
				const at = p + v * 3;
				position[at] = positions[from * 3]!;
				position[at + 1] = positions[from * 3 + 1]!;
				position[at + 2] = positions[from * 3 + 2]!;
				const skin = to * 12 + v * 4;
				for (let i = 0; i < 4; i++) {
					skinIndex[skin + i] = indices[from * 4 + i]!;
					skinWeight[skin + i] = weights[from * 4 + i]!;
				}
			}
			flatNormal(position, normal, p);
		}
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new BufferAttribute(position, 3));
		geometry.setAttribute('normal', new BufferAttribute(normal, 3));
		geometry.setAttribute('color', new BufferAttribute(color, 3));
		geometry.setAttribute('skinIndex', new BufferAttribute(skinIndex, 4));
		geometry.setAttribute('skinWeight', new BufferAttribute(skinWeight, 4));
		geometry.computeBoundingSphere();
		return geometry;
	}
}

/** One face's normal, on each of its three vertices, `p` numbers into the arrays. */
function flatNormal(position: Float32Array, normal: Float32Array, p: number): void {
	const bx = position[p + 3]!;
	const by = position[p + 4]!;
	const bz = position[p + 5]!;
	const cx = position[p + 6]! - bx;
	const cy = position[p + 7]! - by;
	const cz = position[p + 8]! - bz;
	const ax = position[p]! - bx;
	const ay = position[p + 1]! - by;
	const az = position[p + 2]! - bz;
	const x = Math.fround(cy * az - cz * ay);
	const y = Math.fround(cz * ax - cx * az);
	const z = Math.fround(cx * ay - cy * ax);
	const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
	for (let i = p; i < p + 9; i += 3) {
		normal[i] = x * k;
		normal[i + 1] = y * k;
		normal[i + 2] = z * k;
	}
}

/** Face numbers by depth, ties in the order they were added. A radix sort, since a comparator call per pair is slow. */
function backToFront(depths: Float32Array, faces: number): Uint32Array {
	const bits = new Uint32Array(depths.buffer, 0, faces);
	const keys = new Uint32Array(faces);
	let order = new Uint32Array(faces);
	let next = new Uint32Array(faces);
	for (let i = 0; i < faces; i++) {
		// A float's bits sort as an integer once negatives are flipped and moved below the positives.
		const b = bits[i]!;
		keys[i] = b & 0x80000000 ? ~b : b | 0x80000000;
		order[i] = i;
	}
	const starts = new Uint32Array(2049);
	for (let shift = 0; shift < 32; shift += 11) {
		starts.fill(0);
		for (let i = 0; i < faces; i++) starts[((keys[i]! >>> shift) & 2047) + 1]!++;
		for (let d = 0; d < 2048; d++) starts[d + 1]! += starts[d]!;
		for (let i = 0; i < faces; i++) {
			const face = order[i]!;
			next[starts[(keys[face]! >>> shift) & 2047]!++] = face;
		}
		[order, next] = [next, order];
	}
	return order;
}
