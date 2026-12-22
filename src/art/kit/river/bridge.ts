import type { Group } from 'three';
import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, OctahedronGeometry } from 'three';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import { lumpy, type Parts, PROUD } from '../parts';
import { parts, RIVER, wrap } from './common';
import { block, board, Faces, lashing, masonry, pebble, type Point, pole } from './joinery';

/** The ruined bridge's three states: `base` (broken), `mended` (spared or paid) and `fallen` (slain). */
export type BridgeCondition = 'broken' | 'mended' | 'fallen';

/** Suggested water depth under the bridge (`water({ depth })`), so the piers stand clear of the river. */
export const BRIDGE_WATER_DEPTH = 1.6;

export interface BridgeOptions {
	/** Deck width, across the river. */
	w?: number;
	/** Deck length, bank to bank. */
	d?: number;
	condition?: BridgeCondition;
	/**
	 * Missing-plank gaps as [from, to] metres along the deck from its centre
	 * (towards +along). Match them to the room's gap blocks. Broken only; a
	 * mended bridge fills them with new boards. Default: two seeded gaps.
	 */
	gaps?: readonly (readonly [number, number])[];
	/** Axis the deck runs along. Default `z`, towards the camera. */
	along?: 'x' | 'z';
	seed?: number;
	burnt?: boolean;
}

/** Board pitch along the deck. */
const BOARD = 0.32;

/**
 * The troll's bridge, deck top at y = 0 (floor level), piers going down to
 * the river. Built along z, then turned for `along: 'x'`.
 *
 * - `broken`: grey weathered boards with missing-plank gaps, the stringers
 *   snapped at each gap so it reads as a drop, rails broken and one hanging.
 * - `mended`: every gap boarded with pale new planks, rope lashings, new
 *   rail posts, and flower boxes from the troll's garden.
 * - `fallen`: only the abutments and a metre of deck at each end; the span
 *   lies tilted in the river, the piers broken to stubs.
 *
 * Deck boards are light and the water under them dark, so gaps read by
 * value. Marked weak boards the troll's slam can break are separate pieces
 * (`deckPlank({ weak: true })`) so world/ can remove one on `block:break`;
 * leave a gap in the bridge where each goes.
 */
