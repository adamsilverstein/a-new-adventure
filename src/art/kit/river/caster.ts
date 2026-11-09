import { ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { lumpy, Parts } from '../parts';
import { RIVER } from './common';

export interface CasterPiece {
	group: Group;
	/** Empty anchor between the hands, where enemies/ grows its charging orb. */
	orb: Group;
}

/**
 * The reed-caster, the river's perched caster: a hooded figure in a cloak of
 * bundled reeds with a crooked reed staff, about 1.75 m. One merged mesh, so
 * enemies/ can outline it and flash it as it does the greybox caster; the
 * tells (red flash, growing orb, closing ring) stay enemies/' and read the
 * same. Feet at the origin, facing +z.
 */
export function reedCaster({ seed = 1 }: { seed?: number } = {}): CasterPiece {
	const p = new Parts(seed);
	// Robe: a dark bell with reed bundles standing proud of it like a thatch cloak.
	p.add(new ConeGeometry(0.46, 1.35, 9), { color: 0x2e3a24, top: RIVER.reed, at: [0, 0.68, 0] });
	const strands = 16;
	for (let i = 0; i < strands; i++) {
		const a = (i / strands) * Math.PI * 2;
		if (Math.cos(a) > 0.75) continue; // leave the front open for the hands
		const len = 1.1 + p.rng.next() * 0.45;
		p.add(new ConeGeometry(0.06, len, 3, 1, true), {
			color: 0x3e4a26,
			top: RIVER.reedTop,
			at: [Math.sin(a) * 0.36, len / 2 + 0.15, Math.cos(a) * 0.36],
			rot: [Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22],
		});
	}
	p.add(new TorusGeometry(0.3, 0.05, 4, 10), { color: RIVER.rope, at: [0, 0.95, 0], rot: [Math.PI / 2, 0, 0] });
	// Hood with a dark face and two pale eyes.
	p.add(lumpy(new ConeGeometry(0.3, 0.62, 7), 0.06, seed), { color: 0x2e3a24, top: RIVER.reed, at: [0, 1.62, -0.02], rot: [-0.25, 0, 0] });
	p.add(new SphereGeometry(0.2, 7, 5), { color: 0x0e1210, at: [0, 1.48, 0.1], scale: [1, 1, 0.7] });
	for (const sx of [-1, 1]) p.add(new OctahedronGeometry(0.035, 0), { color: 0xd8f0e0, at: [sx * 0.07, 1.5, 0.24] });
	// Sleeves reaching forward to cup the orb.
	for (const sx of [-1, 1]) {
		p.add(new ConeGeometry(0.12, 0.6, 5, 1, true), { color: 0x2e3a24, top: RIVER.reed, at: [sx * 0.22, 1.18, 0.3], rot: [-1.25, 0, sx * 0.2] });
		p.add(new IcosahedronGeometry(0.07, 0), { color: 0x6a7a5a, at: [sx * 0.16, 1.12, 0.58] });
	}
	// The reed staff, with a crook, in the right hand.
	p.add(new CylinderGeometry(0.03, 0.035, 2.0, 5), { color: 0x6a5a30, top: RIVER.reedTop, at: [-0.42, 1.0, 0.25] });
	p.add(new TorusGeometry(0.11, 0.025, 4, 8, Math.PI * 1.2), { color: RIVER.reedTop, at: [-0.33, 2.0, 0.25], rot: [0, 0, 0.3] });
	for (let i = 0; i < 3; i++) p.add(new ConeGeometry(0.04, 0.3, 3, 1, true), { color: RIVER.reed, top: RIVER.reedTop, at: [-0.42 + (i - 1) * 0.05, 1.85, 0.25], rot: [0, 0, (i - 1) * 0.4] });
	const group = new Group();
	group.name = 'kit:reed-caster';
	group.add(p.build('kit:reed-caster:mesh'));
	const orb = new Group();
	orb.name = 'orb';
	orb.position.set(0, 1.12, 0.72);
	group.add(orb);
	return { group, orb };
}
