import { atmosphereKey, joinAtmosphere } from '../../../look/atmosphere';
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { WIND, WIND_GLSL } from '../../../wind';
import { RIVER } from '../common';
import type { EbbReach } from './bed';

/**
 * The river coming back: a breaking wave that runs down the bed towards -x, with the river
 * standing behind it. One sheet, shaped on the CPU each frame (under a thousand points), so its
 * shadow, its spray and what it does to the heir all follow the same crest.
 */

/** The wave cut through along its way: metres ahead of the crest, height as a share of the crest's, and foam. From its back, over the lip and down the hollow face to its foot. */
const CUT: readonly (readonly [ahead: number, high: number, foam: number])[] = [
	[-6.4, 0.05, 0.2],
	[-4.9, 0.12, 0.22],
	[-3.6, 0.27, 0.15],
	[-2.6, 0.47, 0.06],
	[-1.8, 0.66, 0.02],
	[-1.15, 0.82, 0.05],
	[-0.55, 0.94, 0.15],
	[0, 1, 0.45],
	[0.4, 0.985, 0.8],
	[0.68, 0.93, 1],
	[0.86, 0.85, 1],
	[0.88, 0.77, 1],
	[0.7, 0.74, 0.7],
	[0.42, 0.74, 0.1],
	[0.14, 0.67, 0],
	[-0.06, 0.55, 0],
	[-0.12, 0.42, 0],
	[-0.02, 0.29, 0],
	[0.22, 0.17, 0.02],
	[0.6, 0.08, 0.35],
	[1.1, 0.035, 0.85],
	[1.8, 0.015, 1],
	[2.4, 0, 0.8],
];
/** Rows of level river drawn out behind it. */
const TAIL = 12;
const ROWS = TAIL + CUT.length;
const COLUMNS = 34;
/** Metres past the near bank the wave spills over the grass. */
const SPILL = 1.15;
const CREST_ROW = TAIL + 7;
const LIP_ROW = TAIL + 11;
const FOOT_ROW = TAIL + 21;

const smooth = (a: number, b: number, v: number) => {
	const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
	return k * k * (3 - 2 * k);
};
const rough = (x: number, y: number) => Math.sin(x * 1.7 + y * 1.3) * 0.5 + Math.sin(x * 3.1 - y * 2.2 + 1.3) * 0.3 + Math.sin(x * 5.9 + y * 3.7) * 0.2;

export interface WavePose {
	/** x of its crest out in the middle, and at `z`. */
	head: number;
	crestAt(z: number): number;
	/** The bed under it. */
	bedY(x: number, z: number): number;
	/** Seconds since it came into being. */
	t: number;
	/** 0 lies flat, 1 stands full height. */
	rise: number;
	/** How high the river behind it stands. */
	level: number;
	/** 1 full of foam, 0 clear. */
	foam: number;
	/** Without the roll and the chop, for reduced motion. */
	still: boolean;
}

export interface Wave {
	mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
	pose(p: WavePose): void;
	/** A point on the crest's lip, or on its foot, `k` of the way from the far bank to the near one. */
	lip(k: number, out: Vector3): Vector3;
	foot(k: number, out: Vector3): Vector3;
	/** Height of the crest at `z`. */
	height(z: number): number;
	dispose(): void;
}

const FRAGMENT = /* glsl */ `
varying vec3 waveAt;
varying vec3 waveRow;
uniform vec3 waveDeep;
uniform vec3 waveMid;
uniform vec3 waveGlow;
uniform float waveFoam;
uniform float waveTime;
uniform float waveWhite;
${WIND_GLSL}
float waveHash(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float waveNoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(waveHash(i), waveHash(i + vec2(1, 0)), f.x), mix(waveHash(i + vec2(0, 1)), waveHash(i + vec2(1, 1)), f.x), f.y);
}
float waveCrisp(float v) {
	return clamp(v / max(fwidth(v), 1e-4) + 0.5, 0.0, 1.0);
}
/** Long lenses of foam drawn up the face, each lane at its own pace. */
float drawnUp(vec2 p, float lanes, float reach, float pace) {
	float lane = floor(p.x * lanes);
	float h = waveHash(vec2(lane, lanes));
	float u = p.y / reach - waveTime * pace * (0.7 + 0.6 * h) + h * 7.0;
	float cell = floor(u);
	float own = waveHash(vec2(lane, cell + 3.0));
	float along = (fract(u) - 0.5) * 2.0;
	float across = (fract(p.x * lanes) - 0.5) * 2.0;
	return step(0.35, own) * ((0.1 + 0.22 * own) * (1.0 - along * along) - abs(across + sin(p.y * 3.0 + h * 6.0) * 0.25));
}
`;

