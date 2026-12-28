import { type Group, Vector3 } from 'three';
import { tapered } from '../creatures/shapes';
import { PALETTE } from '../palette';
import { addMoss, addStone, addTuft, hewn, soup, Stone } from './carve';
import type { Footprint } from './nature';
import { charred, Parts } from './parts';
import { piece } from './piece';
import { addBark, addBrackets, addGrain, addSplinters, addStub, addToadstool, lie } from './timber';

const CHAR = 0x1a1410;

/** A cut stump on spreading roots, its rings showing and a torn edge where the tree went over; burnt, blackened and still glowing at the heart. */
export function stump({ seed = 1, burnt = false, w = 0.84, h = 0.45 }: { seed?: number; burnt?: boolean; w?: number; h?: number } = {}): Group {
	const p = new Parts(seed);
	if (burnt) p.recolour = charred;
	const { rng } = p;
	const r = w / 2;
	const roots = 5;
	const turn = rng.next() * Math.PI * 2;
	// A tall post has no roots to speak of.
	const flare = h > w * 1.4 ? 0.1 : 0.34;
	const lobe = (a: number) => Math.max(0, Math.cos((a - turn) * roots)) ** 1.5;
	const shape = (a: number, t: number) => 1 + lobe(a) * flare * (1 - t) ** 2;
	const where = lie([0, 0, 0]);
	addBark(p, where, { length: h, from: r * 0.94, to: r * 0.8, plates: 13, rows: 3, shape, torn: burnt ? h * 0.22 : h * 0.05 });
	if (flare > 0.2) {
		for (let i = 0; i < roots; i++) {
			const a = turn + (i / roots) * Math.PI * 2;
			const at = (out: number, y: number, side = 0): [number, number, number] => [Math.sin(a + side) * r * out, y, Math.cos(a + side) * r * out];
			const bend = (rng.next() - 0.5) * 0.4;
			p.add(tapered([at(0.85, h * 0.24), at(1.12, h * 0.09, bend * 0.4), at(1.32 + rng.next() * 0.14, -0.02, bend)], r * 0.17, r * 0.05, 3, 5), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.1 });
		}
	}
	if (burnt) {
		// Burnt hollow: a black bowl inside the torn rim, with embers in its cracks.
		const bowl: number[] = [];
		for (let k = 0; k < 10; k++) {
			const [a, b] = [(k / 10) * Math.PI * 2, ((k + 1) / 10) * Math.PI * 2];
			bowl.push(Math.sin(a) * r * 0.76, h * 0.98, Math.cos(a) * r * 0.76, Math.sin(b) * r * 0.76, h * 0.98, Math.cos(b) * r * 0.76, 0, h * 0.86, 0);
		}
		p.add(soup(bowl), { color: 0x0e0a08, top: CHAR, keep: true });
		for (let i = 0; i < 4; i++) {
			const a = (i / 4) * Math.PI * 2 + rng.next() * 0.8;
			const wide = 0.2;
			const spot = (angle: number, k: number): [number, number, number] => [Math.sin(angle) * r * k, h * (0.86 + 0.158 * k) + 0.012, Math.cos(angle) * r * k];
			p.add(soup([...spot(a, 0.04), ...spot(a - wide, 0.34), ...spot(a + wide, 0.34), ...spot(a - wide, 0.34), ...spot(a + 0.1, 0.68), ...spot(a + wide, 0.34)]), { color: 0xffd080, top: PALETTE.ember, keep: true });
		}
		for (let i = 0; i < 5; i++) {
			const a = rng.next() * Math.PI * 2;
			const k = rng.next() * 0.35;
			const s = r * 0.12;
			addStone(p, hewn(rng, { w: s * 1.6, d: s, h: s, sides: 5, shoulders: 2, chips: 0 }), { color: 0x2a2018, at: [Math.sin(a) * r * k, h * 0.87, Math.cos(a) * r * k] });
		}
		return piece('kit:stump', p);
	}
	addGrain(p, where, { radius: r * 0.72, y: h + 0.004, splits: 3 });
	const back = Math.PI + (rng.next() - 0.5) * 1.2;
	addSplinters(p, where, { y: h, radius: r * 0.7, from: back - 0.65, to: back + 0.65, count: 6, tall: Math.min(0.2, r * 0.42) });
	addBrackets(p, where, { angle: (rng.next() < 0.5 ? 1 : -1) * (0.5 + rng.next() * 0.4), radius: r * 0.86, y: h * 0.42, size: Math.min(0.1, r * 0.24) });
	if (flare > 0.2) {
		// Moss creeping up from the roots, and grass between them.
		for (let i = 0; i < 2; i++) {
			const a = turn + (i * 2 + 0.05) * ((Math.PI * 2) / roots);
			const k = r * 1.12;
			addMoss(p, (x, z) => Math.max(0, (r * 1.5 - Math.hypot(x, z)) * 0.45 * Math.min(1, h / r)), { x: Math.sin(a) * k, z: Math.cos(a) * k, rx: r * 0.34, rz: r * 0.34, thick: 0.03, drop: 0.12, spokes: 9 });
		}
		for (let i = 0; i < 3; i++) {
			const a = turn + (i + 0.5) * ((Math.PI * 2) / roots) * 1.5;
			addTuft(p, Math.sin(a) * r * 1.12, Math.cos(a) * r * 1.12, 0.2, 4);
		}
	}
	return piece('kit:stump', p);
}

