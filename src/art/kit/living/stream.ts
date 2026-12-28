import { atmosphereKey, joinAtmosphere, MAX_GLOWS, withAir } from '../../look/atmosphere';
import { type Color, DataTexture, LinearFilter, MeshLambertMaterial, RGBAFormat, Vector3, Vector4, type Texture } from 'three';
import { WIND, WIND_GLSL } from '../../wind';

/**
 * Moving water, drawn by one shader over flat planes: a current of drifting
 * ripples, colour stepping down with depth, foam where it meets a bank, a
 * post or a stone, glints, and rings where something touches it. The shapes
 * are hard-edged and few, like everything else here, rather than a
 * reflection of the sky.
 *
 * What it needs to know about the room is in one small map: how far each
 * spot is from the nearest edge, and which way the current runs there.
 */

interface Area {
	x: number;
	z: number;
	w: number;
	d: number;
}

export interface StreamLayout {
	/** The room's size, centred on the origin. */
	w: number;
	d: number;
	/** Every stretch of water, and the axis its current runs along: always toward +x or +z, so joined stretches agree. */
	water: readonly (Area & { along: 'x' | 'z' })[];
	/** Where water meets dry ground, as segments. */
	banks: readonly { x0: number; z0: number; x1: number; z1: number }[];
	/** Blocks and piers standing in it. */
	posts: readonly Area[];
	/** Round things breaking the surface. */
	stones: readonly { x: number; z: number; r: number }[];
}

/** Metres a cell of the map covers. Distances blend between cells, so a straight bank stays straight. */
const CELL = 0.2;
/** Metres from an edge at which the map stops counting: past here is open water. */
const REACH = 1.5;
/** Cells round each stretch filled in too, so blending at an edge never reads dry land. */
const SKIRT = 1;
/** Rings on the water at once. */
const RINGS = 8;
/** Seconds a ring spreads for. */
const RING_LIFE = 1.3;

const cellAt = (i: number, size: number): number => (i + 0.5) * CELL - size / 2;

/** How far each cell is from the nearest bank, post or stone, metres, up to `REACH`. Each edge visits only the cells it can reach, not each cell every edge. */
function shoreCells({ w, d, banks, posts, stones }: StreamLayout, nx: number, nz: number): Float64Array {
	const near = new Float64Array(nx * nz).fill(REACH);
	const first = (v: number, size: number) => Math.max(0, Math.floor((v - REACH + size / 2) / CELL) - 1);
	const last = (v: number, size: number, n: number) => Math.min(n - 1, Math.ceil((v + REACH + size / 2) / CELL) + 1);
	const mark = (x: number, z: number, hw: number, hd: number, r = 0) => {
		const [i0, i1] = [first(x - hw - r, w), last(x + hw + r, w, nx)];
		const j1 = last(z + hd + r, d, nz);
		for (let j = first(z - hd - r, d); j <= j1; j++) {
			const dz = Math.max(Math.abs(cellAt(j, d) - z) - hd, 0);
			for (let i = i0; i <= i1; i++) {
				const dx = Math.max(Math.abs(cellAt(i, w) - x) - hw, 0);
				const off = Math.max(0, Math.sqrt(dx * dx + dz * dz) - r);
				if (off < near[j * nx + i]!) near[j * nx + i] = off;
			}
		}
	};
	for (const b of banks) {
		const [dx, dz] = [b.x1 - b.x0, b.z1 - b.z0];
		const l2 = dx * dx + dz * dz || 1;
		const [i0, i1] = [first(Math.min(b.x0, b.x1), w), last(Math.max(b.x0, b.x1), w, nx)];
		const j1 = last(Math.max(b.z0, b.z1), d, nz);
		for (let j = first(Math.min(b.z0, b.z1), d); j <= j1; j++) {
			for (let i = i0; i <= i1; i++) {
				const [x, z] = [cellAt(i, w) - b.x0, cellAt(j, d) - b.z0];
				const t = Math.min(1, Math.max(0, (x * dx + z * dz) / l2));
				const off = Math.hypot(x - dx * t, z - dz * t);
				if (off < near[j * nx + i]!) near[j * nx + i] = off;
			}
		}
	}
	for (const p of posts) mark(p.x, p.z, p.w / 2, p.d / 2);
	for (const s of stones) mark(s.x, s.z, 0, 0, s.r);
	return near;
}

