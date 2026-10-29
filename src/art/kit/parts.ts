import { Rng } from '@core/rng';
import { BufferGeometry, Color, Euler, Float32BufferAttribute, type Material, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { materials } from '../materials';

type V3 = [number, number, number];

export interface PartOptions {
	/** Base colour. */
	color: number;
	/** Colour at the part's top: a soft vertical gradient from `color` at its bottom. */
	top?: number;
	/** Per-face brightness jitter, 0-1, so flat faces read as hand-made. Default 0.06. */
	tint?: number;
	at?: V3;
	rot?: V3;
	scale?: V3;
}

/**
 * Collects primitive parts with their own colours and merges them into one
 * vertex-coloured mesh: one draw call per kit piece, however many parts it
 * has. Seeded, so the same piece always looks the same.
 */
export class Parts {
	readonly rng: Rng;
	private readonly geos: BufferGeometry[] = [];

	constructor(seed = 1) {
		this.rng = new Rng(seed >>> 0);
	}

	get count(): number {
		return this.geos.length;
	}

	add(source: BufferGeometry, o: PartOptions): this {
		const geo = source.index ? source.toNonIndexed() : source.clone();
		source.dispose();
		for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
		geo.computeBoundingBox();
		const box = geo.boundingBox!;
		const pos = geo.getAttribute('position');
		const col = new Float32Array(pos.count * 3);
		const base = new Color(o.color);
		const top = new Color(o.top ?? o.color);
		const span = Math.max(1e-6, box.max.y - box.min.y);
		const tint = o.tint ?? 0.06;
		const c = new Color();
		for (let i = 0; i < pos.count; i += 3) {
			const k = 1 + (this.rng.next() * 2 - 1) * tint;
			for (let j = i; j < i + 3 && j < pos.count; j++) {
				c.lerpColors(base, top, (pos.getY(j) - box.min.y) / span).multiplyScalar(k);
				col.set([c.r, c.g, c.b], j * 3);
			}
		}
		geo.setAttribute('color', new Float32BufferAttribute(col, 3));
		if (!geo.getAttribute('normal')) geo.computeVertexNormals();
		geo.applyMatrix4(
			new Matrix4().compose(
				new Vector3(...(o.at ?? [0, 0, 0])),
				new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')),
				new Vector3(...(o.scale ?? [1, 1, 1])),
			),
		);
		this.geos.push(geo);
		return this;
	}

	/** Merge everything added so far into one mesh. Empty parts give an empty mesh. */
	build(name: string, material: Material = materials.vertex): Mesh {
		const geometry = this.geos.length ? mergeGeometries(this.geos, false) : new BufferGeometry();
		for (const g of this.geos) g.dispose();
		this.geos.length = 0;
		geometry.computeBoundingSphere();
		const mesh = new Mesh(geometry, material);
		mesh.name = name;
		mesh.castShadow = true;
		mesh.receiveShadow = true;
		return mesh;
	}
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
	geo.computeVertexNormals();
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
