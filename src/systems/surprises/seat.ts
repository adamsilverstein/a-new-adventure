import { DANGER } from '@core/danger';
import type { RoomStateId } from '@core/types';
import { arrival, spawnsIn, type RoomDef } from '../world/rooms';
import { floorSpots, type Spot } from '../world/rooms/danger';
import { propGap } from '../world/rooms/footprints';
import { atOnce, type Steps } from './steps';

type RoomState = RoomDef['states']['base'];
type Dry = (x: number, z: number) => boolean;

/** Metres. */
const SEAT = {
	/** Kept from doors, and from every enemy that may stand there. */
	clear: 3,
	/** Kept from anything they could be mistaken for part of. */
	apart: 3,
	/** From the face of what they lean on, at most, which is at least `high`. */
	lean: 1,
	high: 0.5,
	/** From the straight way between two doors, at most. */
	seen: 6,
	/** The ground they cover, legs, sack and all: none of it may be wet. */
	spread: 1,
	/** Half as wide as their body blocks, and a little over. */
	body: 0.5,
	/** The way past them: this wide, or as wide as the room had there. */
	way: 1.6,
} as const;
const BREAKABLE: ReadonlySet<string> = new Set(['pot', 'crate', 'barrel']);
/** Props that may be gone the next time somebody walks by. */
const GOES: ReadonlySet<string> = new Set([...BREAKABLE, 'bramble', 'cracked-wall', 'rotten-log']);
const SOLID: ReadonlySet<string> = new Set(['wall', 'pillar', 'platform', 'rubble', 'tree']);

/** How far round them the way past is looked for, how fine, and the half-widths of whoever comes through: from an heir's own to half of `way`. */
const ROUND = 4;
const STEP = 0.2;
const HALVES = [0.45, 0.55, 0.65, 0.7, SEAT.way / 2] as const;
/** A way exactly as wide as asked still counts. */
const HAIR = 0.01;
/** Spots looked at in one step of a search. */
const EACH = 400;

const off = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);
const rectGap = (p: Spot, r: { x: number; z: number; w: number; d: number }) => Math.hypot(Math.max(0, Math.abs(p.x - r.x) - r.w / 2), Math.max(0, Math.abs(p.z - r.z) - r.d / 2));

/** Whether nobody is shut off by a traveller at `at`: wherever one could walk from one side of them to the other, one still can, as wide as before or `SEAT.way`. */
function* leavesWay(room: RoomDef, state: RoomState, at: Spot): Steps<boolean> {
	const n = Math.round(ROUND / STEP);
	const side = 2 * n + 1;
	const near = state.blocks.filter((b) => b.kind !== 'water' && rectGap(at, b) < ROUND + 1);
	for (const props of [state.props, state.props.filter((p) => !GOES.has(p.kind))]) {
		yield;
		/** Metres of free floor round each spot, -1 past the edge of the circle. */
		const free = Array.from({ length: side * side }, (_, i) => {
			const p = { x: at.x + ((i % side) - n) * STEP, z: at.z + (Math.floor(i / side) - n) * STEP };
			if (off(p, at) > ROUND) return -1;
			return Math.min(room.size.width / 2 - Math.abs(p.x), room.size.depth / 2 - Math.abs(p.z), ...near.map((b) => rectGap(p, b)), ...props.map((q) => propGap(q, p)));
		});
		const away = free.map((_, i) => Math.hypot((i % side) - n, Math.floor(i / side) - n) * STEP);
		for (const [i, half] of HALVES.entries()) {
			if (i % 2 === 0) yield;
			const before = pieces(side, (i) => free[i]! >= half - HAIR);
			const after = pieces(side, (i) => free[i]! >= half - HAIR && away[i]! >= SEAT.body + half);
			// Only the rim counts: a nook behind them leads nowhere.
			const became = new Map<number, number>();
			const same = before.every((was, i) => {
				if (!was || away[i]! < ROUND - 2 * STEP) return true;
				const is = became.get(was) ?? after[i]!;
				became.set(was, is);
				return is === after[i];
			});
			if (!same) return false;
		}
	}
	return true;
}

/** Which piece of open floor each spot of a square grid is on, from 1; 0 where it isn't open. */
function pieces(side: number, open: (i: number) => boolean): number[] {
	const of = Array.from({ length: side * side }, () => 0);
	let piece = 0;
	for (let start = 0; start < of.length; start++) {
		if (of[start] || !open(start)) continue;
		of[start] = ++piece;
		const queue = [start];
		for (const i of queue) {
			const col = i % side;
			for (const next of [col > 0 ? i - 1 : -1, col < side - 1 ? i + 1 : -1, i - side, i + side]) {
				if (next < 0 || next >= of.length || of[next] || !open(next)) continue;
				of[next] = piece;
				queue.push(next);
			}
		}
	}
	return of;
}

