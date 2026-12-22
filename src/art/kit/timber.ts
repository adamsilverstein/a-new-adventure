import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { PALETTE } from '../palette';
import { soup } from './carve';
import type { Parts } from './parts';

/** Wood with its bark on: ridged trunks, sawn ends with their rings, splinters, broken branches and what grows on them. */

type V3 = [number, number, number];

/** Where a length of wood lies: its own +y runs along the grain. */
export function lie(at: V3, rot: V3 = [0, 0, 0]): Matrix4 {
	return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot, 'YXZ')), new Vector3(1, 1, 1));
}

export interface Bark {
	/** Length along the grain, from y = 0. */
	length: number;
	/** Radius at the foot and the tip. */
	from: number;
	to: number;
	/** Plates of bark round the trunk, and breaks along it. */
	plates?: number;
	rows?: number;
	/** How deep the furrows run, as a fraction of the radius. */
	furrow?: number;
	/** Radius factor at an angle and height (0-1): roots flaring, a flattened log. */
	shape?: (angle: number, t: number) => number;
	color?: number;
	top?: number;
	deep?: number;
	/** Raises the last row by up to this, for a torn end. */
	torn?: number;
}

/** A ridged trunk: broad plates of bark, broken along their length, with dark furrows between. Open at both ends. */
export function addBark(p: Parts, where: Matrix4, { length, from, to, plates = 9, rows = 3, furrow = 0.13, shape, color = PALETTE.barkDark, top = PALETTE.bark, deep = 0x2c1d12, torn = 0 }: Bark): void {
	const ring: { l: V3; r: V3; g: V3 }[][] = [];
	const step = (Math.PI * 2) / plates;
	for (let j = 0; j <= rows; j++) {
		const t = j / rows;
		const twist = (p.rng.next() - 0.5) * step * 0.35;
		ring.push(
			Array.from({ length: plates }, (_, i) => {
				const a = i * step + twist + (p.rng.next() - 0.5) * step * 0.16;
				const r = (from + (to - from) * t) * (0.95 + p.rng.next() * 0.1);
				const lift = j === rows ? p.rng.next() * torn : 0;
				const spot = (angle: number, k: number): V3 => {
					const s = r * k * (shape?.(angle, t) ?? 1);
					return [Math.sin(angle) * s, t * length + lift, Math.cos(angle) * s];
				};
				const wide = step * (0.27 + p.rng.next() * 0.1);
				return { l: spot(a - wide, 1), r: spot(a + wide, 1), g: spot(a + step * 0.5, 1 - furrow) };
			}),
		);
	}
	const plate: number[] = [];
	const gap: number[] = [];
	const quad = (out: number[], a: V3, b: V3, c: V3, d: V3) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
	for (let j = 0; j < rows; j++) {
		for (let i = 0; i < plates; i++) {
			const low = ring[j]![i]!;
			const high = ring[j + 1]![i]!;
			const nextLow = ring[j]![(i + 1) % plates]!;
			const nextHigh = ring[j + 1]![(i + 1) % plates]!;
			quad(plate, low.l, low.r, high.r, high.l);
			quad(gap, low.r, low.g, high.g, high.r);
			quad(gap, low.g, nextLow.l, nextHigh.l, high.g);
			if (torn && j === rows - 1) {
				// Torn bark stands above the cut, so close it off down to the wood inside.
				const wood = (v: V3): V3 => [v[0] * 0.8, length * 0.93, v[2] * 0.8];
				quad(gap, high.l, high.r, wood(high.r), wood(high.l));
				quad(gap, high.r, high.g, wood(nextHigh.l), wood(high.r));
				gap.push(...high.g, ...nextHigh.l, ...wood(nextHigh.l));
			}
		}
	}
	p.add(soup(plate).applyMatrix4(where), { color, top, tint: 0.12 });
	p.add(soup(gap).applyMatrix4(where), { color: deep, top: color, tint: 0.08 });
}

/** Ring bands from the heart out: outer edge as a fraction of the radius, and colour. */
const RINGS = [[0.14, 0x9a6a3c], [0.36, 0xd8ac72], [0.43, 0xb07e48], [0.64, 0xdcb27a], [0.7, 0xb07e48], [0.92, 0xe0b982], [1, 0xb88a54]] as const;
const FEW_RINGS = [[0.3, 0xa87a48], [0.42, 0xd8ac72], [0.55, 0xb07e48], [1, 0xdcb27a]] as const;

export interface Grain {
	radius: number;
	/** Height along the wood. `down` faces it back along the grain, for the foot of a log. */
	y: number;
	down?: boolean;
	sides?: number;
	/** Fewer bands, for logs seen small. */
	few?: boolean;
	shape?: (angle: number) => number;
	/** Splits running out from the heart. */
	splits?: number;
}

