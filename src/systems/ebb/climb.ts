import type { GameContext } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { Reach } from './rules';

type Spot = { x: number; z: number };

export const CLIMB = {
	/** Steps held against something before the heir climbs it: at once with the wave on its way, later while there is time to look round. */
	pressed: 5,
	unhurried: 24,
	/** How fast they go over, metres a second, how long the smallest takes, and how high they get. */
	speed: 5.6,
	least: 0.3,
	high: 0.95,
} as const;

/** The heir's body, a little slimmer, held clear of the floor. */
const BODY = 0.4;
const MIDDLE = 0.55;
/** Metres in front of the heir that count as touching. */
const TOUCH = 0.2;
/** The furthest they climb: sideways, and up beyond the bank. */
const ASIDE = 2.25;
const INLAND = 2.8;

function solidAt({ physics: { rapier, world } }: GameContext, x: number, z: number, body: number): boolean {
	return world.intersectionWithShape({ x, y: MIDDLE, z }, { x: 0, y: 0, z: 0, w: 1 }, new rapier.Ball(body), rapier.QueryFilterFlags.EXCLUDE_SENSORS, groups(Layer.player, Layer.static | Layer.breakable)) !== null;
}

/** Whether something solid stands between the heir and the bank, right in front of them. */
export const blocked = (ctx: GameContext, p: Spot): boolean => solidAt(ctx, p.x, p.z + TOUCH, BODY - 0.04);

/** The nearest open ground on the other side of what is in the heir's way, or null. `side` is half the room's width. */
export function beyond(ctx: GameContext, p: Spot, reach: Reach, side: number): Spot | null {
	const spots: (Spot & { far: number })[] = [];
	for (let z = p.z + 0.5; z <= reach.z1 + INLAND; z += 0.15) {
		// Well up the bank or well down on the bed, never on the line between.
		if (z > reach.z1 - 0.4 && z < reach.z1 + 0.1) continue;
		for (let dx = -ASIDE; dx <= ASIDE; dx += 0.25) if (Math.abs(p.x + dx) < side - 0.42) spots.push({ x: p.x + dx, z, far: Math.hypot(dx * 1.4, z - p.z) });
	}
	return spots.sort((a, b) => a.far - b.far).find((s) => !solidAt(ctx, s.x, s.z, BODY + 0.04)) ?? null;
}

/** A climb under way. */
export class Climb {
	private t = 0;
	private readonly seconds: number;
	constructor(
		readonly from: Spot,
		readonly to: Spot,
	) {
		this.seconds = Math.max(CLIMB.least, Math.hypot(to.x - from.x, to.z - from.z) / CLIMB.speed);
	}

	/** Move on by `dt`: where the heir is, and how far off the ground. Sideways first, so they go round a trunk and not through it. */
	step(dt: number): Spot & { up: number; k: number; done: boolean } {
		this.t += dt;
		const k = Math.min(1, this.t / this.seconds);
		const { from, to } = this;
		const aside = 1 - (1 - k) ** 2;
		const on = Math.abs(to.x - from.x) > 0.6 ? k * k : k;
		return { x: from.x + (to.x - from.x) * aside, z: from.z + (to.z - from.z) * on, up: CLIMB.high * Math.sin(Math.PI * k), k, done: k === 1 };
	}
}
