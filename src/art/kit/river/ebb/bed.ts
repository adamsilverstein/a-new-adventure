import { atmosphereKey, joinAtmosphere, withAir } from '../../../look/atmosphere';
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';
import { patches } from '../../parts';
import type { StreamLayout } from '../../living/stream';
import { WIND, WIND_GLSL } from '../../../wind';
import { RIVER } from '../common';

/** The stretch of river that drains, room-local: its near bank is `z1`. */
export interface EbbReach {
	x0: number;
	x1: number;
	z0: number;
	z1: number;
}

const CELL = 0.25;
/** Metres it is drawn past the room's ends, under the hedges, so nobody sees it stop. */
const BEYOND = 2.5;
/** How deep the bed lies out in the middle, and how far from a bank it takes to get there. */
const DEEP = 0.72;
const SHELVES = 1.9;
/** Just under the shallows' water, so nothing of it shows until that falls. */
const EDGE = 0.09;
/** How far a bank may wander in from a straight line and still be the one along the river's end or its far side. */
const WAVY = 0.7;

const smooth = (k: number) => k * k * (3 - 2 * k);

/** The river's bed: `y` is its height at any spot, 0 on dry ground. */
export interface RiverBed {
	mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	y(x: number, z: number): number;
	/** 0 dull, 1 streaming wet. */
	setWet(wet: number): void;
	dispose(): void;
}

/** The height of the bed at a spot, worked out from how far it is from dry ground. The river's own ends don't count, since it runs on past them, nor its far side, where `farBank` stands. */
function heights({ water, banks, stones }: StreamLayout, { x0, x1, z0 }: EbbReach, seed: number): (x: number, z: number) => number {
	const near = banks.filter((b) => {
		// Short pieces of the near bank reach into the corners too, so the way a piece runs counts as well.
		const across = Math.abs(b.z1 - b.z0) > Math.abs(b.x1 - b.x0);
		if (across) return Math.max(b.x0, b.x1) > x0 + WAVY && Math.min(b.x0, b.x1) < x1 - WAVY;
		return Math.max(b.z0, b.z1) > z0 + WAVY;
	});
	return (along, z) => {
		// Past the room's ends it runs on as it was.
		const x = Math.min(x1, Math.max(x0, along));
		if (!water.some((r) => Math.abs(x - r.x) <= r.w / 2 + 1e-3 && Math.abs(z - r.z) <= r.d / 2 + 1e-3)) return 0;
		let off = Infinity;
		for (const b of near) {
			const [dx, dz] = [b.x1 - b.x0, b.z1 - b.z0];
			const k = Math.min(1, Math.max(0, ((x - b.x0) * dx + (z - b.z0) * dz) / (dx * dx + dz * dz || 1)));
			off = Math.min(off, Math.hypot(x - b.x0 - k * dx, z - b.z0 - k * dz));
		}
		const k = smooth(Math.min(1, off / SHELVES));
		// Bars and hollows, more of them out in the middle.
		const bars = (patches(x, z * 1.6, seed, 1.9) - 0.5) * 0.34 + Math.sin(x * 2.3 + z * 1.1 + seed) * 0.035;
		let y = -(EDGE + (DEEP - EDGE) * k) + bars * k;
		// Heaped up round the stones that stand in the shallows.
		for (const s of stones) y = Math.max(y, -0.17 - Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r) * 0.85);
		return y;
	};
}

const FRAGMENT = /* glsl */ `
varying vec3 bedAt;
uniform float wet;
${WIND_GLSL}
float bedHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float bedNoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(bedHash(i), bedHash(i + vec2(1, 0)), f.x), mix(bedHash(i + vec2(0, 1)), bedHash(i + vec2(1, 1)), f.x), f.y);
}
float bedCrisp(float v) {
	return clamp(v / max(fwidth(v), 1e-4) + 0.5, 0.0, 1.0);
}
`;

/** Ripples the current left in the silt, pools standing in the hollows with the sky in them, and flecks of wet light. */
const PAINT = /* glsl */ `
	vec2 p = bedAt.xz;
	float t = windTime * windStrength;
	// In short curved runs: long straight ones look like floorboards.
	float bend = (bedNoise(p * 0.9) - 0.5) * 6.0 + sin(p.y * 2.4 + p.x * 0.6) * 1.1;
	float rib = sin(p.x * 6.0 + bend) - 1.6 * (1.0 - smoothstep(0.42, 0.62, bedNoise(p * vec2(0.6, 1.3) + 31.0)));
	float broken = bedNoise(p * vec2(0.9, 2.2) + 4.0);
	diffuseColor.rgb *= 1.0 - 0.26 * bedCrisp(rib - 0.35 - broken * 0.7);
	diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35, 0.6 * bedCrisp(-rib - 0.55 - broken * 0.6));
	diffuseColor.rgb *= mix(1.0, 0.62, wet);
	// Pools, shrinking as it dries.
	float hollow = bedNoise(p * vec2(0.55, 1.0) + 17.0) * 0.6 + bedNoise(p * vec2(1.3, 2.4) + 3.0) * 0.25 + (1.0 - smoothstep(-0.75, -0.35, bedAt.y)) * 0.32;
	float level = mix(0.78, 0.56, wet);
	float pool = bedCrisp(hollow - level);
	float rim = bedCrisp(hollow - level + 0.035) - pool;
	float shimmer = sin(p.x * 3.0 + p.y * 9.0 + t * 1.3) + sin(p.x * 5.3 - p.y * 4.0 - t * 0.9);
	vec3 sky = mix(vec3(0.10, 0.24, 0.29), vec3(0.42, 0.62, 0.64), bedCrisp(shimmer - 0.7) * 0.75);
	diffuseColor.rgb = mix(diffuseColor.rgb, sky, pool * 0.92);
	diffuseColor.rgb *= 1.0 - 0.45 * rim;
	// Wet light: flecks that wink as the heir and the camera move past.
	vec2 spot = p / vec2(0.34, 0.22);
	float seedOf = bedHash(floor(spot) + 5.0);
	vec2 g = abs(fract(spot) - 0.5);
	float wink = pow(max(0.0, sin(seedOf * 60.0 + t * (0.8 + seedOf) + cameraPosition.x * 1.7)), 6.0);
	float fleck = step(0.6, seedOf) * bedCrisp(0.42 * wink - g.x * 0.8 - g.y * 2.2) * wet * (1.0 - pool * 0.5);
	#ifdef ATM_AIR
		// The river's blue light makes mud look like water: this takes the blue back out of it.
		if (atmOn > 0.5) diffuseColor.rgb *= vec3(0.86, 0.76, 0.62);
	#endif
`;

