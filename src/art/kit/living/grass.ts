import { atmosphereKey, joinAtmosphere, withAir } from '../../look/atmosphere';
import { Rng } from '@core/rng';
import {
	BufferGeometry,
	Color,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	MeshLambertMaterial,
	Sphere,
	Vector3,
} from 'three';
import { WIND, WIND_GLSL } from '../../wind';
import { fernShape } from '../foliage';
import { type GroundField, hash2, noise2 } from './field';
import { groundColour, type GroundLook } from './ground';
import { type Trample, TRAMPLED } from './trample';
import { WAVE, WAVE_GLSL } from './wave';

/**
 * Grass, flowers and ferns that move: tufts of a few broad blades, instanced,
 * bent in the vertex shader by the shared wind and by whatever is in the
 * `Trample` map. Roots take the colour of the facet they stand on, so grass
 * grows out of the ground's own palette instead of lying over it.
 */

/** Tufts stand on a jittered grid this far apart, metres. */
const SPACING = 0.31;
/** Tufts are drawn in square patches this wide, so the ones off screen cost nothing. */
const PATCH = 9;

/** Share of the grass drawn at each quality level, best first; the last holds for any further down. */
export const GRASS_SHARE: readonly number[] = [1, 0.85, 0.72, 0.5, 0.42, 0.32];

interface Look {
	/** Where blade tips lean to in colour: sunlit, and warmer than the root. */
	tip: number;
	/** Shortest and tallest blades, metres. */
	low: number;
	high: number;
	/** No golds: a yellow flower reads as a dropped coin. */
	flowers: readonly number[];
	/** Share of open ground with flowers on it. */
	bloom: number;
	/** Ferns per tuft standing in shade. */
	fern: number;
	/** Tufts kept, of those the ground would allow. */
	cover: number;
}

const LOOKS: Record<GroundLook, Look> = {
	village: { tip: 0xc6d878, low: 0.24, high: 0.52, flowers: [0xf2ecdc, 0xb4a2ec, 0xdc94ac, 0x9cb8f0], bloom: 0.26, fern: 0, cover: 1 },
	river: { tip: 0xb6d084, low: 0.25, high: 0.6, flowers: [0xf2ecdc, 0x9cb8f0, 0xb8a4e4], bloom: 0.17, fern: 0.03, cover: 1 },
	forest: { tip: 0x9cbe64, low: 0.23, high: 0.52, flowers: [0xe8e4f4, 0x9a8ce0], bloom: 0.12, fern: 0.13, cover: 0.95 },
	// Scorched ground: a few singed stalks.
	ash: { tip: 0x8a6a42, low: 0.12, high: 0.3, flowers: [], bloom: 0, fern: 0, cover: 0.12 },
};

/**
 * Shapes hold, per corner: `position`, its offset from the stalk it belongs to;
 * `stalk`, that stalk's direction, root distance, outward lean and height share;
 * and `color` as data: brightness, how far up the stalk, and how much of the tip's colour.
 */
class Stalks {
	private readonly position: number[] = [];
	private readonly stalk: number[] = [];
	private readonly data: number[] = [];

	tri(corners: readonly (readonly [x: number, y: number, z: number, up: number, tip: number])[], stalk: readonly [number, number, number, number], tone: number): void {
		for (const [x, y, z, up, tip] of corners) {
			this.position.push(x, y, z);
			this.stalk.push(...stalk);
			this.data.push(tone, up, tip);
		}
	}

