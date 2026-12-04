import {
	BoxGeometry,
	CylinderGeometry,
	Group,
	LatheGeometry,
	PlaneGeometry,
	SphereGeometry,
	TorusGeometry,
	Vector2,
} from 'three';
import { materials } from '../materials';
import { PALETTE } from '../palette';
import type { Footprint } from './nature';
import { lumpy, Parts, PROUD } from './parts';

const wrap = (name: string, parts: Parts): Group => {
	const g = new Group();
	g.name = name;
	g.add(parts.build(`${name}:mesh`));
	return g;
};

const lathe = (pts: [number, number][], seg = 12) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);

/**
 * A village house filling a block footprint: plaster over a stone footing,
 * timber framing, a terracotta gable roof along the long side, a chimney, and
 * a door and shuttered windows on the camera (+z) side. Walls are `h` tall;
 * the roof sits above.
 */
export function house({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const plaster = [PALETTE.plaster, 0xf3e6cc, 0xe6d2ae][seed % 3] ?? PALETTE.plaster;
	const roofColour = [PALETTE.roof, PALETTE.terracotta, 0x9a4a36][(seed >> 2) % 3] ?? PALETTE.roof;
	const foot = Math.min(0.6, h * 0.18);
	p.add(new BoxGeometry(w + 0.08, foot, d + 0.08), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [0, foot / 2, 0] });
	p.add(new BoxGeometry(w, h - foot, d), { color: PALETTE.plasterShade, top: plaster, at: [0, foot + (h - foot) / 2, 0], tint: 0.03 });
	// Timber frame: corner posts, a sill beam and a top plate.
	const t = 0.16;
	// The posts stand clear of the sill and top plates, whose faces would otherwise lie on theirs, and stop under the wall's top.
	const postH = h - foot - PROUD;
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(new BoxGeometry(t + 2 * PROUD, postH, t + 2 * PROUD), { color: PALETTE.timberDark, at: [(sx * w) / 2, foot + postH / 2, (sz * d) / 2] });
	for (const y of [foot + 0.05, h - 0.08]) {
		p.add(new BoxGeometry(w + 0.04, t * 0.8, t), { color: PALETTE.timber, at: [0, y, d / 2] });
		p.add(new BoxGeometry(w + 0.04, t * 0.8, t), { color: PALETTE.timber, at: [0, y, -d / 2] });
		p.add(new BoxGeometry(t, t * 0.8, d + 0.04), { color: PALETTE.timber, at: [w / 2, y, 0] });
		p.add(new BoxGeometry(t, t * 0.8, d + 0.04), { color: PALETTE.timber, at: [-w / 2, y, 0] });
	}
	// Braces on the front face, a storybook half-timbered look.
	const bays = Math.max(1, Math.round(w / 2.5));
	for (let i = 1; i < bays; i++) p.add(new BoxGeometry(t * 0.8, h - foot, t * 0.6), { color: PALETTE.timber, at: [-w / 2 + (i * w) / bays, foot + (h - foot) / 2, d / 2 + 0.02] });

	// Gable roof along the longer side, overhanging the walls.
	const along = w >= d;
	const span = (along ? d : w) + 0.7;
	const len = (along ? w : d) + 0.7;
	const rise = span * 0.42;
	const slope = Math.hypot(span / 2, rise);
	const pitch = Math.atan2(rise, span / 2);
	for (const s of [-1, 1]) {
		// The two slopes cross at the ridge: one runs a little longer, so their ends aren't on one plane.
		const slopeLen = len + (s > 0 ? 2 * PROUD : 0);
		p.add(new BoxGeometry(along ? slopeLen : 0.14, 0.14, along ? slope + 0.1 : slopeLen), {
			color: roofColour,
			top: 0xd8784e,
			at: along ? [0, h + rise / 2, (s * span) / 4] : [(s * span) / 4, h + rise / 2, 0],
			rot: along ? [s * pitch, 0, 0] : [0, 0, -s * pitch],
			scale: along ? [1, 1, 1] : [1, 1, 1],
		});
		// Tile courses: thin ridges across each slope.
		for (let k = 1; k < 4; k++) {
			const f = k / 4;
			const off = (span / 2) * (1 - f);
			// Tile courses stop short of the slope's ends.
			p.add(new BoxGeometry(along ? len - 2 * PROUD : 0.05, 0.05, along ? 0.05 : len - 2 * PROUD), {
				color: 0x8a3624,
				at: along ? [0, h + rise * f + 0.09, s * off] : [s * off, h + rise * f + 0.09, 0],
			});
		}
	}
	// Gable ends, filled with plaster.
	for (const s of [-1, 1]) {
		const tri = new CylinderGeometry(span / 2 / Math.cos(Math.PI / 6) * 0.86, span / 2 / Math.cos(Math.PI / 6) * 0.86, 0.12, 3);
		p.add(tri, {
			color: plaster,
			at: along ? [(s * (w - 0.04)) / 2, h + rise * 0.32, 0] : [0, h + rise * 0.32, (s * (d - 0.04)) / 2],
			rot: along ? [Math.PI / 2, 0, Math.PI / 2] : [Math.PI / 2, 0, 0],
			scale: along ? [(d / span) * 1.02, 1, (rise / (span / 2)) * 0.58] : [(w / span) * 1.02, 1, (rise / (span / 2)) * 0.58],
		});
	}
	p.add(new BoxGeometry(along ? len + 0.1 : 0.22, 0.2, along ? 0.22 : len + 0.1), { color: PALETTE.timberDark, at: [0, h + rise + 0.02, 0] });
	// Chimney.
	const cx = along ? w * 0.28 : 0;
	const cz = along ? -d * 0.12 : -d * 0.28;
	p.add(new BoxGeometry(0.55, rise + 0.9, 0.55), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [cx, h + (rise + 0.9) / 2, cz] });

	// Door and windows on the camera side.
	const doorX = (p.rng.next() - 0.5) * w * 0.3;
	// The door stands clear of the sill beam it crosses.
	const doorD = t / 2 + PROUD;
	p.add(new BoxGeometry(1.1, 1.9, doorD), { color: PALETTE.timberDark, top: PALETTE.timber, at: [doorX, foot + 0.95, d / 2 + doorD / 2] });
	p.add(new SphereGeometry(0.04, 6, 4), { color: PALETTE.gold, at: [doorX + 0.38, foot + 0.95, d / 2 + doorD + 0.02] });
	const windows = Math.max(1, Math.floor((w - 1.6) / 2.2));
	for (let i = 0; i < windows; i++) {
		const x = -w / 2 + ((i + 0.5) * w) / windows;
		if (Math.abs(x - doorX) < 1.1) continue;
		const y = foot + (h - foot) * 0.6;
		p.add(new BoxGeometry(0.7, 0.65, 0.06), { color: 0x2e3a4a, top: 0x5a7090, at: [x, y, d / 2 + 0.03] });
		for (const sx of [-1, 1]) p.add(new BoxGeometry(0.34, 0.7, 0.05), { color: 0x4f7a58, at: [x + sx * 0.54, y, d / 2 + 0.05] });
		p.add(new BoxGeometry(0.9, 0.12, 0.2), { color: PALETTE.timber, at: [x, y - 0.4, d / 2 + 0.08] });
		// Window box flowers.
		for (let k = 0; k < 3; k++) p.add(new SphereGeometry(0.09, 5, 4), { color: [PALETTE.mushroom, 0xf0d050, 0xf0f0e8][k] ?? 0xffffff, at: [x - 0.25 + k * 0.25, y - 0.28, d / 2 + 0.12] });
	}
	return wrap('kit:house', p);
}

