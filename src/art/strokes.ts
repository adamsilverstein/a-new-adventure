import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import { PALETTE } from './palette';

/**
 * Drawn effects for a fight: flat, hard-edged shapes in three or four colours, each a short list of
 * hand-timed frames the owner steps through, like the smears and impact frames of drawn animation.
 * They differ in outline and light against dark, so none needs its hue to be read.
 *
 * Layers of one shape lie in one plane and rely on `strokeMaterial` drawing them in order.
 */
type P = readonly [x: number, y: number];
/** Places a flat point in the shape's own space. */
type Plane = (x: number, y: number) => [number, number, number];

/** Along the ground: x to the left, y ahead (+z), as a creature facing +z sees it. */
const GROUND: Plane = (x, y) => [x, 0, y];
/** Upright, for shapes turned to the camera. */
const SCREEN: Plane = (x, y) => [x, y, 0];

const WHITE = 0xffffff;
const CREAM = 0xfff0c0;
const GOLD = 0xffc24a;
const AMBER = 0xd9772b;
const INK = 0x241a2c;
const DUST = 0xcbb999;
const CRIMSON = PALETTE.family;

/** Draw order of every stroke. Enemies' red warnings use the next one up, so a stroke never covers a ring. */
export const STROKE_ORDER = 1;
/** Between the two: the heir drawn again, so no stroke ever covers them. */
export const HEIR_ORDER = 1.5;
export const WARNING_ORDER = 2;

/** One unlit material for every stroke. It writes no depth, so a warning drawn after it shows through. */
export function strokeMaterial(): MeshBasicMaterial {
	const m = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, transparent: true, depthWrite: false, toneMapped: false, fog: false });
	m.name = 'art:stroke';
	return m;
}

class Drawing {
	private readonly pos: number[] = [];
	private readonly col: number[] = [];
	private readonly c = new Color();

	constructor(private readonly plane: Plane) {}

	tri(a: P, b: P, c: P, colour: number): void {
		this.c.setHex(colour);
		for (const p of [a, b, c]) {
			this.pos.push(...this.plane(p[0], p[1]));
			this.col.push(this.c.r, this.c.g, this.c.b);
		}
	}

	/** A closed outline every point of which can be seen from `centre`. */
	fan(centre: P, rim: readonly P[], colour: number): void {
		rim.forEach((p, i) => this.tri(centre, p, rim[(i + 1) % rim.length]!, colour));
	}

	strip(a: readonly P[], b: readonly P[], colour: number): void {
		for (let i = 0; i + 1 < a.length; i++) {
			this.tri(a[i]!, b[i]!, a[i + 1]!, colour);
			this.tri(a[i + 1]!, b[i]!, b[i + 1]!, colour);
		}
	}

	/** A blade of light from `a` to `b`, widest a third of the way along. */
	spindle(a: P, b: P, width: number, colour: number): void {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const l = Math.hypot(dx, dy) || 1;
		const m: P = [a[0] + dx * 0.35, a[1] + dy * 0.35];
		const n: P = [(-dy / l) * width * 0.5, (dx / l) * width * 0.5];
		const left: P = [m[0] + n[0], m[1] + n[1]];
		const right: P = [m[0] - n[0], m[1] - n[1]];
		this.tri(a, left, b, colour);
		this.tri(a, b, right, colour);
	}

	build(): BufferGeometry {
		const g = new BufferGeometry();
		g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
		g.setAttribute('color', new Float32BufferAttribute(this.col, 3));
		return g;
	}
}

/** A sweep from angle `tail` to `head` (0 is ahead, positive to the left), thickest behind the head and sharp at both ends. */
function crescent(d: Drawing, tail: number, head: number, r: number, width: number): void {
	const n = Math.max(3, Math.ceil(Math.abs(head - tail) / 0.12));
	const at = (inset: number): P[] =>
		Array.from({ length: n + 1 }, (_, i) => {
			const t = i / n;
			const a = tail + (head - tail) * t;
			const w = width * Math.pow(t, 0.8) * (1 - Math.pow(t, 7)) * 1.15;
			const q = r - w * inset;
			return [Math.sin(a) * q, Math.cos(a) * q];
		});
	const edge = at(0);
	d.strip(edge, at(1), AMBER);
	d.strip(edge, at(0.74), GOLD);
	d.strip(edge, at(0.45), WHITE);
}