/** `waveRow`: x how far round the cut (tail 0, crest 1, foot 2), y height as a share of the crest's, z the foam baked in. */
const PAINT = /* glsl */ `
	float round_ = waveRow.x;
	float high = waveRow.y;
	float face = smoothstep(1.12, 1.35, round_);
	float back = 1.0 - smoothstep(0.8, 1.0, round_);
	float open_ = 1.0 - smoothstep(0.0, 0.5, round_);
	// Thick and dark at the foot, thin and lit through near the lip.
	vec3 water = mix(waveDeep, waveMid, smoothstep(0.05, 0.55, high));
	water = mix(water, waveGlow, smoothstep(0.42, 0.78, high) * (0.35 + 0.65 * face));
	// Behind it, the river's own two blues.
	water = mix(water, mix(waveMid, waveDeep * 1.3, waveCrisp(waveNoise(waveAt.xz * vec2(0.35, 0.8)) - 0.5)), open_ * 0.8);
	// Three flat steps of it, their edges wavering.
	float waver = waveNoise(vec2(waveAt.z * 1.3, waveTime * 0.9)) * 0.12;
	water = mix(water, waveGlow * 1.25, face * waveCrisp(high - 0.56 - waver) * 0.55);
	water = mix(water, waveDeep * 0.8, face * waveCrisp(0.2 + waver - high) * 0.6);
	vec2 onFace = vec2(waveAt.z + sin(high * 4.0 + waveTime) * 0.08, high * 2.6);
	float streak = max(waveCrisp(drawnUp(onFace, 2.3, 1.5, 1.5)), 0.7 * waveCrisp(drawnUp(onFace + 5.0, 4.4, 0.9, 2.1)));
	float foam = streak * face * 0.7;
	// Drawn thin over the face, it takes the water's colour.
	float thin = face * (1.0 - waveCrisp(waveRow.z - 0.3));
	// Ragged foam on the lip, down its back and boiling at the foot.
	vec2 q = vec2(waveAt.x * 0.9 + waveTime * 1.5, waveAt.z * 1.5);
	float torn = waveNoise(q * 1.7) * 0.6 + waveNoise(q * 4.1 + 9.0) * 0.4;
	float edge = mix(waveNoise(vec2(waveAt.z * 3.0, waveTime * 3.0 + round_ * 9.0)), torn, back);
	foam = max(foam, waveCrisp(waveRow.z * 1.12 - edge * 0.85 - 0.08));
	// Behind it, webs of foam stretched over the new river.
	float web = abs(waveNoise(q * 1.1 + 2.0) - 0.5) + abs(waveNoise(q * 2.3) - 0.5) * 0.35;
	foam = max(foam, back * 0.85 * waveCrisp(0.03 + 0.09 * waveFoam * (0.4 + waveRow.z) - web));
	foam *= waveFoam;
	diffuseColor.rgb = mix(water, mix(vec3(0.80, 0.95, 1.0) * waveWhite, vec3(0.42, 0.86, 0.84), thin), clamp(foam, 0.0, 1.0));
	float through = face * smoothstep(0.35, 0.8, high) * (1.0 - foam);
`;

