import { type BufferGeometry, CylinderGeometry, type Group } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addStone, hewn } from './carve';
import { hoop } from './joinery';
import { Parts, shape } from './parts';
import { piece } from './piece';

/** Where the light hangs on a lantern post `h` tall, in the piece's own space. */
export const lanternAt = (h = 1.7): { x: number; y: number; z: number } => ({ x: 0.26, y: h - 0.27, z: 0 });

/**
 * A lantern on a crooked post: a hewn pole wedged with stones, an iron arm and
 * a caged lamp under a little hat. The lit glass is `lanternGlass`, drawn by
 * the caller, who picks its brightness.
 */
export function lanternPost({ h = 1.7, seed = 1 }: { h?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const lamp = lanternAt(h);
	const wood = { color: PALETTE.timberDark, top: 0x8a5a36, tint: 0.14 };
	p.add(tapered([[0, 0, 0], [-0.02, h * 0.4, 0.012], [0.015, h * 0.75, 0], [0, h + 0.1, 0]], 0.075, 0.05, 4, 6), wood);
	// The arm, braced from below.
	p.add(tapered([[-0.05, h, 0], [0.14, h + 0.045, 0], [lamp.x + 0.05, h + 0.02, 0]], 0.03, 0.02, 3, 5), wood);
	p.add(tapered([[0.02, h - 0.24, 0], [0.09, h - 0.08, 0], [0.17, h + 0.03, 0]], 0.02, 0.016, 2, 4), wood);
	p.add(hoop(0.066, h - 0.02, 0.05, 0.012, 6), { color: PALETTE.iron, tint: 0.1 });
	const iron = { color: 0x2c2828, top: 0x6a6466 };
	p.add(new CylinderGeometry(0.008, 0.008, 0.1, 4), { ...iron, at: [lamp.x, lamp.y + 0.22, 0] });
	p.add(new CylinderGeometry(0.02, 0.12, 0.09, 6), { ...iron, at: [lamp.x, lamp.y + 0.14, 0] });
	p.add(new CylinderGeometry(0.095, 0.08, 0.035, 6), { ...iron, at: [lamp.x, lamp.y - 0.11, 0] });
	for (let i = 0; i < 4; i++) {
		const a = (i / 4 + 0.125) * Math.PI * 2;
		p.add(new CylinderGeometry(0.008, 0.008, 0.22, 3), { ...iron, at: [lamp.x + Math.sin(a) * 0.082, lamp.y, Math.cos(a) * 0.082] });
	}
	for (let i = 0; i < 4; i++) {
		const a = ((i + rng.next() * 0.3) / 4) * Math.PI * 2;
		addStone(p, hewn(rng, { w: 0.15, d: 0.12, h: 0.08 + rng.next() * 0.05, sides: 4, shoulders: 1, chips: 0 }), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1], rot: [0, a, 0] });
	}
	return piece('kit:lantern-post', p);
}

/** The lit glass inside the cage. */
export const lanternGlass = (): BufferGeometry => shape('lantern:glass', () => new CylinderGeometry(0.07, 0.062, 0.18, 6));
