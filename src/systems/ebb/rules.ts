import { BOAT } from '../world/rooms/boats';
import type { RoomId, RoomStateId } from '@core/types';
import { arrival, ROOMS } from '../world/rooms';

/** Metres, room-local: `z1` is the bank the heir runs for, the camera's side. */
export interface Reach {
	x0: number;
	x1: number;
	z0: number;
	z1: number;
}
type Spot = { x: number; z: number };

/** A stretch of river that can draw back, and what lies on its bed. The wave comes in from the east. */
export interface EbbRoom {
	/** Where the near bank stands, by state. A state left out never drains: high water hides a hole in the lawn. */
	bank: Partial<Record<RoomStateId, number>>;
	/** The bed's other three sides. */
	bed: Omit<Reach, 'z1'>;
	wreck: Spot;
	chest: Spot;
}

export const EBB_ROOMS: Record<RoomId, EbbRoom> = {
	'willow-gate': { bank: { base: -3.5, overgrown: -3.5 }, bed: { x0: -10, x1: 10, z0: -8 }, wreck: { x: 5.6, z: -6.5 }, chest: { x: 4.4, z: -5 } },
};

export const EBB = {
	/** Seconds of quiet before it starts, and the furthest south the heir may stand: from there the whole river is in view. */
	quiet: 1.1,
	from: 2.5,
	/** Rooms the heir walks into after the family's cape comes home before it may start: that moment is its own. */
	afterCape: 2,
	/** Seconds: the current stops, the water runs out, the bed lies open, the ground shakes before the wave is in sight. */
	hush: 1.3,
	draw: 2.6,
	open: 9.5,
	roar: 1.05,
	/** Opening the chest brings the roar this soon. */
	spring: 0.3,
	/** The wave: metres a second, a little faster than the heir runs (7), so the way out is the bank; and how far beyond the bed it starts and ends. */
	speed: 7.4,
	/** It rears up at the end of the bed before it runs: seconds of that, and how fast it comes at first. */
	rear: 0.8,
	loom: 0.6,
	before: 2.6,
	beyond: 7,
	/** How far behind its middle the wave runs along the near bank, so the way out shuts last. */
	lag: 4.2,
	settle: 3.6,
	/** Seconds left alone after a chest, a shrine or a gift, to read what it was. */
	reading: 7,
	/** Hearts it costs to be caught, and the least it leaves. */
	damage: 1,
	mercy: 0.5,
	/** Seconds in the water, and how far down the river it carries them. */
	carried: 0.75,
	carry: 4.6,
	/** Coins thrown down the bed as the chest opens, on top of its own, and those lying there from the start. */
	thrown: 8,
	strewn: 8,
	/** The richest of it rides on the wave: so many times it throws this much up ahead of its crest, this often, to land by an heir who dares to stay down there, or this many metres in front of it if nobody does. */
	flung: 5,
	bold: 3,
	flingEvery: 0.36,
	ahead: 9,
	/** Seconds it is in the air, and the furthest it is thrown, metres. */
	flies: 1.1,
	furthest: 17,
	/** The gold stops short of here, metres from the bed's west end: past it a willow leans over the bank, and the way out can't be seen. */
	shy: 4.2,
	/** A close escape: seconds since the heir got out as the crest comes this near them along the bank, metres, and how far up it they may be. */
	justOut: 0.9,
	close: 2.4,
	reaches: 2,
	/** Steps the moment after it drags for. */
	drag: 5,
	/** Lives between one and the next: one turn in four, as there are four surprises (surprises/) and an heir who takes the waystone comes here first. */
	every: 4,
} as const;

export type Phase = 'hush' | 'draw' | 'open' | 'roar' | 'wave' | 'settle';
const ORDER: readonly Phase[] = ['hush', 'draw', 'open', 'roar', 'wave', 'settle'];

export function reachOf(roomId: RoomId, stateId: RoomStateId): Reach | null {
	const room = EBB_ROOMS[roomId];
	const z1 = room?.bank[stateId];
	return room && z1 !== undefined ? { ...room.bed, z1 } : null;
}

/** Metres the wave has come `t` seconds after it shows: it gathers itself, then runs. */
export function run(t: number): number {
	const k = Math.min(t, EBB.rear);
	return EBB.loom * k + ((EBB.speed - EBB.loom) * k * k) / (2 * EBB.rear) + Math.max(0, t - EBB.rear) * EBB.speed;
}
/** Seconds it takes to come `metres`, once it is running. */
const takes = (metres: number): number => EBB.rear + (metres - run(EBB.rear)) / EBB.speed;

const lasts = (phase: Phase, r: Reach): number => (phase === 'wave' ? takes(r.x1 - r.x0 + EBB.before + EBB.beyond) : EBB[phase]);

/** Where it has got to: a phase and the seconds into it. */
export class EbbClock {
	phase: Phase = 'hush';
	t = 0;
	constructor(readonly reach: Reach) {}