/** A sawn end: growth rings off centre, the wood split as it dried, and a dark lip of bark round it. */
export function addGrain(p: Parts, where: Matrix4, { radius, y, down = false, sides = 11, few = false, shape, splits = 2 }: Grain): void {
	const s = down ? -1 : 1;
	const bands = few ? FEW_RINGS : RINGS;
	const ox = (p.rng.next() - 0.5) * radius * 0.2;
	const oz = (p.rng.next() - 0.5) * radius * 0.2;
	const wobble = Array.from({ length: sides }, () => 0.95 + p.rng.next() * 0.08);
	const spot = (k: number, f: number, lift = 0): V3 => {
		const a = ((k % sides) / sides) * Math.PI * 2;
		const r = radius * f * wobble[k % sides]! * (shape?.(a) ?? 1);
		return [Math.sin(a) * r + ox * (1 - f), y + s * lift, Math.cos(a) * r + oz * (1 - f)];
	};
	const tri = (out: number[], a: V3, b: V3, c: V3) => (down ? out.push(...a, ...c, ...b) : out.push(...a, ...b, ...c));
	const bark: number[] = [];
	for (let k = 0; k < sides; k++) tri(bark, [0, y - s * 0.012, 0], spot(k, 1.12, -0.012), spot(k + 1, 1.12, -0.012));
	p.add(soup(bark).applyMatrix4(where), { color: 0x3a2618, tint: 0.05 });
	let inner = 0;
	for (const [f, color] of bands) {
		const tris: number[] = [];
		for (let k = 0; k < sides; k++) {
			if (inner === 0) tri(tris, [ox, y, oz], spot(k, f), spot(k + 1, f));
			else {
				tri(tris, spot(k, inner), spot(k, f), spot(k + 1, f));
				tri(tris, spot(k, inner), spot(k + 1, f), spot(k + 1, inner));
			}
		}
		p.add(soup(tris).applyMatrix4(where), { color, tint: 0.03 });
		inner = f;
	}
	for (let i = 0; i < splits; i++) {
		const a = (i / splits) * Math.PI * 2 + p.rng.next() * 1.5;
		const far = radius * (0.6 + p.rng.next() * 0.3) * (shape?.(a) ?? 1);
		const wide = radius * 0.035;
		const lift = y + s * 0.01;
		const cut: number[] = [];
		const end: V3 = [Math.sin(a) * far, lift, Math.cos(a) * far];
		tri(cut, [ox, lift, oz], [end[0] - Math.cos(a) * wide, lift, end[2] + Math.sin(a) * wide], [end[0] + Math.cos(a) * wide, lift, end[2] - Math.sin(a) * wide]);
		p.add(soup(cut).applyMatrix4(where), { color: 0x4a3018, tint: 0 });
	}
}

/** Splinters standing along an arc of a cut, where the last of the trunk tore instead of being sawn. */
export function addSplinters(p: Parts, where: Matrix4, { y, radius, from, to, count, tall }: { y: number; radius: number; from: number; to: number; count: number; tall: number }): void {
	for (let i = 0; i < count; i++) {
		const a = from + ((to - from) * (i + 0.5)) / count;
		const h = tall * (0.45 + p.rng.next() * 0.75);
		const w = ((to - from) / count) * radius * 0.55;
		const r = radius * (0.9 + p.rng.next() * 0.1);
		const c = Math.cos(a);
		const s = Math.sin(a);
		const base = (across: number, out: number): V3 => [s * (r + out) + c * across, y - 0.01, c * (r + out) - s * across];
		const tip: V3 = [s * (r + tall * 0.1) + c * w * (p.rng.next() - 0.5), y + h, c * (r + tall * 0.1) - s * w * (p.rng.next() - 0.5)];
		const [l, o, q, n] = [base(-w, 0), base(0, w * 0.6), base(w, 0), base(0, -w * 0.6)];
		p.add(soup([...l!, ...o!, ...tip, ...o!, ...q!, ...tip, ...q!, ...n!, ...tip, ...n!, ...l!, ...tip]).applyMatrix4(where), { color: 0xa87a48, top: 0xe6c288 });
	}
}

/** A colour's shaded side. */
function shaded(hex: number): number {
	const part = (shift: number) => Math.round(((hex >> shift) & 255) * 0.72) << shift;
	return part(16) | part(8) | part(0);
}

const CAP: [number, number][] = [[1, 0], [0.82, 0.42], [0.42, 0.72]];