/** Floor somebody may lie on, whatever they lean on: dry, away from doors, planks, anything to use and every enemy that may stand there. `leavesWay` is asked last, being slow. */
function* ground(room: RoomDef, stateId: RoomStateId, seed: number, dry: Dry, thief: Spot | null): Steps<Spot[]> {
	const state = room.states[stateId] ?? room.states.base;
	// At the highest danger level: a level only adds to the one below.
	const kept = [...room.doors.map((d) => arrival(room, d)), ...spawnsIn(room, stateId, DANGER.max, seed), ...(thief ? [thief] : [])];
	const useful = state.props.filter((q) => !BREAKABLE.has(q.kind));
	const planks = state.blocks.filter((b) => b.kind === 'plank');
	const around = [{ x: 0, z: 0 }, ...Array.from({ length: 12 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 6) * SEAT.spread, z: Math.cos((i * Math.PI) / 6) * SEAT.spread }))];
	yield;
	const floor = floorSpots(room, state);
	const good: Spot[] = [];
	for (let i = 0; i < floor.length; i += EACH) {
		yield;
		for (const p of floor.slice(i, i + EACH))
			if (
				kept.every((q) => off(p, q) >= SEAT.clear) &&
				useful.every((q) => off(p, q) >= SEAT.apart) &&
				planks.every((b) => rectGap(p, b) >= SEAT.body + SEAT.way) &&
				around.every((a) => dry(p.x + a.x, p.z + a.z))
			)
				good.push(p);
	}
	return good;
}

/** The first of `spots`, by `cost`, that leaves a way past. */
function* best(room: RoomDef, stateId: RoomStateId, spots: Spot[], cost: (p: Spot) => number): Steps<Spot | null> {
	const state = room.states[stateId] ?? room.states.base;
	for (const { p } of spots.map((p) => ({ p, c: cost(p) })).sort((a, b) => a.c - b.c)) if (yield* leavesWay(room, state, p)) return p;
	return null;
}

/** Where a traveller sits in a room, clear of an ambusher that stayed there (`thief`, #715): on the camera's side of something solid, as near the ways through the room as there is, so nobody walks by unaware. Null where there is no such place. */
export function* searchSeat(room: RoomDef, stateId: RoomStateId, seed: number, dry: Dry, thief: Spot | null = null): Steps<Spot | null> {
	const state = room.states[stateId] ?? room.states.base;
	const doors = room.doors.map((d) => arrival(room, d));
	const leans = (p: Spot) =>
		state.blocks.some((b) => {
			const from = p.z - b.z - b.d / 2;
			return SOLID.has(b.kind) && (b.h ?? 3) >= SEAT.high && Math.abs(p.x - b.x) <= b.w / 2 && from >= 0 && from <= SEAT.lean;
		});
	const pairs = doors.flatMap((a) => doors.map((b) => [a, b] as const));
	const seen = (p: Spot) =>
		pairs.some(([a, b]) => {
			const [dx, dz] = [b.x - a.x, b.z - a.z];
			const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
			return off(p, { x: a.x + k * dx, z: a.z + k * dz }) <= SEAT.seen;
		});
	// Metres to all the ways out together: least in the middle of things, where whoever crosses the room passes.
	return yield* best(room, stateId, (yield* ground(room, stateId, seed, dry, thief)).filter((p) => leans(p) && seen(p)), (p) => doors.reduce((sum, d) => sum + off(p, d), 0));
}

/** Where somebody who sat at `was` is now: there still, or on the nearest good ground if the room has changed under them. */
export function* searchRest(room: RoomDef, stateId: RoomStateId, was: Spot, seed: number, dry: Dry, thief: Spot | null = null): Steps<Spot | null> {
	return yield* best(room, stateId, yield* ground(room, stateId, seed, dry, thief), (p) => off(p, was));
}

/** Whether somebody at `at` is far enough from the ambusher that stayed. */
export const clearOf = (at: Spot, thief: Spot | null): boolean => !thief || off(at, thief) >= SEAT.clear;

/** The same searches, all at once. */
export const seatFor = (...from: Parameters<typeof searchSeat>): Spot | null => atOnce(searchSeat(...from));
export const restFor = (...from: Parameters<typeof searchRest>): Spot | null => atOnce(searchRest(...from));