let material: MeshStandardMaterial | null = null;
const WET = { wet: { value: 1 } };

/** Shared by every bed, so its shader is built once. */
function bedMaterial(): MeshStandardMaterial {
	if (material) return material;
	material = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.42, metalness: 0 });
	material.name = 'art:river-bed';
	const own = withAir(material, 'ground');
	material.onBeforeCompile = (shader) => {
		joinAtmosphere(own, shader);
		Object.assign(shader.uniforms, WIND, WET);
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 bedAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbedAt = (modelMatrix * vec4(position, 1.0)).xyz;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${FRAGMENT}`)
			.replace('#include <color_fragment>', `#include <color_fragment>\n${PAINT}`)
			.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, pool);')
			.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vec3(0.95, 0.92, 0.78) * fleck;
			#ifdef USE_FOG
				// Cool light off the open sky: on the pools, and along the ripples of the wet mud between them.
				totalEmissiveRadiance += atmOn * mix(vec3(0.02, 0.034, 0.042) + vec3(0.045, 0.08, 0.095) * wet * bedCrisp(-rib - 0.3 - broken * 0.6), sky * 0.36, pool);
			#endif`);
	};
	material.customProgramCacheKey = () => `ana-river-bed:${atmosphereKey(own)}`;
	return material;
}

/** The bed under a stretch of river, silt at its edges and grey mud in the middle, so that a warm figure stands out on it. Hidden by the water until that falls. */
export function riverBed(layout: StreamLayout, reach: EbbReach, seed: number): RiverBed {
	const height = heights(layout, reach, seed);
	const [west, east] = [reach.x0 - BEYOND, reach.x1 + BEYOND];
	const nx = Math.round((east - west) / CELL);
	const nz = Math.round((reach.z1 - reach.z0) / CELL);
	const ys = new Float32Array((nx + 1) * (nz + 1));
	const pos: number[] = [];
	const col: number[] = [];
	const tones = [RIVER.silt, 0x857b66, 0x565048, 0x3b3a3b].map((c) => new Color(c));
	const colour = new Color();
	const jitter = (i: number, j: number, k: number) => {
		const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
		return (h - Math.floor(h) - 0.5) * CELL * 0.55;
	};
	for (let j = 0; j <= nz; j++) {
		for (let i = 0; i <= nx; i++) {
			const edge = i === 0 || j === 0 || i === nx || j === nz;
			const x = west + (i / nx) * (east - west) + (edge ? 0 : jitter(i, j, 1));
			const z = reach.z0 + (j / nz) * (reach.z1 - reach.z0) + (edge ? 0 : jitter(i, j, 2));
			const y = height(x, z);
			ys[j * (nx + 1) + i] = y;
			pos.push(x, y, z);
			const k = Math.min(0.999, Math.max(0, (-y - EDGE) / (DEEP - EDGE))) * (tones.length - 1);
			const at = Math.floor(k);
			colour.copy(tones[at]!).lerp(tones[at + 1]!, k - at).multiplyScalar(0.94 + jitter(i, j, 3) * 0.9);
			col.push(colour.r, colour.g, colour.b);
		}
	}
	const index: number[] = [];
	for (let j = 0; j < nz; j++) {
		for (let i = 0; i < nx; i++) {
			const a = j * (nx + 1) + i;
			const [b, c, d] = [a + 1, a + nx + 1, a + nx + 2];
			if (ys[a] === 0 && ys[b] === 0 && ys[c] === 0 && ys[d] === 0) continue;
			if ((i + j) % 2) index.push(a, c, b, b, c, d);
			else index.push(a, c, d, a, d, b);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	const mesh = new Mesh(geometry, bedMaterial());
	mesh.name = 'ebb:bed';
	mesh.receiveShadow = true;
	mesh.userData.noCutaway = true;
	return {
		mesh,
		y(x, z) {
			if (x <= reach.x0 || x >= reach.x1 || z <= reach.z0 || z >= reach.z1) return 0;
			const u = ((x - west) / (east - west)) * nx;
			const v = ((z - reach.z0) / (reach.z1 - reach.z0)) * nz;
			const i = Math.min(nx - 1, Math.floor(u));
			const j = Math.min(nz - 1, Math.floor(v));
			const at = (di: number, dj: number) => ys[(j + dj) * (nx + 1) + i + di]!;
			const [fu, fv] = [u - i, v - j];
			return (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv;
		},
		setWet: (wet) => void (WET.wet.value = wet),
		dispose: () => geometry.dispose(),
	};
}