/** Reach of a swing at hit radius 1, metres from the heir: the owner scales it by the hit. */
const R = 1.5;

const draw = (plane: Plane, paint: (d: Drawing) => void): BufferGeometry => {
	const d = new Drawing(plane);
	paint(d);
	return d.build();
};

/** A flat cut from the heir's right to the left, 0.03 s a frame. Mirror it for a backhand. */
export function cutFrames(): BufferGeometry[] {
	return [
		draw(GROUND, (d) => crescent(d, -1.35, 0.6, R, 0.62)),
		draw(GROUND, (d) => crescent(d, -1.25, 1.35, R, 0.72)),
		draw(GROUND, (d) => crescent(d, -0.1, 1.5, R * 1.02, 0.42)),
		draw(GROUND, (d) => {
			for (const [a, b] of [[0.3, 0.75], [0.85, 1.2], [1.28, 1.52]] as const) crescent(d, a, b, R * 1.04, 0.15);
		}),
	];
}

/** The combo's last blow: a fatter, longer cut. */
export function heavyFrames(): BufferGeometry[] {
	return [
		draw(GROUND, (d) => crescent(d, -1.55, 0.6, R, 0.8)),
		draw(GROUND, (d) => crescent(d, -1.5, 1.5, R, 0.86)),
		draw(GROUND, (d) => crescent(d, -0.7, 1.62, R * 1.02, 0.6)),
		draw(GROUND, (d) => crescent(d, 0.35, 1.7, R * 1.03, 0.36)),
		draw(GROUND, (d) => {
			for (const [a, b] of [[0.5, 0.9], [1, 1.35], [1.42, 1.7]] as const) crescent(d, a, b, R * 1.05, 0.18);
		}),
	];
}

/** A dash strike: a lance of light with swept-back wings, pointing ahead. */
export function thrustFrames(): BufferGeometry[] {
	const wings = (d: Drawing, tip: number, back: number, spread: number, width: number) => {
		for (const s of [-1, 1]) {
			const outer: P[] = [[0, tip], [s * spread * 0.62, tip * 0.6], [s * spread, back]];
			const inner = (k: number): P[] => [[0, tip - width * k], [s * (spread * 0.62 - width * 0.42 * k), tip * 0.6 - width * 0.5 * k], [s * spread, back]];
			d.strip(outer, inner(1), AMBER);
			d.strip(outer, inner(0.72), GOLD);
			d.strip(outer, inner(0.42), WHITE);
		}
	};
	const lance = (d: Drawing, from: number, to: number, width: number) => {
		d.spindle([0, to], [0, from], width, GOLD);
		d.spindle([0, to], [0, from + (to - from) * 0.25], width * 0.5, WHITE);
	};
	return [
		draw(GROUND, (d) => {
			lance(d, -1.1, R * 1.08, 0.5);
			wings(d, R * 1.05, 0.1, 0.8, 0.5);
		}),
		draw(GROUND, (d) => {
			lance(d, -0.4, R * 1.1, 0.34);
			wings(d, R * 1.08, 0.05, 1.12, 0.55);
		}),
		draw(GROUND, (d) => {
			lance(d, 0.5, R * 1.1, 0.16);
			wings(d, R * 1.06, 0.1, 1.28, 0.32);
		}),
		draw(GROUND, (d) => {
			for (const s of [-1, 1]) {
				d.spindle([s * 1.3, 0.05], [s * 0.95, 0.6], 0.1, GOLD);
				d.spindle([s * 0.7, 0.95], [s * 0.35, 1.3], 0.08, CREAM);
			}
		}),
	];
}

/** Wobble per spike, so a star looks drawn and not stamped. */
const SPIKES = [1, 0.62, 0.88, 0.7, 1.08, 0.58, 0.94, 0.76, 1.02, 0.66, 0.84, 0.72];