export function bridge({ w = 3, d = 12, condition = 'broken', gaps, along = 'z', seed = 1, burnt = false }: BridgeOptions = {}): Group {
	const p = parts(seed, burnt);
	const L = d;
	const holes = condition === 'broken' ? (gaps ?? defaultGaps(L, p)) : condition === 'mended' ? (gaps ?? defaultGaps(L, p)) : [];
	const inGap = (t0: number, t1: number) => holes.some(([a, b]) => t1 > a && t0 < b);
	const piers = pierPositions(L);
	const base = -BRIDGE_WATER_DEPTH - 1.2;

	// Abutments: coursed stone into each bank, wider than the deck, a capped newel each side of the way on.
	const under = -BRIDGE_WATER_DEPTH - 0.1 - base;
	for (const s of [-1, 1]) {
		const t = s * (L / 2 - 0.6);
		// The side in the bank is never seen.
		masonry(p, { w: w + 0.9, h: -base - 0.1, d: 1.2, at: [0, base, t], from: under, course: 0.6, stone: 0.95, sides: s > 0 ? [1, 2, 3] : [0, 1, 3], moss: 0.16 });
		for (const sx of [-1, 1]) {
			const x = sx * (w / 2 + 0.2);
			p.add(block(p.rng, 0.52, 0.42, 1.3, 0.05), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [x, -0.15, t] });
			p.add(block(p.rng, 0.48, 0.32, 1.22, 0.05), { color: 0x665d54, top: 0xa89c8e, at: [x, 0.25, t] });
			for (const [dz, l, y] of [[-0.36, 0.64, 0.55], [0.32, 0.72, 0.56]] as const) p.add(block(p.rng, 0.6, 0.2, l, 0.06), { color: 0x7a7068, top: dz < 0 ? 0xb8ac9c : 0xaaa092, at: [x, y, t + dz] });
		}
	}
	// Piers with cutwaters pointing up and downstream.
	for (const t of piers) addPier(p, w, t, base, condition === 'fallen' ? -1.0 - p.rng.next() * 0.4 : -0.3, condition === 'fallen');

	if (condition === 'fallen') {
		// A metre of deck left on each abutment, then the span hanging into the river.
		for (const s of [-1, 1]) {
			const t0 = s * (L / 2 - 0.6);
			addDeck(p, w, t0 - 0.6, t0 + 0.6);
			for (const sx of [-1, 1]) {
				p.add(block(p.rng, 0.15, 0.95, 0.15, 0.05), { color: PALETTE.timberDark, top: PALETTE.timber, at: [sx * (w / 2 - 0.08), -0.05, t0 + s * 0.2] });
				// The rail rope, parted and trailing over the edge.
				const x = sx * (w / 2 - 0.08);
				p.add(lashing(0.12), { color: RIVER.rope, at: [x, 0.72, t0 + s * 0.2] });
				p.add(tapered([[x, 0.72, t0 + s * 0.2], [x + sx * 0.05, 0.12, t0 - s * 0.35], [x + sx * 0.1, 0.06, t0 - s * 0.62], [x + sx * 0.12, -0.7, t0 - s * 0.72]], 0.03, 0.022, 5, 4), { color: 0x9a7a4a, top: RIVER.rope });
			}
			const frag = 2.2 + p.rng.next() * 0.8;
			const tilt = 0.55 + p.rng.next() * 0.2;
			const hinge = s * (L / 2 - 1.2);
			const g = p.rng.next() < 0.5 ? 1 : 0.85;
			for (let k = 0; k < Math.round(frag / BOARD); k++) {
				const r = (k + 0.5) * BOARD;
				if (p.rng.next() < 0.15) continue;
				p.add(board(p.rng, w * g * (0.85 + p.rng.next() * 0.15), 0.08, BOARD * 0.86, 0.3), {
					color: RIVER.deck,
					top: deckTone(p),
					at: [(p.rng.next() - 0.5) * 0.2, -0.01 - Math.sin(tilt) * r, hinge - s * Math.cos(tilt) * r],
					rot: [-s * tilt, (p.rng.next() - 0.5) * 0.12, (p.rng.next() - 0.5) * 0.1],
				});
			}
			for (const sx of [-1, 1]) {
				p.add(new BoxGeometry(0.16, 0.2, frag), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.3), -0.2 - (Math.sin(tilt) * frag) / 2, hinge - (s * Math.cos(tilt) * frag) / 2], rot: [-s * tilt, 0, 0] });
			}
		}
		// Loose boards and a broken rail adrift in the middle.
		for (let i = 0; i < 7; i++) {
			p.add(board(p.rng, w * (0.4 + p.rng.next() * 0.5), 0.08, BOARD * 0.86, 0.35), { color: RIVER.deck, top: deckTone(p), at: [(p.rng.next() - 0.5) * w, -BRIDGE_WATER_DEPTH + 0.06, (p.rng.next() - 0.5) * L * 0.4], rot: [0, p.rng.next() * 3, (p.rng.next() - 0.5) * 0.3] });
		}
		p.add(pole(0.06, 1.9), { color: PALETTE.timberDark, top: PALETTE.timber, at: [w * 0.2, -BRIDGE_WATER_DEPTH + 0.1, 0.4], rot: [0, 0.7, Math.PI / 2 - 0.12] });
		return turned(wrap('kit:bridge-fallen', p), along);
	}

	// Stringers, snapped at each gap with splintered ends.
	const runs = spans(-L / 2, L / 2, holes);
	for (const [a, b] of runs) {
		for (const sx of [-1, 1]) {
			const x = sx * (w / 2 - 0.35);
			p.add(new BoxGeometry(0.18, 0.22, b - a), { color: PALETTE.timberDark, at: [x, -0.2, (a + b) / 2] });
			if (condition === 'broken') {
				for (const [e, dir] of [
					[a, -1],
					[b, 1],
				] as const) {
					if (Math.abs(Math.abs(e) - L / 2) < 0.01) continue;
					// Splinters of pale heartwood, uneven lengths.
					for (const [dx, dy, l] of [[-0.05, 0.03, 0.36], [0.04, 0.05, 0.22], [0.01, -0.05, 0.28]] as const) p.add(new ConeGeometry(0.055, l, 3), { color: 0x9a7448, top: 0xe0c494, at: [x + dx, -0.2 + dy, e + (dir * l) / 2], rot: [(dir * Math.PI) / 2, 0, 0] });
				}
			}
		}
	}
	// Boards: weathered grey-brown, uneven and split; pale new boards where a mended bridge was patched.
	const n = Math.round(L / BOARD);
	const pitch = L / n;
	for (let i = 0; i < n; i++) {
		const t0 = -L / 2 + i * pitch;
		const t1 = t0 + pitch;
		const t = (t0 + t1) / 2;
		const patched = inGap(t0, t1);
		if (patched && condition === 'broken') continue;
		const fresh = patched && condition === 'mended';
		const ragged = condition === 'broken' && holes.some(([a, b]) => Math.abs(t1 - a) < pitch || Math.abs(t0 - b) < pitch);
		// The boards at each end lie square, so no corner swings out over the bank.
		const yaw = i % (n - 1) ? (p.rng.next() - 0.5) * (fresh ? 0.02 : 0.05) : 0;
		if (ragged) {
			// Broken off short: a long pale splintered end over the drop.
			p.add(board(p.rng, w * (0.62 + p.rng.next() * 0.3), 0.08, pitch * 0.86, 0.45), { color: 0xb08a5c, top: deckTone(p), at: [(p.rng.next() - 0.5) * w * 0.3, -0.03, t], rot: [(p.rng.next() - 0.5) * 0.15, yaw, (p.rng.next() - 0.5) * 0.12] });
			continue;
		}
		const y = boardTop(i);
		p.add(board(p.rng, w * (0.95 + p.rng.next() * 0.05), 0.08, pitch * (0.84 + p.rng.next() * 0.08), fresh ? 0.02 : 0.1), {
			color: fresh ? 0xb89868 : RIVER.deck,
			top: fresh ? RIVER.newDeck : deckTone(p),
			at: [0, y, t],
			rot: [0, yaw, 0],
		});
		addGrain(p, w, y, t, pitch, fresh);
		if (fresh && i % 3 === 0) for (const sx of [-1, 1]) p.add(new BoxGeometry(0.1, 0.13, pitch * 0.98), { color: 0x9a7a4a, top: RIVER.rope, at: [sx * (w / 2 - 0.35), -0.05, t] });
	}
	// Rails: chamfered posts every 1.5 m, a pole along the top and a rope swagged under it.
	const posts = Math.max(2, Math.round(L / 1.5) + 1);
	for (const sx of [-1, 1]) {
		const x = sx * (w / 2 - 0.08);
		for (let i = 0; i < posts; i++) {
			const t = -L / 2 + 0.1 + (i * (L - 0.2)) / (posts - 1);
			if (condition === 'broken' && inGap(t - 0.1, t + 0.1)) continue;
			const fresh = condition === 'mended' && inGap(t - 0.75, t + 0.75);
			const ph = condition === 'broken' && p.rng.next() < 0.2 ? 0.45 : 1.0;
			p.add(block(p.rng, 0.15, ph + 0.26, 0.15, ph < 1 ? 0.01 : 0.05, false), { color: fresh ? 0xb89868 : PALETTE.timberDark, top: fresh ? RIVER.newDeck : ph < 1 ? 0xc8a878 : 0x8a5a36, at: [x, -0.2, t], rot: ph < 1 ? [(p.rng.next() - 0.5) * 0.3, 0, sx * -0.1] : [0, 0, 0] });
			if (ph === 1) p.add(lashing(0.115, 0.13), { color: 0x9a7a4a, top: RIVER.rope, at: [x, 0.9, t] });
			if (condition === 'mended' && i % 3 === 1) addFlowerBox(p, x + sx * 0.18, t);
			if (i === posts - 1) continue;
			const tn = -L / 2 + 0.1 + ((i + 1) * (L - 0.2)) / (posts - 1);
			const mid = (t + tn) / 2;
			const seg = tn - t;
			if (condition === 'broken') {
				if (inGap(t, tn) || ph < 1) {
					// A rail hanging from one end, or gone.
					if (p.rng.next() < 0.5) p.add(pole(0.055, seg * 0.8), { color: 0xc8a878, top: RIVER.deck, at: [x, 0.55, t + seg * 0.36], rot: [Math.PI / 2 + 0.8, 0, 0] });
					// The rope still hangs from a whole post.
					if (ph === 1) p.add(tapered([[x, 0.6, t], [x + sx * 0.09, 0.3, t + 0.12], [x + sx * 0.12, -0.35, t + 0.17]], 0.026, 0.02, 3, 4), { color: 0x9a7a4a, top: RIVER.rope });
					continue;
				}
				if (p.rng.next() < 0.15) continue;
			}
			const freshRail = condition === 'mended' && inGap(t, tn);
			p.add(pole(0.06, seg + 0.05, 5, true), { color: freshRail ? 0xb89868 : 0x7a5c40, top: freshRail ? RIVER.newDeck : RIVER.deckTop, at: [x, 0.95 + (p.rng.next() - 0.5) * 0.04, mid], rot: [Math.PI / 2, 0, 0] });
			p.add(tapered([[x, 0.62, t], [x, 0.4 + p.rng.next() * 0.08, mid], [x, 0.62, tn]], 0.028, 0.028, 3, 3), { color: 0x9a7a4a, top: RIVER.rope });
		}
	}
	// Moss creeping in from the edges of a broken bridge.
	if (condition === 'broken') {
		for (let i = 0; i < Math.round(L * 0.6); i++) {
			const s = p.rng.next() < 0.5 ? -1 : 1;
			const t = (p.rng.next() - 0.5) * (L - 2);
			if (inGap(t - 0.4, t + 0.4)) continue;
			p.add(pebble(p.rng, 0.15 + p.rng.next() * 0.1, 0.03 + (i % 4) * 0.008, 6), { color: PALETTE.leafDark, top: PALETTE.moss, at: [s * (w / 2 - 0.22), -0.005, t] });
		}
	}
	return turned(wrap(`kit:bridge-${condition}`, p), along);
}

