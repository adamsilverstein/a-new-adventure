import { BoxGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, MeshStandardMaterial, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../palette';
import type { Footprint } from './nature';
import { lumpy, Parts, PROUD } from './parts';

const wrap = (name: string, parts: Parts): Group => {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	return g;
};

/** Glowing parts (shrine crystal, seal rune): shared, unlit-looking, and never shadowed. */
let glowMaterial: MeshStandardMaterial | null = null;
function glow(): MeshStandardMaterial {
	glowMaterial ??= new MeshStandardMaterial({ vertexColors: true, emissive: 0xffc070, emissiveIntensity: 0.8, roughness: 0.4, flatShading: true });
	return glowMaterial;
}

/** A standing stone, mossy on top (forest `pillar` blocks). */
export function standingStone({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	p.add(lumpy(new BoxGeometry(w * 0.9, h, d * 0.85, 2, 3, 2), 0.1, seed), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [0, h / 2, 0], rot: [0, (p.rng.next() - 0.5) * 0.4, (p.rng.next() - 0.5) * 0.08] });
	p.add(lumpy(new SphereGeometry(Math.max(w, d) * 0.5, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 1), { color: PALETTE.moss, top: PALETTE.leafLight, at: [0, h - 0.05, 0], scale: [1, 0.35, 1] });
	for (let i = 0; i < 3; i++) {
		const a = p.rng.next() * Math.PI * 2;
		p.add(lumpy(new IcosahedronGeometry(0.22, 0), 0.3, seed + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [Math.sin(a) * w * 0.55, 0.15, Math.cos(a) * d * 0.55] });
	}
	return wrap('kit:standing-stone', p);
}

/** A mossy rock outcrop filling a footprint (forest `wall` blocks). */
export function outcrop({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const n = Math.max(1, Math.round((w * d) / 2.5));
	p.add(lumpy(new DodecahedronGeometry(0.5, 1), 0.15, seed), { color: PALETTE.stoneDark, top: 0x9a9480, at: [0, h * 0.5, 0], scale: [w, h * 1.05, d] });
	// A moss cap on the crown only.
	p.add(lumpy(new SphereGeometry(0.5, 8, 3, 0, Math.PI * 2, 0, Math.PI / 3), 0.15, seed + 9), { color: PALETTE.moss, top: PALETTE.leafLight, at: [0, h * 0.62, 0], scale: [w * 0.85, h * 0.7, d * 0.85] });
	for (let i = 0; i < n; i++) {
		const x = (p.rng.next() - 0.5) * w * 0.7;
		const z = (p.rng.next() - 0.5) * d * 0.7;
		const s = 0.4 + p.rng.next() * 0.3;
		p.add(lumpy(new DodecahedronGeometry(0.5, 0), 0.2, seed + i * 3), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [x, h * s * 0.5, z], scale: [w * s, h * s, d * s] });
	}
	return wrap('kit:outcrop', p);
}

/** A plank footbridge or boardwalk filling a footprint, planks across the long side. */
export function planks({ w, d, h = 0.15, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const len = along ? w : d;
	const n = Math.max(2, Math.round(len / 0.32));
	for (let i = 0; i < n; i++) {
		const t = -len / 2 + (i + 0.5) * (len / n);
		const short = (along ? d : w) * (0.92 + p.rng.next() * 0.1);
		p.add(new BoxGeometry(along ? (len / n) * 0.88 : short, 0.08, along ? short : (len / n) * 0.88), {
			color: p.rng.next() < 0.5 ? PALETTE.timber : 0x8a5a36,
			top: PALETTE.moss,
			at: along ? [t, h - 0.04, 0] : [0, h - 0.04, t],
			rot: [0, (p.rng.next() - 0.5) * 0.08, 0],
		});
	}
	for (const s of [-1, 1]) {
		const o = (s * (along ? d : w)) / 2;
		p.add(new CylinderGeometry(0.06, 0.06, len, 6), { color: PALETTE.barkDark, at: along ? [0, h - 0.12, o] : [o, h - 0.12, 0], rot: along ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0] });
	}
	return wrap('kit:planks', p);
}

/** Pebbles and reeds round a water block, so the stream has banks. */
export function banks({ w, d, seed = 1 }: { w: number; d: number; seed?: number }): Group {
	const p = new Parts(seed);
	const per = (len: number) => Math.max(2, Math.round(len / 0.7));
	const edge = (x0: number, z0: number, x1: number, z1: number, count: number) => {
		for (let i = 0; i < count; i++) {
			const t = (i + p.rng.next()) / count;
			const x = x0 + (x1 - x0) * t;
			const z = z0 + (z1 - z0) * t;
			if (p.rng.next() < 0.65) {
				const s = 0.12 + p.rng.next() * 0.16;
				p.add(lumpy(new DodecahedronGeometry(s, 0), 0.2, seed + i), { color: PALETTE.stone, top: 0xc8bcae, at: [x, s * 0.4, z], scale: [1.3, 0.6, 1] });
			} else {
				for (let k = 0; k < 3; k++) {
					p.add(new ConeGeometry(0.03, 0.45 + p.rng.next() * 0.3, 3), { color: PALETTE.leafDark, top: PALETTE.meadow, at: [x + (k - 1) * 0.06, 0.25, z], rot: [(k - 1) * 0.2, 0, (k - 1) * 0.15] });
				}
			}
		}
	};
	edge(-w / 2, -d / 2, w / 2, -d / 2, per(w));
	edge(-w / 2, d / 2, w / 2, d / 2, per(w));
	edge(-w / 2, -d / 2, -w / 2, d / 2, per(d));
	edge(w / 2, -d / 2, w / 2, d / 2, per(d));
	return wrap('kit:banks', p);
}

export interface GlowPiece {
	group: Group;
	/** The glowing part, its own mesh so it can pulse. */
	glow: Group;
}

/** The forest shrine: a mossy stepped altar with an offering bowl and a glowing crystal above it. */
export function shrine({ seed = 1 }: { seed?: number } = {}): GlowPiece {
	const p = new Parts(seed);
	p.add(lumpy(new CylinderGeometry(0.85, 0.95, 0.25, 8), 0.04, seed), { color: PALETTE.stoneDark, top: PALETTE.moss, at: [0, 0.125, 0] });
	p.add(new CylinderGeometry(0.6, 0.7, 0.45, 8), { color: PALETTE.stone, top: 0xc8bcae, at: [0, 0.47, 0] });
	p.add(new CylinderGeometry(0.42, 0.26, 0.18, 10), { color: PALETTE.stone, at: [0, 0.78, 0] });
	p.add(new CylinderGeometry(0.36, 0.36, 0.03, 10), { color: PALETTE.water, at: [0, 0.86, 0] });
	// A ring of little mushrooms round the base.
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2;
		p.add(new CylinderGeometry(0.025, 0.03, 0.14, 5), { color: 0xf0e4c8, at: [Math.sin(a) * 1.05, 0.07, Math.cos(a) * 1.05] });
		p.add(new SphereGeometry(0.09, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), { color: PALETTE.mushroom, at: [Math.sin(a) * 1.05, 0.13, Math.cos(a) * 1.05] });
	}
	const group = wrap('kit:shrine', p);
	const g = new Parts(seed + 1);
	g.add(new OctahedronGeometry(0.22, 0), { color: 0xffd890, top: 0xfff4d0, scale: [1, 1.7, 1] });
	const glowGroup = new Group();
	glowGroup.name = 'glow';
	const mesh = g.build('kit:shrine:glow', glow());
	mesh.castShadow = false;
	glowGroup.add(mesh);
	glowGroup.position.y = 1.35;
	group.add(glowGroup);
	return { group, glow: glowGroup };
}

/** The family stash chest: old stone and iron, the crest on its lock plate facing +z. */
export function stashChest({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(lumpy(new BoxGeometry(1.3, 0.25, 0.9), 0.04, seed), { color: PALETTE.stoneDark, top: PALETTE.moss, at: [0, 0.125, 0] });
	p.add(new BoxGeometry(1.2, 0.5, 0.8), { color: 0x5a4e48, top: PALETTE.stone, at: [0, 0.5, 0] });
	// The lid's band stands clear of the upright bands it crosses (#442).
	p.add(new BoxGeometry(1.24, 0.12, 0.84 + 2 * PROUD), { color: PALETTE.iron, at: [0, 0.78, 0] });
	for (const x of [-0.42, 0.42]) p.add(new BoxGeometry(0.1, 0.52, 0.84), { color: PALETTE.iron, at: [x, 0.5, 0] });
	p.add(new CylinderGeometry(0.17, 0.17, 0.05, 6), { color: PALETTE.familyGold, at: [0, 0.52, 0.42], rot: [Math.PI / 2, 0, 0] });
	p.add(new BoxGeometry(0.08, 0.2, 0.03), { color: PALETTE.family, at: [0, 0.52, 0.45] });
	for (let i = 0; i < 4; i++) {
		const a = p.rng.next() * Math.PI * 2;
		p.add(lumpy(new IcosahedronGeometry(0.16, 0), 0.3, seed + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [Math.sin(a) * 0.7, 0.3, Math.cos(a) * 0.5] });
	}
	return wrap('kit:stash-chest', p);
}

/** The forest seal: a tall carved monolith with a glowing rune ring facing +z. */
export function sealStone({ seed = 1 }: { seed?: number } = {}): GlowPiece {
	const p = new Parts(seed);
	p.add(lumpy(new CylinderGeometry(1.0, 1.1, 0.3, 8), 0.05, seed), { color: PALETTE.stoneDark, top: PALETTE.moss, at: [0, 0.15, 0] });
	p.add(lumpy(new BoxGeometry(1.1, 2.6, 0.65, 1, 4, 1), 0.04, seed + 1), { color: 0x5a524c, top: PALETTE.stone, at: [0, 1.6, 0] });
	p.add(new ConeGeometry(0.62, 0.5, 4), { color: PALETTE.stone, at: [0, 3.15, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.6] });
	for (let k = 0; k < 4; k++) p.add(new BoxGeometry(0.7, 0.04, 0.02), { color: 0x2a2420, at: [0, 0.6 + k * 0.22, 0.335] });
	const group = wrap('kit:seal-stone', p);
	const g = new Parts(seed + 2);
	g.add(new TorusGeometry(0.3, 0.05, 4, 16), { color: 0xffd890 });
	g.add(new OctahedronGeometry(0.1, 0), { color: 0xfff4d0 });
	const glowGroup = new Group();
	glowGroup.name = 'glow';
	const mesh = g.build('kit:seal-stone:glow', glow());
	mesh.castShadow = false;
	glowGroup.add(mesh);
	glowGroup.position.set(0, 2.1, 0.36);
	group.add(glowGroup);
	return { group, glow: glowGroup };
}
