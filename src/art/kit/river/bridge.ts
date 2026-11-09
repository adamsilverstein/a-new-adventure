import type { Group} from 'three';
import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, type Parts } from '../parts';
import { parts, RIVER, wrap } from './common';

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

	// Abutments: stone blocks into each bank, wider than the deck.
	for (const s of [-1, 1]) {
		const t = s * (L / 2 - 0.6);
		p.add(lumpy(new BoxGeometry(w + 0.9, -base, 1.2, 3, 3, 1), 0.03, seed + s), { color: 0x4e4640, top: PALETTE.stone, at: [0, base / 2 - 0.1, t], tint: 0.08 });
		for (const sx of [-1, 1]) p.add(lumpy(new BoxGeometry(0.5, 0.9, 1.3), 0.05, seed + sx), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [sx * (w / 2 + 0.2), 0.3, t], tint: 0.08 });
	}
	// Piers with cutwaters pointing up and downstream.
	for (const t of piers) {
		const top = condition === 'fallen' ? -1.0 - p.rng.next() * 0.4 : -0.3;
		const ph = top - base;
		p.add(lumpy(new BoxGeometry(w * 0.7, ph, 0.9, 2, 3, 1), 0.04, seed + Math.round(t * 10)), { color: 0x4e4640, top: PALETTE.stone, at: [0, base + ph / 2, t], tint: 0.08 });
		for (const sx of [-1, 1]) {
			p.add(new ConeGeometry(0.64, ph, 4), { color: 0x4e4640, top: PALETTE.stoneDark, at: [sx * (w * 0.35), base + ph / 2, t], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.7] });
		}
		// A green waterline of weed.
		p.add(new BoxGeometry(w * 0.72 + 0.04, 0.18, 0.94), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0, -BRIDGE_WATER_DEPTH + 0.05, t] });
		if (condition === 'fallen') {
			for (let i = 0; i < 3; i++) p.add(lumpy(new DodecahedronGeometry(0.25, 0), 0.25, seed + i), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [(p.rng.next() - 0.5) * w * 0.6, top + 0.1, t + (p.rng.next() - 0.5) * 0.5] });
		} else {
			p.add(new BoxGeometry(w + 0.3, 0.22, 0.5), { color: PALETTE.timberDark, at: [0, -0.25, t] });
		}
	}

	if (condition === 'fallen') {
		// A metre of deck left on each abutment, then the span hanging into the river.
		for (const s of [-1, 1]) {
			const t0 = s * (L / 2 - 0.6);
			addDeck(p, w, t0 - 0.6, t0 + 0.6, RIVER.deck, RIVER.deckTop);
			for (const sx of [-1, 1]) p.add(new BoxGeometry(0.12, 0.9, 0.12), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.08), 0.45, t0 + s * 0.2] });
			const frag = 2.2 + p.rng.next() * 0.8;
			const tilt = 0.55 + p.rng.next() * 0.2;
			const hinge = s * (L / 2 - 1.2);
			const g = p.rng.next() < 0.5 ? 1 : 0.85;
			for (let k = 0; k < Math.round(frag / BOARD); k++) {
				const r = (k + 0.5) * BOARD;
				if (p.rng.next() < 0.15) continue;
				p.add(new BoxGeometry(w * g * (0.85 + p.rng.next() * 0.15), 0.08, BOARD * 0.86), {
					color: RIVER.deck,
					top: RIVER.deckTop,
					at: [(p.rng.next() - 0.5) * 0.2, -0.05 - Math.sin(tilt) * r, hinge - s * Math.cos(tilt) * r],
					rot: [-s * tilt, (p.rng.next() - 0.5) * 0.12, (p.rng.next() - 0.5) * 0.1],
				});
			}
			for (const sx of [-1, 1]) {
				p.add(new BoxGeometry(0.16, 0.2, frag), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.3), -0.2 - (Math.sin(tilt) * frag) / 2, hinge - (s * Math.cos(tilt) * frag) / 2], rot: [-s * tilt, 0, 0] });
			}
		}
		// Loose boards and a broken rail adrift in the middle.
		for (let i = 0; i < 6; i++) {
			p.add(new BoxGeometry(w * (0.4 + p.rng.next() * 0.5), 0.08, BOARD * 0.86), { color: RIVER.deck, top: RIVER.deckTop, at: [(p.rng.next() - 0.5) * w, -BRIDGE_WATER_DEPTH + 0.02, (p.rng.next() - 0.5) * L * 0.4], rot: [0, p.rng.next() * 3, (p.rng.next() - 0.5) * 0.3] });
		}
		return turned(wrap('kit:bridge-fallen', p), along);
	}

	// Stringers, snapped at each gap with splintered ends.
	const runs = spans(-L / 2, L / 2, holes);
	for (const [a, b] of runs) {
		for (const sx of [-1, 1]) {
			p.add(new BoxGeometry(0.18, 0.22, b - a), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.35), -0.19, (a + b) / 2] });
			if (condition === 'broken') {
				for (const [e, dir] of [
					[a, -1],
					[b, 1],
				] as const) {
					if (Math.abs(Math.abs(e) - L / 2) < 0.01) continue;
					p.add(new ConeGeometry(0.08, 0.3, 4), { color: 0xc8a878, at: [sx * (w / 2 - 0.35), -0.19, e + dir * 0.12], rot: [dir * Math.PI / 2, 0, 0] });
				}
			}
		}
	}
	// Boards: weathered grey-brown, mossy at the edges; pale new boards where a mended bridge was patched.
	const n = Math.round(L / BOARD);
	for (let i = 0; i < n; i++) {
		const t0 = -L / 2 + i * (L / n);
		const t1 = t0 + L / n;
		const patched = inGap(t0, t1);
		if (patched && condition === 'broken') continue;
		const fresh = patched && condition === 'mended';
		const ragged = condition === 'broken' && holes.some(([a, b]) => Math.abs(t1 - a) < L / n || Math.abs(t0 - b) < L / n);
		p.add(new BoxGeometry(w * (ragged ? 0.6 + p.rng.next() * 0.3 : 0.94 + p.rng.next() * 0.06), 0.08, (L / n) * 0.86), {
			color: fresh ? 0xb89868 : RIVER.deck,
			top: fresh ? RIVER.newDeck : RIVER.deckTop,
			at: [ragged ? (p.rng.next() - 0.5) * w * 0.3 : 0, -0.04 - (ragged ? 0.03 : 0), (t0 + t1) / 2],
			rot: [ragged ? (p.rng.next() - 0.5) * 0.15 : 0, (p.rng.next() - 0.5) * (fresh ? 0.02 : 0.06), ragged ? (p.rng.next() - 0.5) * 0.12 : 0],
		});
		if (fresh && i % 2 === 0) for (const sx of [-1, 1]) p.add(new BoxGeometry(0.06, 0.1, 0.1), { color: RIVER.rope, at: [sx * (w / 2 - 0.35), -0.06, (t0 + t1) / 2] });
	}
	// Rails: posts every 1.5 m, a top rail between them.
	const posts = Math.max(2, Math.round(L / 1.5) + 1);
	for (const sx of [-1, 1]) {
		const x = sx * (w / 2 - 0.08);
		for (let i = 0; i < posts; i++) {
			const t = -L / 2 + 0.1 + (i * (L - 0.2)) / (posts - 1);
			if (condition === 'broken' && inGap(t - 0.1, t + 0.1)) continue;
			const fresh = condition === 'mended' && inGap(t - 0.75, t + 0.75);
			const ph = condition === 'broken' && p.rng.next() < 0.2 ? 0.45 : 1.0;
			p.add(new BoxGeometry(0.12, ph + 0.2, 0.12), { color: fresh ? 0xb89868 : PALETTE.timberDark, top: fresh ? RIVER.newDeck : PALETTE.timber, at: [x, (ph + 0.2) / 2 - 0.2, t] });
			if (condition === 'mended' && i % 3 === 1) addFlowerBox(p, x + sx * 0.18, t);
			if (i === posts - 1) continue;
			const tn = -L / 2 + 0.1 + ((i + 1) * (L - 0.2)) / (posts - 1);
			const mid = (t + tn) / 2;
			const seg = tn - t;
			if (condition === 'broken') {
				if (inGap(t, tn) || ph < 1) {
					// A rail hanging from one end, or gone.
					if (p.rng.next() < 0.5) p.add(new BoxGeometry(0.08, 0.1, seg * 0.8), { color: RIVER.deck, top: RIVER.deckTop, at: [x, 0.55, t + seg * 0.36], rot: [0.8, 0, 0] });
					continue;
				}
				if (p.rng.next() < 0.15) continue;
			}
			const freshRail = condition === 'mended' && inGap(t, tn);
			p.add(new BoxGeometry(0.1, 0.1, seg + 0.05), { color: freshRail ? 0xb89868 : RIVER.deck, top: freshRail ? RIVER.newDeck : RIVER.deckTop, at: [x, 0.95, mid] });
			p.add(new BoxGeometry(0.06, 0.08, seg), { color: RIVER.deck, at: [x, 0.5, mid] });
		}
	}
	// Moss on the old boards and a bird's nest on a post for a broken bridge.
	if (condition === 'broken') {
		for (let i = 0; i < 6; i++) p.add(new BoxGeometry(0.3 + p.rng.next() * 0.3, 0.02, 0.2), { color: PALETTE.moss, at: [(p.rng.next() < 0.5 ? -1 : 1) * (w / 2 - 0.2), 0.005, (p.rng.next() - 0.5) * L * 0.9] });
	}
	return turned(wrap(`kit:bridge-${condition}`, p), along);
}