/** The map: R is distance from an edge over `REACH`, G is how much of the current runs along z rather than x. */
export function streamMap(layout: StreamLayout): { data: Uint8Array<ArrayBuffer>; nx: number; nz: number } {
	const nx = Math.ceil(layout.w / CELL);
	const nz = Math.ceil(layout.d / CELL);
	const data = new Uint8Array(nx * nz * 4).fill(255);
	const turn = new Float32Array(nx * nz).fill(-1);
	const near = shoreCells(layout, nx, nz);
	for (const r of layout.water) {
		const i0 = Math.max(0, Math.floor((r.x - r.w / 2 + layout.w / 2) / CELL) - SKIRT);
		const i1 = Math.min(nx - 1, Math.ceil((r.x + r.w / 2 + layout.w / 2) / CELL) + SKIRT);
		const j0 = Math.max(0, Math.floor((r.z - r.d / 2 + layout.d / 2) / CELL) - SKIRT);
		const j1 = Math.min(nz - 1, Math.ceil((r.z + r.d / 2 + layout.d / 2) / CELL) + SKIRT);
		for (let j = j0; j <= j1; j++) {
			for (let i = i0; i <= i1; i++) {
				const k = j * nx + i;
				const x = cellAt(i, layout.w);
				const z = cellAt(j, layout.d);
				const inside = Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2;
				if (turn[k]! < 0) data[k * 4] = Math.round((near[k]! / REACH) * 255);
				if (turn[k]! < 0 || inside) turn[k] = r.along === 'z' ? 1 : 0;
			}
		}
	}
	// Ease the turn where a stretch along x meets one along z, so the current bends round the corner.
	for (let pass = 0; pass < 3; pass++) {
		const was = turn.slice();
		for (let j = 0; j < nz; j++) {
			for (let i = 0; i < nx; i++) {
				if (was[j * nx + i]! < 0) continue;
				let sum = 0;
				let n = 0;
				for (const [di, dj] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]] as const) {
					const v = i + di < 0 || i + di >= nx ? -1 : (was[(j + dj) * nx + i + di] ?? -1);
					if (v < 0) continue;
					sum += v;
					n++;
				}
				turn[j * nx + i] = sum / n;
			}
		}
	}
	for (let k = 0; k < turn.length; k++) data[k * 4 + 1] = Math.round(Math.max(0, turn[k]!) * 255);
	return { data, nx, nz };
}

const texture = (data: Uint8Array<ArrayBuffer>, nx: number, nz: number): DataTexture => {
	const t = new DataTexture(data, nx, nz, RGBAFormat);
	t.magFilter = LinearFilter;
	t.minFilter = LinearFilter;
	t.needsUpdate = true;
	return t;
};
/** Until a room sets its own, open water everywhere: what the kit's previews show. */
const OPEN = texture(new Uint8Array([255, 0, 0, 255]), 1, 1);

/** The room now shown. Shared by every water material, so a new room swaps values and never recompiles. */
const ROOM = {
	streamMap: { value: OPEN as Texture },
	streamArea: { value: new Vector4(0, 0, 1, 1) },
	/** x, z, seconds since it was touched (past `RING_LIFE` is spent), strength. */
	rings: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, RING_LIFE, 0)) },
};
let shown: { layout: StreamLayout; map: DataTexture; nx: number; nz: number } | null = null;

/** Metres of bed the map's third channel can hold. */
const BED_DEPTH = 1.5;

/**
 * The river running out (#588): no water in the room stands higher than `ebbAt`'s x plus y times x
 * plus z times z. Shared by every water material, and far above them all until something drains it.
 */
const EBB = {
	ebbAt: { value: new Vector3(50, 0, 0) },
	/** 1 while the bed below shapes the water's edge. */
	ebbing: { value: 0 },
};