/** A toadstool: stem, a domed cap with a pale underside and pale spots. `r` is the cap's radius. */
export function addToadstool(p: Parts, at: V3, r: number, tall: number, { lean = 0, color = PALETTE.mushroom, spots = 4 }: { lean?: number; color?: number; spots?: number } = {}): void {
	const sides = 7;
	const turn = p.rng.next() * Math.PI * 2;
	const where = lie(at, [0, turn, lean]);
	const round = (k: number, rad: number, y: number): V3 => {
		const a = (k / sides) * Math.PI * 2;
		return [Math.sin(a) * rad, y, Math.cos(a) * rad];
	};
	const stem: number[] = [];
	const under: number[] = [];
	const dome: number[] = [];
	for (let k = 0; k < sides; k++) {
		if (k < 5) {
			const s = (i: number, rad: number, y: number): V3 => [Math.sin((i / 5) * Math.PI * 2) * rad, y, Math.cos((i / 5) * Math.PI * 2) * rad];
			stem.push(...s(k, r * 0.34, -0.01), ...s(k + 1, r * 0.34, -0.01), ...s(k + 1, r * 0.22, tall), ...s(k, r * 0.34, -0.01), ...s(k + 1, r * 0.22, tall), ...s(k, r * 0.22, tall));
		}
		under.push(...round(k + 1, r, tall), ...round(k, r, tall), 0, tall + r * 0.12, 0);
		for (let j = 0; j < CAP.length; j++) {
			const [ra, ya] = CAP[j]!;
			const next = CAP[j + 1];
			const a = round(k, r * ra, tall + r * ya);
			const b = round(k + 1, r * ra, tall + r * ya);
			if (next) dome.push(...a, ...b, ...round(k + 1, r * next[0], tall + r * next[1]), ...a, ...round(k + 1, r * next[0], tall + r * next[1]), ...round(k, r * next[0], tall + r * next[1]));
			else dome.push(...a, ...b, 0, tall + r * 0.86, 0);
		}
	}
	p.add(soup(stem).applyMatrix4(where), { color: 0xd8c8a4, top: 0xf4ead0 });
	p.add(soup(under).applyMatrix4(where), { color: 0xe8d8b4 });
	p.add(soup(dome).applyMatrix4(where), { color: shaded(color), top: color, tint: 0.08 });
	for (let i = 0; i < spots; i++) {
		// Flat dabs just proud of the dome, one near the top and the rest round it.
		const a = (i / Math.max(1, spots - 1)) * Math.PI * 2 + 0.4;
		const tilt = i === 0 ? 0.12 : 0.62;
		const n = new Vector3(Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt));
		const c = new Vector3(n.x * r * 0.95, tall + n.y * r * (i === 0 ? 0.87 : 0.76), n.z * r * 0.95);
		const u = new Vector3(0, 0, 1).cross(n).normalize();
		const v = n.clone().cross(u);
		const size = r * (0.13 + p.rng.next() * 0.07);
		const dab: number[] = [];
		const rim = Array.from({ length: 5 }, (_, k) => c.clone().addScaledVector(u, Math.cos((k / 5) * Math.PI * 2) * size).addScaledVector(v, Math.sin((k / 5) * Math.PI * 2) * size));
		c.addScaledVector(n, size * 0.5);
		rim.forEach((q, k) => dab.push(...c.toArray(), ...q.toArray(), ...rim[(k + 1) % 5]!.toArray()));
		p.add(soup(dab).applyMatrix4(where), { color: 0xf6ecd4, tint: 0.02 });
	}
}

/** Shelves of bracket fungus stepping up a trunk's side at `angle`. */
export function addBrackets(p: Parts, where: Matrix4, { angle, radius, y, count = 3, size = 0.09 }: { angle: number; radius: number; y: number; count?: number; size?: number }): void {
	for (let i = 0; i < count; i++) {
		const a = angle + (i % 2 ? 0.28 : -0.1) + (p.rng.next() - 0.5) * 0.1;
		const r = size * (1 - i * 0.18);
		const h = y + i * size * 0.85;
		const at = (turn: number, out: number, lift: number): V3 => {
			const x = Math.cos(turn) * out;
			const z = radius - r * 0.2 + Math.sin(turn) * out;
			return [Math.cos(a) * x + Math.sin(a) * z, h + lift, -Math.sin(a) * x + Math.cos(a) * z];
		};
		const top: number[] = [];
		const lip: number[] = [];
		const n = 5;
		for (let k = 0; k < n; k++) {
			const t0 = Math.PI - (k / n) * Math.PI;
			const t1 = Math.PI - ((k + 1) / n) * Math.PI;
			top.push(...at(t0, r * 0.7, r * 0.28), ...at(t1, r * 0.7, r * 0.28), ...at(0, 0, r * 0.4));
			lip.push(...at(t0, r, 0), ...at(t1, r, 0), ...at(t1, r * 0.7, r * 0.28), ...at(t0, r, 0), ...at(t1, r * 0.7, r * 0.28), ...at(t0, r * 0.7, r * 0.28));
			lip.push(...at(t1, r, 0), ...at(t0, r, 0), ...at(0, 0, -r * 0.2));
		}
		p.add(soup(top).applyMatrix4(where), { color: 0xb06a34, top: 0xc8843e });
		p.add(soup(lip).applyMatrix4(where), { color: 0xf0ddb0, top: 0xe0b878 });
	}
}

/** A branch broken off short: bark, and a pale torn end. */
export function addStub(p: Parts, where: Matrix4, radius: number, length: number): void {
	addBark(p, where, { length, from: radius, to: radius * 0.75, plates: 5, rows: 1, torn: radius * 0.5 });
	addGrain(p, where, { radius: radius * 0.66, y: length * 0.97, sides: 6, few: true, splits: 0 });
}