/** Neighbouring boards lie at different heights, so where a skewed pair overlap they don't share a plane (#442). */
const boardTop = (i: number): number => -(i % 3) * 0.013;

/** Weathered board colours, all light enough to stand clear of the water. */
function deckTone(p: Parts): number {
	return [RIVER.deckTop, 0xb8986e, 0xceb084, 0xbca078, 0xc4a47a][Math.floor(p.rng.next() * 5)]!;
}

/** Nail heads over the stringers and, on an old board, a split running in from one end. */
function addGrain(p: Parts, w: number, y: number, t: number, pitch: number, fresh: boolean): void {
	const f = new Faces();
	const up = y + PROUD;
	for (const sx of [-1, 1]) {
		const x = sx * (w / 2 - 0.35);
		const z = t + (p.rng.next() - 0.5) * pitch * 0.4;
		const head = up + PROUD;
		f.quad([x - 0.03, head, z], [x, head, z + 0.03], [x + 0.03, head, z], [x, head, z - 0.03]);
	}
	if (!fresh) {
		const s = p.rng.next() < 0.5 ? -1 : 1;
		const z = t + (p.rng.next() - 0.5) * pitch * 0.35;
		const l = w * (0.12 + p.rng.next() * 0.28);
		const x = s * (w / 2 - 0.12);
		f.outward([x, up, z - 0.014], [x, up, z + 0.014], [x - s * l, up, z + 0.02], [x - s * l, up, z + 0.02], [x, up - 1, z]);
	}
	p.add(f.build(), { color: fresh ? 0x5a4a3a : 0x5c4630 });
}