/**
 * A short run of deck boards filling a block, deck top at y = 0. `weak` is a
 * marked weak board the troll's slam breaks: dark rotten wood, sagging in a
 * V with pale split ends, so it reads by shape as well as value.
 */
export function deckPlank({ w = 3, d = 1, weak = false, seed = 1, burnt = false }: { w?: number; d?: number; weak?: boolean; seed?: number; burnt?: boolean } = {}): Group {
	const p = parts(seed, burnt);
	const n = Math.max(1, Math.round(d / BOARD));
	for (let i = 0; i < n; i++) {
		const t = -d / 2 + (i + 0.5) * (d / n);
		if (!weak) {
			p.add(new BoxGeometry(w * 0.96, 0.08, (d / n) * 0.86), { color: RIVER.deck, top: RIVER.deckTop, at: [0, -0.04, t] });
			continue;
		}
		for (const sx of [-1, 1]) {
			p.add(new BoxGeometry(w * 0.48, 0.08, (d / n) * 0.86), { color: 0x4a3420, top: RIVER.weak, at: [sx * w * 0.245, -0.09, t], rot: [0, 0, sx * 0.09] });
		}
		p.add(new BoxGeometry(0.1, 0.1, (d / n) * 0.9), { color: 0xe8d0a0, at: [0, -0.16, t] });
	}
	if (weak) for (const sx of [-1, 1]) p.add(new BoxGeometry(0.16, 0.2, d), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.35), -0.19, 0] });
	return wrap(weak ? 'kit:deck-plank-weak' : 'kit:deck-plank', p);
}