/** How much prouder each overlapping wall stone stands than the one under it, metres, and how many steps there are. */
export const STONE_STAGGER = 0.0015;
export const STONE_STAGGER_LEVELS = 6;

/**
 * A stone wall segment filling a footprint: footing, coursed stone with a few
 * proud stones, a capstone row, and ivy here and there. Village boundary
 * walls, low walls and thin `wall` blocks.
 */
export function stoneWall({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	p.add(new BoxGeometry(w, h, d), { color: 0x857a70, top: 0xb0a496, at: [0, h / 2, 0], tint: 0.04 });
	const along = w >= d;
	const len = along ? w : d;
	const thick = along ? d : w;
	// Capstones.
	const caps = Math.max(1, Math.round(len / 1.1));
	for (let i = 0; i < caps; i++) {
		const t = -len / 2 + (i + 0.5) * (len / caps);
		const s = len / caps - 0.04;
		p.add(new BoxGeometry(along ? s : thick + 0.12, 0.16, along ? thick + 0.12 : s), {
			color: PALETTE.stone,
			top: 0xc8bcae,
			at: along ? [t, h + 0.06, 0] : [0, h + 0.06, t],
			rot: [0, 0, (p.rng.next() - 0.5) * 0.04],
		});
	}
	// Proud stones on both faces, and course lines.
	const stones = Math.round(len * h * 0.35);
	const placed: { face: number; t: number; y: number; sw: number; sh: number; level: number }[] = [];
	for (let i = 0; i < stones; i++) {
		const t = (p.rng.next() - 0.5) * (len - 0.4);
		const y = 0.15 + p.rng.next() * (h - 0.35);
		const face = p.rng.next() < 0.5 ? -1 : 1;
		const sw = 0.3 + p.rng.next() * 0.3;
		const sh = 0.16 + p.rng.next() * 0.1;
		// A stone that overlaps one already on its face stands a step prouder or less proud, so the two never
		// share a front face (#442). The steps stay under the 1 cm a stone is set into the wall, so none floats off it.
		const taken = new Set(placed.filter((q) => q.face === face && Math.abs(q.t - t) < (q.sw + sw) / 2 && Math.abs(q.y - y) < (q.sh + sh) / 2).map((q) => q.level));
		let level = 0;
		while (taken.has(level) && level < STONE_STAGGER_LEVELS - 1) level++;
		placed.push({ face, t, y, sw, sh, level });
		const o = (face * thick) / 2 + face * (0.02 + level * STONE_STAGGER);
		p.add(new BoxGeometry(along ? sw : 0.06, sh, along ? 0.06 : sw), {
			color: p.rng.next() < 0.5 ? PALETTE.stone : 0xa89c90,
			at: along ? [t, y, o] : [o, y, t],
		});
	}
	for (let y = 0.5; y < h - 0.2; y += 0.55) {
		for (const face of [-1, 1]) {
			const o = (face * thick) / 2 + face * 0.01;
			p.add(new BoxGeometry(along ? len : 0.02, 0.04, along ? 0.02 : len), { color: 0x5a524c, at: along ? [0, y, o] : [o, y, 0] });
		}
	}
	// Ivy.
	if (h > 1.2) {
		for (let i = 0; i < Math.round(len / 3); i++) {
			const t = (p.rng.next() - 0.5) * len * 0.8;
			const face = p.rng.next() < 0.5 ? -1 : 1;
			const o = (face * thick) / 2 + face * 0.08;
			p.add(lumpy(new SphereGeometry(0.45, 6, 4), 0.3, seed + i), {
				color: PALETTE.leafDark,
				top: PALETTE.leaf,
				at: along ? [t, h * 0.7, o] : [o, h * 0.7, t],
				scale: along ? [1.2, 1.4, 0.35] : [0.35, 1.4, 1.2],
			});
		}
	}
	return wrap('kit:stone-wall', p);
}

/** A stone column with a base and capital (village `pillar` blocks). */
export function column({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const r = Math.min(w, d) / 2;
	p.add(new BoxGeometry(w, 0.25, d), { color: PALETTE.stoneDark, at: [0, 0.125, 0] });
	p.add(new CylinderGeometry(r * 0.78, r * 0.85, h - 0.5, 10), { color: PALETTE.stone, top: 0xc8bcae, at: [0, 0.25 + (h - 0.5) / 2, 0] });
	p.add(new BoxGeometry(w, 0.25, d), { color: PALETTE.stone, at: [0, h - 0.125, 0] });
	return wrap('kit:column', p);
}

/** A timber deck or stall platform on posts (`platform` blocks). Thin, tall ones become a wattle screen. */
export function platform({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	if (Math.min(w, d) < 0.8 && h >= 0.9) {
		// Wattle hurdle: posts with woven withies, a hunter's hide.
		const along = w >= d;
		const len = along ? w : d;
		const posts = Math.max(2, Math.round(len / 0.6) + 1);
		for (let i = 0; i < posts; i++) {
			const t = -len / 2 + (i * len) / (posts - 1);
			p.add(new CylinderGeometry(0.05, 0.06, h + 0.15, 5), { color: PALETTE.barkDark, at: along ? [t, (h + 0.15) / 2, 0] : [0, (h + 0.15) / 2, t] });
		}
		for (let y = 0.15; y < h; y += 0.14) {
			p.add(new BoxGeometry(along ? len : 0.12, 0.09, along ? 0.12 : len), { color: (y * 10) % 2 < 1 ? PALETTE.straw : 0xb8954a, at: [0, y, 0] });
		}
		return wrap('kit:hurdle', p);
	}
	const plank = 0.08;
	// The legs stop just under the deck, so their tops don't share its plane.
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(new BoxGeometry(0.16, h - PROUD, 0.16), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.12), (h - PROUD) / 2, sz * (d / 2 - 0.12)] });
	const along = w >= d;
	const n = Math.max(1, Math.round((along ? d : w) / 0.3));
	for (let i = 0; i < n; i++) {
		const t = -(along ? d : w) / 2 + (i + 0.5) * ((along ? d : w) / n);
		p.add(new BoxGeometry(along ? w : (w / n) * 0.92, plank, along ? (d / n) * 0.92 : d), {
			color: p.rng.next() < 0.5 ? PALETTE.timber : 0x8a5a36,
			at: along ? [0, h - plank / 2, t] : [t, h - plank / 2, 0],
		});
	}
	return wrap('kit:platform', p);
}

