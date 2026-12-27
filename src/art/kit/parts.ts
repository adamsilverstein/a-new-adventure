import { Rng } from '@core/rng';
import { BufferGeometry, Color, Euler, Float32BufferAttribute, type Material, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { materials } from '../materials';

type V3 = [number, number, number];

/**
 * How far a part stands clear of a face it would otherwise share, metres. Two faces on one plane
 * fight in the depth buffer and flicker as the camera moves (#442).
 */
export const PROUD = 0.01;

export interface PartOptions {
	/** Base colour. */
	color: number;
	/** Colour at the part's top: a soft vertical gradient from `color` at its bottom. */
	top?: number;
	/** Per-face brightness jitter, 0-1, so flat faces read as hand-made. Default 0.06. */
	tint?: number;
	/** Times its colour, past full strength too: for pale cloth that only ever faces away from the sun. Default 1. */
	gain?: number;
	at?: V3;
	rot?: V3;
	scale?: V3;
	/**
	 * Gone while the piece is faded to show the heir behind it: roof decks and wall cores, which nobody sees
	 * until then, and each of which would dim the heir once more. Drawn as usual otherwise.
	 */
	solidOnly?: boolean;
	/** Skip `Parts.recolour` for this part (embers stay bright on a burnt piece). */
	keep?: boolean;
}

/**
 * The burnt look: any colour to charcoal or ash by its brightness, so a
 * scorched room's trees, brush and rocks read as burned at a glance.
 */
export function charred(hex: number): number {
	const c = new Color(hex);
	const l = Math.min(1, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b);
	return new Color(0x1c1814).lerp(new Color(0x6e665e), Math.pow(l, 0.6)).getHex();
}

/**
 * Collects primitive parts with their own colours and merges them into one
 * vertex-coloured mesh: one draw call per kit piece, however many parts it
 * has. Seeded, so the same piece always looks the same.
 *
 * Parts are baked straight into flat arrays as they are added (no per-part
 * geometry copies or merge step), because rooms build dozens of pieces with
 * hundreds of parts on every room entry.
 */
export class Parts {
	readonly rng: Rng;
	/** Applied to every part's colours as it is added: `charred` for a burnt piece. */
	recolour: ((hex: number) => number) | null = null;
	/** Added to every part's place, to build one wing of a piece about its own middle. */
	origin: V3 = [0, 0, 0];
	private positions: number[] = [];
	private colours: number[] = [];
	/** Opacity per vertex, which three.js applies to see-through materials only. Null until a part needs it. */
	private alphas: number[] | null = null;
	private parts = 0;
	/** Parts are drawn from the seed but left out, so a piece without them has the rest just where it was. */
	hush = false;

	constructor(seed = 1) {
		this.rng = new Rng(seed >>> 0);
	}

	get count(): number {
		return this.parts;
	}

	add(source: BufferGeometry, o: PartOptions): this {
		const pos = source.getAttribute('position');
		const index = source.index;
		let minY = Infinity;
		let maxY = -Infinity;
		for (let i = 0; i < pos.count; i++) {
			const y = pos.getY(i);
			if (y < minY) minY = y;
			if (y > maxY) maxY = y;
		}
		const span = Math.max(1e-6, maxY - minY);
		MATRIX.compose(
			TMP_V.set(...(o.at ?? ZERO)),
			TMP_Q.setFromEuler(TMP_E.set(...(o.rot ?? ZERO), 'YXZ')),
			TMP_S.set(...(o.scale ?? ONE)),
		);
		const e = MATRIX.elements;
		const [ox, oy, oz] = [e[12]! + this.origin[0], e[13]! + this.origin[1], e[14]! + this.origin[2]];
		const recolour = o.keep ? null : this.recolour;
		BASE.setHex(recolour ? recolour(o.color) : o.color);
		TOP.setHex(recolour ? recolour(o.top ?? o.color) : (o.top ?? o.color));
		const tint = o.tint ?? 0.06;
		const count = index ? index.count : pos.count;
		const out = this.positions;
		if (o.solidOnly && !this.hush) this.alphas ??= new Array<number>(out.length / 3).fill(1);
		if (this.alphas && !this.hush) for (let i = 0; i < count; i++) this.alphas.push(o.solidOnly ? 0 : 1);
		const col = this.colours;
		if (this.hush) {
			for (let t = 0; t < count; t += 3) this.rng.next();
			if (!source.userData.shared) source.dispose();
			return this;
		}
		for (let t = 0; t < count; t += 3) {
			const k = (1 + (this.rng.next() * 2 - 1) * tint) * (o.gain ?? 1);
			for (let v = t; v < t + 3; v++) {
				const i = index ? index.getX(v) : v;
				const x = pos.getX(i);
				const y = pos.getY(i);
				const z = pos.getZ(i);
				out.push(e[0]! * x + e[4]! * y + e[8]! * z + ox, e[1]! * x + e[5]! * y + e[9]! * z + oy, e[2]! * x + e[6]! * y + e[10]! * z + oz);
				const f = (y - minY) / span;
				col.push((BASE.r + (TOP.r - BASE.r) * f) * k, (BASE.g + (TOP.g - BASE.g) * f) * k, (BASE.b + (TOP.b - BASE.b) * f) * k);
			}
		}
		if (!source.userData.shared) source.dispose();
		this.parts++;
		return this;
	}

	/** Merge everything added so far into one mesh. Empty parts give an empty mesh. */
	build(name: string, material: Material = materials.vertex): Mesh {
		const geometry = new BufferGeometry();
		if (this.positions.length) {
			geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
			const { alphas, colours } = this;
			if (alphas) geometry.setAttribute('color', new Float32BufferAttribute(alphas.flatMap((a, i) => [colours[i * 3]!, colours[i * 3 + 1]!, colours[i * 3 + 2]!, a]), 4));
			else geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
			// Flat normals per triangle: the material shades flat anyway; shadows' normal bias uses these.
			geometry.computeVertexNormals();
			geometry.computeBoundingSphere();
		}
		this.positions = [];
		this.colours = [];
		this.alphas = null;
		this.parts = 0;
		const mesh = new Mesh(geometry, material);
		mesh.name = name;
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		return mesh;
	}
}

const MATRIX = new Matrix4();
const TMP_V = new Vector3();
const TMP_S = new Vector3();
const TMP_Q = new Quaternion();
const TMP_E = new Euler();
const BASE = new Color();
const TOP = new Color();
const ZERO: V3 = [0, 0, 0];
const ONE: V3 = [1, 1, 1];

const SHAPES = new Map<string, BufferGeometry>();

/**
 * A primitive shape built once and reused by every part that asks for the same
 * key (scatter tufts, flowers, pebbles). `Parts.add` reads it without disposing.
 */
export function shape(key: string, make: () => BufferGeometry): BufferGeometry {
	let g = SHAPES.get(key);
	if (!g) {
		g = make();
		g.userData.shared = true;
		SHAPES.set(key, g);
	}
	return g;
}

/** Deterministic hash of a position to [-1, 1], so coincident vertices move together. */
function hash3(x: number, y: number, z: number, seed: number): number {
	let h = Math.imul(Math.round(x * 1000), 73856093) ^ Math.imul(Math.round(y * 1000), 19349663) ^ Math.imul(Math.round(z * 1000), 83492791) ^ seed;
	h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
	h ^= h >>> 15;
	return ((h >>> 0) / 4294967295) * 2 - 1;
}

/**
 * Push each vertex in or out from the geometry's centre by up to `amount` of
 * its distance: rocks, foliage clumps and clay pots stop looking machined.
 * Coincident vertices get the same push, so faces stay closed.
 */
export function lumpy<G extends BufferGeometry>(geo: G, amount: number, seed: number): G {
	const pos = geo.getAttribute('position');
	geo.computeBoundingBox();
	const centre = geo.boundingBox!.getCenter(new Vector3());
	const v = new Vector3();
	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i);
		const k = 1 + hash3(v.x, v.y, v.z, seed) * amount;
		v.sub(centre).multiplyScalar(k).add(centre);
		pos.setXYZ(i, v.x, v.y, v.z);
	}
	pos.needsUpdate = true;
	return geo;
}

/** Smooth 2D value noise in about [0, 1], for ground colour patches. */
export function patches(x: number, z: number, seed: number, scale = 3.5): number {
	const s = (seed % 997) * 0.37;
	const a = Math.sin(x / scale + s) * Math.cos(z / (scale * 1.3) - s * 0.7);
	const b = Math.sin((x + z) / (scale * 0.55) + s * 1.9) * 0.5;
	const c = Math.cos((x - z * 0.6) / (scale * 2.2) - s * 0.3) * 0.7;
	return Math.min(1, Math.max(0, 0.5 + (a + b + c) / 3.2));
}