/** A pier of coursed blocks, wedge-ended against the current, weeded at the waterline. Broken off at `top` when `ruined`. */
function addPier(p: Parts, w: number, t: number, base: number, top: number, ruined: boolean): void {
	const half = w * 0.35;
	const foot = -BRIDGE_WATER_DEPTH - 0.1;
	p.add(new BoxGeometry(half * 2, top - base - 0.06, 0.78), { color: 0x4a423c, at: [0, (base + top) / 2 - 0.03, t] });
	const rows = Math.max(1, Math.round((top - foot) / 0.6));
	const ch = (top - foot) / rows;
	for (let r = 0; r < rows; r++) {
		const y = foot + r * ch;
		const cuts = r % 2 ? [-1, -0.34, 0.34, 1] : [-1, 0, 1];
		for (let i = 0; i < cuts.length - 1; i++) {
			const [a, b] = [cuts[i]! * half, cuts[i + 1]! * half];
			if (ruined && r === rows - 1 && p.rng.next() < 0.4) continue;
			p.add(block(p.rng, b - a - 0.02, ch - 0.02, 0.92, 0.04), { color: 0x4e4640, top: [PALETTE.stone, 0xa89c8e, 0x8a8078][(r + i) % 3], at: [(a + b) / 2, y, t] });
		}
		for (const s of [-1, 1]) {
			const nose = (yy: number, k: number): Point => [s * (half + 0.44 * k), yy, t];
			const jamb = (yy: number, side: number, k: number): Point => [s * half, yy, t + side * 0.45 * k];
			const f = new Faces();
			const inside: Point = [s * half, y + ch / 2, t];
			const lip = y + ch - 0.05;
			for (const side of [-1, 1]) {
				f.outward(jamb(y, side, 1), nose(y, 1), nose(lip, 1), jamb(lip, side, 1), inside);
				f.outward(jamb(lip, side, 1), nose(lip, 1), nose(y + ch - 0.01, 0.86), jamb(y + ch - 0.01, side, 0.88), inside);
			}
			f.outward(jamb(y + ch - 0.01, 1, 0.88), nose(y + ch - 0.01, 0.86), nose(y + ch - 0.01, 0.86), jamb(y + ch - 0.01, -1, 0.88), inside);
			p.add(f.build(), { color: 0x4e4640, top: r % 2 ? 0x8a8078 : PALETTE.stone });
		}
	}
	// A green waterline of weed, trailing downstream.
	for (let i = 0; i < 4; i++) {
		const side = i % 2 ? 1 : -1;
		const x = -half + ((i + 0.5) / 4) * half * 2;
		p.add(pebble(p.rng, 0.17, 0.14 + p.rng.next() * 0.14, 5), { color: PALETTE.leafDark, top: PALETTE.moss, at: [x, -BRIDGE_WATER_DEPTH - 0.03, t + side * 0.44], scale: [1.2, 1, 0.5] });
	}
	if (ruined) {
		for (let i = 0; i < 4; i++) p.add(pebble(p.rng, 0.26, 0.26), { color: PALETTE.stoneDark, top: i % 2 ? PALETTE.stone : PALETTE.moss, at: [(p.rng.next() - 0.5) * w * 0.6, top - 0.03, t + (p.rng.next() - 0.5) * 0.5], rot: [0.2, i, 0.15] });
		return;
	}
	// The bearer, its ends out past the deck on knee braces.
	p.add(new BoxGeometry(w + 0.36, 0.2, 0.34), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, -0.4, t] });
	for (const s of [-1, 1]) p.add(new BoxGeometry(0.12, 0.62, 0.12), { color: PALETTE.timberDark, at: [s * (half + 0.24), -0.66, t], rot: [0, 0, -s * 0.8] });
}