/** A split-rail fence filling a footprint. */
export function fence({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const len = along ? w : d;
	const posts = Math.max(2, Math.round(len / 1.2) + 1);
	for (let i = 0; i < posts; i++) {
		const t = -len / 2 + (i * len) / (posts - 1);
		p.add(new BoxGeometry(0.14, h + 0.1, 0.14), { color: PALETTE.timberDark, at: along ? [t, (h + 0.1) / 2, 0] : [0, (h + 0.1) / 2, t], rot: [0, 0, (p.rng.next() - 0.5) * 0.08] });
	}
	for (const y of [h * 0.4, h * 0.85]) p.add(new BoxGeometry(along ? len : 0.08, 0.1, along ? 0.08 : len), { color: PALETTE.timber, at: [0, y, 0] });
	return wrap('kit:fence', p);
}

/** A clay pot, about 0.75 m tall, with a painted band. */
export function pot({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const pts: [number, number][] = [
		[0.01, 0],
		[0.2, 0.01],
		[0.3, 0.16],
		[0.33, 0.32],
		[0.28, 0.5],
		[0.18, 0.62],
		[0.16, 0.68],
		[0.22, 0.74],
		[0.15, 0.75],
	];
	p.add(lumpy(lathe(pts, 9), 0.03, seed), { color: 0xb05a34, top: PALETTE.clay, at: [0, 0, 0] });
	p.add(new TorusGeometry(0.325, 0.022, 3, 9), { color: [0x3d5f8a, 0xf0e4c8, 0x4c7a2c][seed % 3] ?? 0xf0e4c8, at: [0, 0.34, 0], rot: [Math.PI / 2, 0, 0] });
	return wrap('kit:pot', p);
}

/** A slatted crate, 0.85 m on a side. */
export function crate({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const s = 0.85;
	p.add(new BoxGeometry(s - 0.04, s - 0.04, s - 0.04), { color: 0x7a5530, at: [0, s / 2, 0] });
	// Edge frame on every face.
	const f = 0.1;
	for (const y of [f / 2, s - f / 2]) {
		for (const sz of [-1, 1]) p.add(new BoxGeometry(s, f, f), { color: 0xb8864e, at: [0, y, (sz * (s - f)) / 2] });
		for (const sx of [-1, 1]) p.add(new BoxGeometry(f, f, s), { color: 0xb8864e, at: [(sx * (s - f)) / 2, y, 0] });
	}
	// Corner posts stand clear of the rails, whose ends and faces would otherwise lie on theirs.
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(new BoxGeometry(f + 2 * PROUD, s + PROUD, f + 2 * PROUD), { color: 0xa87a44, at: [(sx * (s - f)) / 2, (s + PROUD) / 2, (sz * (s - f)) / 2] });
	// Diagonal braces on the side faces.
	const diag = Math.hypot(s - f * 2, s - f * 2);
	for (const sz of [-1, 1]) p.add(new BoxGeometry(f * 0.8, diag, 0.04), { color: 0xc89a5e, at: [0, s / 2, (sz * s) / 2], rot: [0, 0, Math.PI / 4] });
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.04, diag, f * 0.8), { color: 0xc89a5e, at: [(sx * s) / 2, s / 2, 0], rot: [Math.PI / 4, 0, 0] });
	return wrap('kit:crate', p);
}

/** A hooped barrel, 0.95 m tall. */
export function barrel({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(
		lathe(
			[
				[0.01, 0],
				[0.31, 0],
				[0.37, 0.24],
				[0.39, 0.475],
				[0.37, 0.71],
				[0.31, 0.95],
				[0.01, 0.95],
			],
			10,
		),
		{ color: 0x6a4224, top: 0x8e5a32, tint: 0.1 },
	);
	for (const [y, r] of [
		[0.14, 0.355],
		[0.81, 0.355],
		[0.4, 0.392],
	] as const) {
		p.add(new TorusGeometry(r, 0.025, 3, 10), { color: PALETTE.iron, at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
	}
	p.add(new CylinderGeometry(0.28, 0.28, 0.02, 12), { color: 0x9a6a3e, at: [0, 0.955, 0] });
	return wrap('kit:barrel', p);
}

export interface ChestPiece {
	group: Group;
	/** Pivot at the back edge of the lid: rotate about x to open. */
	lid: Group;
}

/**
 * A treasure chest. `family` is the inherited chest: bigger, in the family
 * crimson with gold bands. The lid is its own mesh so it can open.
 */
export function chest({ family = false, seed = 1 }: { family?: boolean; seed?: number } = {}): ChestPiece {
	const w = family ? 1.3 : 1;
	const d = family ? 0.85 : 0.7;
	const h = family ? 0.6 : 0.5;
	const wood = family ? PALETTE.family : PALETTE.timber;
	const band = family ? PALETTE.familyGold : PALETTE.iron;
	const body = new Parts(seed);
	body.add(new BoxGeometry(w, h, d), { color: family ? 0x7a1e1e : PALETTE.timberDark, top: wood, at: [0, h / 2, 0] });
	// The upright bands stop under the rim's top, not on it.
	for (const sx of [-0.35, 0.35]) body.add(new BoxGeometry(0.1, h, d + 0.04), { color: band, at: [sx * w, h / 2, 0] });
	// The rim stands clear of the upright bands it crosses, and of the body's top, which shows when the lid is up.
	body.add(new BoxGeometry(w + 0.04 + 2 * PROUD, 0.06, d + 0.04 + 2 * PROUD), { color: band, at: [0, h - 0.03 + PROUD, 0] });
	// The feet stand clear of the body's faces.
	body.add(new BoxGeometry(0.2, 0.22, 0.05), { color: PALETTE.gold, at: [0, h - 0.14, d / 2 + 0.02] });
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.add(new BoxGeometry(0.1 + 2 * PROUD, 0.06, 0.1 + 2 * PROUD), { color: band, at: [(sx * (w - 0.1)) / 2, 0.03, (sz * (d - 0.1)) / 2] });
	const group = new Group();
	group.name = family ? 'kit:family-chest' : 'kit:chest';
	group.add(body.build(`${group.name}:body`));

	const lidParts = new Parts(seed + 1);
	// Curved lid: half a cylinder along x, hinged at the back.
	lidParts.add(new CylinderGeometry(d / 2, d / 2, w, 10, 1, false, 0, Math.PI), { color: wood, top: family ? 0xc84040 : 0x9a6a3e, at: [0, 0, d / 2], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.55] });
	for (const sx of [-0.35, 0.35]) lidParts.add(new CylinderGeometry(d / 2 + 0.02, d / 2 + 0.02, 0.1, 10, 1, false, 0, Math.PI), { color: band, at: [sx * w, 0, d / 2], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.57] });
	// The lid's hasp stands in front of the lock plate below it, not on its plane.
	lidParts.add(new BoxGeometry(0.16, 0.14, 0.05), { color: PALETTE.gold, at: [0, -0.02, d + 0.02 + 2 * PROUD] });
	const lid = new Group();
	lid.name = 'lid';
	lid.position.set(0, h, -d / 2);
	lid.add(lidParts.build(`${group.name}:lid`));
	group.add(lid);
	return { group, lid };
}

/** The family bank coffer: an iron-bound strongbox on a stone plinth, with a gold coin sign. */
export function bank({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(new BoxGeometry(1.2, 0.2, 0.9), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [0, 0.1, 0] });
	p.add(new BoxGeometry(1.05, 0.7, 0.75), { color: 0x4a4048, top: 0x6a5e64, at: [0, 0.55, 0] });
	for (const x of [-0.35, 0, 0.35]) p.add(new BoxGeometry(0.08, 0.72, 0.79), { color: PALETTE.iron, at: [x, 0.55, 0] });
	p.add(new BoxGeometry(0.5, 0.05, 0.1), { color: 0x14100e, at: [0, 0.91, 0] });
	p.add(new CylinderGeometry(0.05, 0.05, 1.8, 6), { color: PALETTE.timberDark, at: [0.75, 0.9, 0] });
	p.add(new CylinderGeometry(0.3, 0.3, 0.06, 16), { color: PALETTE.gold, top: 0xffe08a, at: [0.75, 1.75, 0.05], rot: [Math.PI / 2, 0, 0] });
	p.add(new TorusGeometry(0.22, 0.025, 4, 16), { color: 0xa87a20, at: [0.75, 1.75, 0.09] });
	return wrap('kit:bank', p);
}

/** Round stone well with posts, a little roof and a bucket. Water is the caller's (it animates). */
export function well({ r = 1, h = 1, seed = 1 }: { r?: number; h?: number; seed?: number } = {}): Group {
	const p = new Parts(seed);
	const ring = 14;
	for (let i = 0; i < ring; i++) {
		const a = (i / ring) * Math.PI * 2;
		for (let k = 0; k < Math.max(1, Math.round(h / 0.35)); k++) {
			p.add(lumpy(new BoxGeometry(0.45, 0.32, 0.3), 0.08, seed + i * 9 + k), {
				color: PALETTE.stoneDark,
				top: PALETTE.stone,
				at: [Math.sin(a + k * 0.2) * r * 0.9, 0.17 + k * 0.33, Math.cos(a + k * 0.2) * r * 0.9],
				rot: [0, a + k * 0.2, 0],
			});
		}
	}
	const postH = 2.4;
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.16, postH, 0.16), { color: PALETTE.timberDark, at: [sx * r * 0.9, postH / 2, 0] });
	p.add(new CylinderGeometry(0.06, 0.06, r * 1.8, 6), { color: PALETTE.timber, at: [0, postH - 0.5, 0], rot: [0, 0, Math.PI / 2] });
	for (const s of [-1, 1]) {
		p.add(new BoxGeometry(r * 2.3, 0.08, 0.9), { color: PALETTE.roof, top: PALETTE.terracotta, at: [0, postH + 0.25, s * 0.38], rot: [s * 0.6, 0, 0] });
	}
	p.add(new CylinderGeometry(0.16, 0.13, 0.25, 8), { color: 0x7a5530, at: [0, postH - 1.1, 0] });
	p.add(new CylinderGeometry(0.01, 0.01, 0.85, 3), { color: 0xc8b090, at: [0, postH - 0.75, 0] });
	return wrap('kit:well', p);
}

