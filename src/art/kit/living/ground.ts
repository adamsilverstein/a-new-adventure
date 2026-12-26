import { atmosphereKey, joinAtmosphere, withAir } from '../../look/atmosphere';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial, type Sphere } from 'three';
import type { Rect } from '../ground';
import { patches } from '../parts';
import { type GroundField, hash2, noise2 } from './field';
import { TRAMPLED } from './trample';

/**
 * The floor of an outdoor room as a mosaic of small crisp facets, each one flat
 * colour from a short hand-picked ramp. Bands of colour meet along broken facet
 * edges, the way a limited palette was worked by hand, and each facet's normal
 * leans a little so the low sun picks them apart. The floor itself stays dead
 * flat at y = 0: decals, rings and feet sit on it as before.
 */
export type GroundLook = 'village' | 'river' | 'forest' | 'ash';

/**
 * Ramps run dark to light, cool in the shade and warm in the light. Earth is
 * kept pale and close in value: it lies under every fight and every pot, and
 * the light on it is what should vary.
 */
interface Ramps {
	grass: readonly number[];
	/** The verge between grass and earth: dry, trodden grass. */
	verge: readonly number[];
	earth: readonly number[];
	mud: readonly number[];
	/** Under trees: moss, and earth with old leaves on it. */
	moss: readonly number[];
	litter: readonly number[];
}

const RAMPS: Record<GroundLook, Ramps> = {
	village: {
		grass: [0x3f6248, 0x4f7449, 0x62854b, 0x78954f, 0x92a558],
		verge: [0x8b8952, 0x968f56, 0x9f965b],
		earth: [0xa18970, 0xa99178, 0xb29a80, 0xbaa489],
		mud: [0x605244, 0x685847, 0x71604d],
		moss: [0x3c5c44, 0x4a6c44, 0x5a7a46],
		litter: [0x5f563e, 0x675d41, 0x6e6343],
	},
	river: {
		grass: [0x34574a, 0x446a4e, 0x577b50, 0x6d8a52, 0x879a5a],
		verge: [0x7d8051, 0x878755, 0x918e5c],
		earth: [0x948068, 0x9b8871, 0xa2907b, 0xab9a84],
		// Dry sand along the banks: pale, so the edge of the dark water shows from across the room.
		mud: [0xa99a78, 0xb5a683, 0xc0b18f],
		moss: [0x33544a, 0x40644a, 0x50724a],
		litter: [0x53503d, 0x5b563f, 0x625c42],
	},
	forest: {
		grass: [0x35523f, 0x436342, 0x547246, 0x67804a, 0x7e8e50],
		verge: [0x696442, 0x716a45, 0x7a7149],
		earth: [0x6a5a4d, 0x726152, 0x7a6959, 0x837160],
		mud: [0x4c4239, 0x53483d, 0x5a4f43],
		moss: [0x3a5c3a, 0x4c703c, 0x628440],
		litter: [0x614b34, 0x6c5237, 0x785a3a, 0x82613c],
	},
	ash: {
		grass: [0x6c6864, 0x827e78, 0x98948c, 0xaca89e, 0xbeb9ae],
		verge: [0x7a746c, 0x8e8880, 0xa09a90],
		earth: [0x8a847a, 0x9c968c, 0xaea89c, 0xc0baae],
		mud: [0x2c2622, 0x3e3630, 0x524840],
		moss: [0x4a4440, 0x5c5650, 0x6e6862],
		litter: [0x3a322c, 0x4c423a, 0x60564c],
	},
};

const PALETTES = new Map<GroundLook, Record<keyof Ramps, Color[]>>();

function palette(look: GroundLook): Record<keyof Ramps, Color[]> {
	let p = PALETTES.get(look);
	if (!p) {
		p = Object.fromEntries(Object.entries(RAMPS[look]).map(([k, hexes]) => [k, (hexes as number[]).map((h) => new Color(h))])) as Record<keyof Ramps, Color[]>;
		PALETTES.set(look, p);
	}
	return p;
}

const step = (ramp: Color[], t: number): Color => ramp[Math.min(ramp.length - 1, Math.max(0, Math.floor(t * ramp.length)))]!;

/**
 * The ground's colour at a point. `grain` in [0, 1) is that facet's own chance,
 * which breaks up the edge between one band and the next.
 */
