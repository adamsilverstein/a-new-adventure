import { BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry } from 'three';
import { PALETTE } from '../palette';
import { lumpy, Parts, PROUD } from './parts';

const wrap = (name: string, parts: Parts): Group => {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	return g;
};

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