/**
 * A short run of deck boards filling a block, deck top at y = 0. `weak` is a
 * marked weak board the troll's slam breaks: dark rotten wood, sagging in a
 * V with pale split ends, so it reads by shape as well as value.
 */
export function deckPlank({ w = 3, d = 1, weak = false, seed = 1, burnt = false }: { w?: number; d?: number; weak?: boolean; seed?: number; burnt?: boolean } = {}): Group {
	const p = parts(seed, burnt);
	const n = Math.max(1, Math.round(d / BOARD));
	const pitch = d / n;
	for (let i = 0; i < n; i++) {
		const t = -d / 2 + (i + 0.5) * pitch;
		if (!weak) {
			const y = boardTop(i);
			p.add(board(p.rng, w * 0.98, 0.08, pitch * 0.88, 0.04), { color: RIVER.deck, top: deckTone(p), at: [0, y, t], rot: [0, (p.rng.next() - 0.5) * 0.02, 0] });
			addGrain(p, w, y, t, pitch, false);
			continue;
		}
		for (const sx of [-1, 1]) {
			p.add(board(p.rng, w * 0.48, 0.08, pitch * 0.86, 0.03), { color: 0x4a3420, top: i % 2 ? RIVER.weak : 0x6c4e32, at: [sx * w * 0.245, -0.05, t], rot: [0, 0, sx * 0.09] });
			// The break: pale splinters torn back along both halves.
			for (const k of [-0.2, 0.22]) {
				const l = 0.16 + p.rng.next() * 0.34;
				p.add(new ConeGeometry(0.075, l, 4), { color: 0xc8a070, top: 0xe8d0a0, at: [sx * (l / 2 + 0.03), -0.1 + l * 0.045, t + (k + sx * 0.05) * pitch], rot: [0, 0, -sx * (Math.PI / 2 - 0.09)], scale: [0.6, 1, 1] });
			}
		}
		p.add(new BoxGeometry(0.1, 0.06, pitch * 0.9), { color: 0xe8d0a0, at: [0, -0.17, t] });
	}
	if (weak) for (const sx of [-1, 1]) p.add(new BoxGeometry(0.16, 0.2, d), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.35), -0.21, 0] });
	return wrap(weak ? 'kit:deck-plank-weak' : 'kit:deck-plank', p);
}

