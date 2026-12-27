import { BufferGeometry, Color, Float32BufferAttribute, Group, Mesh } from 'three';
import { materials } from '../../../materials';
import { Parts, patches } from '../../parts';
import { frond, limb, pebble, type Point } from '../joinery';
import type { EbbReach } from './bed';

const STEP = 0.3;
const ROWS = 9;
/** Metres past the room's ends. */
const BEYOND = 2.5;
/** Up the face from the bed to the turf: black where it never dries, a pale tide line, then earth. */
const TONES = [0x1d1a18, 0x27211c, 0x322921, 0x3d3126, 0x46382a, 0x4d3e2d, 0x6d5f45, 0x544a2c, 0x4a5a28].map((c) => new Color(c));

/** The far side of the river's bed: a bank of slumped mud, with roots and weed hanging where the water stood. */
export interface FarBank {
	group: Group;
	/** Height of its face at a spot, or -Infinity in front of its foot. */
	y(x: number, z: number): number;
	/** Where its foot stands in the mud. */
	foot(x: number): number;
	dispose(): void;
}

/** `low`: where something crosses it, such as a jetty, and its lip stays down. */
export function farBank(reach: EbbReach, floor: (x: number, z: number) => number, low: readonly { x: number; w: number }[], seed: number): FarBank {
	const wave = (x: number, scale: number, n: number) => patches(x, n * 7.3, seed + n, scale) - 0.5;
	// Where it has slid the foot runs out further, and the lip above it has dropped.
	const slid = (x: number) => Math.max(0, wave(x, 1.5, 1) * 2.2);
	const foot = (x: number) => reach.z0 + 0.75 + slid(x) * 0.75 + wave(x, 0.6, 2) * 0.35;
	const lip = (x: number) => reach.z0 - 0.3 + wave(x, 0.8, 3) * 0.3;
	const top = (x: number) => {
		const crossed = low.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.5);
		return crossed ? 0.02 : Math.max(0.05, 0.42 + wave(x, 0.7, 4) * 0.8 - slid(x) * 0.4);
	};
	/** Steep at the top, spread out at the bottom, with a broken step where the river stood. */
	const rise = (u: number, x: number) => u ** 1.7 + Math.sin(u * 9 + x * 2.1) * 0.05 * Math.sin(u * Math.PI);
	const y = (x: number, z: number) => {
		const [f, l] = [foot(x), lip(x)];
		if (z > f) return -Infinity;
		const u = Math.min(1, (f - z) / (f - l));
		const base = floor(x, f) || -0.5;
		return base + (top(x) - base) * rise(u, x);
	};

	const pos: number[] = [];
	const col: number[] = [];
	const index: number[] = [];
	const from = reach.x0 - BEYOND;
	const n = Math.round((reach.x1 + BEYOND - from) / STEP);
	const c = new Color();
	const hash = (i: number, j: number) => {
		const h = Math.sin(i * 91.7 + j * 47.3 + seed) * 43758.5453;
		return h - Math.floor(h) - 0.5;
	};
	for (let i = 0; i <= n; i++) {
		for (let j = 0; j < ROWS; j++) {
			const u = j / (ROWS - 1);
			const x = from + i * STEP + hash(i, j) * STEP * 0.6;
			const z = foot(x) + (lip(x) - foot(x)) * u;
			// Its foot goes under the mud, its lip over the turf behind.
			pos.push(x, (j === 0 ? -0.12 : 0) + y(x, z) + (j && j < ROWS - 1 ? hash(j, i) * 0.07 : 0), z);
			c.copy(TONES[j]!).multiplyScalar(1 + hash(i + 3, j + 5) * 0.3);
			col.push(c.r, c.g, c.b);
			if (i === n || j === ROWS - 1) continue;
			const a = i * ROWS + j;
			index.push(a, a + ROWS, a + 1, a + 1, a + ROWS, a + ROWS + 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	const face = new Mesh(geometry, materials.vertex);
	face.name = 'ebb:bank';
	face.receiveShadow = true;

	const p = new Parts(seed + 5);
	const rng = p.rng;
	const on = (x: number, u: number, out: number): Point => {
		const z = foot(x) + (lip(x) - foot(x)) * u;
		return [x, y(x, z), z + out];
	};
	for (let x = reach.x0 + 0.4; x < reach.x1; x += rng.range(0.5, 1.3)) {
		if (low.some((b) => Math.abs(x - b.x) < b.w / 2 + 0.4)) continue;
		// A root out of the lip, down over the face and back into the mud.
		if (rng.next() < 0.6) {
			const lean = rng.range(-0.55, 0.55);
			const pts = [on(x, 0.97, -0.05), on(x + lean * 0.3, 0.8, 0.12), on(x + lean * 0.7, 0.5, 0.14), on(x + lean, rng.range(0.12, 0.3), 0.02)];
			p.add(limb(pts, rng.range(0.045, 0.085), 0.015, 6, 5), { color: 0x4a3626, top: 0x8a6c4a });
			if (rng.next() < 0.5) p.add(limb([pts[1]!, on(x - lean * 0.6, 0.55, 0.1), on(x - lean, 0.3, 0.02)], 0.035, 0.01, 4, 4), { color: 0x4a3626, top: 0x7c6144 });
		}
		// Weed, limp down the face from the tide line.
		for (let k = 0; k < 4; k++) {
			const w = x + rng.range(-0.4, 0.4);
			const u = rng.range(0.66, 0.86);
			const sway = rng.range(-0.12, 0.12);
			p.add(frond([on(w, u, 0.05), on(w + sway, u - 0.2, 0.09), on(w + sway * 1.5, u - rng.range(0.34, 0.55), 0.05)], [0.06, 0.085, 0], [1, 0, 0], [0, 0, 1]), { color: 0x24401f, top: k % 2 ? 0x5f8236 : 0x426430, tint: 0.18 });
		}
		// Turf hanging over where the lip has gone from under it.
		for (let k = 0; k < 5; k++) {
			const w = x + rng.range(-0.5, 0.5);
			const [a, b, c] = on(w, 0.98, -0.03);
			const out = rng.range(0.1, 0.26);
			p.add(frond([[a, b, c], [a + rng.range(-0.08, 0.08), b + rng.range(0.1, 0.2), c + out * 0.6], [a + rng.range(-0.16, 0.16), b - rng.range(0.02, 0.2), c + out * 1.5]], [0.05, 0.05, 0], [1, 0, 0], [0, 0.6, 0.8]), { color: 0x355422, top: k % 2 ? 0x7c9a3c : 0x587a2e, tint: 0.18 });
		}
		if (rng.next() < 0.4) p.add(pebble(rng, rng.range(0.1, 0.22), 0.16, 6), { color: 0x4c5054, top: 0x8c9294, at: on(x + 0.3, rng.range(0.05, 0.3), 0.04) });
	}
	const grown = p.build('ebb:bank:roots', materials.vertex);
	const group = new Group();
	group.name = 'ebb:far-bank';
	group.add(face, grown);
	return {
		group,
		y,
		foot,
		dispose() {
			geometry.dispose();
			grown.geometry.dispose();
		},
	};
}

/** From the silt of the bed out over the turf: wet and dark, drying to earth. */
const SPREAD = [0x7a6a50, 0x57473a, 0x4a3b2c, 0x57462f, 0x6e5a3c].map((c) => new Color(c));
/** Metres onto the grass it reaches at most. */
const REACHES = 0.75;

/** The near side: mud the water leaves over the edge of the grass, in tongues, so that the bed doesn't end in a ruled line. Its own z starts at the bank. */
export function nearBank(reach: EbbReach, floor: (x: number, z: number) => number, seed: number): Mesh {
	const { rng } = new Parts(seed + 9);
	const tongue = (x: number) => REACHES * (0.12 + 0.88 * Math.max(0, patches(x, seed, seed + 3, 0.75) * 0.75 + patches(x, 40, seed + 4, 0.24) * 0.45 - 0.12));
	const n = Math.round((reach.x1 - reach.x0) / 0.2);
	const pos: number[] = [];
	const col: number[] = [];
	const index: number[] = [];
	const c = new Color();
	for (let i = 0; i <= n; i++) {
		const x = reach.x0 + (i / n) * (reach.x1 - reach.x0);
		const out = tongue(x);
		// Slumped into the bed as far again, further in some places than in others.
		const into = 0.18 + 0.95 * patches(x, 70, seed + 6, 0.6);
		for (const [j, [z, y]] of ([[-into, floor(x, reach.z1 - into) - 0.02], [-into * 0.6, floor(x, reach.z1 - into * 0.6) + 0.04], [0, 0.02], [out * 0.6, 0.035], [out, -0.02]] as const).entries()) {
			pos.push(x + (j % 4 ? rng.range(-0.06, 0.06) : 0), y + (j % 4 ? rng.range(-0.015, 0.015) : 0), z);
			c.copy(SPREAD[j]!).multiplyScalar(rng.range(0.86, 1.14));
			col.push(c.r, c.g, c.b);
			if (i === n || j === 4) continue;
			const a = i * 5 + j;
			index.push(a, a + 1, a + 5, a + 5, a + 1, a + 6);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geometry.setAttribute('color', new Float32BufferAttribute(col, 3));
	geometry.setIndex(index);
	geometry.computeVertexNormals();
	const mesh = new Mesh(geometry, materials.vertex);
	mesh.name = 'ebb:near-bank';
	mesh.receiveShadow = true;
	mesh.position.z = reach.z1;
	return mesh;
}