	/** A flat blade of two segments, across its own direction of lean. */
	blade(a: number, root: number, lean: number, tall: number, half: number, tone: number, tip = 1): void {
		const s: [number, number, number, number] = [a, root, lean, tall];
		const [cx, cz] = [Math.cos(a), -Math.sin(a)];
		const at = (side: number, up: number, k: number) => [cx * side * half * k, 0, cz * side * half * k, up, up * tip] as const;
		// The two faces of the lower half differ a little in tone, as if creased.
		this.tri([at(-1, 0, 1), at(1, 0, 1), at(1, 0.52, 0.82)], s, tone);
		this.tri([at(-1, 0, 1), at(1, 0.52, 0.82), at(-1, 0.52, 0.82)], s, tone * 0.95);
		this.tri([at(-1, 0.52, 0.82), at(1, 0.52, 0.82), at(0, 1, 0)], s, tone * 1.06);
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.position, 3));
		g.setAttribute('stalk', new Float32BufferAttribute(this.stalk, 4));
		g.setAttribute('color', new Float32BufferAttribute(this.data, 3));
		return g;
	}
}

const TAU = Math.PI * 2;

function tuft(): BufferGeometry {
	const rng = new Rng(71);
	const s = new Stalks();
	const n = 7;
	for (let i = 0; i < n; i++) {
		const inner = i < 2;
		s.blade((i / n) * TAU + rng.next() * 0.7, inner ? 0.02 : 0.07 + rng.next() * 0.07, inner ? 0.15 : 0.35 + rng.next() * 0.3, inner ? 1 : 0.66 + rng.next() * 0.3, 0.036 + rng.next() * 0.012, 0.84 + rng.next() * 0.32);
	}
	return s.build();
}

/** Three blooms on thin stems: petals a flat star about the head, a bright eye. */
function blooms(): BufferGeometry {
	const rng = new Rng(29);
	const s = new Stalks();
	for (let i = 0; i < 3; i++) {
		const a = (i / 3) * TAU + rng.next();
		const stalk: [number, number, number, number] = [a, 0.05 + rng.next() * 0.1, 0.25, 0.8 + rng.next() * 0.35];
		s.blade(stalk[0], stalk[1], stalk[2], stalk[3], 0.01, 0.8, 0.15);
		const size = 0.05 + rng.next() * 0.014;
		for (let p = 0; p < 5; p++) {
			const on = (turn: number, r: number, y: number) => [Math.sin(((p + turn) / 5) * TAU) * r, y, Math.cos(((p + turn) / 5) * TAU) * r, 1, 1] as const;
			s.tri([[0, 0.004, 0, 1, 1], on(-0.38, size, 0.016), on(0.38, size, 0.016)], stalk, p % 2 ? 0.94 : 1.04);
		}
	}
	return s.build();
}

function fern(): BufferGeometry {
	const source = fernShape(6, 23);
	const pos = source.getAttribute('position');
	const s = new Stalks();
	for (let i = 0; i < pos.count; i += 3) {
		const corners = [0, 1, 2].map((k) => {
			const [x, y, z] = [pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)];
			return [x, y - 0.05, z, 0.25 + Math.min(1, Math.hypot(x, z) / 0.45) * 0.5, Math.min(1, Math.hypot(x, z) / 0.4) * 0.8] as const;
		});
		s.tri(corners, [0, 0, 0, 0.3], 0.9 + (i % 4) * 0.06);
	}
	source.dispose();
	return s.build();
}

const SHAPES: { tuft?: BufferGeometry; blooms?: BufferGeometry; fern?: BufferGeometry } = {};
const shapeOf = (kind: 'tuft' | 'blooms' | 'fern') => (SHAPES[kind] ??= { tuft, blooms, fern }[kind]());

const VERTEX = /* glsl */ `
attribute vec4 stalk;
attribute vec4 place;
attribute vec3 rootColour;
attribute vec3 tipColour;
uniform sampler2D trampleMap;
uniform sampler2D mownMap;
uniform vec4 trampleArea;
${WIND_GLSL}
${WAVE_GLSL}
`;