/** The troll's toll post: a sign of three coins, a coin box and a bell. Front faces +z. */
export function tollPost({ seed = 1 }: { seed?: number } = {}): Group {
	const p = parts(seed);
	p.add(lumpy(new CylinderGeometry(0.11, 0.14, 1.9, 6), 0.05, seed), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, 0.95, 0] });
	p.add(new BoxGeometry(0.9, 0.5, 0.06), { color: 0x8a6a48, top: RIVER.deckTop, at: [0.3, 1.55, 0.1], rot: [0, 0, -0.04] });
	for (let i = 0; i < 3; i++) p.add(new CylinderGeometry(0.09, 0.09, 0.03, 8), { color: PALETTE.gold, at: [0.06 + i * 0.24, 1.55, 0.15], rot: [Math.PI / 2, 0, 0] });
	p.add(new BoxGeometry(0.5, 0.06, 0.4), { color: PALETTE.timber, at: [0, 0.95, 0.2] });
	p.add(new BoxGeometry(0.36, 0.26, 0.28), { color: 0x5a3a22, top: PALETTE.timber, at: [0, 1.11, 0.22] });
	p.add(new BoxGeometry(0.38, 0.05, 0.3), { color: PALETTE.iron, at: [0, 1.2, 0.22] });
	p.add(new BoxGeometry(0.1, 0.02, 0.02), { color: 0x14100c, at: [0, 1.25, 0.22] });
	p.add(new BoxGeometry(0.5, 0.08, 0.08), { color: PALETTE.timberDark, at: [-0.25, 1.85, 0] });
	p.add(new CylinderGeometry(0.06, 0.12, 0.16, 8, 1, true), { color: 0xb08a3a, top: PALETTE.gold, at: [-0.42, 1.72, 0] });
	for (let i = 0; i < 3; i++) p.add(lumpy(new IcosahedronGeometry(0.14, 0), 0.25, seed + i), { color: PALETTE.stoneDark, top: PALETTE.moss, at: [Math.sin(i * 2.1) * 0.25, 0.07, Math.cos(i * 2.1) * 0.25] });
	return wrap('kit:toll-post', p);
}

