import { CylinderGeometry, Group, MeshStandardMaterial, TorusGeometry, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { addLichen, addMoss, addMossCap, addStone, addTuft, hewn, soup, Stone } from './carve';
import { Parts } from './parts';
import { piece } from './piece';
import { addToadstool } from './timber';

export interface GlowPiece {
	group: Group;
	/** The glowing part, its own mesh so it can pulse. */
	glow: Group;
}

/** Glowing parts (shrine crystal, seal rune): shared, unlit-looking, and never shadowed. */
let glowMaterial: MeshStandardMaterial | null = null;
function glowPart(p: Parts, name: string): Group {
	glowMaterial ??= new MeshStandardMaterial({ vertexColors: true, emissive: 0xffc070, emissiveIntensity: 0.8, roughness: 0.4, flatShading: true });
	const g = new Group();
	g.name = 'glow';
	const mesh = p.build(name, glowMaterial);
	mesh.castShadow = false;
	g.add(mesh);
	return g;
}

interface Course {
	count: number;
	/** Inner and outer radius, foot and top. */
	r0: number;
	r1: number;
	y0: number;
	y1: number;
	color: number;
	top: number;
	gap?: number;
	turn?: number;
	/** Lean of the outer face. */
	batter?: number;
}

/** A ring of cut blocks, each a little out of true with its neighbours. */
function addCourse(p: Parts, { count, r0, r1, y0, y1, color, top, gap = 0.012, turn = 0, batter = 0.1 }: Course): void {
	const half = Math.PI / count;
	for (let i = 0; i < count; i++) {
		const out = r1 * (0.97 + p.rng.next() * 0.05);
		const high = y1 - p.rng.next() * 0.02;
		// Cut facing +z, then turned into its place.
		const s = new Stone([-out, y0, r0 * Math.cos(half)], [out, high, out]);
		for (const x of [-1, 1]) s.cut(new Vector3(x * Math.cos(half), 0, -Math.sin(half)), -gap * (0.6 + p.rng.next()));
		s.cut(new Vector3(0, batter, 1), out * (0.96 + p.rng.next() * 0.03) + batter * y0);
		s.chip(p.rng, 0.022, 0.7);
		addStone(p, s, { color, top, rot: [0, turn + i * half * 2, 0] }, (n) => n.z < -0.9);
	}
}

/** The forest shrine: a mossy stepped altar of cut blocks, an offering bowl of water and a glowing crystal above it. */
export function shrine({ seed = 1 }: { seed?: number } = {}): GlowPiece {
	const p = new Parts(seed);
	const { rng } = p;
	addCourse(p, { count: 9, r0: 0.5, r1: 0.95, y0: -0.03, y1: 0.24, color: PALETTE.stoneDark, top: 0x8f8a72, turn: rng.next(), gap: 0.018 });
	addCourse(p, { count: 7, r0: 0.3, r1: 0.7, y0: 0.23, y1: 0.68, color: 0x857b72, top: 0xb8ab9a, turn: rng.next(), batter: 0.2 });
	// Dark between the blocks.
	p.add(new CylinderGeometry(0.5, 0.86, 0.6, 9, 1, true), { color: 0x2a2622, top: 0x3a342e, at: [0, 0.3, 0] });
	// The bowl: a foot, a swelling side with a carved band, a thick chipped lip.
	const sides = 12;
	const profile = [[0.24, 0.64], [0.3, 0.7], [0.41, 0.8], [0.45, 0.88], [0.37, 0.89], [0.33, 0.82]] as const;
	const lip = Array.from({ length: sides }, () => 0.97 + rng.next() * 0.05);
	const spot = (k: number, j: number) => {
		const a = ((k % sides) / sides) * Math.PI * 2;
		const [r, y] = profile[j]!;
		return [Math.sin(a) * r * lip[k % sides]!, y, Math.cos(a) * r * lip[k % sides]!];
	};
	for (let j = 0; j < profile.length - 1; j++) {
		const tris: number[] = [];
		for (let k = 0; k < sides; k++) tris.push(...spot(k, j), ...spot(k + 1, j), ...spot(k + 1, j + 1), ...spot(k, j), ...spot(k + 1, j + 1), ...spot(k, j + 1));
		p.add(soup(tris), { color: [0x7a7068, 0x8c8278, 0xa2968a, 0xcabfae, 0x7e746a][j]!, tint: 0.08 });
	}
	for (let k = 0; k < sides; k += 2) {
		const a = ((k + 0.5) / sides) * Math.PI * 2;
		addStone(p, new Stone([-0.045, 0, -0.02], [0.045, 0.07, 0.02]).cut(new Vector3(1, 1.2, 0), 0.075).cut(new Vector3(-1, 1.2, 0), 0.075), { color: 0xb8ab9a, top: 0xd4c8b4, at: [Math.sin(a) * 0.4, 0.755, Math.cos(a) * 0.4], rot: [0.75, a, 0] });
	}
	p.add(new CylinderGeometry(0.35, 0.35, 0.02, 12), { color: PALETTE.water, at: [0, 0.85, 0], tint: 0.03 });
	// Moss lies over the lower step and creeps onto the next.
	const steps = (x: number, z: number) => {
		const r = Math.hypot(x, z);
		return r < 0.62 ? 0.67 : r < 0.92 ? 0.235 : 0;
	};
	for (const [a, r, rx] of [[2.4, 0.79, 0.24], [4.1, 0.8, 0.2], [5.6, 0.79, 0.22], [0.75, 0.8, 0.17]] as const) addMoss(p, (x, z) => Math.min(0.24, steps(x, z)), { x: Math.sin(a) * r, z: Math.cos(a) * r, rx, rz: rx * 0.8, thick: 0.03, drop: 0.05 });
	addMoss(p, steps, { x: -0.36, z: -0.4, rx: 0.17, rz: 0.13, thick: 0.03, drop: 0.1 });
	// A fairy ring round the foot.
	for (let i = 0; i < 9; i++) {
		const a = ((i + (rng.next() - 0.5) * 0.3) / 9) * Math.PI * 2;
		const r = 1.05 + rng.next() * 0.05;
		addToadstool(p, [Math.sin(a) * r, 0, Math.cos(a) * r], 0.065 + rng.next() * 0.045, 0.08 + rng.next() * 0.06, { lean: (rng.next() - 0.5) * 0.25, spots: 3 });
		if (i % 3 === 0) addTuft(p, Math.sin(a + 0.3) * 1.02, Math.cos(a + 0.3) * 1.02, 0.2, 3);
	}
	const group = piece('kit:shrine', p);
	// The crystal: a six-sided shaft pointed at both ends, two shards beside it.
	const g = new Parts(seed + 1);
	for (const [x, y, z, r, half, lean] of [[0, 0, 0, 0.15, 0.37, 0], [0.17, -0.1, 0.03, 0.055, 0.15, -0.3], [-0.16, -0.05, -0.04, 0.065, 0.18, 0.28]] as const) {
		const ring = (k: number, h: number) => [Math.sin((k / 6) * Math.PI * 2) * r, h, Math.cos((k / 6) * Math.PI * 2) * r];
		const tris: number[] = [];
		for (let k = 0; k < 6; k++) {
			tris.push(...ring(k, half * 0.35), ...ring(k + 1, half * 0.35), 0, half, 0);
			tris.push(...ring(k, -half * 0.25), ...ring(k + 1, half * 0.35), ...ring(k, half * 0.35), ...ring(k, -half * 0.25), ...ring(k + 1, -half * 0.25), ...ring(k + 1, half * 0.35));
			tris.push(...ring(k + 1, -half * 0.25), ...ring(k, -half * 0.25), 0, -half, 0);
		}
		g.add(soup(tris), { color: 0xffd890, top: 0xfff4d0, at: [x, y, z], rot: [0, 0.3, lean], tint: 0.1 });
	}
	const glow = glowPart(g, 'kit:shrine:glow');
	glow.position.y = 1.35;
	group.add(glow);
	return { group, glow };
}

/** Strokes of the seal's inscription, in cells across a line: x0, y0, x1, y1 in the cell. */
const LETTERS = [
	[[0.2, 0, 0.2, 1], [0.32, 1, 0.8, 0.6]],
	[[0.15, 0, 0.45, 1], [0.85, 0, 0.58, 0.95]],
	[[0.5, 0, 0.5, 1], [0.62, 0.55, 0.9, 0.95], [0.38, 0.55, 0.1, 0.95]],
	[[0.2, 0, 0.2, 1], [0.8, 0, 0.8, 1], [0.3, 0.7, 0.7, 0.3]],
	[[0.2, 0.5, 0.75, 1], [0.2, 0.42, 0.75, 0]],
] as const;

/** Its front face, where the rune and the inscription sit. */
const SEAL_FACE = 0.325;

/** The forest seal: a tall carved monolith on a ring of blocks, with a glowing rune ring facing +z. */
export function sealStone({ seed = 1 }: { seed?: number } = {}): GlowPiece {
	const p = new Parts(seed);
	const { rng } = p;
	addCourse(p, { count: 9, r0: 0.4, r1: 1.1, y0: -0.03, y1: 0.18, color: PALETTE.stoneDark, top: 0x86846a, turn: 0.2, gap: 0.02 });
	addCourse(p, { count: 8, r0: 0.3, r1: 0.86, y0: 0.17, y1: 0.34, color: 0x625a54, top: 0x9a9080, turn: 0.5, gap: 0.016 });
	p.add(new CylinderGeometry(0.7, 1, 0.3, 9), { color: 0x2a2622, at: [0, 0.14, 0] });
	const s = new Stone([-0.6, 0.3, -SEAL_FACE], [0.6, 3.36, SEAL_FACE]);
	for (const x of [-1, 1]) {
		s.cut(new Vector3(x, 0.05, 0), 0.57 + 0.05 * 0.8);
		s.cut(new Vector3(x * 0.62, 1, 0), 3.36);
		// The gable's points broken off, unevenly.
		s.cut(new Vector3(x, 0.5, 0.05), 0.5 * 2.72 + 0.5 + rng.next() * 0.06);
	}
	s.cut(new Vector3(0.5, 0.75, 0.35), 0.75 * 2.95 + 0.27);
	s.cut(new Vector3(0, 0.3, -1), SEAL_FACE + 0.55);
	s.chip(rng, 0.045, 1);
	addStone(p, s, { color: 0x544c47, top: 0xa0968a, tint: 0.05 });
	addLichen(p, s, 9, 0.06, { clear: true });
	// Cracks run up the flanks, clear of the carving.
	for (const [x, y, dir] of [[-0.44, 1.5, 1], [0.43, 2.55, -1]] as const) {
		const tris: number[] = [];
		const line = [[x, y], [x + dir * 0.05, y - 0.2], [x - dir * 0.01, y - 0.42], [x + dir * 0.03, y - 0.62]] as const;
		line.slice(0, -1).forEach(([ax, ay], i) => {
			const [bx, by] = line[i + 1]!;
			const wide = 0.014 * (1 - i / 4);
			const z = SEAL_FACE + 0.008;
			tris.push(ax - wide, ay, z, bx - wide * 0.7, by, z, bx + wide * 0.7, by, z, ax - wide, ay, z, bx + wide * 0.7, by, z, ax + wide, ay, z);
		});
		p.add(soup(tris), { color: 0x24201c, tint: 0 });
	}
	// A raised carved band for the rune to sit in, notched at the quarters.
	p.add(new TorusGeometry(0.44, 0.032, 4, 20), { color: 0x8a8076, top: 0xb4a898, at: [0, 2.1, SEAL_FACE] });
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
		addStone(p, new Stone([-0.045, -0.06, 0], [0.045, 0.06, 0.055]).chip(rng, 0.014, 1), { color: 0x9a9084, top: 0xc0b4a2, at: [Math.sin(a) * 0.44, 2.1 + Math.cos(a) * 0.44, SEAL_FACE - 0.005], rot: [0, 0, -a] });
	}
	// Three lines of an old inscription under it.
	for (let row = 0; row < 3; row++) {
		for (let c = 0; c < 5; c++) {
			const strokes = LETTERS[(row * 2 + c * 3 + Math.floor(rng.next() * 2)) % LETTERS.length]!;
			const x = -0.35 + c * 0.144;
			const y = 1.22 - row * 0.27;
			for (const [k, [ax, ay, bx, by]] of strokes.entries()) {
				const [x0, y0, x1, y1] = [x + ax * 0.115, y + ay * 0.17, x + bx * 0.115, y + by * 0.17];
				const l = Math.hypot(x1 - x0, y1 - y0);
				const [ox, oy] = [((y1 - y0) / l) * 0.011, (-(x1 - x0) / l) * 0.011];
				// Strokes cross, so each lies a little over the last.
				const z = SEAL_FACE + 0.008 + k * 0.002;
				p.add(soup([x0 - ox, y0 - oy, z, x0 + ox, y0 + oy, z, x1 + ox, y1 + oy, z, x0 - ox, y0 - oy, z, x1 + ox, y1 + oy, z, x1 - ox, y1 - oy, z]), { color: 0x1e1a16, tint: 0 });
			}
		}
	}
	addMossCap(p, s, { x: -0.16, z: -0.02, rx: 0.36, rz: 0.3, thick: 0.05, drop: 0.3 });
	const ledge = (x: number, z: number) => {
		const r = Math.hypot(x, z);
		return r < 0.84 ? 0.335 : r < 1.06 ? 0.175 : 0;
	};
	for (const [a, r, k] of [[0.6, 0.7, 0.24], [2.2, 0.72, 0.26], [3.7, 0.9, 0.24], [5.4, 0.8, 0.3]] as const) addMoss(p, ledge, { x: Math.sin(a) * r, z: Math.cos(a) * r, rx: k, rz: k * 0.7, thick: 0.03, drop: 0.05, spokes: 12 });
	for (let i = 0; i < 6; i++) {
		const a = i * 1.05 + rng.next() * 0.5;
		const r = 0.14 + rng.next() * 0.08;
		if (i % 2) addStone(p, hewn(rng, { w: r * 2, d: r * 1.6, h: r * 1.2, sides: 6, shoulders: 3, chips: 0.3 }), { color: PALETTE.stoneDark, top: 0x98987c, at: [Math.sin(a) * 1.14, 0, Math.cos(a) * 1.14] });
		addTuft(p, Math.sin(a + 0.2) * 1.13, Math.cos(a + 0.2) * 1.13, 0.27, 4);
	}
	const group = piece('kit:seal-stone', p);
	const g = new Parts(seed + 2);
	g.add(new TorusGeometry(0.3, 0.05, 4, 24), { color: 0xffd890, tint: 0.08 });
	// A four-pointed star in the ring, its long points up and down.
	const star: number[] = [];
	for (let k = 0; k < 8; k++) {
		const at = (i: number) => {
			const r = i % 2 ? 0.055 : i % 4 ? 0.15 : 0.21;
			return [Math.sin((i / 8) * Math.PI * 2) * r, Math.cos((i / 8) * Math.PI * 2) * r, 0];
		};
		star.push(0, 0, 0.05, ...at(k + 1), ...at(k));
	}
	g.add(soup(star), { color: 0xfff4d0, tint: 0.08 });
	const glow = glowPart(g, 'kit:seal-stone:glow');
	glow.position.set(0, 2.1, 0.36);
	group.add(glow);
	return { group, glow };
}