/** `white`: how bright its foam is. Under 1 where a white wave would outshine what stands beside it. */
export function riverWave(reach: EbbReach, white = 1): Wave {
	const count = ROWS * COLUMNS;
	const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
	const normal = new BufferAttribute(new Float32Array(count * 3), 3);
	const row = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
	const at = (r: number, c: number) => r * COLUMNS + c;
	const index: number[] = [];
	for (let r = 0; r < ROWS - 1; r++) {
		for (let c = 0; c < COLUMNS - 1; c++) {
			const [a, b, d, e] = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
			if ((r + c) % 2) index.push(a, b, d, b, e, d);
			else index.push(a, b, e, a, e, d);
		}
	}
	for (let i = 0; i < count; i++) normal.setXYZ(i, 0, 1, 0);
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', position);
	geometry.setAttribute('normal', normal);
	geometry.setAttribute('waveCut', row);
	geometry.setIndex(index);
	const time = { value: 0 };
	const foaming = { value: 1 };
	const material = new MeshStandardMaterial({ flatShading: true, roughness: 0.22, side: DoubleSide });
	material.name = 'art:river-wave';
	material.onBeforeCompile = (shader) => {
		joinAtmosphere(material, shader);
		Object.assign(shader.uniforms, WIND, {
			waveDeep: { value: new Color(RIVER.deep).lerp(new Color(RIVER.shallow), 0.35) },
			waveMid: { value: new Color(0x2a7f8a) },
			waveGlow: { value: new Color(0x58d0c2) },
			waveFoam: foaming,
			waveTime: time,
			waveWhite: { value: white },
		});
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 waveCut;\nvarying vec3 waveAt;\nvarying vec3 waveRow;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nwaveAt = position;\nwaveRow = waveCut;');
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${FRAGMENT}`)
			.replace('#include <color_fragment>', PAINT)
			.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.85, clamp(foam, 0.0, 1.0));')
			.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (waveGlow * 0.6 * through + waveMid * 0.35 * face * (1.0 - foam) + vec3(0.05, 0.11, 0.13) * waveWhite * foam);\n#ifdef USE_FOG\ntotalEmissiveRadiance += atmOn * (waveGlow * 0.22 * face * (1.0 - foam) + vec3(0.30, 0.34, 0.33) * waveWhite * foam);\n#endif');
	};
	material.customProgramCacheKey = () => `ana-river-wave:${atmosphereKey(material)}`;
	const mesh = new Mesh(geometry, material);
	mesh.name = 'ebb:wave';
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	mesh.frustumCulled = false;
	mesh.userData.noCutaway = true;

	const z0 = reach.z0 - 0.4;
	const z1 = reach.z1 + SPILL;
	const zAt = (c: number) => {
		// Closer together towards the near bank, where it breaks.
		const k = c / (COLUMNS - 1);
		return z0 + (z1 - z0) * (1 - (1 - k) ** 1.25);
	};
	/** Full height out in the river, falling away as it runs up the near bank. */
	const HEIGHT = 2.9;
	const shape = (z: number) => 1 - smooth(reach.z1 - 1.5, z1, z) * 0.97;
	/** 0 in the river, 1 on dry grass: a ragged line. */
	const dryAt = (x: number, z: number) => smooth(reach.z1 - 0.3, reach.z1 + 0.45 + rough(x * 1.6, 2) * 0.45, z);
	let last: WavePose | null = null;
	const heightAt = (z: number) => {
		const t = last?.t ?? 0;
		return HEIGHT * shape(z) * (last?.rise ?? 1) * (last?.still ? 0.62 : 1 + 0.1 * rough(z * 0.9, t * 1.6));
	};
	const pick = (r: number, k: number, out: Vector3) => {
		const f = Math.min(COLUMNS - 1.001, Math.max(0, k * (COLUMNS - 1)));
		const c = Math.floor(f);
		out.fromBufferAttribute(position, at(r, c));
		return out.lerp(NEXT.fromBufferAttribute(position, at(r, c + 1)), f - c);
	};
	return {
		mesh,
		pose(p) {
			last = p;
			time.value = p.still ? 0 : p.t;
			foaming.value = p.foam;
			const end = reach.x1 + 1.5;
			for (let c = 0; c < COLUMNS; c++) {
				const z = zAt(c);
				const h = heightAt(z);
				const big = h / HEIGHT;
				const crest = p.crestAt(z) + (p.still ? 0 : rough(z * 1.4 + 4, p.t * 1.1) * 0.22);
				// The lip throws further and falls back, a stretch of the crest at a time.
				const curl = p.still ? 0.7 : 0.85 + 0.35 * rough(z * 0.8, p.t * 2.3 + 2);
				for (let r = 0; r < ROWS; r++) {
					const cut = CUT[Math.max(0, r - TAIL)]!;
					let ahead = cut[0] * (0.5 + 0.5 * big);
					if (r >= TAIL + 8 && r <= TAIL + 13) ahead *= curl;
					let x = crest - ahead;
					let y: number;
					if (r < TAIL) {
						const start = crest - CUT[0]![0] * (0.5 + 0.5 * big);
						x = start + (Math.max(start + 0.5, end) - start) * (1 - r / TAIL);
						const level = p.level - dryAt(x, z) * 0.5;
						y = level + (p.still ? 0 : rough(x * 1.1 + p.t * 2.4, z * 1.5) * 0.1 * (0.3 + 0.7 * p.foam));
					} else {
						// Its back stands on the river behind it and its face on the bare bed.
						const foot = smooth(CREST_ROW, ROWS - 3, r);
						const dry = dryAt(x, z);
						const level = p.level - dry * 0.5;
						// Its edge on the grass runs out in tongues.
						const sink = 0.3 * smooth(z1 - 0.75 + rough(x * 2.1, 5) * 0.4, z1, z);
						const base = level * (1 - foot) + (Math.min(-0.02, p.bedY(x, z)) * (1 - dry) + 0.04) * foot - sink;
						y = base + h * cut[1];
						if (!p.still && r > TAIL + 1 && r < CREST_ROW + 3) y += rough(x * 1.9, z * 2.3 + p.t * 3) * 0.09 * big;
					}
					const i = at(r, c);
					position.setXYZ(i, x, y, z);
					const round = r < TAIL ? 0 : r <= CREST_ROW ? (r - TAIL) / (CREST_ROW - TAIL) : 1 + (r - CREST_ROW) / (ROWS - 1 - CREST_ROW);
					// Where it is low, on the bank, it is all foam.
					row.setXYZ(i, round, r < TAIL ? 0 : cut[1], Math.min(1, cut[2] + (1 - shape(z)) * 0.55));
				}
			}
			position.needsUpdate = true;
			row.needsUpdate = true;
		},
		lip: (k, out) => pick(LIP_ROW, k, out),
		foot: (k, out) => pick(FOOT_ROW, k, out),
		height: heightAt,
		dispose() {
			geometry.dispose();
			material.dispose();
		},
	};
}
const NEXT = new Vector3();