/** A cairn of river stones. `troll` lays the troll's club across it, mossed over (the `slain` bridge-foot). */
export function cairn({ troll = false, seed = 1 }: { troll?: boolean; seed?: number } = {}): Group {
	const p = parts(seed);
	const rows = troll ? 5 : 4;
	for (let r = 0; r < rows; r++) {
		const left = rows - 1 - r;
		const ring = left === 0 ? 1 : left + 2;
		const s = (troll ? 0.3 : 0.22) * (1 - r * 0.12);
		const rad = left * s * 0.65;
		const y = r * (troll ? 0.3 : 0.22) + s * 0.5;
		for (let i = 0; i < ring; i++) {
			const a = (i / ring) * Math.PI * 2 + r;
			p.add(lumpy(new DodecahedronGeometry(s, 0), 0.25, seed + r * 9 + i), { color: PALETTE.stoneDark, top: r === rows - 1 ? PALETTE.moss : PALETTE.stone, at: [Math.sin(a) * rad, y, Math.cos(a) * rad], scale: [1.2, 0.75, 1] });
		}
	}
	if (troll) {
		addClub(p, [0, 0.5, 0.75], [0, 0.4, Math.PI / 2 - 0.12], 1);
		for (let i = 0; i < 5; i++) {
			const a = p.rng.next() * Math.PI * 2;
			p.add(new SphereGeometry(0.06, 5, 3), { color: [0xf4f0e0, 0xf0d050, 0xe87a8a][i % 3] ?? 0xffffff, at: [Math.sin(a) * 1.0, 0.06, Math.cos(a) * 0.9] });
		}
	}
	return wrap(troll ? 'kit:troll-cairn' : 'kit:cairn', p);
}

/** A small rowing boat, 3 m long along z. `capsized` turns it over, half sunk (a `died` state). */
export function boat({ capsized = false, seed = 1 }: { capsized?: boolean; seed?: number } = {}): Group {
	const p = parts(seed);
	if (capsized) {
		p.add(new SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), { color: 0x6a4428, top: 0x8a5a36, at: [0, -0.12, 0], scale: [0.6, 0.38, 1.5] });
		p.add(new BoxGeometry(0.08, 0.06, 2.9), { color: PALETTE.timberDark, at: [0, 0.24, 0] });
	} else {
		p.add(new SphereGeometry(1, 10, 4, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), { color: 0x6a4428, top: 0x8a5a36, at: [0, 0.3, 0], scale: [0.6, 0.38, 1.5] });
		// The inside, darker, a little below the gunwale.
		p.add(new CylinderGeometry(1, 1, 0.04, 10), { color: 0x3a2416, at: [0, 0.24, 0], scale: [0.52, 1, 1.38] });
		p.add(new BoxGeometry(1.05, 0.06, 0.26), { color: PALETTE.timber, at: [0, 0.3, 0.2] });
		p.add(new BoxGeometry(0.9, 0.06, 0.22), { color: PALETTE.timber, at: [0, 0.3, -0.7] });
		for (const sx of [-1, 1]) p.add(new BoxGeometry(0.06, 0.04, 2.2), { color: PALETTE.timber, at: [sx * 0.15, 0.29, -0.1], rot: [0, sx * 0.05, 0] });
	}
	return wrap(capsized ? 'kit:boat-capsized' : 'kit:boat', p);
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

function addDeck(p: Parts, w: number, a: number, b: number, color: number, top: number): void {
	const n = Math.max(1, Math.round((b - a) / BOARD));
	for (let i = 0; i < n; i++) p.add(new BoxGeometry(w * 0.95, 0.08, ((b - a) / n) * 0.86), { color, top, at: [0, -0.04, a + (i + 0.5) * ((b - a) / n)] });
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.18, 0.22, b - a), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.35), -0.19, (a + b) / 2] });
}

/** A flower box hung on a rail post: the troll's garden reaching the bridge. */
function addFlowerBox(p: Parts, x: number, t: number): void {
	p.add(new BoxGeometry(0.2, 0.18, 0.5), { color: PALETTE.timber, at: [x, 0.7, t] });
	for (let i = 0; i < 4; i++) {
		p.add(new OctahedronGeometry(0.07, 0), { color: [0xf0d050, 0xe87a8a, 0xf4f0e0, 0x9a8ae0][(i + Math.round(t)) & 3] ?? 0xffffff, at: [x, 0.86, t - 0.18 + i * 0.12] });
		p.add(new ConeGeometry(0.03, 0.15, 3), { color: PALETTE.leafDark, top: PALETTE.meadow, at: [x + 0.04, 0.83, t - 0.12 + i * 0.12] });
	}
}