/** Points of a spiky star: `n` spikes out to `r`, notches at `r * notch`, stretched by `long` along x. */
function starRim(n: number, r: number, notch: number, long = 1, turn = 0): P[] {
	return Array.from({ length: n * 2 }, (_, i) => {
		const a = turn + (i / (n * 2)) * Math.PI * 2;
		const q = i % 2 ? r * notch : r * SPIKES[(i / 2) % SPIKES.length]!;
		return [Math.cos(a) * q * long, Math.sin(a) * q];
	});
}

/** An inked star: dark outline, a coloured band, a white heart. */
function star(d: Drawing, n: number, r: number, notch: number, long: number, band: number, turn = 0): void {
	d.fan([0, 0], starRim(n, r, notch, long, turn), INK);
	d.fan([0, 0], starRim(n, r * 0.84, notch * 0.96, long, turn), band);
	d.fan([0, 0], starRim(n, r * 0.62, notch, long, turn), WHITE);
}

/** Loose strokes flying out from the middle, between `r0` and `r1`. */
function rays(d: Drawing, n: number, r0: number, r1: number, width: number, colour: number, long = 1, turn = 0, ink = false): void {
	for (let i = 0; i < n; i++) {
		const a = turn + ((i + 0.5) / n) * Math.PI * 2;
		const out = r0 + (r1 - r0) * SPIKES[i % SPIKES.length]!;
		const p = (r: number): P => [Math.cos(a) * r * long, Math.sin(a) * r];
		if (ink) d.spindle(p(r0 - 0.05), p(out + 0.08), width * 1.9, INK);
		d.spindle(p(r0), p(out), width, colour);
	}
}

export type MarkKind = 'hit' | 'heavy' | 'shrug' | 'kill' | 'pop' | 'hurt' | 'break';

/**
 * Marks at the point of contact, turned to the camera with +x along the blow. The first frame holds
 * through the hit pause, so it is the biggest and plainest.
 */
