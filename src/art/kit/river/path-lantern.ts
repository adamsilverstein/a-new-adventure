import { BoxGeometry, ConeGeometry, type Group } from 'three';
import { parts, wrap } from './common';

/** A low iron lantern on a flat stone, square and roofed: set down by hand beside the path, not hung from a post. */
export function pathLantern(seed = 1): Group {
	const p = parts(seed);
	const IRON = 0x1c1a22;
	p.add(new BoxGeometry(0.62, 0.14, 0.56), { color: 0x4a4c5a, top: 0x8a90a4, tint: 0.1, at: [0, 0.07, 0] });
	p.add(new BoxGeometry(0.4, 0.05, 0.4), { color: IRON, at: [0, 0.165, 0] });
	for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(new BoxGeometry(0.035, 0.36, 0.035), { color: IRON, at: [x * 0.155, 0.36, z * 0.155] });
	p.add(new BoxGeometry(0.44, 0.04, 0.44), { color: IRON, at: [0, 0.55, 0] });
	p.add(new ConeGeometry(0.3, 0.2, 4).rotateY(Math.PI / 4), { color: IRON, top: 0x4a4658, at: [0, 0.67, 0] });
	p.add(new BoxGeometry(0.05, 0.1, 0.05), { color: IRON, at: [0, 0.81, 0] });
	return wrap('kit:path-lantern', p);
}