export function groundColour(f: GroundField, look: GroundLook, x: number, z: number, grain: number): Color {
	const p = palette(look);
	const jitter = grain - 0.5;
	const broad = patches(x, z, f.seed, 4.2) * 0.7 + noise2(x, z, 1.7, f.seed + 21) * 0.3;
	const wear = f.at('wear', x, z) + jitter * 0.1;
	const mud = f.at('mud', x, z) + jitter * 0.1;
	const shade = f.at('shade', x, z);
	const light = broad + jitter * 0.22;
	if (mud > 0.58) return step(p.mud, (1 - mud) * 1.7 + jitter * 0.3);
	if (wear > 0.56) return step(p.earth, (wear - 0.56) * 1.35 + light * 0.45);
	if (wear > 0.36 || mud > 0.36) return step(p.verge, light);
	const tended = look === 'village' ? 0.72 : 0.42;
	if (shade + jitter * 0.4 > tended) return step(p.litter, light * 0.8 + jitter * 0.5 + 0.1);
	const edge = f.at('edge', x, z);
	if (shade + edge * 0.5 + jitter * 0.3 > (look === 'forest' ? 0.34 : 0.55)) return step(p.moss, light);
	return step(p.grass, light * 1.08 - shade * 0.35 - edge * 0.2);
}

/** Facet size, metres. */
const FACET = 0.64;
/** How far a facet's normal leans, as a slope. */
const LEAN = 0.045;

/** Lines from `a` to `b` no more than a facet apart that also pass through every cut between them. */
function lines(a: number, b: number, cuts: Iterable<number>): { at: number; fixed: boolean }[] {
	const marks = [...new Set([a, b, ...[...cuts].filter((c) => c > a && c < b)].map((c) => Math.round(c * 1e4) / 1e4))].sort((p, q) => p - q);
	const out: { at: number; fixed: boolean }[] = [];
	for (let i = 0; i < marks.length - 1; i++) {
		const n = Math.max(1, Math.round((marks[i + 1]! - marks[i]!) / FACET));
		for (let k = 0; k < n; k++) out.push({ at: marks[i]! + ((marks[i + 1]! - marks[i]!) * k) / n, fixed: k === 0 });
	}
	out.push({ at: marks[marks.length - 1]!, fixed: true });
	return out;
}

export interface LivingGroundOptions {
	field: GroundField;
	look: GroundLook;
	/** Everything the floor is cut out for: pits, water, planks. */
	holes: readonly Rect[];
	/** Extra slabs outside the room's own rectangle: door sills. */
	sills?: readonly Rect[];
}

let material: MeshLambertMaterial | null = null;
/** The floor pales where grass has been mown or laid over, so a swing's arc and a dash's trail show whole from above. Never on earth. */
const MARKS = /* glsl */ `#include <color_fragment>
	vec2 marked = (floorAt - trampleArea.xy) * trampleArea.zw;
	vec4 lain = texture2D(trampleMap, marked);
	float trail = smoothstep(0.3, 0.55, lain.b) * smoothstep(0.2, 0.4, length(lain.rg * 255.0 - 127.0) / 90.0);
	float mown = smoothstep(0.35, 0.6, texture2D(mownMap, marked).r);
	float grassy = smoothstep(1.0, 1.15, diffuseColor.g / max(diffuseColor.r, 1e-3));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.45, 0.13), grassy * max(mown * 0.62, trail * 0.7));
`;

/** Shared, and lit through its vertex normals: the facets are in the data, not in the geometry. */
function groundMaterial(): MeshLambertMaterial {
	if (material) return material;
	const m = new MeshLambertMaterial({ vertexColors: true });
	m.name = 'art:living-ground';
	withAir(m, 'ground');
	m.onBeforeCompile = (shader) => {
		joinAtmosphere(m, shader);
		Object.assign(shader.uniforms, TRAMPLED);
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 floorAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloorAt = position.xz;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 floorAt;\nuniform sampler2D trampleMap;\nuniform sampler2D mownMap;\nuniform vec4 trampleArea;')
			.replace('#include <color_fragment>', MARKS);
	};
	m.customProgramCacheKey = () => `ana-ground:${atmosphereKey(m)}`;
	material = m;
	return m;
}

const nothing = () => {};

/** A floor worked out but not yet drawn. */
export interface LaidGround {
	position: Float32Array;
	normal: Float32Array;
	color: Float32Array;
	bounds: Sphere;
}

