import type { RoomArea, RoomId, Vec2 } from '@core/types';

/**
 * Hitting one enemy wakes the ones beside it (#615). The one that is hit cries out; each idle enemy
 * that hears turns, jumps and cries on, then joins from a side nobody else is on. Seconds and metres.
 */
export const ALARM = {
	/** The river is crowded enough: its enemies already wake together. */
	areas: ['forest'] as readonly RoomArea[],
	/** The first forest rooms, two doors from the village at most: silent until the family has broken a seal. */
	quietRooms: ['forest-edge', 'bramble-path', 'woodcutter-camp'] as readonly RoomId[],
	/** Below this danger level, whoever hears only watches until the fight is over: company cost slow beginners lives just after their first seal. */
	joinsFrom: 2,
	/** How far a cry carries, and how fast. */
	carry: 14,
	speed: 16,
	/** From hearing one cry to being heard by the next, so the alarm is seen to run through the group. */
	gap: 0.35,
	/** Turning and jumping, before it sets off. */
	startle: 0.55,
	/** Longest it spends getting round to its side, and how far from the heir it goes round: just out of a swing's reach, and close enough to lunge from (`answerRange`). */
	flankTime: 2.4,
	flankRadius: 2.9,
	/** Times its walking speed on the way round, still slower than the heir runs. At a walk the group arrived in a clump. */
	hurry: 1.6,
	/** Once a group is up, swarms aside: most of them winding up at once, and least time between two starting, so each can be read and dodged. */
	together: 2,
	turn: 0.45,
	/** A caster's first shot after it joins. */
	firstShot: 0.7,
} as const;

export function hearsAlarm(roomId: RoomId, area: RoomArea | undefined, sealsBroken: number): boolean {
	return area !== undefined && ALARM.areas.includes(area) && (sealsBroken > 0 || !ALARM.quietRooms.includes(roomId));
}

/** Who has been cried to and hasn't heard yet. One hears at a time, `gap` apart. */
export class Alarm {
	/** Seconds until each hears. */
	private readonly due = new Map<string, number>();
	private wait = 0;

	cry(from: Vec2, sleepers: readonly (Vec2 & { id: string })[]): void {
		for (const s of sleepers) {
			const d = Math.hypot(s.x - from.x, s.z - from.z);
			if (d > ALARM.carry) continue;
			this.due.set(s.id, Math.min(this.due.get(s.id) ?? Infinity, d / ALARM.speed));
		}
	}

	/** Who hears it this step. */
	step(dt: number): string[] {
		if (!this.due.size && this.wait <= 0) return [];
		this.wait -= dt;
		let next: string | null = null;
		let soonest = Infinity;
		for (const [id, left] of this.due) {
			this.due.set(id, left - dt);
			if (left < soonest) [next, soonest] = [id, left];
		}
		if (next === null || soonest - dt > 0 || this.wait > 0) return [];
		this.due.delete(next);
		this.wait = ALARM.gap;
		return [next];
	}

	/** Somebody has been cried to and hasn't heard yet. */
	get pending(): boolean {
		return this.due.size > 0;
	}

	forget(id: string): void {
		this.due.delete(id);
	}

	clear(): void {
		this.due.clear();
		this.wait = 0;
	}
}

const TURN = Math.PI * 2;
const between = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const bearing = (from: Vec2, to: Vec2) => Math.atan2(to.z - from.z, to.x - from.x);

/** The angle round the heir to come in at: well away from the bearings already taken, without walking further than it must. */
export function flankFor(at: Vec2, heir: Vec2, taken: readonly number[]): number {
	const own = bearing(heir, at);
	let best = own;
	let score = -Infinity;
	for (let i = 0; i < 12; i++) {
		const angle = own + (i / 12) * TURN;
		const clear = Math.min((TURN / 12) * 4, ...taken.map((t) => between(angle, t)));
		const s = clear - 0.3 * between(angle, own);
		if (s > score + 1e-9) [best, score] = [angle, s];
	}
	return best;
}

/** Where to walk next to reach `angle` round the heir at `flankRadius`: round them in short arcs, never across. */
export function steerTo(at: Vec2, heir: Vec2, angle: number): Vec2 {
	const own = bearing(heir, at);
	const by = Math.atan2(Math.sin(angle - own), Math.cos(angle - own));
	const next = own + Math.sign(by) * Math.min(Math.abs(by), 0.4);
	return { x: heir.x + Math.cos(next) * ALARM.flankRadius, z: heir.z + Math.sin(next) * ALARM.flankRadius };
}
