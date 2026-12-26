import { CylinderGeometry, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { PALETTE } from '../palette';
import { addBareTree, addBush, addClump, addLeafyTree, addPineBoughs, addTrunk, type BarkLook, type LeafRamp, limb, PINE, type PineRamp, SUMMER } from './foliage';
import { shade as scaled } from './joinery';
import { lumpy, type Parts, shape } from './parts';

/**
 * The kinds of tree, told apart by outline first and colour second: the camera looks down, so what
 * counts is a crown's plan (round, starred, layered, sparse, bare) and how tall it stands.
 */

type P3 = [number, number, number];

const TAU = Math.PI * 2;

/** The part of the kingdom a plant grows in: it picks the kinds that grow there. */
export type Region = 'village' | 'forest' | 'river';

export const SPECIES = ['round', 'oak', 'birch', 'cedar', 'poplar', 'alder', 'apple', 'fir', 'spire', 'scots', 'snag'] as const;
export type Species = (typeof SPECIES)[number];

export interface TreeLook {
	/** `rich` is for a tree standing by itself; a boundary's many trees make do with fewer leaves. */
	rich?: boolean;
	/** 0 at the village to 1 at the far end of the kingdom: cooler leaves, moss, ivy and dead wood. */
	wild?: number;
}

const PALE_BARK: BarkLook = { color: 0x8c8478, top: 0xe6dcc8 };
const DEAD_BARK: BarkLook = { color: 0x5e564c, top: 0xb0a690 };
const RED_BARK: BarkLook = { color: 0x5a3422, top: 0xb0693c };

const BIRCH: LeafRamp = { shade: 0x3e5e24, low: 0x5e8a30, leaf: 0x8cb040, sun: 0xb4c850, top: 0xd4dc70 };
const CEDAR: LeafRamp = { shade: 0x16342c, low: 0x20503e, leaf: 0x357454, sun: 0x4e9468, top: 0x7cb880 };
const OAK: LeafRamp = { shade: 0x263e1c, low: 0x3a5c24, leaf: 0x5c8430, sun: 0x86a03c, top: 0xb0b84e };
const ALDER: LeafRamp = { shade: 0x1e4430, low: 0x2c6040, leaf: 0x448252, sun: 0x64a262, top: 0x92c078 };
/** Turned early: a russet tree or two among the green. */
export const RUSSET: LeafRamp = { shade: 0x5a2a18, low: 0x8a3e20, leaf: 0xb85c28, sun: 0xd8843a, top: 0xf0b050 };
const ORCHARD: LeafRamp = { shade: 0x2e4a20, low: 0x44702c, leaf: 0x6c9a3a, sun: 0x98b848, top: 0xc0d060 };

/** Mixes two colours. */
export function mix(a: number, b: number, t: number): number {
	const part = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s;
	return part(16) | part(8) | part(0);
}

/** Leaves run cooler the further they grow from the village. The value stays: how dark a room is belongs to its light. */
export function cooled(ramp: LeafRamp, wild: number): LeafRamp {
	const t = Math.min(1, wild) * 0.42;
	return { shade: mix(ramp.shade, 0x143c38, t), low: mix(ramp.low, 0x1e5a50, t), leaf: mix(ramp.leaf, 0x3a8468, t), sun: mix(ramp.sun, 0x62a880, t), top: mix(ramp.top, 0x98cc96, t) };
}

const cooledPine = (wild: number): PineRamp => {
	const t = Math.min(1, wild) * 0.5;
	return { shade: mix(PINE.shade, 0x122e30, t), bough: mix(PINE.bough, 0x1e4c4a, t), tip: mix(PINE.tip, 0x5a9a86, t), top: mix(PINE.top, 0x8cc4a4, t) };
};

/** Kinds with how often each comes up near the village and at the far end of the kingdom. */
type Odds<K> = readonly (readonly [K, near: number, far: number])[];

/** A kind for a roll in [0, 1), at `wild`. */
function pick<K>(odds: Odds<K>, wild: number, roll: number): K {
	const weights = odds.map(([, near, far]) => near + (far - near) * wild);
	let left = roll * weights.reduce((a, b) => a + b, 0);
	return (odds.find((_, i) => (left -= weights[i]!) < 0) ?? odds[0]!)[0];
}

const GROWS: Record<Region, Odds<Species>> = {
	village: [['round', 5, 5], ['poplar', 2, 2], ['birch', 1, 1]],
	forest: [['round', 5, 2], ['fir', 3, 1.5], ['birch', 2.5, 1.5], ['oak', 1.5, 2], ['spire', 1.5, 3], ['cedar', 0.6, 3], ['scots', 1, 1.5], ['snag', 0.2, 1.6]],
	river: [['alder', 4, 3.4], ['poplar', 2.5, 2], ['round', 2, 1], ['birch', 2, 1.6], ['cedar', 0.6, 1.4], ['snag', 0.8, 1.8]],
};

/** The kind of tree for a spot. */
export const speciesFor = (region: Region, wild: number, roll: number): Species => pick(GROWS[region], wild, roll);

const NAMED: readonly (readonly [RegExp, Species])[] = [
	[/(^|-)oak(-|$)|^ring-/, 'oak'],
	[/apple/, 'apple'],
	[/alder/, 'alder'],
	[/^avenue/, 'birch'],
	// Beside the ember hollow's north door, which anything wider would cover.
	[/^gate-w$/, 'spire'],
];

/** The kind a block's id names (`oak-nw`, `apple-3`), or null. The stag's avenue is birches and its glade a ring of oaks. */
export const speciesNamed = (id: string): Species | null => NAMED.find(([pattern]) => pattern.test(id))?.[1] ?? null;

/** Moss up a trunk's foot, and at times a skirt of ivy. */
function addOvergrowth(p: Parts, x: number, z: number, r: number, h: number): void {
	const turn = p.rng.next() * TAU;
	const sleeve = shape('trees:sleeve', () => lumpy(new CylinderGeometry(0.86, 1.2, 1, 7, 1, true), 0.16, 9));
	p.add(sleeve, { color: 0x3e6a30, top: 0x7ca048, tint: 0.16, at: [x, h * 0.16, z], rot: [0, turn, 0], scale: [r * 1.16, h * 0.32, r * 1.16] });
	if (p.rng.next() < 0.5) addClump(p, [x + Math.sin(turn) * r * 0.5, h * 0.52, z + Math.cos(turn) * r * 0.5], { size: [r * 1.25, h * 0.26, r * 1.25], core: 0x1e4426, low: 0x2c6230, high: 0x5a9244, leaves: 8 });
}

/** Grey beards of lichen hanging from a crown's edge. */
function addBeards(p: Parts, x: number, y: number, z: number, reach: number, count: number): void {
	for (let i = 0; i < count; i++) {
		const a = (i / count) * TAU + p.rng.next();
		const r = reach * (0.75 + p.rng.next() * 0.2);
		const long = 0.35 + p.rng.next() * 0.45;
		p.add(shape('trees:beard', () => limb([[0, 0, 0], [0.03, -0.45, 0.02], [-0.02, -1, 0]], 0.16, 0)), { color: 0x9ab09a, top: 0x5e7e60, at: [x + Math.sin(a) * r, y, z + Math.cos(a) * r], scale: [0.55, long, 0.55], rot: [0, a, 0] });
	}
}

/** A wide low tree on a heavy trunk: clumps spread on long boughs, flat on top. */
function addOak(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, rich: boolean): void {
	const trunkH = height * 0.42;
	const r = 0.17 + crown * 0.13;
	const leaves = rich ? 30 : 15;
	addTrunk(p, x, z, r, trunkH + crown * 0.2, { top: 0.74, roots: 1.15 });
	const arms = rich ? 6 : 4;
	const start = p.rng.next() * TAU;
	for (let i = 0; i < arms; i++) {
		const a = start + ((i + (p.rng.next() - 0.5) * 0.35) / arms) * TAU;
		const off = crown * (0.68 + p.rng.next() * 0.12);
		const y = trunkH + crown * (0.3 + (i % 2) * 0.24);
		const at: P3 = [x + Math.sin(a) * off, y, z + Math.cos(a) * off];
		p.add(limb([[x, trunkH * 0.75, z], [x + Math.sin(a) * off * 0.5, trunkH + crown * 0.1, z + Math.cos(a) * off * 0.5], at], r * 0.5, r * 0.18), { color: PALETTE.barkDark, top: PALETTE.bark });
		const k = crown * (0.42 + p.rng.next() * 0.08);
		addClump(p, at, { size: [k, k * 0.62, k], core: ramp.shade, low: ramp.low, high: i % 2 ? ramp.sun : ramp.leaf, leaves });
	}
	const top = crown * 0.58;
	addClump(p, [x, trunkH + crown * 0.72, z], { size: [top, top * 0.55, top], core: ramp.shade, low: ramp.low, high: ramp.top, leaves: Math.round(leaves * 1.2) });
}

/** Slender pale stems from one root, each with its own small light crown. */
function addBirch(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, rich: boolean): void {
	const stems = rich ? 3 : 2;
	const start = p.rng.next() * TAU;
	for (let i = 0; i < stems; i++) {
		const a = start + (i / stems) * TAU;
		const h = height * (0.78 + 0.22 * ((i + 1) / stems));
		const lean = crown * (0.55 + p.rng.next() * 0.2);
		const r = 0.075 + crown * 0.035;
		const on = (k: number): P3 => [x + Math.sin(a) * (0.08 + lean * k * k), h * k, z + Math.cos(a) * (0.08 + lean * k * k)];
		p.add(limb([on(0), on(0.35), on(0.82)], r, r * 0.45), { ...PALE_BARK, tint: 0.08 });
		// Dark scars round the white bark.
		for (const k of [0.1, 0.22, 0.36]) {
			const [bx, by, bz] = on(k + p.rng.next() * 0.05);
			p.add(limb([[bx, by, bz], [bx, by + 0.05 + p.rng.next() * 0.05, bz]], r * 1.05, r * 1.05), { color: 0x2e2822 });
		}
		const size = crown * 0.37;
		const [lx, , lz] = on(0.66);
		addClump(p, [lx, h * 0.66, lz], { size: [size, h * 0.13, size], core: ramp.shade, low: ramp.low, high: ramp.sun, leaves: rich ? 20 : 14 });
		const [tx, , tz] = on(0.9);
		addClump(p, [tx, h * 0.86, tz], { size: [size * 0.74, h * 0.15, size * 0.74], core: ramp.shade, low: ramp.leaf, high: ramp.top, leaves: rich ? 18 : 12 });
	}
}

/** Flat plates of foliage stepping round a tall trunk, wide at the bottom. */
function addCedar(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, rich: boolean): void {
	const r = 0.12 + crown * 0.1;
	addTrunk(p, x, z, r, height * 0.92, { top: 0.3, roots: 1.2 });
	const plates = rich ? 5 : 4;
	const start = p.rng.next() * TAU;
	for (let i = 0; i < plates; i++) {
		const up = i / (plates - 1);
		const a = start + i * 2.3;
		const k = crown * (0.86 - up * 0.46);
		const off = crown * 0.36 * (1 - up);
		const y = height * (0.34 + up * 0.64);
		addClump(p, [x + Math.sin(a) * off, y, z + Math.cos(a) * off], { size: [k, height * 0.036, k * 0.86], core: ramp.shade, low: ramp.low, high: up > 0.7 ? ramp.top : up > 0.3 ? ramp.sun : ramp.leaf, leaves: rich ? 24 : 18 });
	}
}

/** A tall narrow column of leaves. */
function addPoplar(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, rich: boolean): void {
	addTrunk(p, x, z, 0.1 + crown * 0.06, height * 0.5, { roots: 1 });
	const steps = rich ? 5 : 4;
	for (let i = 0; i < steps; i++) {
		const up = i / (steps - 1);
		const k = crown * [0.42, 0.52, 0.47, 0.36, 0.22][Math.round(up * 4)]!;
		const tall = (height * 0.36) / steps + 0.22;
		addClump(p, [x + (p.rng.next() - 0.5) * 0.12, height * (0.3 + up * 0.58), z + (p.rng.next() - 0.5) * 0.12], { size: [k, tall, k], core: ramp.shade, low: ramp.low, high: [ramp.leaf, ramp.leaf, ramp.sun, ramp.sun, ramp.top][Math.round(up * 4)]!, leaves: rich ? 22 : 16 });
	}
}

/** Several crooked stems sprung from one stool, crowns at every height. */
function addAlder(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, rich: boolean): void {
	const stems = rich ? 5 : 4;
	const start = p.rng.next() * TAU;
	for (let i = 0; i < stems; i++) {
		const a = start + ((i + p.rng.next() * 0.4) / stems) * TAU;
		const h = height * (0.52 + (i / (stems - 1)) * 0.36);
		const out = crown * (0.62 - (i / (stems - 1)) * 0.36);
		const r = 0.06 + crown * 0.035;
		const on = (k: number, kink = 0): P3 => [x + Math.sin(a + kink) * (0.1 + out * k), h * k, z + Math.cos(a + kink) * (0.1 + out * k)];
		p.add(limb([on(0), on(0.45, 0.35), on(1)], r, r * 0.5), { color: 0x3a3028, top: 0x7a6650, tint: 0.12 });
		const k = crown * (0.36 + p.rng.next() * 0.1);
		const [cx, , cz] = on(1);
		addClump(p, [cx, h, cz], { size: [k, k * 0.95, k], core: ramp.shade, low: ramp.low, high: [ramp.leaf, ramp.sun, ramp.leaf, ramp.sun, ramp.top][i]!, leaves: rich ? 24 : 18 });
	}
}

/** An old orchard tree: crooked trunk, a low broken crown and red fruit where the sun gets at it. */
function addApple(p: Parts, x: number, z: number, height: number, crown: number, ramp: LeafRamp, bark: BarkLook, rich: boolean): void {
	const h = height * 0.52;
	const r = 0.12 + crown * 0.08;
	const lean = p.rng.next() * TAU;
	const [lx, lz] = [Math.sin(lean) * 0.22, Math.cos(lean) * 0.22];
	addTrunk(p, x, z, r, h * 0.62, { top: 0.8, roots: 0.9, bark });
	const start = p.rng.next() * TAU;
	const arms = rich ? 5 : 3;
	for (let i = 0; i < arms; i++) {
		const a = start + (i / arms) * TAU;
		const off = crown * (0.5 + p.rng.next() * 0.18);
		const y = h + crown * (0.12 + (i % 2) * 0.3);
		const at: P3 = [x + lx + Math.sin(a) * off, y, z + lz + Math.cos(a) * off];
		p.add(limb([[x, h * 0.56, z], [x + lx + Math.sin(a) * off * 0.55, h * 0.78, z + lz + Math.cos(a) * off * 0.55], at], r * 0.55, r * 0.16), bark);
		// One bough in the crown has died back.
		if (i === 0) {
			p.add(limb([at, [at[0] + Math.sin(a) * 0.3, y + 0.35, at[2] + Math.cos(a) * 0.3]], r * 0.18, 0), bark);
			continue;
		}
		const k = crown * (0.4 + p.rng.next() * 0.1);
		addClump(p, at, { size: [k, k * 0.72, k], core: ramp.shade, low: ramp.low, high: i % 2 ? ramp.sun : ramp.top, leaves: rich ? 24 : 16 });
		for (let f = 0; f < 3; f++) {
			const b = a + (f - 1) * 1.1 + p.rng.next() * 0.5;
			const up = 0.25 + p.rng.next() * 0.5;
			const flat = Math.sqrt(1 - up * up) * k * 1.02;
			p.add(shape('trees:apple', () => new OctahedronGeometry(0.085, 0)), { color: 0x9a2418, top: 0xf0583a, tint: 0.1, at: [at[0] + Math.sin(b) * flat, y + up * k * 0.8, at[2] + Math.cos(b) * flat], rot: [0, b, 0] });
		}
	}
}

/** One tree of a kind into `p`, its trunk at (x, z), `height` to the top of an ordinary crown. */
export function addSpecies(p: Parts, kind: Species, x: number, z: number, height: number, crown: number, { rich = true, wild = 0 }: TreeLook = {}): void {
	const cool = (ramp: LeafRamp) => cooled(ramp, wild);
	const pine = cooledPine(wild);
	const mossy = p.rng.next() < wild * 0.85;
	switch (kind) {
		case 'round':
			// One in nine has turned already.
			addLeafyTree(p, x, z, height, crown, rich ? 7 : 4, rich ? 34 : 20, { ramp: p.rng.next() < 0.11 ? RUSSET : cool(SUMMER) });
			break;
		case 'oak':
			addOak(p, x, z, height * 0.94, crown * (rich ? 1.12 : 0.95), cool(OAK), rich);
			break;
		case 'birch':
			addBirch(p, x, z, height * 1.06, crown, cooled(BIRCH, wild * 0.5), rich);
			break;
		case 'cedar':
			addCedar(p, x, z, height * 1.02, crown * (rich ? 1.05 : 0.98), cool(CEDAR), rich);
			break;
		case 'poplar':
			addPoplar(p, x, z, height * 1.05, crown, cool(SUMMER), rich);
			break;
		case 'alder':
			addAlder(p, x, z, height, crown, cool(ALDER), rich);
			break;
		case 'apple':
			addApple(p, x, z, height * 0.9, crown * (rich ? 1.1 : 0.98), cooled(ORCHARD, wild * 0.5), { color: 0x4a4038, top: 0x8a7c6a }, rich);
			break;
		case 'fir':
			addTrunk(p, x, z, 0.12 + crown * 0.08, height * 0.4, { top: 0.6, roots: 1.1 });
			addPineBoughs(p, x, z, crown * 1.08, height * 0.12, height * 0.92, rich ? 7 : 5, pine);
			break;
		case 'spire':
			addTrunk(p, x, z, 0.1 + crown * 0.06, height * 0.5, { top: 0.6, roots: 1.1 });
			addPineBoughs(p, x, z, crown * 0.62, height * 0.14, height * 1.08, rich ? 9 : 6, pine);
			break;
		case 'scots': {
			// Boughs only near the top of a long red trunk, with dead stubs below them.
			const r = 0.13 + crown * 0.07;
			addTrunk(p, x, z, r, height * 0.86, { top: 0.5, roots: 1.2, bark: RED_BARK });
			for (let i = 0; i < 3; i++) {
				const a = p.rng.next() * TAU;
				const y = height * (0.24 + i * 0.1);
				const out = 0.3 + p.rng.next() * 0.25;
				p.add(limb([[x, y, z], [x + Math.sin(a) * out, y + 0.12, z + Math.cos(a) * out]], r * 0.3, 0), DEAD_BARK);
			}
			addPineBoughs(p, x, z, crown, height * 0.5, height * 1.04, rich ? 4 : 3, pine);
			break;
		}
		case 'snag':
			addBareTree(p, x, z, height * 0.98, crown * 0.95, DEAD_BARK);
			break;
	}
	if (mossy) addOvergrowth(p, x, z, kind === 'birch' || kind === 'alder' ? 0.2 : 0.13 + crown * 0.1, height * 0.5);
	if (wild > 0.35 && kind !== 'birch' && kind !== 'poplar' && kind !== 'apple' && p.rng.next() < wild * 0.7) addBeards(p, x, height * (kind === 'snag' ? 0.62 : 0.5), z, crown * 0.8, rich ? 6 : 3);
}

/** Bushes, told apart by outline: a round one, a spiky holly, bracken, one in flower, a low creeper. */
export const BUSHES = ['round', 'holly', 'bracken', 'bloom', 'low'] as const;
export type Bush = (typeof BUSHES)[number];

const HOLLY: LeafRamp = { shade: 0x12301e, low: 0x1c4a2a, leaf: 0x2e6c3a, sun: 0x4a8e4a, top: 0x6eac5c };
const BRACKEN: LeafRamp = { shade: 0x24361a, low: 0x3a5a22, leaf: 0x5e8a32, sun: 0x8a9a3a, top: 0xa0903c };
const BLOOMS: Record<Region, readonly number[]> = { village: [0xf4e0ea, 0xe87a8a], forest: [0xf0e8d0, 0xb89ae0], river: [0xf4d860, 0xf0e8f4] };

/** A bush of a kind filling a radius and a height from the ground. */
export function addShrub(p: Parts, kind: Bush, x: number, z: number, [rx, h, rz]: P3, { region = 'forest', wild = 0, leaves = 18 }: { region?: Region; wild?: number; leaves?: number } = {}): void {
	const green = cooled(SUMMER, wild);
	switch (kind) {
		case 'round':
			addBush(p, x, z, [rx, h, rz], p.rng.next() < 0.5 ? green.leaf : mix(PALETTE.moss, green.sun, wild), leaves, green);
			return;
		case 'low':
			addBush(p, x, z, [rx * 1.15, h * 0.66, rz * 1.1], green.sun, leaves, green);
			return;
		case 'holly': {
			const ramp = cooled(HOLLY, wild);
			// Two clumps narrowing to a point.
			for (const [y, k] of [[0.32, 0.88], [0.8, 0.5]] as const) addClump(p, [x, h * y, z], { size: [rx * k, h * 0.34, rz * k], core: ramp.shade, low: ramp.low, high: y > 0.5 ? ramp.sun : ramp.leaf, leaves: Math.round(leaves * 0.6) });
			for (let i = 0; i < 3; i++) {
				const a = p.rng.next() * TAU;
				p.add(shape('foliage:berry', () => new OctahedronGeometry(1, 0)), { color: 0xb82a20, top: 0xf0604a, at: [x + Math.sin(a) * rx * 0.62, h * (0.4 + i * 0.12), z + Math.cos(a) * rz * 0.62], scale: [0.055, 0.055, 0.055] });
			}
			return;
		}
		case 'bracken': {
			// Long fronds arching out of a dark heart.
			const ramp = cooled(BRACKEN, wild * 0.7);
			p.add(shape('trees:heart', () => lumpy(new IcosahedronGeometry(0.8, 0), 0.14, 21)), { color: ramp.shade, top: ramp.low, at: [x, h * 0.28, z], scale: [rx * 0.7, h * 0.42, rz * 0.7] });
			const n = Math.round(leaves * 0.55);
			const turn = p.rng.next() * TAU;
			for (let i = 0; i < n; i++) {
				const a = turn + ((i + p.rng.next() * 0.4) / n) * TAU;
				const tall = h * (0.7 + p.rng.next() * 0.35);
				p.add(shape('trees:frond', () => limb([[0, 0, 0], [0, 0.95, 0.5], [0, 0.66, 1.08]], 0.15, 0)), { color: ramp.low, top: i % 5 ? ramp.leaf : ramp.sun, tint: 0.14, at: [x, 0, z], rot: [0, a, 0], scale: [rx * 0.8, tall, rz * 0.92] });
			}
			return;
		}
		case 'bloom': {
			addBush(p, x, z, [rx, h, rz], green.sun, leaves, green);
			const bloom = BLOOMS[region];
			for (let i = 0; i < 5; i++) {
				const a = i * 2.4 + p.rng.next();
				const up = 0.35 + p.rng.next() * 0.55;
				const flat = Math.sqrt(1 - up * up);
				const color = bloom[i % 3 ? 0 : 1]!;
				p.add(shape('trees:bloom', () => new OctahedronGeometry(1, 0)), { color: scaled(color, 0.8), top: color, at: [x + Math.sin(a) * rx * flat, h * (0.42 + up * 0.58), z + Math.cos(a) * rz * flat], scale: [0.085, 0.06, 0.085] });
			}
		}
	}
}

const HEDGEROW: Odds<Bush> = [['round', 4, 2.5], ['low', 2.5, 1.5], ['bloom', 2, 1], ['holly', 1, 2.5], ['bracken', 1, 2.5]];

/** The bush for a spot in a hedge or thicket: flowers near home, holly and bracken further out. */
export const shrubFor = (wild: number, roll: number): Bush => pick(HEDGEROW, wild, roll);