/** Half-width of a round log's top at height `r + y`, for laying moss along it. */
const over = (r: number, across: number, deep = r): number => Math.sqrt(Math.max(0, 1 - (across / deep) ** 2)) * r;

/** How flat the rotten log has sunk, front to back. */
const SUNK = 0.68;

/**
 * The rotten log (3 m along x, about 1.1 m tall): hollow ends with torn bark, moss on top
 * and a few toadstools. Cracks are the caller's, since they spread with hits.
 */
export function rottenLog({ length = 3, seed = 1 }: { length?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const r = 0.53;
	// Lying along x: the grain (+y) turned to +x, so its own x is up and down.
	const where = lie([-length / 2, r, 0], [0, 0, -Math.PI / 2]);
	const sunk = (a: number) => 1 / Math.hypot(Math.sin(a), Math.cos(a) / SUNK);
	addBark(p, where, { length, from: r, to: r * 0.98, plates: 14, rows: 6, furrow: 0.1, shape: (a) => sunk(a), color: 0x3c2a1b, top: 0x7a5638 });
	for (const sx of [-1, 1]) {
		// A ragged rim of pale wood, the hollow going dark behind it.
		const sides = 12;
		const x = (sx * length) / 2;
		const spot = (k: number, f: number, dx: number): [number, number, number] => {
			const a = ((k % sides) / sides) * Math.PI * 2;
			const s = r * f * sunk(a);
			return [x + sx * dx, r + Math.sin(a) * s, Math.cos(a) * s];
		};
		const torn = Array.from({ length: sides }, () => ({ out: rng.next() * 0.1, thick: 0.7 + rng.next() * 0.1 }));
		const rim: number[] = [];
		const tube: number[] = [];
		const end: number[] = [];
		const quad = (out: number[], a: number[], b: number[], c: number[], d: number[]) => (sx > 0 ? out.push(...a, ...c, ...b, ...a, ...d, ...c) : out.push(...a, ...b, ...c, ...a, ...c, ...d));
		for (let k = 0; k < sides; k++) {
			const a = torn[k]!;
			const b = torn[(k + 1) % sides]!;
			quad(rim, spot(k, 0.96, 0), spot(k + 1, 0.96, 0), spot(k + 1, 0.9, 0.03 + b.out), spot(k, 0.9, 0.03 + a.out));
			quad(rim, spot(k, 0.9, 0.03 + a.out), spot(k + 1, 0.9, 0.03 + b.out), spot(k + 1, b.thick, 0), spot(k, a.thick, 0));
			quad(tube, spot(k, a.thick, 0), spot(k + 1, b.thick, 0), spot(k + 1, 0.55, -0.45), spot(k, 0.55, -0.45));
			quad(end, spot(k, 0.55, -0.45), spot(k + 1, 0.55, -0.45), spot(0, 0, -0.45), spot(0, 0, -0.45));
		}
		p.add(soup(rim), { color: 0x9a6c40, top: 0xd2a468, tint: 0.1 });
		p.add(soup(tube), { color: 0x2a1a10, top: 0x4a3020 });
		p.add(soup(end), { color: 0x120b07 });
	}
	// Moss in long cushions down the back, thickest in the middle.
	const top = (x: number, z: number) => (Math.abs(x) > length / 2 ? -1 : r + over(r, z, r * SUNK));
	for (const [x, z, rx, rz] of [[-0.95, -0.03, 0.42, 0.24], [-0.1, 0.02, 0.6, 0.28], [0.98, -0.04, 0.38, 0.22]] as const) {
		addMoss(p, top, { x: x * (length / 3) + (rng.next() - 0.5) * 0.15, z, rx, rz, thick: 0.05, drop: 0.3, spokes: 13 });
	}
	for (let i = 0; i < 5; i++) {
		const x = -length * 0.4 + ((i + rng.next() * 0.7) / 5) * length * 0.86;
		const z = 0.12 + rng.next() * 0.1;
		addToadstool(p, [x, top(x, z) + 0.01, z], 0.06 + rng.next() * 0.045, 0.08 + rng.next() * 0.06, { lean: (rng.next() - 0.5) * 0.4 });
	}
	addBrackets(p, where, { angle: 0.35, radius: r * SUNK * 0.98, y: length * 0.3, size: 0.11 });
	addStub(p, lie([length * 0.33, r * 1.55, -0.12], [-0.5, 0, 0.35]), 0.1, 0.34);
	for (const x of [-1.25, -0.4, 0.55, 1.3]) addTuft(p, (x * length) / 3, 0.4 + rng.next() * 0.06, 0.24, 4);
	return piece('kit:rotten-log', p);
}

/** A felled log lying along the long side of its footprint: ridged bark, sawn rings at each end, branch stubs and a strip peeled bare. */
export function log({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const r = Math.min(h, along ? d : w) / 2;
	const where = along ? lie([-len / 2, r, 0], [0, 0, -Math.PI / 2]) : lie([0, r, -len / 2], [Math.PI / 2, 0, 0]);
	const rows = Math.max(3, Math.min(8, Math.round(len / 0.7)));
	addBark(p, where, { length: len, from: r, to: r * 0.92, plates: r > 0.3 ? 13 : 9, rows, furrow: 0.12 });
	addGrain(p, where, { radius: r * 0.86, y: 0.004, down: true, splits: 3 });
	addGrain(p, where, { radius: r * 0.8, y: len - 0.004, splits: 3 });
	/** A point over the log: `t` along it, `o` across. */
	const spot = (t: number, o: number, y: number): [number, number, number] => (along ? [t, y, o] : [o, y, t]);
	const top = (x: number, z: number) => (Math.abs(along ? x : z) > len / 2 ? -1 : r + over(r * 0.97, along ? z : x));
	for (const [t, k] of [[-0.24, 1], [0.3, 0.75]] as const) {
		const [x, , z] = spot(t * len + (rng.next() - 0.5) * 0.2, -r * 0.1, 0);
		const long = Math.min(0.75, len * 0.15) * k;
		addMoss(p, top, { x, z, rx: along ? long : r * 0.55, rz: along ? r * 0.55 : long, thick: Math.min(0.05, r * 0.12), drop: r * 0.45, spokes: 12 });
	}
	// Branches lopped short, one up and one out towards the camera.
	addStub(p, lie(spot(len * 0.1, 0, r * 1.7), [along ? 0.35 : 0, 0, along ? -0.3 : 0.5]), r * 0.24, r * 0.62);
	addStub(p, lie(along ? [len * 0.38, r * 1.15, r * 0.75] : [r * 0.75, r * 1.15, len * 0.3], along ? [1.15, 0, 0.2] : [0, 0, -1.15]), r * 0.18, r * 0.42);
	addBrackets(p, where, { angle: along ? 0.45 : Math.PI / 2, radius: r * 0.94, y: len * 0.36, size: Math.min(0.12, r * 0.25) });
	for (let i = 0; i < 4; i++) {
		const [x, , z] = spot(((i + rng.next() * 0.8) / 4 - 0.45) * len, (along || i % 2 ? 1 : -1) * r * 1.0, 0);
		addTuft(p, x, z, Math.min(0.26, r * 0.7), 4);
	}
	return piece('kit:log', p);
}

/** A ring of stones round charred logs leant together, embers under them and a small flame, unless it is `cold`. */
export function campfire({ w, d, seed = 1, cold = false }: Footprint & { cold?: boolean }): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const r = Math.min(w, d) / 2;
	const n = 9;
	for (let i = 0; i < n; i++) {
		const a = ((i + (rng.next() - 0.5) * 0.25) / n) * Math.PI * 2;
		const s = r * (0.4 + rng.next() * 0.12);
		// Sooty on the side that faces the fire.
		addStone(p, hewn(rng, { w: s, d: s * 0.8, h: r * (0.26 + rng.next() * 0.1), sides: 6, shoulders: 2, chips: 0.25, chip: 0.08 }), { color: i % 3 ? PALETTE.stoneDark : 0x5a524c, top: i % 3 ? PALETTE.stone : 0x847a70, at: [Math.sin(a) * r * 0.8, 0, Math.cos(a) * r * 0.8], rot: [0, a, 0] });
	}
	// Ash, heaped a little to the middle.
	const ash: number[] = [];
	const heap = Array.from({ length: 10 }, () => 0.56 + rng.next() * 0.1);
	for (let k = 0; k < 10; k++) {
		const j = (k + 1) % 10;
		const at = (i: number, f: number, y: number) => [Math.sin((i / 10) * Math.PI * 2) * r * heap[i]! * f, y, Math.cos((i / 10) * Math.PI * 2) * r * heap[i]! * f];
		ash.push(...at(k, 1, 0.012), ...at(j, 1, 0.012), ...at(j, 0.5, 0.05), ...at(k, 1, 0.012), ...at(j, 0.5, 0.05), ...at(k, 0.5, 0.05), ...at(k, 0.5, 0.05), ...at(j, 0.5, 0.05), 0, 0.06, 0);
	}
	p.add(soup(ash), { color: 0x2a221e, top: 0x6a625a, tint: 0.14 });
	const long = r * 0.66;
	for (let i = 0; i < 5; i++) {
		const a = (i / 5) * Math.PI * 2 + 0.3;
		// Each leans in to the middle, burnt black at the top end.
		const where = lie([Math.sin(a) * r * 0.55, 0.05, Math.cos(a) * r * 0.55], [-1.15, a, 0]);
		addBark(p, where, { length: long, from: 0.062, to: 0.05, plates: 5, rows: 1, color: 0x4e3622, top: CHAR, deep: 0x1c120c });
		addGrain(p, where, { radius: 0.05, y: 0, down: true, sides: 5, few: true, splits: 0 });
	}
	for (let i = 0; i < 8; i++) {
		const a = rng.next() * Math.PI * 2;
		const k = r * (0.12 + rng.next() * 0.34);
		const s = 0.05 + rng.next() * 0.035;
		addStone(p, hewn(rng, { w: s * 1.4, d: s, h: s, sides: 4, shoulders: 1, chips: 0 }), { color: i % 2 ? PALETTE.ember : 0x3a2018, top: i % 2 ? 0xffc060 : 0x6a3020, at: [Math.sin(a) * k, 0.04, Math.cos(a) * k] });
	}
	if (cold) return piece('kit:campfire', p);
	// Tongues of flame, the tallest in the middle, pale at the heart.
	for (const [x, z, tall, wide, bend] of [[0, 0, 0.62, 0.11, 0.06], [0.12, 0.07, 0.4, 0.075, 0.07], [-0.12, 0.05, 0.46, 0.08, -0.07], [0.02, -0.12, 0.42, 0.07, 0.05]] as const) {
		p.add(tapered([[x, 0.05, z], [x + bend, 0.05 + tall * 0.35, z], [x - bend * 0.4, 0.05 + tall * 0.7, z], [x + bend * 0.5, 0.05 + tall, z]], wide, 0.004, 4, 5), { color: PALETTE.ember, top: 0xffe08a, tint: 0.05 });
	}
	return piece('kit:campfire', p);
}

/** Logs and split quarters stacked in a pile, ends to the front. */
export function woodpile({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? d : w;
	const width = along ? w : d;
	const per = Math.max(2, Math.floor(width / 0.28));
	const rows = Math.max(1, Math.floor(h / 0.25));
	const pitch = width / per;
	for (let row = 0; row < rows; row++) {
		const n = per - row;
		for (let i = 0; i < n; i++) {
			const t = -width / 2 + (i + 0.5 + row * 0.5) * pitch;
			const r = 0.13 * (0.88 + rng.next() * 0.16);
			const y = 0.135 + row * 0.225;
			const long = len * (0.88 + rng.next() * 0.1);
			const slip = (rng.next() - 0.5) * len * 0.05;
			const roll = rng.next() * Math.PI * 2;
			// The grain runs to +z (or +x), rolled about itself first.
			const where = (along ? lie([t, y, -long / 2 + slip], [Math.PI / 2, 0, 0]) : lie([-long / 2 + slip, y, t], [0, 0, -Math.PI / 2])).multiply(lie([0, 0, 0], [0, roll, 0]));
			if (rng.next() < 0.4) {
				// A split log: bark on its round side, pale wood on the two it was cleft along.
				const arc = Array.from({ length: 5 }, (_, k) => {
					const a = -1.25 + (k / 4) * 2.5;
					return [Math.sin(a) * r * 1.12, Math.cos(a) * r * 1.12 - r * 0.35] as const;
				});
				const heart = [0, -r * 0.95] as const;
				const bark: number[] = [];
				const cleft: number[] = [];
				const ends: number[] = [];
				const side = (out: number[], a: readonly [number, number], b: readonly [number, number]) => out.push(a[0], 0, a[1], b[0], 0, b[1], b[0], long, b[1], a[0], 0, a[1], b[0], long, b[1], a[0], long, a[1]);
				for (let k = 0; k < 4; k++) {
					side(bark, arc[k]!, arc[k + 1]!);
					ends.push(heart[0], long, heart[1], arc[k]![0], long, arc[k]![1], arc[k + 1]![0], long, arc[k + 1]![1]);
					ends.push(heart[0], 0, heart[1], arc[k + 1]![0], 0, arc[k + 1]![1], arc[k]![0], 0, arc[k]![1]);
				}
				side(cleft, arc[4]!, heart);
				side(cleft, heart, arc[0]!);
				p.add(soup(bark).applyMatrix4(where), { color: PALETTE.barkDark, top: PALETTE.bark, tint: 0.12 });
				p.add(soup(cleft).applyMatrix4(where), { color: 0xb98a54, top: 0xd8ac72, tint: 0.1 });
				p.add(soup(ends).applyMatrix4(where), { color: 0xc89a62, top: 0xe0b982, tint: 0.12 });
			} else {
				addBark(p, where, { length: long, from: r, to: r * 0.95, plates: 7, rows: 1, furrow: 0.12 });
				addGrain(p, where, { radius: r * 0.84, y: long - 0.002, sides: 7, few: true, splits: 1 });
				if (!along) addGrain(p, where, { radius: r * 0.84, y: 0.002, down: true, sides: 7, few: true, splits: 0 });
			}
		}
	}
	return piece('kit:woodpile', p);
}

/** A plank footbridge or boardwalk filling a footprint, planks across the long side: uneven boards pegged to two log bearers, moss in the damp spots. */
export function planks({ w, d, h = 0.15, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const { rng } = p;
	const along = w >= d;
	const len = along ? w : d;
	const across = along ? d : w;
	const n = Math.max(2, Math.round(len / 0.32));
	const pitch = len / n;
	for (let i = 0; i < n; i++) {
		const t = -len / 2 + (i + 0.5) * pitch;
		const half = (across / 2) * (0.93 + rng.next() * 0.09);
		const wide = pitch * (0.42 + rng.next() * 0.04);
		const y = h - rng.next() * 0.012;
		// The board lies along x, then turns to suit the bridge: corners knocked off, ends worn at a slant.
		const board = new Stone([-half, y - 0.075, -wide], [half, y, wide]);
		for (const s of [-1, 1]) {
			board.cut(new Vector3(s, 0, (rng.next() - 0.5) * 0.5), half * (0.96 + rng.next() * 0.03));
			board.cut(new Vector3(s, 0, rng.next() < 0.5 ? 0.9 : -0.9), half + wide * (0.35 + rng.next() * 0.4));
			board.cut(new Vector3(0, 0.8, s), y * 0.8 + wide - 0.012, true);
		}
		const turn = (along ? Math.PI / 2 : 0) + (rng.next() - 0.5) * 0.07;
		const at: [number, number, number] = along ? [t, 0, 0] : [0, 0, t];
		const tone = [0x7a5234, 0x86603e, 0x6c4a30][Math.floor(rng.next() * 3)]!;
		addStone(p, board, { color: 0x4a3220, top: tone, at, rot: [0, turn, 0] });
		const c = Math.cos(turn);
		const s = Math.sin(turn);
		const on = (x: number, z: number): [number, number, number] => [at[0] + x * c + z * s, y, at[2] - x * s + z * c];
		// Grain lines, and a peg over each bearer.
		for (let k = 0; k < 2; k++) {
			const o = (rng.next() - 0.5) * wide * 1.3;
			const x0 = (rng.next() - 0.7) * half;
			const x1 = x0 + half * (0.4 + rng.next() * 0.4);
			const [a, b, q] = [on(x0, o - 0.007), on(x0, o + 0.007), on(x1, o)];
			p.add(soup([a[0], y + 0.008, a[2], b[0], y + 0.008, b[2], q[0], y + 0.008, q[2]]), { color: 0x3c2616, tint: 0 });
		}
		for (const e of [-1, 1]) addStone(p, new Stone([-0.022, 0, -0.022], [0.022, 0.022, 0.022]), { color: 0x3a2a1e, top: 0x9a7448, at: on(e * across * 0.41, 0) });
		if (rng.next() < 0.45) {
			const [x, , z] = on((rng.next() < 0.5 ? -1 : 1) * half * (0.45 + rng.next() * 0.35), 0);
			addMoss(p, () => y, { x, z, rx: along ? wide * 0.8 : 0.17, rz: along ? 0.17 : wide * 0.8, thick: 0.022, spokes: 8 });
		}
	}
	for (const s of [-1, 1]) {
		const o = s * across * 0.41;
		const y = h - 0.075 - 0.05;
		const where = along ? lie([-len / 2 - 0.06, y, o], [0, 0, -Math.PI / 2]) : lie([o, y, -len / 2 - 0.06], [Math.PI / 2, 0, 0]);
		addBark(p, where, { length: len + 0.12, from: 0.07, to: 0.065, plates: 6, rows: 3 });
		addGrain(p, where, { radius: 0.055, y: len + 0.12, sides: 6, few: true, splits: 0 });
	}
	return piece('kit:planks', p);
}
