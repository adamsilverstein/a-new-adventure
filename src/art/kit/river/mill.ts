import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Shape, TorusGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, type Parts } from '../parts';
import { parts, RIVER } from './common';

export interface MillPiece {
	group: Group;
	/** The water wheel, its own mesh on a pivot at the axle (along z): turn it with `wheel.rotation.x`. */
	wheel: Group;
}

/** A gable-end triangle in the y-z plane, `span` wide and `rise` tall, its base at y = 0. */
function gable(span: number, rise: number): ExtrudeGeometry {
	const s = new Shape();
	s.moveTo(-span / 2, 0);
	s.lineTo(span / 2, 0);
	s.lineTo(0, rise);
	s.closePath();
	const g = new ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
	g.translate(0, 0, -0.06);
	g.rotateY(Math.PI / 2);
	return g;
}

/**
 * The mill on the mill-race: a rubble-stone ground floor, a boarded upper
 * storey under a steep thatch roof, a flume and an overshot wheel on its
 * front (+z) face, right of the door, turning towards the camera. The wheel
 * and flume stand just outside the footprint, over the race, so put the
 * footprint's +z edge on the water. Burnt (a `fought` state), the
 * thatch is gone to bare rafters and the wheel has lost paddles.
 */
export function mill({ w = 5, d = 4, h = 3.6, seed = 1, burnt = false }: { w?: number; d?: number; h?: number; seed?: number; burnt?: boolean } = {}): MillPiece {
	const p = parts(seed, burnt);
	const h1 = h * 0.48;
	// Ground storey: rubble stone with pale quoins.
	p.add(lumpy(new BoxGeometry(w, h1, d, 3, 2, 3), 0.015, seed), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [0, h1 / 2, 0], tint: 0.08 });
	for (const sx of [-1, 1]) {
		for (const sz of [-1, 1]) {
			for (let k = 0; k < 3; k++) {
				const long = (k + (sx > 0 ? 1 : 0)) % 2 === 0;
				p.add(new BoxGeometry(long ? 0.5 : 0.3, h1 / 3 - 0.04, long ? 0.3 : 0.5), { color: 0xb8ac9c, at: [sx * (w / 2 - (long ? 0.2 : 0.1)), (k + 0.5) * (h1 / 3), sz * (d / 2 - (long ? 0.1 : 0.2))] });
			}
		}
	}
	// Upper storey: vertical boards with battens.
	p.add(new BoxGeometry(w - 0.1, h - h1, d - 0.1), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h1 + (h - h1) / 2, 0] });
	const battens = Math.max(3, Math.round(w / 0.6));
	for (let i = 0; i <= battens; i++) {
		const x = -w / 2 + 0.05 + (i * (w - 0.1)) / battens;
		p.add(new BoxGeometry(0.06, h - h1, 0.04), { color: 0x3a2416, at: [x, h1 + (h - h1) / 2, d / 2 - 0.03] });
	}
	p.add(new BoxGeometry(w + 0.1, 0.16, d + 0.1), { color: PALETTE.timber, at: [0, h1 + 0.02, 0] });
	// Door, a shuttered window and the loft door above it.
	p.add(new BoxGeometry(1.0, 1.7, 0.08), { color: 0x3a2416, at: [-w * 0.3, 0.85, d / 2 + 0.03] });
	p.add(new BoxGeometry(1.2, 0.14, 0.12), { color: PALETTE.timber, at: [-w * 0.3, 1.75, d / 2 + 0.05] });
	p.add(new BoxGeometry(0.6, 0.5, 0.06), { color: 0x14100c, at: [-w / 2 - 0.02, h1 * 0.6, 0], rot: [0, Math.PI / 2, 0] });
	p.add(new BoxGeometry(0.7, 0.8, 0.06), { color: 0x14100c, at: [-w * 0.3, h1 + (h - h1) * 0.5, d / 2 + 0.01] });

	// Steep gable roof along x: thatch, or bare charred rafters when burnt.
	const span = d + 0.8;
	const len = w + 0.7;
	const rise = span * 0.6;
	const slope = Math.hypot(span / 2, rise);
	const pitch = Math.atan2(rise, span / 2);
	for (const s of [-1, 1]) {
		if (burnt) {
			const rafters = Math.max(3, Math.round(len / 0.7));
			for (let i = 0; i < rafters; i++) {
				if (p.rng.next() < 0.25) continue;
				p.add(new BoxGeometry(0.1, 0.1, slope * (0.6 + p.rng.next() * 0.4)), { color: PALETTE.timberDark, at: [-len / 2 + (i + 0.5) * (len / rafters), h + rise / 2, (s * span) / 4], rot: [s * pitch, 0, 0] });
			}
			// A ragged patch of thatch that survived.
			p.add(new BoxGeometry(len * 0.35, 0.22, slope * 0.5), { color: RIVER.thatchDark, at: [-len * 0.25, h + rise * 0.3, (s * span) / 4 + s * span * 0.1], rot: [s * pitch, 0, 0] });
		} else {
			p.add(new BoxGeometry(len, 0.3, slope + 0.15), { color: RIVER.thatchDark, top: RIVER.thatch, at: [0, h + rise / 2, (s * span) / 4], rot: [s * pitch, 0, 0], tint: 0.1 });
			// Thatch courses.
			for (let k = 1; k < 4; k++) {
				const f = k / 4;
				p.add(new BoxGeometry(len + 0.04, 0.07, 0.12), { color: RIVER.thatchDark, at: [0, h + rise * f + 0.17, s * (span / 2) * (1 - f)] });
			}
		}
	}
	for (const sx of [-1, 1]) p.add(gable(span - 0.2, rise - 0.12), { color: PALETTE.timberDark, top: PALETTE.timber, at: [(sx * (w - 0.16)) / 2, h, 0] });
	if (!burnt) p.add(new BoxGeometry(len + 0.1, 0.24, 0.4), { color: RIVER.thatchDark, at: [0, h + rise + 0.05, 0] });
	// Hoist beam from the -x gable with a sack on its rope.
	p.add(new BoxGeometry(0.9, 0.14, 0.14), { color: PALETTE.timberDark, at: [-w / 2 - 0.4, h + rise * 0.35, 0] });
	p.add(new CylinderGeometry(0.015, 0.015, 0.9, 3), { color: RIVER.rope, at: [-w / 2 - 0.75, h + rise * 0.35 - 0.45, 0] });
	p.add(lumpy(new IcosahedronGeometry(0.25, 1), 0.15, seed + 3), { color: RIVER.burlap, top: 0xd8c8a0, at: [-w / 2 - 0.75, h + rise * 0.35 - 1.0, 0], scale: [1, 1.2, 1] });

	// Millstone leaning by the door, sacks and a flour barrel.
	p.add(new CylinderGeometry(0.55, 0.55, 0.2, 10), { color: 0x9a948c, top: 0xc8c0b4, at: [-w / 2 - 0.25, 0.55, d * 0.2], rot: [0, 0, Math.PI / 2 - 0.25] });
	p.add(new CylinderGeometry(0.1, 0.1, 0.22, 6), { color: 0x4a4440, at: [-w / 2 - 0.26, 0.55, d * 0.2], rot: [0, 0, Math.PI / 2 - 0.25] });
	for (let i = 0; i < 3; i++) {
		p.add(lumpy(new IcosahedronGeometry(0.28, 1), 0.12, seed + i), { color: RIVER.burlap, top: 0xe0d0a8, at: [-w * 0.48 + i * 0.4, 0.26 + (i === 1 ? 0.35 : 0), d / 2 + 0.6], scale: [1, 0.9, 0.8] });
	}

	// The race side: a flume on posts from +x feeding the wheel from above, and the axle's bearing.
	const r = Math.min(h * 0.5, w * 0.24);
	const wx = w * 0.18;
	const wz = d / 2 + 0.45;
	const wy = r - 0.45;
	const flumeY = wy + r + 0.2;
	const fl = w / 2 - wx + 1.2;
	const fx = wx + fl / 2 - 0.1;
	p.add(new BoxGeometry(fl, 0.12, 0.6), { color: PALETTE.timber, at: [fx, flumeY, wz] });
	for (const s of [-1, 1]) p.add(new BoxGeometry(fl, 0.25, 0.06), { color: PALETTE.timberDark, at: [fx, flumeY + 0.1, wz + s * 0.3] });
	p.add(new BoxGeometry(fl - 0.1, 0.06, 0.5), { color: RIVER.shallow, at: [fx, flumeY + 0.07, wz], keep: true });
	for (const s of [-1, 1]) p.add(new BoxGeometry(0.14, flumeY + 0.45, 0.14), { color: PALETTE.timberDark, at: [w / 2 + 1.0, (flumeY - 0.45) / 2, wz + s * 0.3] });
	p.add(new BoxGeometry(0.4, 0.4, 0.3), { color: PALETTE.timberDark, at: [wx, wy, d / 2 + 0.1] });
	for (let i = 0; i < 3; i++) p.add(lumpy(new DodecahedronGeometry(0.2, 0), 0.25, seed + 9 + i), { color: PALETTE.stoneDark, top: PALETTE.moss, at: [w / 2 - 0.3 - i * 0.5, 0.08, d / 2 + 0.2], scale: [1.2, 0.6, 1] });

	const group = new Group();
	group.name = 'kit:mill';
	group.add(p.build('kit:mill:mesh'));

	// The wheel, built around its axle along x.
	const q = parts(seed + 1, burnt);
	addWheel(q, r, burnt);
	const wheel = new Group();
	wheel.name = 'wheel';
	wheel.position.set(wx, wy, wz);
	wheel.rotation.order = 'YXZ';
	wheel.rotation.y = Math.PI / 2;
	wheel.add(q.build('kit:mill:wheel'));
	group.add(wheel);
	return { group, wheel };
}

function addWheel(q: Parts, r: number, burnt: boolean): void {
	for (const x of [-0.26, 0.26]) q.add(new TorusGeometry(r, 0.06, 4, 18), { color: PALETTE.timberDark, top: PALETTE.timber, at: [x, 0, 0], rot: [0, Math.PI / 2, 0] });
	q.add(new CylinderGeometry(0.16, 0.16, 0.8, 8), { color: PALETTE.iron, rot: [0, 0, Math.PI / 2] });
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI;
		for (const x of [-0.26, 0.26]) q.add(new BoxGeometry(0.07, r * 2, 0.08), { color: PALETTE.timber, at: [x, 0, 0], rot: [a, 0, 0] });
	}
	const paddles = 16;
	for (let i = 0; i < paddles; i++) {
		if (burnt && q.rng.next() < 0.45) continue;
		const a = (i / paddles) * Math.PI * 2;
		q.add(new BoxGeometry(0.58, 0.3, 0.05), { color: 0x8a5a36, top: PALETTE.timber, at: [0, Math.cos(a) * (r - 0.12), Math.sin(a) * (r - 0.12)], rot: [a, 0, 0] });
	}
}