export const MARKS: Record<MarkKind, () => BufferGeometry[]> = {
	hit: () => [
		draw(SCREEN, (d) => star(d, 8, 0.62, 0.36, 1.25, GOLD)),
		draw(SCREEN, (d) => {
			star(d, 4, 0.7, 0.2, 1.35, GOLD);
			rays(d, 4, 0.35, 0.8, 0.09, CREAM, 1.2);
		}),
		draw(SCREEN, (d) => rays(d, 8, 0.5, 0.95, 0.08, CREAM, 1.2)),
		draw(SCREEN, (d) => rays(d, 8, 0.78, 1.02, 0.05, GOLD, 1.2)),
	],
	heavy: () => [
		draw(SCREEN, (d) => star(d, 10, 0.86, 0.42, 1.3, GOLD)),
		draw(SCREEN, (d) => {
			rays(d, 10, 0.5, 1.35, 0.13, CREAM, 1.2, 0, true);
			star(d, 6, 0.78, 0.24, 1.4, AMBER);
		}),
		draw(SCREEN, (d) => rays(d, 10, 0.75, 1.5, 0.13, CREAM, 1.2, 0, true)),
		draw(SCREEN, (d) => rays(d, 10, 1.1, 1.6, 0.08, GOLD, 1.2)),
	],
	// Blunt and dull: a chipped bracket on the near side, facing back the way the blow came.
	shrug: () => {
		const bracket = (d: Drawing, r: number, w: number) => {
			const arc = (q: number, s: number): P[] => Array.from({ length: 6 }, (_, i) => {
				const a = Math.PI + (i / 5 - 0.5) * 1.5 * s;
				return [Math.cos(a) * q, Math.sin(a) * q];
			});
			d.strip(arc(r + w * 0.8, 1.12), arc(r - w * 0.8, 1.12), INK);
			d.strip(arc(r + w * 0.4, 1), arc(r - w * 0.4, 1), DUST);
		};
		const chips = (d: Drawing, r0: number, r1: number) => {
			for (const a of [-0.75, 0, 0.75]) d.spindle([-Math.cos(a) * r0, Math.sin(a) * r0], [-Math.cos(a) * r1, Math.sin(a) * r1], 0.09, DUST);
		};
		return [
			draw(SCREEN, (d) => bracket(d, 0.3, 0.13)),
			draw(SCREEN, (d) => {
				bracket(d, 0.38, 0.09);
				chips(d, 0.5, 0.68);
			}),
			draw(SCREEN, (d) => chips(d, 0.62, 0.82)),
		];
	},
	kill: () => [
		draw(SCREEN, (d) => star(d, 12, 0.98, 0.46, 1.25, GOLD)),
		draw(SCREEN, (d) => {
			rays(d, 12, 0.9, 1.7, 0.15, CREAM, 1.15, 0, true);
			// The colours turn inside out, small enough that the body being thrown is seen round it.
			d.fan([0, 0], starRim(8, 0.66, 0.36, 1.3), WHITE);
			d.fan([0, 0], starRim(8, 0.48, 0.36, 1.3), INK);
		}),
		draw(SCREEN, (d) => rays(d, 12, 0.95, 1.9, 0.17, CREAM, 1.15, 0, true)),
		draw(SCREEN, (d) => rays(d, 12, 1.35, 2.05, 0.11, GOLD, 1.15)),
		draw(SCREEN, (d) => rays(d, 12, 1.75, 2.1, 0.06, GOLD, 1.15)),
	],
	// Armour knocked off: the kill's star and more, then a ring of slabs flung wide with the middle left open, so what was under the armour is seen.
	break: () => {
		const slabs = (d: Drawing, r: number, size: number) => {
			for (let i = 0; i < 9; i++) {
				const a = ((i + 0.4) / 9) * Math.PI * 2;
				const slab = (k: number): P[] => [[-0.5, -0.26], [0.42, -0.34], [0.55, 0.2], [-0.36, 0.32]].map(([x, y]) => {
					const turn = a + i * 1.3;
					return [Math.cos(a) * r * 1.15 + (x! * Math.cos(turn) - y! * Math.sin(turn)) * size * k, Math.sin(a) * r + (x! * Math.sin(turn) + y! * Math.cos(turn)) * size * k];
				});
				const mid: P = [Math.cos(a) * r * 1.15, Math.sin(a) * r];
				d.fan(mid, slab(1.35), INK);
				d.fan(mid, slab(1), i % 2 ? GOLD : CREAM);
			}
		};
		return [
			draw(SCREEN, (d) => star(d, 14, 1.35, 0.5, 1.25, GOLD)),
			draw(SCREEN, (d) => {
				rays(d, 14, 1.25, 2.3, 0.2, WHITE, 1.15, 0, true);
				slabs(d, 1.25, 0.5);
			}),
			draw(SCREEN, (d) => {
				rays(d, 14, 1.7, 2.6, 0.17, CREAM, 1.15, 0, true);
				slabs(d, 1.75, 0.46);
			}),
			draw(SCREEN, (d) => slabs(d, 2.15, 0.38)),
			draw(SCREEN, (d) => slabs(d, 2.4, 0.24)),
		];
	},
	pop: () => [
		draw(SCREEN, (d) => star(d, 7, 0.55, 0.45, 1.1, GOLD)),
		draw(SCREEN, (d) => rays(d, 7, 0.32, 0.75, 0.09, CREAM, 1, 0, true)),
		draw(SCREEN, (d) => rays(d, 7, 0.6, 0.85, 0.06, GOLD)),
	],
	hurt: () => [
		draw(SCREEN, (d) => star(d, 9, 0.74, 0.34, 1.15, CRIMSON, 0.2)),
		draw(SCREEN, (d) => {
			star(d, 5, 0.56, 0.2, 1.15, CRIMSON, 0.2);
			rays(d, 9, 0.7, 1.2, 0.09, INK, 1.1);
		}),
		draw(SCREEN, (d) => rays(d, 9, 0.8, 1.35, 0.1, INK, 1.1)),
		draw(SCREEN, (d) => rays(d, 9, 1.1, 1.4, 0.06, INK, 1.1)),
	],
};

/**
 * Over the head of an enemy that hears a neighbour being hit (#615), its foot at the origin: a cry thrown
 * out to both sides, then a bold "!" that stays. Cream on ink: red is kept for the attack itself.
 */