	/** Move on by `dt`. The phases entered on the way, or null once the river is back. */
	step(dt: number): Phase[] | null {
		const entered: Phase[] = [];
		this.t += dt;
		while (this.t >= lasts(this.phase, this.reach)) {
			this.t -= lasts(this.phase, this.reach);
			const next = ORDER[ORDER.indexOf(this.phase) + 1];
			if (!next) return null;
			this.phase = next;
			entered.push(next);
		}
		return entered;
	}

	/** The chest is open: the roar comes `spring` seconds from now, if it wasn't coming sooner. */
	hurry(): void {
		if (this.phase === 'open') this.t = Math.max(this.t, EBB.open - EBB.spring);
	}

	/** The wave is on its way. */
	get hurried(): boolean {
		return this.phase === 'roar' || this.phase === 'wave';
	}

	/** 0 to 1 through the phase. */
	get k(): number {
		return Math.min(1, this.t / lasts(this.phase, this.reach));
	}

	/** Where the wave's crest is, out in the middle, `ahead` seconds from now. Past the bed's end until it has come. */
	head(ahead = 0): number {
		const from = this.reach.x1 + EBB.before;
		if (this.phase === 'wave') return from - run(this.t + ahead);
		return this.phase === 'settle' ? this.reach.x0 - EBB.beyond : from;
	}
}

/** The crest's place at `z`: it trails along the near bank. */
export function crestAt(head: number, z: number, r: Reach): number {
	const k = Math.max(0, Math.min(1.25, (z - r.z0) / (r.z1 - r.z0)));
	return head + EBB.lag * k ** 1.5;
}

export const onBed = (p: Spot, r: Reach, margin = 0): boolean => p.x > r.x0 - margin && p.x < r.x1 + margin && p.z > r.z0 - margin && p.z < r.z1 - 0.15 + margin;

/** Whether the wave has the heir: on the bed, with the crest over them. */
export const caught = (p: Spot, head: number, r: Reach): boolean => onBed(p, r) && p.x > crestAt(head, p.z, r) - 0.1;

/** Hearts the wave takes from an heir with `health`, after the damage-taken assist. It never takes the last of them. */
export const toll = (health: number, assist: number): number => Math.max(0, Math.min(EBB.damage * assist, health - EBB.mercy));

/** Where the wave sets an heir down: on open ground above the near bank, a little further down the river. */
export function washedTo(from: Spot, roomId: RoomId, stateId: RoomStateId): Spot {
	const r = reachOf(roomId, stateId)!;
	const room = ROOMS[roomId]!;
	const state = room.states[stateId] ?? room.states.base;
	const body = 0.65;
	const inTheWay = [
		...state.blocks.filter((b) => b.kind !== 'water' || b.z + b.d / 2 > r.z1 + 0.1),
		...(BOAT[roomId] ? [BOAT[roomId].block] : []),
		...state.props.map((p) => ({ x: p.x, z: p.z, w: 1.1, d: 1.1 })),
	];
	const clear = (p: Spot) =>
		Math.abs(p.x) < room.size.width / 2 - 1 &&
		!inTheWay.some((b) => Math.abs(p.x - b.x) < b.w / 2 + body && Math.abs(p.z - b.z) < b.d / 2 + body) &&
		!room.doors.some((d) => {
			const a = arrival(room, d);
			return Math.hypot(a.x - p.x, a.z - p.z) < 1.6;
		});
	const want = { x: Math.max(from.x - EBB.carry, r.x0 + EBB.shy), z: r.z1 + 0.9 };
	let best = { x: 0, z: r.z1 + 1.2 };
	let near = Infinity;
	for (let x = r.x0 + 1; x <= r.x1 - 1; x += 0.25)
		for (let z = r.z1 + 0.8; z <= r.z1 + 2.4; z += 0.4) {
			const d = Math.hypot(x - want.x, (z - want.z) * 1.5);
			if (d < near && clear({ x, z })) [near, best] = [d, { x, z }];
		}
	return best;
}

/** Where the wave leaves planks and a fish: three spots on open ground along the near bank. */
export const strandedAt = (roomId: RoomId, stateId: RoomStateId): Spot[] => [7.4, 3.6, 0].map((x) => washedTo({ x: x + EBB.carry - 4, z: 0 }, roomId, stateId));

/** What the kingdom remembers of it, in `kingdom.systems.ebb`. */
export interface EbbSlice {
	/** The last life it happened in, or null. */
	last: number | null;
	/** The last life that met another surprise (#588) instead: one big one in a life. */
	other?: number;
	/** Times an heir has walked into each room it can happen in. */
	seen: Record<RoomId, number>;
}

/** Whether it may happen now: once the family has seen this river run, at most every fourth life, and not in a life that has had its surprise. */
export const due = (s: EbbSlice, roomId: RoomId, generation: number): boolean => (s.seen[roomId] ?? 0) >= 1 && s.other !== generation && (s.last === null || generation - s.last >= EBB.every);