/** The water of the room now shown, or null in a dry one. */
export const shownStream = (): StreamLayout | null => shown?.layout ?? null;

/** Tell the water how far down its bed lies (`y` at x, z, negative), so that its edge and its foam follow the bed as it drops. */
export function bedUnder(y: (x: number, z: number) => number): void {
	if (!shown) return;
	const { map, nx, nz, layout } = shown;
	const data = map.image.data as Uint8Array;
	for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[(j * nx + i) * 4 + 2] = Math.round(Math.min(1, Math.max(0, -y(cellAt(i, layout.w), cellAt(j, layout.d)) / BED_DEPTH)) * 255);
	map.needsUpdate = true;
}

/** Hold all water at or under `level + alongX * x + alongZ * z`, or null to let it stand where it was. `edge`: how far the bed shapes its edge, 0 to 1. */
export function drawDown(to: { level: number; alongX: number; alongZ: number; edge: number } | null): void {
	EBB.ebbing.value = to?.edge ?? 0;
	if (to) EBB.ebbAt.value.set(to.level, to.alongX, to.alongZ);
	else EBB.ebbAt.value.set(50, 0, 0);
}

export interface Stream {
	/** Whether (x, z) is water. */
	wet(x: number, z: number): boolean;
	/** Something touched the water here: a ring spreads from it. Nothing on dry ground. */
	touch(x: number, z: number, strength?: number): void;
	update(dt: number): void;
	dispose(): void;
}

/** Point the shared water materials at a room. */
export function stream(layout: StreamLayout): Stream {
	const { data, nx, nz } = streamMap(layout);
	const map = texture(data, nx, nz);
	ROOM.streamMap.value = map;
	ROOM.streamArea.value.set(-layout.w / 2, -layout.d / 2, 1 / (nx * CELL), 1 / (nz * CELL));
	shown = { layout, map, nx, nz };
	drawDown(null);
	const rings = ROOM.rings.value;
	for (const r of rings) r.set(0, 0, RING_LIFE, 0);
	const wet = (x: number, z: number) => layout.water.some((r) => Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2);
	return {
		wet,
		touch(x, z, strength = 1) {
			if (!wet(x, z)) return;
			// The oldest ring gives way.
			rings.reduce((a, b) => (b.z > a.z ? b : a)).set(x, z, 0, strength);
		},
		update(dt) {
			for (const r of rings) r.z = Math.min(RING_LIFE, r.z + dt);
		},
		dispose() {
			map.dispose();
			// The next room may already be up.
			if (ROOM.streamMap.value !== map) return;
			ROOM.streamMap.value = OPEN;
			shown = null;
			drawDown(null);
		},
	};
}

const FRAGMENT = /* glsl */ `
varying vec2 waterAt;
varying float waterY;
uniform float ebbing;
uniform sampler2D streamMap;
uniform vec4 streamArea;
uniform vec4 rings[${RINGS}];
uniform vec3 rimColour;
uniform float seeThrough;
${WIND_GLSL}
float waterHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
/** 1 inside a shape whose edge is where v crosses 0, one pixel soft. */
float crisp(float v) {
	return clamp(v / max(fwidth(v), 1e-4) + 0.5, 0.0, 1.0);
}
/** Ripples riding a current along x: rows of thin lenses, each row at its own pace. */
float ripplesAlong(vec2 p, float t) {
	p.y += sin(p.x * 1.1 + t * 0.5) * 0.07;
	float row = floor(p.y / 0.34);
	float pace = 0.45 + 0.35 * waterHash(vec2(row, 7.0));
	float u = p.x - t * pace + waterHash(vec2(row, 3.0)) * 9.0;
	float cell = floor(u / 1.5);
	float h = waterHash(vec2(cell, row));
	float reach = 0.22 + 0.42 * h;
	float du = (fract(u / 1.5) - 0.5) * 1.5 / reach;
	float dy = (fract(p.y / 0.34) - 0.5) * 0.34 + (h - 0.5) * 0.12;
	return step(0.42, h) * (0.036 * (1.0 - du * du) - abs(dy));
}
`;