/** The troll's club: a gnarled limb with a stone lashed to its head. Exported for the troll rig. */
export function addClub(p: Parts, at: [number, number, number], rot: [number, number, number], scale: number): void {
	// Laid out along +y in the club's own frame, then placed with one transform.
	const pieces: [BufferGeometry, number, number, [number, number, number]][] = [
		[new CylinderGeometry(0.1, 0.07, 1.6, 6), PALETTE.barkDark, PALETTE.bark, [0, 0.8, 0]],
		[lumpy(new IcosahedronGeometry(0.26, 0), 0.25, 5), PALETTE.stoneDark, PALETTE.stone, [0, 1.6, 0]],
		[new CylinderGeometry(0.2, 0.2, 0.08, 6), RIVER.rope, RIVER.rope, [0, 1.42, 0]],
		[new OctahedronGeometry(0.12, 0), PALETTE.barkDark, PALETTE.bark, [0.1, 1.0, 0.04]],
	];
	for (const [g, color, top, local] of pieces) {
		g.scale(scale, scale, scale);
		g.translate(local[0] * scale, local[1] * scale, local[2] * scale);
		p.add(g, { color, top, at, rot });
	}
}

/** Board-run segments between gaps. */
function spans(from: number, to: number, gaps: readonly (readonly [number, number])[]): [number, number][] {
	const out: [number, number][] = [];
	let a = from;
	for (const [g0, g1] of [...gaps].sort((x, y) => x[0] - y[0])) {
		if (g0 > a) out.push([a, Math.min(g0, to)]);
		a = Math.max(a, g1);
	}
	if (a < to) out.push([a, to]);
	return out;
}

function defaultGaps(L: number, p: Parts): [number, number][] {
	return [-0.22, 0.24].map((f) => {
		const c = f * L + (p.rng.next() - 0.5) * 0.4;
		const half = 0.45 + p.rng.next() * 0.25;
		return [c - half, c + half] as [number, number];
	});
}

function pierPositions(L: number): number[] {
	const n = Math.max(1, Math.floor(L / 5));
	return Array.from({ length: n }, (_, i) => -L / 2 + ((i + 1) * L) / (n + 1));
}

function turned(g: Group, along: 'x' | 'z'): Group {
	if (along === 'x') g.children[0]!.rotation.y = Math.PI / 2;
	return g;
}

function addDeck(p: Parts, w: number, a: number, b: number): void {
	const n = Math.max(1, Math.round((b - a) / BOARD));
	const pitch = (b - a) / n;
	for (let i = 0; i < n; i++) {
		const t = a + (i + 0.5) * pitch;
		p.add(board(p.rng, w * 0.97, 0.08, pitch * 0.88, 0.1), { color: RIVER.deck, top: deckTone(p), at: [0, boardTop(i), t], rot: [0, (p.rng.next() - 0.5) * 0.02, 0] });
		addGrain(p, w, boardTop(i), t, pitch, false);
	}
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.18, 0.22, b - a), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.35), -0.2, (a + b) / 2] });
}

/** A flower box hung on a rail post: the troll's garden reaching the bridge. */
function addFlowerBox(p: Parts, x: number, t: number): void {
	p.add(new BoxGeometry(0.2, 0.18, 0.52), { color: PALETTE.timberDark, top: 0x9a663c, at: [x, 0.7, t] });
	for (let i = 0; i < 4; i++) {
		const z = t - 0.18 + i * 0.12;
		const y = 0.9 + (i % 2) * 0.06;
		p.add(new ConeGeometry(0.09, 0.2, 4, 1, true), { color: PALETTE.leafDark, top: PALETTE.meadow, at: [x + (i % 2 ? 0.03 : -0.03), 0.86, z] });
		p.add(new ConeGeometry(0.075, 0.05, 5, 1, true), { color: [0xf0d050, 0xe87a8a, 0xf4f0e0, 0x9a8ae0][(i + Math.round(t)) & 3]!, at: [x, y, z], rot: [Math.PI + 0.25, i, 0] });
		p.add(new OctahedronGeometry(0.024, 0), { color: 0xe0a030, at: [x, y + 0.02, z] });
	}
}