/** Runs first in main(): works out where this corner goes and what colour it is. */
const BEND = /* glsl */ `
	float grassUp = color.g;
	vec4 trampled = texture2D(trampleMap, (place.xy - trampleArea.xy) * trampleArea.zw);
	// Under a warning a blade shrinks away to nothing.
	float shown = 1.0 - texture2D(mownMap, (place.xy - trampleArea.xy) * trampleArea.zw).g;
	vec2 pushed = (trampled.xy * 255.0 - 127.0) / 90.0;
	float standing = (1.0 - 0.9 * trampled.z) * trampled.w;
	float gust = windGust(place.xy) * windStrength;
	float shiver = sin(windTime * 5.3 + place.x * 3.1 + place.z * 5.0 + stalk.x) * (0.05 + gust * 0.09) * windStrength;
	float turn = stalk.x + place.z;
	vec2 outward = vec2(sin(turn), cos(turn));
	float tall = place.w * stalk.w * standing;
	// Bend as a share of the blade's own length: more up the blade than at its foot.
	vec2 bend = outward * stalk.z * (1.0 + trampled.z) + windDir * (0.1 * windStrength + gust * 0.62) + vec2(-windDir.y, windDir.x) * shiver;
	bend = bend * (1.0 - 0.6 * min(1.0, length(pushed))) + pushed * 1.15;
	vec2 waved = waveLean(place.xy) * windStrength;
	bend = bend * (1.0 - 0.6 * length(waved)) + waved * 1.15;
	float bent = min(1.25, length(bend));
	bend *= bent / max(length(bend), 1e-4);
	float c = cos(place.z);
	float s = sin(place.z);
	vec3 grassAt = vec3(c * position.x + s * position.z, position.y * trampled.w, c * position.z - s * position.x);
	// Shorn or pressed grass keeps its width, so a cut patch reads as stubble rather than bare ground.
	// Pushed over, a blade lies along the ground at its full length; pressed straight down, it only shortens.
	float along = place.w * stalk.w * trampled.w * mix(1.0 - 0.9 * trampled.z, 1.0, min(1.0, length(pushed)));
	float mown = 1.0 - trampled.w;
	grassAt.xz += place.xy + outward * (stalk.y + 0.07 * mown * grassUp) + bend * along * grassUp * (0.35 + 0.65 * grassUp);
	grassAt.y += tall * grassUp * (1.0 - 0.42 * bent * bent * grassUp);
	grassAt = mix(vec3(place.x, 0.0, place.y), grassAt, shown);
	vColor = vec4(mix(rootColour, tipColour, color.b * (0.35 + 0.65 * trampled.w)) * color.r, 1.0);
	// The crest of a gust, or a wave running out, turns the blades' pale sides up.
	vColor.rgb *= 1.0 + max(gust * 0.42, length(waved) * 0.6) * grassUp;
	// So does being laid over, and fresh-cut stubble is paler still: a trail and a mown arc both show from above.
	vColor.rgb *= 1.0 + 0.75 * trampled.z * min(1.0, length(pushed)) * grassUp;
	vColor.rgb = mix(vColor.rgb, vec3(0.62, 0.68, 0.24), 0.75 * smoothstep(0.35, 0.8, mown) * (0.4 + 0.6 * grassUp));
`;

/** Light a thing as the ground is lit, whichever way its faces turn, so a meadow shades as one surface and a blade never goes dark from behind. */
export function litAsGround(shader: { fragmentShader: string }): void {
	shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\nvec3 nonPerturbedNormal = normal;');
}

let material: MeshLambertMaterial | null = null;