/** Runs in place of the colour chunk: paints the water before it is lit, so shadows still fall on it. */
const PAINT = /* glsl */ `
	vec4 shore = texture2D(streamMap, (waterAt - streamArea.xy) * streamArea.zw);
	float off = shore.r * ${REACH.toFixed(1)};
	// Drained, its edge is wherever the bed comes up through it.
	off = mix(off, min(off, max(0.0, waterY + shore.b * ${BED_DEPTH.toFixed(1)}) * 2.6), ebbing);
	float turnZ = smoothstep(0.35, 0.65, shore.g);
	float t = windTime * windStrength;
	vec2 along = mix(vec2(waterAt.x, waterAt.y), vec2(waterAt.y, waterAt.x), step(0.5, turnZ));
	float lap = sin(along.x * 2.3 - t * 1.1) * 0.05 + sin(along.x * 5.1 + along.y * 2.0 + t * 0.7) * 0.03;
	// Depth in three flat steps, their edges lapping.
	float shelf = crisp(0.24 + lap - off);
	float slope = crisp(0.6 + lap * 2.0 - off);
	vec3 water = mix(diffuseColor.rgb, rimColour, 0.32 * slope + 0.5 * shelf);
	// A gust darkens open water as it crosses.
	float gust = windGust(waterAt) * windStrength;
	water *= 1.0 - 0.14 * gust * (1.0 - slope);
	float lane = 0.0;
	#ifdef ATM_AIR
		if (atmOn > 0.5) lane = atmLaneAt(vec3(waterAt.x, 0.0, waterAt.y));
	#endif
	float ripple = mix(crisp(ripplesAlong(waterAt.xy, t)), crisp(ripplesAlong(waterAt.yx, t)), turnZ);
	// Where the light lies across a current its strokes would cross the ripples like a weave.
	water = mix(water, rimColour * 1.45, ripple * (0.42 + 0.25 * gust) * (1.0 - 0.75 * lane * turnZ));
	#ifdef ATM_AIR
		if (atmOn > 0.5) water *= mix(1.0, atmShallows, smoothstep(0.08, 0.2, dot(water, vec3(0.2126, 0.7152, 0.0722))));
	#endif
	// Foam: a broken line against every edge, and a thinner one just off it, both carried along.
	// Measured across both axes, so it breaks up along a bank whichever way that runs.
	vec2 q = waterAt * mat2(0.8, 0.6, -0.6, 0.8);
	float curl = sin(q.x * 6.1 - t * 1.2 + sin(q.y * 4.3) * 1.4) * 0.5 + sin(q.y * 7.7 + t * 0.9 + sin(q.x * 3.1) * 1.7) * 0.5;
	float gaps = sin(q.x * 1.9 - t * 0.31 + 1.0) + sin(q.y * 2.3 + t * 0.27);
	float foam = crisp(0.05 + 0.05 * curl + 0.02 * gaps - off);
	foam = max(foam, 0.55 * crisp(0.014 + 0.018 * curl + 0.022 * gaps - 0.012 - abs(off - 0.25 - 0.06 * curl)));
	for (int i = 0; i < ${RINGS}; i++) {
		vec4 ring = rings[i];
		float age = ring.z / ${RING_LIFE.toFixed(1)};
		if (age >= 1.0) continue;
		float d = length(waterAt - ring.xy);
		float reach = 0.3 + (0.5 + 0.7 * ring.w) * sqrt(age);
		foam = max(foam, (1.0 - age) * (1.0 - age) * crisp(0.035 * (1.0 - age * 0.6) - min(abs(d - reach), abs(d - reach * 0.55))));
	}
	water = mix(water, vec3(0.62, 0.78, 0.78), foam);
	// Glints: a few four-pointed sparks on the open water, more where a gust ruffles it.
	vec2 spot = waterAt / 1.05;
	float lit = waterHash(floor(spot) + 11.0);
	vec2 g = abs(fract(spot) - 0.3 - 0.4 * vec2(lit, fract(lit * 7.0)));
	float wink = pow(max(0.0, sin(windTime * (1.1 + lit) + lit * 40.0)), 14.0) * windStrength * step(0.62, lit) * (0.45 + gust);
	float glint = crisp(0.1 * wink - g.x - g.y * 4.0) + crisp(0.1 * wink - g.x * 4.0 - g.y);
	diffuseColor.rgb = water;
	vec3 shine = vec3(0.0);
	#ifdef ATM_AIR
	if (atmOn > 0.5) {
		// The strong light lies on the water as a path of short bright strokes, closest together down its middle.
		vec2 cells = waterAt / atmCell;
		// In loose patches that come and go, and few where the water is deep or runs away from the camera: a row of strokes across a channel looks like a way over.
		float patchy = smoothstep(0.42, 0.62, texture2D(atmNoise, (waterAt * vec2(0.6, 1.0) + vec2(t * 0.25, 0.0)) / 15.0).r);
		float wide = lane * lane * patchy * (0.6 + 0.4 * gust) * (1.0 - 0.45 * turnZ) * mix(0.35, 1.0, seeThrough);
		float strokes = max(
			crisp(ripplesAlong(vec2(waterAt.x * 1.1, waterAt.y * 1.15), t * 1.3) + 0.024 * wide - 0.026),
			0.7 * crisp(ripplesAlong(vec2(waterAt.x * 1.5 + 4.0, waterAt.y * 1.6 + 9.0), t * 1.7) + 0.016 * wide - 0.027));
		shine += atmLaneColor * lane * (0.05 + 0.5 * strokes);
		float chop = texture2D(atmNoise, vec2(waterAt.x * 0.55, waterAt.y * 2.6 + t * 0.3) / 5.0).r;
		// Lamps and lit windows stand on it as broken streaks reaching towards the eye.
		for (int i = 0; i < ${MAX_GLOWS}; i++) {
			vec4 g = atmGlowPos[i];
			if (g.w <= 0.0) break;
			vec2 way = normalize(cameraPosition.xz - g.xz);
			vec2 to = waterAt - vec2(g.x, g.z);
			float down = dot(to, way) / g.w;
			float side = abs(dot(to, vec2(-way.y, way.x)));
			if (down < 0.0 || down > 1.3) continue;
			float streak = (1.0 - down / 1.3) * smoothstep(0.75, 0.1, side + (chop - 0.5) * 0.9) * smoothstep(0.36, 0.6, chop + 0.12);
			shine += atmGlowColor[i] * 0.55 * atmBand(streak, 3.0, cells, fwidth(cells));
		}
	}
	#endif
	diffuseColor.a = mix(1.0, clamp(0.68 + off * 0.3 + foam + ripple * 0.3, 0.0, 0.94), seeThrough);
`;

