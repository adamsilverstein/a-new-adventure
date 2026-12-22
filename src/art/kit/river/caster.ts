import { CylinderGeometry, Group, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { spike } from '../../creatures/loft';
import { folded, type Point, tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import { lumpy, Parts } from '../parts';
import { RIVER } from './common';

const THATCH = 0xc8a050;
const THATCH_DARK = 0x8a6a30;

export interface CasterPiece {
	group: Group;
	/** Empty anchor between the hands, where enemies/ grows its charging orb. */
	orb: Group;
}

const ROBE = 0x2e3a24;
const ROBE_TOP = 0x5a7240;
const REED = 0x4e6628;
const SKIN = 0x7a8a68;
const SHADE = 0x0c120e;
const EYE = 0xd8f0e0;

/** Robe outline as [radius, y], hem first. */
const SKIRT: [number, number][] = [[0.42, 0.03], [0.35, 0.35], [0.27, 0.7], [0.21, 0.95], [0.23, 1.2], [0.12, 1.4]];

/**
 * The reed-caster, the river's perched caster: a hooded figure in a thatch
 * cloak of river reeds with a crooked staff and a lantern of glow-worms, about
 * 1.9 m. One merged mesh, so enemies/ can outline it and flash it as it does the
 * other casters; the tells (red flash, growing orb, closing ring) stay enemies/'
 * and read the same. Feet at the origin, facing +z.
 */
export function reedCaster({ seed = 1 }: { seed?: number } = {}): CasterPiece {
	const p = new Parts(seed);
	const rng = p.rng;
	p.add(folded(SKIRT, 8, 0.13, 0.1), { color: ROBE, top: ROBE_TOP });
	p.add(folded([[0.36, 0.01], [0.28, 0.4]], 8, 0.08), { color: SHADE });
	// Three courses of reeds laid like thatch, open in front for the hands.
	for (const [n, y, r, len, open] of [[17, 0.86, 0.25, 0.66, 0.8], [15, 1.14, 0.24, 0.52, 0.72], [13, 1.36, 0.14, 0.4, 0.9]] as const) {
		for (let i = 0; i < n; i++) {
			const a = ((i + 0.5) / n) * Math.PI * 2;
			if (Math.cos(a) > open) continue;
			const root: Point = [Math.sin(a) * r, y, Math.cos(a) * r];
			p.add(...spike(root, [Math.sin(a) * 0.42, -1, Math.cos(a) * 0.42], len * (0.85 + rng.next() * 0.3), 0.07, REED, RIVER.reedTop, 0.45));
		}
		// The cord each course is tied on with.
		p.add(new TorusGeometry(r + 0.045, 0.018, 4, 12), { color: RIVER.rope, at: [0, y - 0.05, 0], rot: [Math.PI / 2, 0, 0], tint: 0.12 });
	}
	// Stray stems and two cattails standing up behind the shoulders.
	for (let i = 0; i < 5; i++) p.add(...spike([(i - 2) * 0.08, 1.3, -0.16], [(i - 2) * 0.22, 1, -0.35], 0.5 + (i % 2) * 0.14, 0.022, RIVER.reed, RIVER.reedTop, 0.5));
	for (const s of [-1, 1]) {
		p.add(tapered([[s * 0.12, 1.3, -0.17], [s * 0.22, 1.86, -0.32]], 0.011, 0.009, 1, 4), { color: RIVER.reed, top: RIVER.reedTop });
		p.add(new CylinderGeometry(0.03, 0.03, 0.15, 6), { color: RIVER.cattail, top: 0x8a5a34, at: [s * 0.228, 1.9, -0.33], rot: [-0.25, 0, -s * 0.17] });
	}
	// Hood: a cowl with a drooping point and a reed fringe round a dark face with two pale eyes.
	p.add(lumpy(new IcosahedronGeometry(0.25, 1), 0.04, seed), { color: ROBE, top: ROBE_TOP, at: [0, 1.54, -0.03], scale: [0.95, 1.05, 1] });
	p.add(tapered([[0, 1.64, -0.05], [0, 1.84, -0.11], [0, 1.88, -0.27], [0.03, 1.77, -0.38]], 0.18, 0.015, 5, 7), { color: ROBE, top: ROBE_TOP });
	p.add(new TorusGeometry(0.17, 0.04, 5, 12), { color: REED, top: RIVER.reedTop, at: [0, 1.53, 0.15], rot: [-0.18, 0, 0], scale: [0.95, 1.15, 1] });
	p.add(new SphereGeometry(0.17, 9, 6), { color: SHADE, tint: 0, at: [0, 1.52, 0.12], scale: [0.95, 1.1, 0.6] });
	for (const s of [-1, 1]) p.add(new OctahedronGeometry(0.036, 1), { color: EYE, tint: 0, at: [s * 0.065, 1.55, 0.215], rot: [0, 0, s * 0.35], scale: [1.35, 0.75, 0.7] });
	for (let i = 0; i < 9; i++) {
		const a = (i / 8 - 0.5) * 2.6;
		p.add(...spike([Math.sin(a) * 0.16, 1.53 + Math.cos(a) * 0.19, 0.17 - Math.cos(a) * 0.035], [Math.sin(a), Math.cos(a) * 0.8, 0.6], 0.14, 0.03, REED, RIVER.reedTop, 0.5));
	}
	// Wide sleeves, dark inside, and webbed fingers cupped to the orb.
	for (const s of [-1, 1]) {
		p.add(tapered([[s * 0.22, 1.24, 0.02], [s * 0.32, 1.1, 0.2], [s * 0.25, 1.07, 0.44]], 0.09, 0.135, 4, 8), { color: ROBE, top: ROBE_TOP });
		p.add(new CylinderGeometry(0.115, 0.115, 0.01, 8), { color: SHADE, at: [s * 0.252, 1.07, 0.42], rot: [1.5, 0, s * 0.25] });
		p.add(new TorusGeometry(0.132, 0.017, 4, 10), { color: RIVER.rope, at: [s * 0.25, 1.07, 0.44], rot: [0, -s * 0.28, 0] });
		p.add(tapered([[s * 0.25, 1.07, 0.38], [s * 0.225, 1.08, 0.6]], 0.045, 0.05, 1, 6), { color: SKIN });
		for (let i = 0; i < 3; i++) {
			const y = 1.03 + i * 0.05;
			p.add(tapered([[s * 0.225, y, 0.58], [s * 0.245, y + (i - 1) * 0.04, 0.7], [s * 0.17, y + (i - 1) * 0.055, 0.79]], 0.021, 0.007, 3, 4), { color: SKIN, top: 0xa8b890 });
		}
	}
	// Rope belt with an end hanging, a string of snail shells and a creel.
	p.add(new TorusGeometry(0.235, 0.026, 4, 14), { color: RIVER.rope, at: [0, 0.93, 0], rot: [Math.PI / 2, 0, 0], tint: 0.12 });
	p.add(tapered([[0.07, 0.92, 0.23], [0.08, 0.76, 0.3], [0.07, 0.6, 0.33]], 0.017, 0.02, 3, 4), { color: RIVER.rope });
	for (let i = 0; i < 3; i++) p.add(new TorusGeometry(0.03, 0.02, 4, 7), { color: 0xa87850, top: 0xe8d0a0, at: [-0.05 - i * 0.075, 0.86 - (i % 2) * 0.03, 0.27 - i * 0.02], rot: [0, -i * 0.35, 0] });
	p.add(new CylinderGeometry(0.1, 0.075, 0.17, 8), { color: THATCH_DARK, top: THATCH, at: [0.31, 0.78, 0.1], rot: [0, 0, 0.15], tint: 0.16 });
	p.add(new CylinderGeometry(0.105, 0.105, 0.025, 8), { color: THATCH_DARK, at: [0.297, 0.87, 0.1], rot: [0, 0, 0.15] });
	// The staff: three stems twisted together, crooked at the top, with a lantern of glow-worms in the crook.
	const staff: Point[] = [[-0.42, 0, 0.27], [-0.44, 0.7, 0.24], [-0.4, 1.4, 0.27], [-0.44, 1.95, 0.25], [-0.36, 2.14, 0.27], [-0.24, 2.08, 0.29], [-0.24, 1.97, 0.3]];
	p.add(tapered(staff, 0.036, 0.018, 12, 5), { color: 0x5a4a28, top: 0xa89a58 });
	for (const y of [0.55, 1.22, 1.72]) for (let i = 0; i < 2; i++) p.add(new TorusGeometry(0.038, 0.013, 3, 7), { color: RIVER.rope, at: [-0.425, y + i * 0.03, 0.255], rot: [Math.PI / 2, 0, 0] });
	for (let i = 0; i < 4; i++) p.add(...spike([-0.43, 1.86, 0.25], [(i - 1.5) * 0.7 - 0.3, 0.6, (i % 2) * 0.7 - 0.35], 0.28, 0.034, RIVER.reed, RIVER.reedTop, 0.35));
	p.add(new IcosahedronGeometry(0.05, 0), { color: 0xc8f088, top: 0xf0ffc8, tint: 0, at: [-0.24, 1.88, 0.3] });
	for (const y of [1.945, 1.815]) p.add(new CylinderGeometry(0.035, 0.045, 0.02, 6), { color: PALETTE.barkDark, at: [-0.24, y, 0.3] });
	for (let i = 0; i < 3; i++) p.add(new CylinderGeometry(0.006, 0.006, 0.13, 3), { color: PALETTE.barkDark, at: [-0.24 + Math.sin(i * 2.1) * 0.05, 1.88, 0.3 + Math.cos(i * 2.1) * 0.05] });

	const group = new Group();
	group.name = 'kit:reed-caster';
	group.add(p.build('kit:reed-caster:mesh'));
	const orb = new Group();
	orb.name = 'orb';
	orb.position.set(0, 1.12, 0.72);
	group.add(orb);
	return { group, orb };
}