export function alarmFrames(): BufferGeometry[] {
	const bang = (d: Drawing, k: number) => {
		const stem = (g: number): P[] => [[-0.15 * k - g, 0.92 * k + g], [0.17 * k + g, 0.98 * k + g], [0.075 * k + g, 0.32 * k - g], [-0.06 * k - g, 0.32 * k - g]];
		const dot = (g: number): P[] => Array.from({ length: 7 }, (_, i) => [Math.cos((i / 7) * Math.PI * 2) * (0.1 * k + g), 0.11 * k + Math.sin((i / 7) * Math.PI * 2) * (0.1 * k + g)]);
		d.fan([0, 0.62 * k], stem(0.075), INK);
		d.fan([0, 0.11 * k], dot(0.075), INK);
		d.fan([0, 0.62 * k], stem(0), CREAM);
		d.fan([0, 0.11 * k], dot(0), CREAM);
	};
	const cry = (d: Drawing, r0: number, r1: number, w: number) => {
		for (const a of [0.15, 0.62, Math.PI - 0.62, Math.PI - 0.15]) {
			const p = (r: number): P => [Math.cos(a) * r, 0.5 + Math.sin(a) * r];
			d.spindle(p(r0 - 0.05), p(r1 + 0.07), w * 2, INK);
			d.spindle(p(r0), p(r1), w, CREAM);
		}
	};
	return [
		draw(SCREEN, (d) => bang(d, 0.6)),
		draw(SCREEN, (d) => {
			cry(d, 0.34, 0.7, 0.1);
			bang(d, 1.25);
		}),
		draw(SCREEN, (d) => {
			cry(d, 0.55, 0.9, 0.08);
			bang(d, 1.1);
		}),
		draw(SCREEN, (d) => bang(d, 1)),
	];
}

/** Something precious come home: a small four-pointed gleam that opens and is gone. */
export function glintFrames(): BufferGeometry[] {
	const gleam = (d: Drawing, r: number, w: number) => {
		for (const [x, y, long] of [[0, 1, 1], [0, -1, 1], [1, 0, 0.75], [-1, 0, 0.75]] as const) {
			d.spindle([0, 0], [x * r * long, y * r * long], w, GOLD);
			d.spindle([0, 0], [x * r * long * 0.7, y * r * long * 0.7], w * 0.5, WHITE);
		}
	};
	return [
		draw(SCREEN, (d) => gleam(d, 0.32, 0.16)),
		draw(SCREEN, (d) => gleam(d, 0.6, 0.18)),
		draw(SCREEN, (d) => gleam(d, 0.45, 0.1)),
		draw(SCREEN, (d) => rays(d, 4, 0.35, 0.55, 0.05, GOLD, 1, Math.PI / 4)),
	];
}

/** Where a heavy blow lands: spikes of light along the ground, out from the point of the blade. */
export function groundFrames(): BufferGeometry[] {
	const spikes = (d: Drawing, r0: number, r1: number, w: number, inner: boolean) => {
		rays(d, 11, r0, r1, w, GOLD);
		if (inner) rays(d, 11, r0, r0 + (r1 - r0) * 0.65, w * 0.55, WHITE);
	};
	return [
		draw(GROUND, (d) => spikes(d, 0, 0.95, 0.24, true)),
		draw(GROUND, (d) => spikes(d, 0.35, 1.05, 0.2, true)),
		draw(GROUND, (d) => spikes(d, 0.65, 1.08, 0.13, false)),
		draw(GROUND, (d) => spikes(d, 0.88, 1.1, 0.07, false)),
	];
}

/** Speed lines behind a dash, one unit long from the heir (z = 0) back to z = -1; the owner stretches it. */
export function dashLines(): BufferGeometry {
	return draw(GROUND, (d) => {
		for (const [x, a, b, w, c] of [[-0.3, -0.08, -0.82, 0.13, GOLD], [0.28, -0.04, -0.94, 0.15, GOLD], [0, 0, -1, 0.26, CREAM], [-0.5, -0.3, -0.7, 0.07, CREAM], [0.48, -0.36, -0.86, 0.07, CREAM]] as const) d.spindle([x, a], [x, b], w, c);
	});
}
