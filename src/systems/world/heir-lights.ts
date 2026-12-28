import type { Glow } from '@art/look/air';
import { edgedName } from '@art/caption';
import type { GenerationRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId } from '@core/types';
import { Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Quaternion, type Sprite, Vector3 } from 'three';
import type { RoomDef, RoomStateDef } from './rooms';

/**
 * A paper light on the water for every heir who fell (#780), in the drowned orchard. The newest floats
 * nearest the path; a family with nobody to mourn yet finds three small old ones that carry no name.
 */

export const HEIR_LIGHTS_ROOM: RoomId = 'drowned-orchard';

/** Lights that also throw light on the water and the trees: the newest. The rest only glow. */
export const PAINTED = 3;
/** From this many heirs on, all but the newest `NEAR` gather in a drift at the far bank. */
export const DRIFT_FROM = 20;
const NEAR = 8;
/** Lights nobody remembers the names of. */
const OLD = 3;
/** Metres between two lights, in the open and in the drift, and to anything they would float into. */
const APART = 1.6;
const DRIFT_APART = 0.42;
const CLEAR = 0.45;
/** Metres off the north bank the drift lies, where the picture still shows it from the path. */
const SEEN = 2;
/** Standing this near one shows its name. */
const READS = 1.25;
/** Metres from the heir to the middle of the name, so it is never written over them. */
const BESIDE = 1.3;
/** Just over the shallows. */
const LEVEL = -0.08;

export interface HeirLight {
	x: number;
	z: number;
	size: number;
	name: string | null;
	/** One of the many at the far bank: a point of light, with no raft to see. */
	far?: boolean;
}

/** Where the way through the orchard runs along the water: the newest light floats by here, the rest further and further out. */
const PASSES = { x: 1.2, z: 4.4 };
const fromPath = (x: number, z: number) => Math.hypot(x - PASSES.x, z - PASSES.z);

/** Where every light floats, newest heir first. The same for the same family and room, so a light keeps to its part of the water. */
export function heirLights(def: RoomDef, state: RoomStateDef, history: readonly Pick<GenerationRecord, 'cause' | 'heirName'>[]): HeirLight[] {
	const names = history.filter((h) => h.cause === 'died').map((h) => h.heirName).reverse();
	const water = state.blocks.filter((b) => b.kind === 'water');
	const things = [...state.blocks.filter((b) => b.kind !== 'water'), ...state.props.map((p) => ({ x: p.x, z: p.z, w: 0.8, d: 0.8 }))];
	const floats = (x: number, z: number, clear: number) =>
		water.some((b) => Math.abs(x - b.x) <= b.w / 2 - clear && Math.abs(z - b.z) <= b.d / 2 - clear) && !things.some((b) => Math.abs(x - b.x) < b.w / 2 + clear && Math.abs(z - b.z) < b.d / 2 + clear);
	const spots = (apart: number, clear: number, wander: number, from: (x: number, z: number) => number) => {
		const rng = new Rng(780);
		const out: { x: number; z: number; d: number }[] = [];
		for (let i = 0; i * apart < def.size.width; i++) {
			for (let j = 0; j * apart < def.size.depth; j++) {
				const x = -def.size.width / 2 + (i + 0.5 + (j % 2) * 0.5) * apart + rng.range(-wander, wander);
				const z = -def.size.depth / 2 + (j + 0.5) * apart + rng.range(-wander, wander);
				// Not in rows: a light may be a little further out than a newer one.
				const d = from(x, z) + rng.range(0, wander * 5);
				if (floats(x, z, clear)) out.push({ x, z, d });
			}
		}
		return out.sort((a, b) => a.d - b.d);
	};
	const open = spots(APART, CLEAR, 0.4, (x, z) => fromPath(x, z));
	const sized = (i: number, k: number) => k * (0.88 + 0.24 * ((i * 0.618) % 1));
	if (!names.length) {
		// Well off the path and from each other: whoever they were for, it was long ago.
		const old: HeirLight[] = [];
		for (const [gap, { x, z }] of [...open.filter((o) => o.d > 3 && o.d < 10).reverse().map((o) => [3, o] as const), ...open.map((o) => [1.2, o] as const)]) {
			if (old.length < OLD && old.every((o) => Math.hypot(o.x - x, o.z - z) > gap)) old.push({ x, z, size: 0.62, name: null });
		}
		return old;
	}
	// A pool the flood left behind holds fewer.
	const crowd = names.length >= DRIFT_FROM || names.length > open.length;
	const near = open.slice(0, crowd ? NEAR : names.length);
	const out: HeirLight[] = near.map(({ x, z }, i) => ({ x, z, size: sized(i, 1), name: names[i]! }));
	const rest = names.slice(near.length);
	// Packed as the current leaves them, along the north bank from its middle outwards.
	const line = Math.min(...water.map((b) => b.z - b.d / 2)) + SEEN;
	const middle = water.reduce((a, b) => (b.w > a.w ? b : a), water[0]!).x;
	const drift = rest.length ? spots(DRIFT_APART, 0.2, 0.1, (x, z) => Math.abs(z - line) * 2.6 + Math.abs(x - middle) * 0.45).filter((s) => near.every((n) => Math.hypot(n.x - s.x, n.z - s.z) > 0.8)) : [];
	rest.forEach((name, i) => drift[i] && out.push({ x: drift[i].x, z: drift[i].z, size: 0.3 + 0.26 * ((i * 0.618) % 1), name, far: true }));
	return out;
}

