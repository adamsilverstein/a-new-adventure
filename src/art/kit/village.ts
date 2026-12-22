import {
	BoxGeometry,
	CylinderGeometry,
	Group,
	LatheGeometry,
	SphereGeometry,
	TorusGeometry,
	Vector2,
} from 'three';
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