function grassMaterial(): MeshLambertMaterial {
	if (material) return material;
	const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
	m.name = 'art:grass';
	withAir(m, 'ground');
	m.onBeforeCompile = (shader) => {
		joinAtmosphere(m, shader);
		Object.assign(shader.uniforms, WIND, WAVE, TRAMPLED);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${VERTEX}`)
			.replace('#include <color_vertex>', BEND)
			.replace('#include <begin_vertex>', 'vec3 transformed = grassAt;');
		litAsGround(shader);
	};
	m.customProgramCacheKey = () => `ana-grass:${atmosphereKey(m)}`;
	material = m;
	return m;
}

interface Plant {
	x: number;
	z: number;
	turn: number;
	height: number;
	root: Color;
	tip: Color;
}

export interface Grass {
	group: Group;
	/** Draw this share of the plants, 0 to 1, thinned evenly. */
	setShare(share: number): void;
	/** Plants standing in the room so far. */
	readonly count: number;
	/** Whether everything has come up. */
	readonly grown: boolean;
	/** Bring up more of the grass for about `ms`, or all of it. True once it is all there. The same meadow however it is split. */
	grow(ms?: number): boolean;
	/** The colours of the tuft nearest a point, for what a sword throws up. */
	colourAt(x: number, z: number): { root: Color; tip: Color };
	dispose(): void;
}

export interface GrassOptions {
	field: GroundField;
	look: GroundLook;
	trample: Trample;
	/** Where fights start: grass is kept short round these. */
	short?: readonly { x: number; z: number; r: number }[];
}

export function grass({ field: f, look, trample, short = [] }: GrassOptions): Grass {
	const l = LOOKS[look];
	const group = new Group();
	group.name = 'living:grass';
	const patchCols = Math.max(1, Math.round(f.w / PATCH));
	const patchRows = Math.max(1, Math.round(f.d / PATCH));
	const patches = Array.from({ length: patchCols * patchRows }, () => ({ tuft: [] as Plant[], blooms: [] as Plant[], fern: [] as Plant[] }));
	const warm = new Color(l.tip);
	const seed = f.seed;
	const cols = Math.floor(f.w / SPACING);
	const rows = Math.floor(f.d / SPACING);
	const coloursAt = (x: number, z: number, grain: number) => {
		const root = groundColour(f, look, x, z, grain).clone();
		return { root: root.clone().multiplyScalar(0.72), tip: root.lerp(warm, 0.4) };
	};
	const sow = (j: number) => {
		for (let i = 0; i < cols; i++) {
			const x = -f.w / 2 + (i + 0.15 + hash2(i, j, seed + 51) * 0.7) * SPACING;
			const z = -f.d / 2 + (j + 0.15 + hash2(i, j, seed + 52) * 0.7) * SPACING;
			const grow = f.at('grow', x, z);
			const roll = hash2(i, j, seed + 53);
			if (grow < 0.12) continue;
			const patch = patches[Math.min(patchRows - 1, Math.floor(((z + f.d / 2) / f.d) * patchRows)) * patchCols + Math.min(patchCols - 1, Math.floor(((x + f.w / 2) / f.w) * patchCols))]!;
			const edge = f.at('edge', x, z);
			const shade = f.at('shade', x, z);
			const lush = noise2(x, z, 2.6, seed + 54);
			// Drifts: thick in places, thin in others, never an even lawn.
			if (roll > l.cover * grow * (0.6 + lush * 0.9 + edge * 0.4) * (1 - shade * 0.6)) continue;
			let height = l.low + (l.high - l.low) * Math.min(1, lush * lush * 0.75 + edge * 0.6) * (0.75 + hash2(i, j, seed + 55) * 0.5);
			for (const s of short) if (Math.hypot(x - s.x, z - s.z) < s.r) height = Math.min(height, l.low * 1.15);
			height *= 0.55 + 0.45 * grow;
			const turn = hash2(i, j, seed + 56) * TAU;
			const colours = coloursAt(x, z, hash2(i, j, seed + 57));
			patch.tuft.push({ x, z, turn, height, ...colours });
			const chance = hash2(i, j, seed + 58);
			const meadow = noise2(x, z, 3.4, seed + 59);
			if (l.flowers.length && meadow > 0.56 && chance < l.bloom && shade < 0.5) {
				// One kind of flower to a drift, with the odd stranger in it.
				const kind = Math.floor(noise2(x, z, 6, seed + 60) * 1.6 * l.flowers.length + (hash2(i, j, seed + 61) < 0.12 ? 1 : 0)) % l.flowers.length;
				patch.blooms.push({ x: x + 0.12, z: z + 0.08, turn: turn + 2, height: Math.max(0.24, height * 0.95), root: colours.root, tip: new Color(l.flowers[kind]!) });
			} else if (chance > 1 - l.fern && (shade > 0.25 || edge > 0.35)) {
				patch.fern.push({ x: x - 0.1, z: z + 0.1, turn, height: 0.3 + chance * 0.12, root: colours.root.clone().lerp(FERN_DARK, 0.6), tip: colours.tip.clone().lerp(FERN_LIGHT, 0.55) });
			}
		}
	};
	trample.show();
	const shared = grassMaterial();
	const drawn: { geometry: InstancedBufferGeometry; total: number }[] = [];
	const rng = new Rng(seed);
	let share = 1;
	/** A row of plants, then a mesh, at a time: `grow` stops between them when its time is up. */
	function* work(): Generator<void> {
		for (let j = 0; j < rows; j++) {
			sow(j);
			yield;
		}
		for (const patch of patches) {
			for (const kind of ['tuft', 'blooms', 'fern'] as const) {
				if (!patch[kind].length) continue;
				plant(patch, kind);
				yield;
			}
		}
	}
	const plant = (patch: (typeof patches)[number], kind: 'tuft' | 'blooms' | 'fern') => {
		// Shuffled, so drawing the first part of the list thins the whole patch.
		const plants = rng.shuffle(patch[kind]);
		const geometry = instanced(shapeOf(kind), plants);
		const mesh = new Mesh(geometry, shared);
		mesh.name = `living:${kind}`;
		mesh.receiveShadow = true;
		mesh.userData.noCutaway = true;
		mesh.raycast = nothing;
		group.add(mesh);
		geometry.instanceCount = Math.ceil(plants.length * share);
		drawn.push({ geometry, total: plants.length });
	};
	let left: Generator<void> | null = work();
	return {
		group,
		get count() {
			return drawn.reduce((n, d) => n + d.total, 0);
		},
		get grown() {
			return left === null;
		},
		grow(ms = Infinity) {
			const until = performance.now() + ms;
			while (left) {
				if (left.next().done) left = null;
				else if (performance.now() >= until) break;
			}
			return left === null;
		},
		setShare(to) {
			share = to;
			for (const d of drawn) d.geometry.instanceCount = Math.ceil(d.total * share);
		},
		colourAt: (x, z) => coloursAt(x, z, 0.5),
		dispose() {
			left = null;
			for (const d of drawn) d.geometry.dispose();
		},
	};
}

const FERN_DARK = new Color(0x2c4a32);
const FERN_LIGHT = new Color(0x7fa050);
const nothing = () => {};

function instanced(source: BufferGeometry, plants: readonly Plant[]): InstancedBufferGeometry {
	const g = new InstancedBufferGeometry();
	// Copies, not the shared attributes: disposing this geometry would free their buffers under the next room's.
	for (const name of ['position', 'stalk', 'color']) g.setAttribute(name, source.getAttribute(name).clone());
	const place = new Float32Array(plants.length * 4);
	const root = new Float32Array(plants.length * 3);
	const tip = new Float32Array(plants.length * 3);
	const centre = new Vector3();
	plants.forEach((p, i) => {
		place.set([p.x, p.z, p.turn, p.height], i * 4);
		p.root.toArray(root, i * 3);
		p.tip.toArray(tip, i * 3);
		centre.x += p.x / plants.length;
		centre.z += p.z / plants.length;
	});
	g.setAttribute('place', new InstancedBufferAttribute(place, 4));
	g.setAttribute('rootColour', new InstancedBufferAttribute(root, 3));
	g.setAttribute('tipColour', new InstancedBufferAttribute(tip, 3));
	g.instanceCount = plants.length;
	g.boundingSphere = new Sphere(centre, plants.reduce((r, p) => Math.max(r, Math.hypot(p.x - centre.x, p.z - centre.z)), 0) + 0.8);
	return g;
}