/** What they light: the newest, brightest first. The old ones have burnt too low. */
export function heirGlows(lights: readonly HeirLight[]): Glow[] {
	return lights
		.filter((l) => l.name !== null)
		.slice(0, PAINTED)
		.map((l, i) => ({ x: l.x, y: 0.35, z: l.z, reach: 2.6, color: 0xffdc38, strength: 0.95 - i * 0.14, flame: true }));
}

/** Candle gold, not the orange that warns: nearly white where the flame is behind the paper, gold at its rims. */
const HEART = new Color(0xffe9a8);
const RIM = new Color(0xffc14d);
const PAPER = new CylinderGeometry(0.17, 0.12, 0.34, 6, 2);
const paperAt = PAPER.getAttribute('position');
PAPER.setAttribute('color', new Float32BufferAttribute(Array.from({ length: paperAt.count }, (_, i) => (Math.abs(paperAt.getY(i)) < 0.01 || Math.hypot(paperAt.getX(i), paperAt.getZ(i)) < 0.01 ? HEART : RIM).toArray()).flat(), 3));
const RAFT = new CylinderGeometry(0.3, 0.24, 0.07, 7);
PAPER.userData.shared = RAFT.userData.shared = true;
const PAPER_LIGHT = new MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
const RAFT_WOOD = new MeshLambertMaterial({ color: 0x5a3418, flatShading: true });

export interface HeirLightsView {
	group: Group;
	/** `at`: the heir, or null when a name would be in the way. */
	frame(time: number, still: boolean, at: { x: number; z: number } | null): void;
	stats(): { lights: number; reading: string | null };
	dispose(): void;
}

export function createHeirLights(lights: readonly HeirLight[]): HeirLightsView {
	const group = new Group();
	group.name = 'heir-lights';
	const paper = new InstancedMesh(PAPER, PAPER_LIGHT, lights.length);
	const raft = new InstancedMesh(RAFT, RAFT_WOOD, lights.length);
	const colour = new Color();
	// The newest burns brightest, a light without a name is nearly out, and those far off are as uneven as candles are.
	lights.forEach((l, i) => paper.setColorAt(i, colour.setScalar(l.name === null ? 0.8 : l.far ? 0.6 + 0.5 * ((i * 0.414) % 1) : 1.2 + 0.6 / (1 + i * 0.35))));
	for (const o of [raft, paper]) {
		o.frustumCulled = false;
		o.userData.noCutaway = true;
		group.add(o);
	}
	const m = new Matrix4();
	const q = new Quaternion();
	const up = new Vector3(0, 1, 0);
	const p = new Vector3();
	const s = new Vector3();
	let posed = false;
	let sprite: Sprite | null = null;
	let reading: string | null = null;
	/** Which side of the heir the name stands on, kept while it is up. */
	let side = 1;

	const drop = () => {
		sprite?.removeFromParent();
		sprite?.material.map?.dispose();
		sprite?.material.dispose();
		sprite = null;
	};

	return {
		group,
		frame(time, still, at) {
			// Riding the water: each its own slow way.
			if (!still || !posed) {
				posed = true;
				const t = still ? 0 : time;
				lights.forEach((l, i) => {
					const bob = 0.012 * Math.sin(t * 1.3 + i * 2.1);
					const x = l.x + 0.05 * Math.sin(t * 0.37 + i * 1.7);
					const z = l.z + 0.05 * Math.cos(t * 0.31 + i * 2.3);
					q.setFromAxisAngle(up, i * 1.9 + 0.25 * Math.sin(t * 0.23 + i));
					s.setScalar(l.far ? 0 : l.size);
					raft.setMatrixAt(i, m.compose(p.set(x, LEVEL + 0.03 + bob, z), q, s));
					s.setScalar(l.size);
					paper.setMatrixAt(i, m.compose(p.set(x, LEVEL + 0.06 + 0.17 * l.size + bob, z), q, s));
				});
				raft.instanceMatrix.needsUpdate = paper.instanceMatrix.needsUpdate = true;
			}
			let nearest: HeirLight | null = null;
			let d = READS;
			if (at) {
				for (const l of lights) {
					const away = l.name === null ? Infinity : Math.hypot(l.x - at.x, l.z - at.z);
					if (away < d) [nearest, d] = [l, away];
				}
			}
			const name = nearest?.name ?? null;
			if (name !== reading) {
				reading = name;
				drop();
				sprite = name ? edgedName(name) : null;
				side = nearest && at && nearest.x < at.x ? -1 : 1;
				if (sprite) group.add(sprite);
			}
			if (sprite && nearest && at) sprite.position.set(at.x + side * Math.max(BESIDE, side * (nearest.x - at.x)), 0.72, nearest.z);
		},
		stats: () => ({ lights: lights.length, reading }),
		dispose() {
			drop();
			paper.dispose();
			raft.dispose();
			group.removeFromParent();
		},
	};
}