/** Lay the facets a row at a time, for a room not yet entered. */
export function* layGround({ field: f, look, holes, sills = [] }: LivingGroundOptions): Generator<void, LaidGround> {
	const positions: number[] = [];
	const colours: number[] = [];
	const normals: number[] = [];
	const edge = palette(look).mud[0]!;
	const facet = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, id: number) => {
		const x = (ax + bx + cx) / 3;
		const z = (az + bz + cz) / 3;
		const grain = hash2(id, id >> 7, f.seed + 31);
		const c = groundColour(f, look, x, z, grain);
		// A touch of brightness of its own, so a flat band still reads as laid by hand.
		const k = 0.965 + hash2(id, 3, f.seed + 32) * 0.07;
		const nx = (hash2(id, 5, f.seed + 33) - 0.5) * 2 * LEAN;
		const nz = (hash2(id, 7, f.seed + 34) - 0.5) * 2 * LEAN;
		const n = 1 / Math.hypot(nx, 1, nz);
		positions.push(ax, 0, az, bx, 0, bz, cx, 0, cz);
		for (let v = 0; v < 3; v++) {
			colours.push(c.r * k, c.g * k, c.b * k);
			normals.push(nx * n, n, nz * n);
		}
	};
	function* slab(r: Rect, cutRects: readonly Rect[], salt: number): Generator<void> {
		const xs = lines(r.x - r.w / 2, r.x + r.w / 2, cutRects.flatMap((h) => [h.x - h.w / 2, h.x + h.w / 2]));
		const zs = lines(r.z - r.d / 2, r.z + r.d / 2, cutRects.flatMap((h) => [h.z - h.d / 2, h.z + h.d / 2]));
		const px: number[] = [];
		const pz: number[] = [];
		const gap = (i: number, a: { at: number }[], by: -1 | 1) => Math.abs((a[i + by]?.at ?? a[i]!.at) - a[i]!.at);
		// Points wander off the grid, except across a line a hole or the room ends on.
		zs.forEach((zl, j) =>
			xs.forEach((xl, i) => {
				const jx = xl.fixed ? 0 : (hash2(i, j, f.seed + salt) - 0.5) * 0.8 * Math.min(gap(i, xs, -1), gap(i, xs, 1));
				const jz = zl.fixed ? 0 : (hash2(i, j, f.seed + salt + 1) - 0.5) * 0.8 * Math.min(gap(j, zs, -1), gap(j, zs, 1));
				px.push(xl.at + jx);
				pz.push(zl.at + jz);
			}),
		);
		const n = xs.length;
		for (let j = 0; j < zs.length - 1; j++) {
			for (let i = 0; i < n - 1; i++) {
				const mx = (xs[i]!.at + xs[i + 1]!.at) / 2;
				const mz = (zs[j]!.at + zs[j + 1]!.at) / 2;
				if (cutRects.some((h) => Math.abs(mx - h.x) < h.w / 2 && Math.abs(mz - h.z) < h.d / 2)) continue;
				const a = j * n + i;
				const [b, c, d] = [a + 1, a + n, a + n + 1];
				const id = (salt * 7919 + a) * 2;
				// Cut along a diagonal that keeps both halves face up: a corner pushed far in would fold the other one over.
				const up = (p: number, q: number, r: number) => (pz[q]! - pz[p]!) * (px[r]! - px[p]!) - (px[q]! - px[p]!) * (pz[r]! - pz[p]!) > 0;
				const falling = up(a, c, d) && up(a, d, b);
				if (falling && (hash2(i, j, f.seed + salt + 2) < 0.5 || !(up(a, c, b) && up(b, c, d)))) {
					facet(px[a]!, pz[a]!, px[c]!, pz[c]!, px[d]!, pz[d]!, id);
					facet(px[a]!, pz[a]!, px[d]!, pz[d]!, px[b]!, pz[b]!, id + 1);
				} else {
					facet(px[a]!, pz[a]!, px[c]!, pz[c]!, px[b]!, pz[b]!, id);
					facet(px[b]!, pz[b]!, px[c]!, pz[c]!, px[d]!, pz[d]!, id + 1);
				}
			}
			yield;
		}
	}
	yield* slab({ x: 0, z: 0, w: f.w, d: f.d }, holes, 0);
	for (const [i, s] of sills.entries()) {
		yield* slab(s, [], 40 + i * 3);
		// A sill ends in the open, so it gets a dark side facing the camera.
		const [x0, x1, z] = [s.x - s.w / 2, s.x + s.w / 2, s.z + s.d / 2];
		for (const [x, y] of [[x0, 0], [x0, -0.5], [x1, -0.5], [x0, 0], [x1, -0.5], [x1, 0]] as const) {
			positions.push(x, y, z);
			normals.push(0, 0, 1);
			colours.push(edge.r, edge.g, edge.b);
		}
	}
	yield;
	const position = new Float32Array(positions);
	const measured = new BufferGeometry().setAttribute('position', new BufferAttribute(position, 3));
	measured.computeBoundingSphere();
	return { position, normal: new Float32Array(normals), color: new Float32Array(colours), bounds: measured.boundingSphere! };
}

/** One mesh for a room's whole floor. The caller owns its geometry. */
export function livingGround(laid: LaidGround): Mesh {
	const geometry = new BufferGeometry();
	for (const name of ['position', 'normal', 'color'] as const) geometry.setAttribute(name, new BufferAttribute(laid[name], 3));
	geometry.boundingSphere = laid.bounds.clone();
	geometry.computeBoundingSphere();
	const mesh = new Mesh(geometry, groundMaterial());
	mesh.name = 'living:ground';
	mesh.receiveShadow = true;
	mesh.userData.noCutaway = true;
	// Nothing picks the floor, and camera/ looks through it every frame.
	mesh.raycast = nothing;
	return mesh;
}
