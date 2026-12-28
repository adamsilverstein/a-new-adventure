import { BoxGeometry, CylinderGeometry, type Group, OctahedronGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../../palette';
import type { Footprint } from '../nature';
import { Parts } from '../parts';
import { courses, cuts, MORTAR, STONES } from './masonry';
import { gableRoof } from './roof';
import { batten, beam, block, cutout, type Face, flush, ivy, jig, leaf, on, type Pane, pick, pillow, sleeve, Soup, stud, type V3, wrap } from './shapes';

const TILES: readonly (readonly number[])[] = [
	[PALETTE.roof, 0xb95234, 0x9c4029, 0xc4633f],
	[PALETTE.terracotta, 0xcf6a45, 0xae4c31, 0xd07a50],
	[0x9a4a36, 0x86402f, 0xa8583f, 0xb2664a],
];
const STRAW = [0xa88a4c, 0x967a42, 0xb6985a, 0x8a6e3a];
const PLASTER = [PALETTE.plaster, 0xf3e6cc, 0xe6d2ae];
const SHUTTERS = [0x4f7a58, 0x4a6f8c, 0x9a4f3c];
const BLOOMS = [PALETTE.mushroom, 0xf0d050, 0xf0f0e8, 0xc878a8];

/** What sets one house apart from the family's. Anything left out is picked by the seed. */
export interface HouseLook {
	style: 'tile' | 'thatch';
	tiles?: readonly number[];
	/** The lit top of a ridge tile. */
	ridge?: number;
	deck?: number;
	mossy?: number;
	/** A tile's width and the length of it that shows. */
	tile?: [number, number];
	/** The roof's rise over its span. */
	pitch?: number;
	plaster?: number;
	shutter?: number;
	/** The front in stone up to the sills. */
	stone?: boolean;
	/** Where the chimney stands, x and z, and its size. */
	chimney: [number, number, number];
	pots?: boolean;
	/** Something stands against the -x end: its wall is left plain, since its timbers would only show once the house fades. */
	joined?: boolean;
}

/** How far the family's house is mended (#700): 0 bare rafters and boarded windows, 1 a whole roof, 2 glass and shutters, 3 done. */
export type Mended = 0 | 1 | 2 | 3;
export const MENDED: Mended = 3;

/**
 * A village house filling a block footprint: plaster over a fieldstone footing, timber framing, a sagging
 * gable roof along the long side, tiled or now and then thatched, a stone chimney, and a door and shuttered
 * windows on the camera (+z) side. Walls are `h` tall; the roof sits above.
 */
export function house(f: Footprint, mended: Mended = MENDED): Group {
	const p = new Parts(f.seed ?? 1);
	const { doorAt, panes } = raiseHouse(p, f, undefined, mended);
	const g = wrap('kit:house', p);
	g.userData.panes = panes;
	g.userData.lights = houseLights(f, doorAt);
	return g;
}

/** Build a house into `p`. Returns where its door stands across the front, and its front windows. */
export function raiseHouse(p: Parts, { w, d, h, seed = 1 }: Footprint, look?: HouseLook, mended: Mended = MENDED): { doorAt: number; panes: Pane[] } {
	const panes: Pane[] = [];
	const { rng } = p;
	const plaster = look?.plaster ?? pick(rng, PLASTER);
	const shutter = look?.shutter ?? pick(rng, SHUTTERS);
	const thatch = look ? look.style === 'thatch' : (seed >>> 4) % 3 === 2;
	const foot = Math.min(0.6, h * 0.18);
	const sides: Face[] = [1, -1].map((s) => ({ yaw: (s * Math.PI) / 2, out: w / 2 }));
	const front: Face = { yaw: 0, out: d / 2 };

	// Footing and walls. Only the three sides the camera can see are dressed.
	p.add(sleeve(w + 0.06, foot, d + 0.06), { color: MORTAR, at: [0, foot / 2, 0] });
	p.add(sleeve(w, h - foot, d), { color: PALETTE.plasterShade, top: plaster, at: [0, foot + (h - foot) / 2, 0], tint: 0.03, solidOnly: !!look });
	const footing = { y0: 0, y1: foot, course: 0.3, stone: 0.95, proud: 0.05 };
	courses(p, { ...front, out: d / 2 + 0.03 }, { ...footing, t0: -w / 2 - 0.05, t1: w / 2 + 0.05 });
	/** The ends with nothing against them. */
	const open = look?.joined ? sides.slice(0, 1) : sides;
	for (const f of open) courses(p, { ...f, out: w / 2 + 0.03 }, { ...footing, t0: -d / 2 - 0.05, t1: d / 2 + 0.05 });

	// The roof first, for the gable's shape.
	const along = w >= d;
	const across = along ? d : w;
	const over = thatch ? 0.45 : 0.35;
	const span = across + over * 2;
	const len = (along ? w : d) + 0.75;
	const rise = span * (look?.pitch ?? 0.42);
	const eave = h - 0.1;
	const finishRoof = gableRoof(p, { len, span, eave, rise, sag: Math.min(0.22, len * 0.018), style: thatch ? 'thatch' : 'tile', colours: thatch ? STRAW : (look?.tiles ?? pick(rng, TILES)), turned: !along, ridge: look?.ridge, deck: look?.deck, mossy: look?.mossy, tilesOnlyFaded: !!look, tile: thatch ? undefined : (look?.tile ?? [Math.max(0.56, len * 0.058), 0.58]), bare: mended ? undefined : BARE(len), whole: !look && mended > 0 });

	// Gable ends, up to just under the roof.
	const under = (off: number) => eave + rise * (1 - (2 * off) / span) - 0.1;
	const gables: Face[] = along ? sides : [front, { yaw: Math.PI, out: d / 2 }];
	for (const g of gables) {
		const half = across / 2 - 0.02;
		const wall = new Soup().quad([-half, h, 0], [half, h, 0], [half, under(half), 0], [-half, under(half), 0]).tri([-half, under(half), 0], [half, under(half), 0], [0, under(0), 0]);
		on(p, g, wall.geometry(), { color: PALETTE.plasterShade, top: plaster, at: [0, 0, -0.012], tint: 0.03, solidOnly: !!look });
	}

	// Timber frame. Every beam is hewn a little out of true, so none lies flat on another.
	const t = 0.2;
	/** On the end walls the framing is let in almost flush: seen edge on, beams standing proud would hide an heir beside the house. */
	const timber = (f: Face, a: [number, number], b: [number, number], size: number, proud: number, color: number = PALETTE.timber) => {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const geo = f === front ? batten(rng, size, Math.hypot(dx, dy), proud + 0.02) : flush(rng, size, Math.hypot(dx, dy), 0.02 + proud * 0.35);
		on(p, f, geo, { color, top: PALETTE.timber, tint: 0.1, at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -0.02], rz: Math.atan2(-dx, dy) });
	};
	for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(beam(rng, t, h - foot, t), { color: PALETTE.timberDark, top: PALETTE.timber, at: [(sx * w) / 2, foot + (h - foot) / 2, (sz * d) / 2] });
	const sill = foot + 0.08;
	const plate = h - 0.12;
	const rail = foot + (h - foot) * 0.36;
	timber(front, [-w / 2, sill], [w / 2, sill], 0.16, 0.075, PALETTE.timberDark);
	timber(front, [-w / 2, plate], [w / 2, plate], 0.17, 0.08, PALETTE.timberDark);

	// The front in bays: one holds the door, the rest a window over a panel of braces.
	const bays = Math.max(1, Math.round(w / 2.4));
	const bay = w / bays;
	const doorBay = Math.min(bays - 1, Math.floor(bays * (0.3 + rng.next() * 0.4)));
	const doorAt = -w / 2 + (doorBay + 0.5) * bay;
	if (look?.stone) courses(p, front, { t0: -w / 2 + 0.1, t1: w / 2 - 0.1, y0: foot, y1: rail, course: 0.34, stone: 0.8, proud: 0.045, skip: (l, r) => r > doorAt - 0.62 && l < doorAt + 0.62 });
	const boarded: number[] = [];
	for (let i = 0; i < bays; i++) {
		const l = -w / 2 + i * bay;
		const mid = l + bay / 2;
		if (i) timber(front, [l, foot], [l, h - 0.1], 0.17, 0.055);
		if (i === doorBay) {
			doorway(p, front, mid, foot, look ? 1 : LANTERN);
			continue;
		}
		timber(front, [l, rail], [l + bay, rail], 0.13, 0.045);
		const a = i % 2 ? [l + 0.1, l + bay - 0.1] as const : [l + bay - 0.1, l + 0.1] as const;
		if (!look?.stone) timber(front, [a[0], sill + 0.05], [a[1], rail - 0.04], 0.13, 0.03);
		if (bay > 1.9) {
			const y = foot + (h - foot) * WINDOW_AT;
			p.hush = mended < 2;
			window(p, front, mid, y, shutter, true);
			p.hush = false;
			if (mended < 2) boarded.push(mid);
			else panes.push({ x: mid, y, z: d / 2 + 0.036, w: 0.68, h: 0.72 });
		}
		// Short braces up to the plate.
		if (i === 0) timber(front, [l + 0.05, plate - 0.75], [l + 0.4, plate], 0.12, 0.035);
		if (i === bays - 1) timber(front, [l + bay - 0.05, plate - 0.75], [l + bay - 0.4, plate], 0.12, 0.035);
	}
	for (const f of open) {
		timber(f, [-d / 2, sill], [d / 2, sill], 0.16, 0.07, PALETTE.timberDark);
		timber(f, [-d / 2, plate], [d / 2, plate], 0.18, 0.09, PALETTE.timberDark);
		timber(f, [-d / 2, rail], [d / 2, rail], 0.13, 0.045);
		for (const s of [-1, 1]) {
			timber(f, [s * d * 0.18, foot], [s * d * 0.18, h - 0.1], 0.16, 0.055);
			timber(f, [s * (d / 2 - 0.08), rail + 0.1], [s * d * 0.2, plate], 0.13, 0.03);
		}
		if (d > 3) window(p, f, 0, foot + (h - foot) * 0.66, shutter, false);
		if (along) {
			timber(f, [0, h - 0.1], [0, under(0) - 0.05], 0.16, 0.06);
			for (const s of [-1, 1]) timber(f, [s * across * 0.28, h - 0.05], [s * 0.06, h + rise * 0.42], 0.13, 0.035);
		}
	}

	// Plaster gone from a corner of the wall, bare brick behind.
	const gone = -w / 2 + bay * (doorBay === 0 ? bays - 1 : 0) + bay * 0.5 + bay * 0.32;
	for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - (row === 1 ? 0 : 1); i++) {
		on(p, front, pillow(rng, 0.2, 0.085, 0.022, 0.012), { color: pick(rng, [0xa85a3e, 0x96503a, 0xb86a4a]), at: [gone - 0.2 + i * 0.215 + (row % 2) * -0.1, rail + 0.2 + row * 0.1, 0] });
	}

	if (!look) chimney(p, along ? w * 0.28 : 0, along ? -d * 0.1 : -d * 0.28, h, eave + rise);
	else chimney(p, look.chimney[0], look.chimney[1], h, eave + rise, look.chimney[2], look.pots ?? true, true);
	// Ivy up the corner away from the door.
	const side = doorBay < bays / 2 ? 1 : -1;
	ivy(p, front, { t: side * (w / 2 - 0.32), y: h - 0.15, w: 0.85, h: (h - foot) * 0.95, n: 22 });
	finishRoof();
	for (const x of boarded) boards(p, front, x, foot + (h - foot) * WINDOW_AT);
	if (mended < 2) works(p, { x: -w / 2 + 0.55, z: d / 2, eave, mended });
	return { doorAt, panes };
}

