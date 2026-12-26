import type { Group } from 'three';
import { BoxGeometry } from 'three';
import { PALETTE } from '../../palette';
import { batten, beam, cutout } from '../buildings/shapes';
import type { Footprint } from '../nature';
import { stud } from '../joinery';
import { parts, wrap } from './common';
import { block } from './joinery';

const IRON = { color: 0x35322f, top: 0x6c6862, tint: 0.08 };

/**
 * The castle's portcullis, down: an iron-shod timber grid with its spikes in the sill, and the oak gates
 * shut behind it, so it never looks like a way through. Front faces +z. The grid stands 8 cm back from
 * the front, where guardian/ lights the gate's bars once the river seal breaks.
 */
export function portcullis({ w, d, h, seed = 1 }: Footprint): Group {
	const p = parts(seed);
	const { rng } = p;
	const jamb = 0.24;
	const lintel = 0.3;
	const inner = w - 2 * jamb;
	const top = h - lintel;
	const face = d / 2 - 0.085;
	// The gates: solid, boarded, meeting in the middle.
	const back = -d / 2;
	p.add(new BoxGeometry(w - 0.04, h - 0.05, d * 0.4), { color: 0x1c1410, at: [0, (h - 0.05) / 2, back + d * 0.2] });
	const boards = Math.round(inner / 0.3);
	for (let i = 0; i < boards; i++) {
		const bw = inner / boards;
		p.add(batten(rng, bw - 0.016, top, 0.03, 0.006), { color: 0x3e2817, top: 0x6a4628, tint: 0.14, at: [-inner / 2 + (i + 0.5) * bw, top / 2, back + d * 0.4] });
	}
	for (const y of [0.5, top - 0.5]) p.add(batten(rng, inner, 0.11, 0.045, 0.006), { ...IRON, at: [0, y, back + d * 0.4] });

	// The grid, uprights before rails, a rivet wherever they cross.
	const ups = Math.round(inner / 0.46);
	const rails = Math.round((top - 0.4) / 0.5);
	const upX = (i: number) => -inner / 2 + ((i + 0.5) * inner) / ups;
	const railY = (j: number) => 0.5 + (j * (top - 0.65)) / (rails - 1);
	for (let j = 0; j < rails; j++) p.add(beam(rng, inner + 0.04, 0.11, 0.07, 0.006), { color: 0x6a4426, top: 0xa87444, tint: 0.1, at: [0, railY(j), face - 0.105] });
	for (let i = 0; i < ups; i++) {
		p.add(beam(rng, 0.12, top - 0.24, 0.07, 0.006), { color: 0x6e4728, top: 0xb07c4a, tint: 0.1, at: [upX(i), 0.24 + (top - 0.24) / 2, face - 0.05] });
		// Iron shoe and spike, its point in the sill.
		p.add(cutout([[-0.075, 0.42], [-0.075, 0.2], [0, 0.03], [0.075, 0.2], [0.075, 0.42]], 0.09), { ...IRON, at: [upX(i), 0, face - 0.05] });
		for (let j = 0; j < rails; j++) {
			// Just proud of the shoe, which the lowest plate laps.
			p.add(cutout([[-0.085, 0], [0, -0.085], [0.085, 0], [0, 0.085]], 0.014), { ...IRON, at: [upX(i), railY(j), face - 0.009] });
			p.add(stud(0.026), { color: 0xa8a298, at: [upX(i), railY(j), face - 0.008] });
		}
	}

	// Jambs, lintel and sill in dressed stone, filling the block to its edges.
	const STONE = [PALETTE.stone, 0xa09078, 0xb4a48a];
	const courses = 6;
	for (const s of [-1, 1]) {
		for (let k = 0; k < courses; k++) {
			const ch = top / courses;
			p.add(block(rng, jamb, ch - 0.012, d, 0.02), { color: PALETTE.stoneDark, top: STONE[(k + (s > 0 ? 1 : 0)) % 3]!, tint: 0.08, at: [s * (w / 2 - jamb / 2), k * ch, 0] });
		}
	}
	const vous = 7;
	for (let i = 0; i < vous; i++) {
		const vw = w / vous;
		const key = i === (vous - 1) / 2;
		p.add(block(rng, vw - 0.012, lintel + (key ? 0.08 : 0), d + (key ? 0.05 : 0), 0.025), { color: PALETTE.stoneDark, top: STONE[i % 3]!, tint: 0.08, at: [-w / 2 + (i + 0.5) * vw, top, 0] });
	}
	p.add(block(rng, inner, 0.1, d, 0.015), { color: PALETTE.stoneDark, top: STONE[1]!, at: [0, -0.03, 0] });
	return wrap('kit:portcullis', p);
}