export interface DoorPiece {
	/** Frame: posts and a lintel (low doors have posts only). Door-local: opening along x, wall along -z. */
	frame: Group;
	/** The leaf, its hinge at the left post. Rotate about y to swing. */
	leaf: Group;
}

/** How far a door post stands into its opening, metres. */
export const DOOR_POST_INSET = 0.03;

/** A timber door frame and plank leaf, `w` wide. `low` for the camera-side gates. */
export function door({ w, low = false, depth = 0.6, seed = 1 }: { w: number; low?: boolean; depth?: number; seed?: number }): DoorPiece {
	const postH = low ? 1 : 2.6;
	const f = new Parts(seed);
	// Each post stands a little into the opening, so its inner face is never on the plane of the wall's end (#435).
	const postX = w / 2 + 0.16 - DOOR_POST_INSET;
	for (const sx of [-1, 1]) {
		f.add(new BoxGeometry(0.32, postH, depth), { color: PALETTE.timberDark, top: PALETTE.timber, at: [sx * postX, postH / 2, -depth / 2 + 0.05] });
		f.add(new BoxGeometry(0.4, 0.2, depth + 0.08), { color: PALETTE.stoneDark, at: [sx * postX, 0.1, -depth / 2 + 0.05] });
	}
	if (!low) f.add(new BoxGeometry(w + 0.7, 0.32, depth + 0.06), { color: PALETTE.timber, top: 0x9a6a3e, at: [0, postH + 0.16, -depth / 2 + 0.05] });
	const frame = new Group();
	frame.name = 'kit:door-frame';
	frame.add(f.build('kit:door-frame:mesh'));

	const leafH = low ? 0.9 : 2.3;
	const l = new Parts(seed + 1);
	const planks = Math.max(2, Math.round(w / 0.32));
	for (let i = 0; i < planks; i++) {
		l.add(new BoxGeometry(w / planks - 0.02, leafH - (i % 2) * 0.04, 0.12), { color: i % 2 ? 0x5e3a22 : PALETTE.timberDark, top: PALETTE.timber, at: [(i + 0.5) * (w / planks), leafH / 2, 0] });
	}
	for (const y of [0.25, leafH - 0.3]) l.add(new BoxGeometry(w * 0.9, 0.08, 0.04), { color: PALETTE.iron, at: [w * 0.45, y, 0.08] });
	l.add(new TorusGeometry(0.07, 0.015, 4, 10), { color: PALETTE.iron, at: [w * 0.85, leafH * 0.5, 0.1] });
	const leaf = new Group();
	leaf.name = 'kit:door-leaf';
	leaf.add(l.build('kit:door-leaf:mesh'));
	return { frame, leaf };
}

