import type { Rect } from '../ground';
import { PALETTE } from '../../palette';
import { addStone, addTuft, hewn } from '../carve';
import { Parts } from '../parts';
import { noise2 } from './field';
import type { ShoreLine } from './shore';

/** Water's surface, metres: where reeds stand up out of it. */
const SURFACE = { deep: -0.26, ford: -0.1, pit: 0 } as const;
/** How much further down things standing in water reach, so nothing hangs in the air when a river draws back. */
const SUNK = 0.22;

export interface Dressing {
	lines: readonly ShoreLine[];
	seed: number;
	/** Burnt ground: stones only, and dark. */
	burnt?: boolean;
	/** Reeds in the water's edge, rather than the forest's grass. */
	reeds?: boolean;
	/** Places to leave bare: boards, doorways, chests. */
	clear: readonly Rect[];
}

/**
 * Stones and plants along a drawn edge: half in the ground, half over it, in
 * loose groups with bare stretches between. All low, so nothing in a fight hides
 * behind them, and nothing here stops a foot or a bolt.
 */
export function dressShore({ lines, seed, burnt = false, reeds = false, clear }: Dressing): Parts {
	const p = new Parts(seed + 91);
	const { rng } = p;
	let due = 0.4;
	for (const l of lines) {
		if (l.over === 'ford') continue;
		const len = Math.hypot(l.x1 - l.x0, l.z1 - l.z0);
		due -= len;
		if (due > 0 || len < 1e-4) continue;
		const t = rng.next();
		const [x, z] = [l.x0 + (l.x1 - l.x0) * t, l.z0 + (l.z1 - l.z0) * t];
		// Stones and reeds gather in some places and leave others alone.
		const crowd = noise2(x, z, 2.6, seed + 92);
		due = crowd > 0.52 ? 0.25 + rng.next() * 0.45 : 0.9 + rng.next() * 1.4;
		if (clear.some((r) => Math.abs(x - r.x) < r.w / 2 + 0.35 && Math.abs(z - r.z) < r.d / 2 + 0.35)) continue;
		// Out over the opening.
		const [ox, oz] = [-(l.z1 - l.z0) / len, (l.x1 - l.x0) / len];
		if (rng.next() < 0.55 || burnt) {
			const s = 0.16 + rng.next() ** 2 * 0.3;
			const out = l.kind === 'pit' ? -0.02 : 0.04 + s * 0.12;
			const dry = l.kind === 'pit';
			const foot = dry ? 0 : SURFACE[l.kind] - SUNK + 0.06;
			addStone(p, hewn(rng, { w: s * 1.35, d: s, h: s * 0.5 + 0.06 - foot, sides: 6, shoulders: 4, shoulder: 0.86, slant: 0.06, chips: 0 }), {
				color: burnt ? 0x2c2826 : dry ? 0x57504a : 0x5c6468,
				top: burnt ? 0x5a544e : dry ? 0x9a8f80 : rng.next() < 0.25 ? 0x86a05c : 0xc4c0b4,
				at: [x + ox * out, foot - 0.06, z + oz * out],
				rot: [0, rng.next() * Math.PI, 0],
			});
			continue;
		}
		if (l.kind === 'pit' || !reeds) {
			// Turf spilling over the lip.
			addTuft(p, x + ox * 0.02, z + oz * 0.02, 0.2 + rng.next() * 0.16, 5, PALETTE.leafDark, PALETTE.moss, -0.01);
			continue;
		}
		// Never on the camera's side, where they would stand in front of the water and its edge.
		if (oz < -0.35) continue;
		const n = 2 + Math.floor(rng.next() * 3);
		for (let i = 0; i < n; i++) {
			const [along, out] = [(rng.next() - 0.5) * 0.5, 0.1 + rng.next() * 0.16];
			addTuft(p, x + ox * out - oz * along, z + oz * out + ox * along, 0.42 + rng.next() * 0.3 + SUNK, 4, 0x4e7a3c, i % 2 ? 0xc8cc78 : 0x9cb85a, SURFACE[l.kind] - SUNK);
		}
	}
	return p;
}