/**
 * Water of one colour: `deep` out in the open and `rim` near its edges. Both
 * are held by reference, so changing them (colour-safe) shows at once. With
 * `clear`, the bed shows through near the banks: pools that lie on the floor.
 */
export function streamMaterial({ deep, rim, clear = false }: { deep: Color; rim: Color; clear?: boolean }): MeshLambertMaterial {
	const m = new MeshLambertMaterial({ transparent: clear, depthWrite: !clear });
	m.color = deep;
	m.name = 'art:water';
	withAir(m, 'ground');
	m.onBeforeCompile = (shader) => {
		joinAtmosphere(m, shader);
		Object.assign(shader.uniforms, WIND, ROOM, EBB, { rimColour: { value: rim }, seeThrough: { value: clear ? 1 : 0 } });
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 waterAt;\nvarying float waterY;\nuniform vec3 ebbAt;').replace('#include <begin_vertex>', `#include <begin_vertex>
			vec4 waterHere = modelMatrix * vec4(position, 1.0);
			waterAt = waterHere.xz;
			waterY = min(waterHere.y, ebbAt.x + ebbAt.y * waterAt.x + ebbAt.z * waterAt.y);
			transformed.y += waterY - waterHere.y;`);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${FRAGMENT}`)
			.replace('#include <color_fragment>', PAINT)
			.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(2.4, 2.2, 1.8) * min(1.0, glint) + shine;');
	};
	m.customProgramCacheKey = () => `ana-water:${atmosphereKey(m)}`;
	return m;
}