const WINDOW_AT = 0.64;
/** The family's lantern is this much larger than a neighbour's, to be seen lit from the yard. */
const LANTERN = 1.8;
/** The tiles still missing: most of the front's left side, its edge ragged. */
const BARE = (len: number) => (u: number, v: number): boolean => v > 0.12 && u > -len / 2 + 0.7 && u < len * 0.12 + Math.sin(v * 17) * 0.45;

/** A window with no glass, boarded up. */
function boards(p: Parts, f: Face, x: number, y: number): void {
	const { rng } = p;
	on(p, f, new BoxGeometry(0.8, 0.86, 0.04), { color: 0x1c1410, at: [x, y, 0.012] });
	for (const [dy, rz] of [[-0.3, 0.08], [0.02, -0.12], [0.31, 0.05]] as const) on(p, f, batten(rng, 1.12, 0.2, 0.06, 0.012), { color: 0x9a7448, top: 0xb98e5a, tint: 0.12, at: [x, y + dy, 0.04], rz });
}

/** An old pair of boots, side by side, toes to the camera. */
export function boots({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	const { rng } = p;
	for (const s of [-1, 1]) {
		const at = (y: number, z: number): V3 => [s * 0.085, y, z];
		p.add(beam(rng, 0.13, 0.24, 0.14, 0.008), { color: 0x5a3a24, top: 0x7a5232, at: at(0.19, 0), rot: [0, 0, s * -0.05] });
		p.add(beam(rng, 0.155, 0.05, 0.165, 0.006), { color: 0x9a7448, at: at(0.31, 0) });
		p.add(block(rng, 0.14, 0.12, 0.27, 0.035), { color: 0x4a2e1c, top: 0x6e4a2e, at: at(0, 0.06) });
	}
	return wrap('kit:boots', p);
}

/** What the work has standing about: a ladder up to the roof, and planks and tiles against the wall. */
function works(p: Parts, { x, z, eave, mended }: { x: number; z: number; eave: number; mended: Mended }): void {
	const { rng } = p;
	const tall = eave + 1.1;
	const lean = 0.24;
	for (const s of [-1, 1]) p.add(beam(rng, 0.08, tall, 0.08), { color: 0xa87c4a, top: 0xc79a62, at: [x + s * 0.24, tall / 2, z + 0.62], rot: [-lean, 0, 0] });
	for (let y = 0.35; y < tall - 0.1; y += 0.36) p.add(beam(rng, 0.46, 0.06, 0.06), { color: 0xc79a62, at: [x, y, z + 0.62 - Math.tan(lean) * (y - tall / 2)] });
	const at = -0.75;
	if (!mended) for (let i = 0; i < 9; i++) p.add(block(rng, 0.42, 0.07, 0.3, 0.01), { color: pick(rng, TILES[1]!), at: [at + (i % 3) * 0.02 + (i % 2) * 0.45, Math.floor(i / 2) * 0.075, z + 0.36] });
	else for (let i = 0; i < 4; i++) p.add(beam(rng, 1.3, 0.09, 0.2), { color: 0xa87c4a, top: 0xc79a62, at: [at + 0.1 + jig(rng, 0.05), 0.06 + i * 0.1, z + 0.36] });
}

export interface HouseLights {
	windows: V3[];
	lantern: V3;
}

/** Where a finished house shows light, about its middle: the middles of its front windows, and the lantern by the door. */
function houseLights({ w, d, h }: Footprint, doorAt: number): HouseLights {
	const foot = Math.min(0.6, h * 0.18);
	const bays = Math.max(1, Math.round(w / 2.4));
	const mids = Array.from({ length: bays }, (_, i) => -w / 2 + ((i + 0.5) * w) / bays);
	return { windows: mids.filter((x) => Math.abs(x - doorAt) > 0.1).map((x): V3 => [x, foot + (h - foot) * WINDOW_AT, d / 2 + 0.034]), lantern: [doorAt + 0.89, foot + 1.56, d / 2 + 0.2] };
}

/** Planks on iron hinges in a heavy frame, a worn step below and a lantern beside. `x` across the face, standing on the footing. */
function doorway(p: Parts, f: Face, x: number, foot: number, k = 1): void {
	const { rng } = p;
	const wide = 1.06;
	const tall = 1.86;
	// The dark between the planks.
	on(p, f, new BoxGeometry(wide, tall, 0.05), { color: 0x24160e, at: [x, foot + tall / 2, 0.012] });
	for (const [i, [a, b]] of cuts(rng, x - wide / 2, wide, 0.22, false, 0.1).entries()) {
		on(p, f, batten(rng, b - a - 0.018, tall - 0.02, 0.06, 0.004), { color: i % 2 ? 0x643c22 : 0x734628, top: 0x86542f, tint: 0.1, at: [(a + b) / 2, foot + tall / 2, 0.02] });
	}
	for (const s of [-1, 1]) on(p, f, beam(rng, 0.15, tall + 0.05, 0.2), { color: PALETTE.timberDark, at: [x + s * (wide / 2 + 0.05), foot + tall / 2, 0.05] });
	on(p, f, beam(rng, wide + 0.46, 0.2, 0.26), { color: PALETTE.timberDark, top: PALETTE.timber, at: [x, foot + tall + 0.08, 0.05] });
	for (const y of [0.35, tall - 0.4]) {
		on(p, f, cutout([[0, -0.04], [0.62, -0.025], [0.72, 0], [0.62, 0.025], [0, 0.04]], 0.02), { color: PALETTE.iron, at: [x - wide / 2 + 0.03, foot + y, 0.09] });
		for (const k of [0.12, 0.42]) on(p, f, stud(), { color: 0x6a6668, at: [x - wide / 2 + k, foot + y, 0.1], scale: [0.02, 0.02, 0.02] });
	}
	on(p, f, new TorusGeometry(0.065, 0.014, 4, 8), { color: PALETTE.gold, at: [x + 0.36, foot + 0.9, 0.095] });
	on(p, f, stud(), { color: PALETTE.gold, at: [x + 0.36, foot + 0.96, 0.08], scale: [0.03, 0.03, 0.04] });
	// The step, worn, in front of the footing.
	on(p, f, block(rng, wide + 0.3, foot * 0.55, 0.3, 0.05), { color: STONES[0]!, top: 0xc8bcae, at: [x, 0, 0.16] });
	// Lantern on a bracket.
	const lx = x + wide / 2 + 0.36;
	const ly = foot + tall - 0.32;
	on(p, f, beam(rng, 0.035, 0.035, 0.26, 0.003), { color: PALETTE.iron, at: [lx, ly + 0.2, 0.1] });
	on(p, f, new CylinderGeometry(0.055 * k, 0.07 * k, 0.17 * k, 4), { color: 0xffb648, top: 0xffe28a, tint: 0, at: [lx, ly + 0.02, 0.2], ry: Math.PI / 4 });
	on(p, f, new CylinderGeometry(0.02 * k, 0.1 * k, 0.08 * k, 4), { color: PALETTE.iron, at: [lx, ly + 0.02 + 0.12 * k, 0.2], ry: Math.PI / 4 });
	on(p, f, new CylinderGeometry(0.08 * k, 0.08 * k, 0.03 * k, 4), { color: PALETTE.iron, at: [lx, ly + 0.02 - 0.1 * k, 0.2], ry: Math.PI / 4 });
}

/** A leaded window in a timber frame, plank shutters either side; `box` hangs flowers under it. */
function window(p: Parts, f: Face, x: number, y: number, shutter: number, box: boolean): void {
	const { rng } = p;
	const wide = 0.68;
	const tall = 0.72;
	on(p, f, new BoxGeometry(wide, tall, 0.04), { color: 0x2e3a4a, top: 0x6a86a6, tint: 0.02, at: [x, y, 0.012] });
	// Glazing bars, then the frame round them.
	on(p, f, batten(rng, 0.035, tall, 0.02, 0.002), { color: 0x3a2618, at: [x, y, 0.03] });
	on(p, f, batten(rng, wide, 0.035, 0.024, 0.002), { color: 0x3a2618, at: [x, y + 0.06, 0.03] });
	for (const s of [-1, 1]) on(p, f, batten(rng, 0.09, tall + 0.1, 0.1, 0.006), { color: PALETTE.timber, at: [x + s * (wide / 2 + 0.02), y, 0] });
	on(p, f, batten(rng, wide + 0.24, 0.1, 0.12, 0.008), { color: PALETTE.timber, top: 0x8e5a34, at: [x, y + tall / 2 + 0.03, 0] });
	on(p, f, batten(rng, wide + 0.28, 0.09, 0.17, 0.008), { color: PALETTE.timber, top: 0x9a6a3e, at: [x, y - tall / 2 - 0.03, 0] });
	for (const s of [-1, 1]) {
		// Each shutter hangs a little open: two boards and a batten.
		const sx = x + s * (wide / 2 + 0.25);
		const tilt = s * -0.12 + jig(rng, 0.05);
		for (const k of [-1, 1]) on(p, f, batten(rng, 0.155, tall + 0.04 + jig(rng, 0.02), 0.035, 0.004), { color: shutter, top: shutter, tint: 0.14, at: [sx + k * 0.082, y, 0.07 - s * k * 0.01], ry: tilt });
		on(p, f, batten(rng, 0.3, 0.06, 0.03, 0.004), { color: PALETTE.timberDark, at: [sx, y + 0.18, 0.1], ry: tilt, rz: 0.03 });
	}
	if (!box) return;
	const by = y - tall / 2 - 0.13;
	on(p, f, batten(rng, wide + 0.1, 0.17, 0.27, 0.01), { color: 0x6a4024, top: 0x8a5a36, at: [x, by, 0] });
	for (let i = 0; i < 5; i++) {
		const fx = x - wide / 2 + 0.06 + (i * (wide - 0.12)) / 4;
		for (const k of [-1, 1]) on(p, f, leaf(), { color: PALETTE.leafDark, top: PALETTE.leaf, at: [fx + k * 0.03, by + 0.1, 0.24], scale: [0.16, 0.16, 0.16], rz: Math.PI + k * 0.55, rx: 0.3 });
		on(p, f, new OctahedronGeometry(0.075, 0), { color: BLOOMS[i % BLOOMS.length]!, tint: 0.15, at: [fx + jig(rng, 0.03), by + 0.17 + rng.next() * 0.05, 0.22 + jig(rng, 0.04)], rz: jig(rng, 0.5) });
	}
}

/** A fieldstone stack through the roof at (x, z), `size` times the usual width, with a slab round its top and two clay pots. */
function chimney(p: Parts, x: number, z: number, from: number, ridge: number, size = 1, pots = true, solidOnly = false): void {
	const { rng } = p;
	const s = 0.62 * size;
	const top = ridge + 0.55;
	p.add(sleeve(s, top - from, s), { color: MORTAR, at: [x, (from + top) / 2, z], solidOnly });
	for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) courses(p, { yaw, out: s / 2, cx: x, cz: z }, { t0: -s / 2, t1: s / 2, y0: ridge - 0.65, y1: top, course: 0.24, stone: 0.34, proud: 0.05 });
	p.add(block(rng, s + 0.24, 0.13, s + 0.24, 0.035), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [x, top - 0.02, z] });
	if (pots) for (const k of [-1, 1]) {
		const tall = 0.24 + (k > 0 ? 0.06 : 0);
		p.add(new CylinderGeometry(0.1, 0.12, tall, 7, 1, true), { color: 0xa85434, top: PALETTE.clay, at: [x + k * 0.15, top + 0.1 + tall / 2, z] });
		p.add(new CylinderGeometry(0.085, 0.085, 0.02, 7), { color: 0x1c1412, at: [x + k * 0.15, top + 0.08 + tall, z] });
	}
}