/** A plain plank for signposts and barricades. */
export function plank({ w, h = 0.22, d = 0.12, seed = 1 }: { w: number; h?: number; d?: number; seed?: number }): Group {
	const p = new Parts(seed);
	p.add(new BoxGeometry(w, h, d), { color: 0x8a5a36, top: 0xa87a4a, tint: 0.12 });
	for (const sx of [-1, 1]) p.add(new SphereGeometry(0.03, 5, 4), { color: PALETTE.iron, at: [(sx * w) / 2.4, 0, d / 2] });
	return wrap('kit:plank', p);
}

/** The cloth banner on the family chest's pole. */
export function banner({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(new PlaneGeometry(0.7, 0.45, 1, 1), { color: PALETTE.family, top: 0xc83a3a });
	p.add(new SphereGeometry(0.08, 6, 4), { color: PALETTE.familyGold, at: [0, 0, 0.01], scale: [1, 1, 0.3] });
	const g = new Group();
	g.name = 'kit:banner';
	g.add(p.build('kit:banner:mesh', materials.cloth));
	return g;
}

/** A canvas tent filling a footprint: an A-frame along its long side with a dark opening facing +z. */
export function tent({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const canvas = [0xe8d8b0, 0xd8c098, 0xc8a878][seed % 3] ?? 0xe8d8b0;
	const slope = Math.hypot(w / 2, h);
	const pitch = Math.atan2(h, w / 2);
	for (const s of [-1, 1]) {
		p.add(new BoxGeometry(slope, 0.06, d), { color: 0xa88a60, top: canvas, at: [(s * w) / 4, h / 2, 0], rot: [0, 0, -s * pitch] });
	}
	// A dark doorway on the front, under the ridge.
	p.add(new BoxGeometry(w * 0.28, h * 0.6, 0.03), { color: 0x2a2018, at: [0, h * 0.3, d / 2] });
	p.add(new CylinderGeometry(0.05, 0.05, d + 0.4, 5), { color: PALETTE.timberDark, at: [0, h, 0], rot: [Math.PI / 2, 0, 0] });
	for (const s of [-1, 1]) p.add(new CylinderGeometry(0.05, 0.05, h + 0.2, 5), { color: PALETTE.timberDark, at: [0, (h + 0.2) / 2, (s * d) / 2] });
	return wrap('kit:tent', p);
}

/** A market stall: a counter with goods and a striped awning on posts. */
export function stall({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const stripe = [PALETTE.family, 0x3d64a8, 0x4c7a2c][seed % 3] ?? PALETTE.family;
	p.add(new BoxGeometry(w, h, d), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h / 2, 0] });
	const top = 2.3;
	// Posts stand clear of the counter's faces.
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(new BoxGeometry(0.1 + 2 * PROUD, top, 0.1 + 2 * PROUD), { color: PALETTE.timberDark, at: [sx * (w / 2 - 0.05), top / 2, sz * (d / 2 - 0.05)] });
	const n = Math.max(3, Math.round(w / 0.4));
	for (let i = 0; i < n; i++) {
		p.add(new BoxGeometry(w / n, 0.06, d + 0.5), { color: i % 2 ? stripe : PALETTE.cloth, at: [-w / 2 + (i + 0.5) * (w / n), top + 0.1, 0.1], rot: [0.2, 0, 0] });
	}
	const goods = [PALETTE.clay, 0xe8c040, PALETTE.mushroom, PALETTE.leafLight];
	for (let i = 0; i < Math.round(w * 2); i++) {
		p.add(new SphereGeometry(0.1, 6, 4), { color: goods[i % goods.length] ?? PALETTE.clay, at: [-w / 2 + 0.2 + (i * (w - 0.4)) / Math.max(1, Math.round(w * 2) - 1), h + 0.08, (p.rng.next() - 0.5) * d * 0.5] });
	}
	return wrap('kit:stall', p);
}

/** A stone step or plinth filling a footprint (altar steps, plinths). */
export function slab({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	p.add(new BoxGeometry(w, h, d), { color: PALETTE.stoneDark, top: 0xc8bcae, at: [0, h / 2, 0] });
	// The rim stands clear of the slab's top, or the two flicker across the whole step (#442).
	p.add(new BoxGeometry(w + 0.06, 0.06, d + 0.06), { color: PALETTE.stone, at: [0, h - 0.03 + PROUD, 0] });
	return wrap('kit:slab', p);
}

/** Cellar shelving with jars and sacks, filling a footprint. */
export function shelf({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	const along = w >= d;
	const len = along ? w : d;
	for (const s of [-1, 1]) p.add(new BoxGeometry(along ? 0.08 : w, h, along ? d : 0.08), { color: PALETTE.timberDark, at: along ? [(s * w) / 2, h / 2, 0] : [0, h / 2, (s * d) / 2] });
	for (let y = 0.25; y < h; y += 0.6) {
		// Set back from the uprights' front and back faces, not on them.
		p.add(new BoxGeometry(along ? w : w - 2 * PROUD, 0.05, along ? d - 2 * PROUD : d), { color: PALETTE.timber, at: [0, y, 0] });
		const n = Math.round(len / 0.4);
		for (let i = 0; i < n; i++) {
			if (p.rng.next() < 0.3) continue;
			const t = -len / 2 + (i + 0.5) * (len / n);
			const jar = p.rng.next() < 0.6;
			p.add(jar ? new CylinderGeometry(0.1, 0.12, 0.26, 7) : new SphereGeometry(0.16, 6, 4), {
				color: jar ? [PALETTE.clay, 0x5a7a9a, 0xd8c098][i % 3] ?? PALETTE.clay : 0xc8a878,
				at: along ? [t, y + 0.15, 0] : [0, y + 0.15, t],
			});
		}
	}
	return wrap('kit:shelf', p);
}

/** A timber water trough. */
export function trough({ w, d, h, seed = 1 }: Footprint): Group {
	const p = new Parts(seed);
	p.add(new BoxGeometry(w, h, d), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, h / 2, 0] });
	p.add(new BoxGeometry(w - 0.16, 0.02, d - 0.16), { color: PALETTE.water, top: 0x6ab0d0, at: [0, h - 0.06, 0] });
	for (const s of [-1, 1]) p.add(new BoxGeometry(0.06, h + 0.02, d + 0.04), { color: PALETTE.iron, at: [(s * w) / 3, h / 2, 0] });
	return wrap('kit:trough', p);
}
