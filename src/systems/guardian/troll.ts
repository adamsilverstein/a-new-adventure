import { collide, type Arena } from './arena';
import type { Target } from './brain';
import { TROLL, type TrollTuning } from './tuning';

/**
 * The bridge troll's fight, as a pure state machine (index.ts turns its
 * actions into events). It guards the deck until the heir steps onto it or
 * strikes it, then lumbers after them and holds them at club length:
 * - club slam (long tell, a landing ring that locks): lands at club length,
 *   so it misses a heir who hugs it and sticks in the deck, the big opening;
 * - boulder lob at a heir who stands off, landing where the ring locked;
 * - sweep at a heir who crowds it: quick, wide, a shove towards the rail, no opening.
 */
export type TrollState =
	| 'guard'
	| 'waiting'
	| 'stalk'
	| 'slam-tell'
	| 'slam'
	| 'stuck'
	| 'lob-tell'
	| 'lob-recover'
	| 'sweep-tell'
	| 'sweep'
	| 'recover'
	| 'stagger'
	| 'retreat'
	| 'kneel'
	| 'fallen'
	| 'friendly';

export type TrollAttack = 'slam' | 'lob' | 'sweep';

export interface TrollBrain {
	form: 'troll';
	tuning: TrollTuning;
	state: TrollState;
	timer: number;
	tellTotal: number;
	x: number;
	z: number;
	fx: number;
	fz: number;
	/** Where the current slam or boulder lands, room-local; shown as a ring through the tell. */
	ringX: number;
	ringZ: number;
	cooldown: number;
	landed: boolean;
	poise: number;
	armour: boolean;
	/** Sweeps since its last slam: a heir who keeps hugging it sees the club every `sweepsPerSlam + 1` attacks. */
	sweeps: number;
	kneelTime: number;
	kx: number;
	kz: number;
	rest: { x: number; z: number };
	/** A boulder in the air, landing at (x, z) when `t` runs out. */
	boulder: { x: number; z: number; t: number; flight: number; fromX: number; fromZ: number } | null;
	/** Seconds left in which another guarded blow glances off its hide. */
	glance: number;
	/** Slams so far, and how many stuck: for the sim and telemetry. */
	slams: number;
	stuckClubs: number;
}

export type TrollAction =
	| { type: 'telegraph'; attack: TrollAttack; durationMs: number }
	| { type: 'attack'; attack: TrollAttack | 'wave'; origin: { x: number; z: number }; direction: { x: number; z: number }; radius: number; damage: number; knockback: number }
	/** The club hit the deck here: dust, a thud, and any plank under it breaks. */
	| { type: 'slam'; x: number; z: number }
	/** The slam missed: the club is stuck in the deck. */
	| { type: 'stuck'; x: number; z: number }
	| { type: 'throw'; fromX: number; fromZ: number; x: number; z: number; flightMs: number }
	| { type: 'land'; x: number; z: number };

export function createTroll(x: number, z: number, tuning: TrollTuning = TROLL): TrollBrain {
	return {
		form: 'troll',
		tuning,
		state: 'guard',
		timer: 0,
		tellTotal: 0,
		x,
		z,
		fx: 0,
		fz: 1,
		ringX: x,
		ringZ: z,
		cooldown: tuning.cooldown,
		landed: false,
		poise: tuning.poise,
		armour: false,
		sweeps: 0,
		kneelTime: 0,
		kx: 0,
		kz: 0,
		rest: { x, z },
		boulder: null,
		glance: 0,
		slams: 0,
		stuckClubs: 0,
	};
}

function towards(b: { x: number; z: number }, t: { x: number; z: number }, fx: number, fz: number): { x: number; z: number; d: number } {
	const dx = t.x - b.x;
	const dz = t.z - b.z;
	const d = Math.hypot(dx, dz);
	return d < 1e-4 ? { x: fx, z: fz, d } : { x: dx / d, z: dz / d, d };
}

/** The deck's long axis as a unit vector: z unless the arena is wider than deep. */
function deckAxis(arena: Arena): { x: number; z: number } {
	return arena.bounds && arena.bounds.w > arena.bounds.d ? { x: 1, z: 0 } : { x: 0, z: 1 };
}

/** The heir stepped onto the deck or struck it: the fight starts. */
export function provokeTroll(b: TrollBrain): void {
	if (b.state !== 'guard') return;
	b.state = 'waiting';
	b.timer = b.tuning.intro;
}

function slamPoint(b: TrollBrain, heir: Target): void {
	const dir = towards(b, heir, b.fx, b.fz);
	b.fx = dir.x;
	b.fz = dir.z;
	b.ringX = b.x + dir.x * b.tuning.slam.reach;
	b.ringZ = b.z + dir.z * b.tuning.slam.reach;
}

function start(b: TrollBrain, attack: TrollAttack, heir: Target): TrollAction {
	const t = b.tuning;
	b.landed = false;
	b.sweeps = attack === 'sweep' ? b.sweeps + 1 : 0;
	if (attack === 'slam') {
		b.state = 'slam-tell';
		b.timer = b.tellTotal = t.slam.telegraph;
		slamPoint(b, heir);
	} else if (attack === 'lob') {
		b.state = 'lob-tell';
		b.timer = b.tellTotal = t.lob.telegraph;
		b.ringX = heir.x;
		b.ringZ = heir.z;
	} else {
		b.state = 'sweep-tell';
		b.timer = b.tellTotal = t.sweep.telegraph;
		const dir = towards(b, heir, b.fx, b.fz);
		b.fx = dir.x;
		b.fz = dir.z;
	}
	return { type: 'telegraph', attack, durationMs: b.timer * 1000 };
}

/** Where its blow will land, and how wide: through a slam or lob wind-up, and under a boulder in the air. */
export function landing(b: TrollBrain): { x: number; z: number; r: number } | null {
	const { lob, slam } = b.tuning;
	if (b.boulder) return { x: b.boulder.x, z: b.boulder.z, r: lob.hitRadius };
	if (b.state === 'lob-tell') return { x: b.ringX, z: b.ringZ, r: lob.hitRadius };
	return b.state === 'slam-tell' ? { x: b.ringX, z: b.ringZ, r: slam.hitRadius } : null;
}

/** The landing ring starts this many times its final size and closes. */
export const LANDING_OPENS = 2.2;

/** The heir is past the deck's sides, on the bank behind its low wall, where the club would reach them and their sword not him (#748). */
function beside(arena: Arena, heir: Target): boolean {
	const { bounds } = arena;
	if (!bounds) return false;
	return deckAxis(arena).z === 1 ? Math.abs(heir.x - bounds.x) > bounds.w / 2 : Math.abs(heir.z - bounds.z) > bounds.d / 2;
}

/** Crowded: sweep, with a slam between sweeps. At club length: slam. Far off or behind the wall: a boulder. */
function choose(b: TrollBrain, heir: Target, arena: Arena): TrollAttack {
	const gap = Math.hypot(heir.x - b.x, heir.z - b.z) - heir.r;
	if (gap >= b.tuning.lob.range || beside(arena, heir)) return 'lob';
	return gap <= b.tuning.sweep.range && b.sweeps < b.tuning.sweepsPerSlam ? 'sweep' : 'slam';
}

function backToStalk(b: TrollBrain): void {
	b.state = 'stalk';
	b.cooldown = b.tuning.cooldown;
	b.armour = false;
}

/** Advance one fixed step. `heir` is null when the heir can't be targeted. */
export function stepTroll(b: TrollBrain, dt: number, heir: Target | null, arena: Arena): TrollAction[] {
	const t = b.tuning;
	const out: TrollAction[] = [];

	if (b.kx !== 0 || b.kz !== 0) {
		b.x += b.kx * dt;
		b.z += b.kz * dt;
		const decay = Math.exp(-10 * dt);
		b.kx *= decay;
		b.kz *= decay;
		if (Math.hypot(b.kx, b.kz) < 0.05) b.kx = b.kz = 0;
	}

	b.glance = Math.max(0, b.glance - dt);

	// A boulder already thrown lands whatever the troll does next.
	if (b.boulder) {
		b.boulder.t -= dt;
		if (b.boulder.t <= 0) {
			const { x, z, fromX, fromZ } = b.boulder;
			const dir = towards({ x: fromX, z: fromZ }, { x, z }, b.fx, b.fz);
			out.push({ type: 'attack', attack: 'lob', origin: { x, z }, direction: { x: dir.x, z: dir.z }, radius: t.lob.hitRadius, damage: t.lob.damage, knockback: t.lob.knockback });
			out.push({ type: 'land', x, z });
			b.boulder = null;
		}
	}

	const look = () => {
		if (!heir) return;
		const dir = towards(b, heir, b.fx, b.fz);
		b.fx = dir.x;
		b.fz = dir.z;
	};

	switch (b.state) {
		case 'guard':
			look();
			break;
		case 'waiting':
			look();
			b.timer -= dt;
			if (b.timer <= 0) {
				b.state = 'stalk';
				b.cooldown = 0.4;
			}
			break;
		case 'stalk': {
			if (!heir) break;
			const dir = towards(b, heir, b.fx, b.fz);
			b.fx = dir.x;
			b.fz = dir.z;
			const far = dir.d - heir.r >= t.lob.range;
			// Lumber towards club length; it never backs off, so crowding it is the heir's call.
			// A heir standing off is answered with boulders from where it stands.
			if (dir.d > t.holdDistance && !far) {
				const step = Math.min(t.speed * dt, dir.d - t.holdDistance);
				const moved = collide(arena, b.x + dir.x * step, b.z + dir.z * step, t.radius);
				b.x = moved.x;
				b.z = moved.z;
			}
			b.cooldown -= dt;
			// A heir standing off (plinking with a spell) draws a boulder soon.
			if (far) b.cooldown = Math.min(b.cooldown, t.lob.cooldown);
			if (b.cooldown > 0) break;
			out.push(start(b, choose(b, heir, arena), heir));
			break;
		}
		case 'slam-tell': {
			// The ring follows the heir, then locks for the end of the wind-up.
			if (heir && b.timer > b.tellTotal * (1 - t.slam.trackShare)) slamPoint(b, heir);
			b.timer -= dt;
			if (b.timer > 0) break;
			const axis = deckAxis(arena);
			// The wave rolls away from the troll along the deck.
			const along = (b.ringX - b.x) * axis.x + (b.ringZ - b.z) * axis.z >= 0 ? 1 : -1;
			out.push({ type: 'attack', attack: 'slam', origin: { x: b.ringX, z: b.ringZ }, direction: { x: b.fx, z: b.fz }, radius: t.slam.hitRadius, damage: t.slam.damage, knockback: t.slam.knockback });
			for (let d = 1; d <= t.slam.wave; d++) {
				out.push({
					type: 'attack',
					attack: 'wave',
					origin: { x: b.ringX + axis.x * along * d, z: b.ringZ + axis.z * along * d },
					direction: { x: axis.x * along, z: axis.z * along },
					radius: t.slam.waveRadius,
					damage: t.slam.damage,
					knockback: t.slam.knockback,
				});
			}
			out.push({ type: 'slam', x: b.ringX, z: b.ringZ });
			b.slams++;
			b.state = 'slam';
			b.timer = 0.15;
			break;
		}
		case 'slam': {
			b.timer -= dt;
			if (b.timer > 0) break;
			if (b.landed) {
				b.state = 'recover';
				b.timer = t.slam.recover;
			} else {
				b.state = 'stuck';
				b.timer = t.slam.stuck;
				b.stuckClubs++;
				out.push({ type: 'stuck', x: b.ringX, z: b.ringZ });
			}
			break;
		}
		case 'lob-tell': {
			if (heir && b.timer > b.tellTotal * (1 - t.lob.trackShare)) {
				b.ringX = heir.x;
				b.ringZ = heir.z;
			}
			look();
			b.timer -= dt;
			if (b.timer > 0) break;
			b.boulder = { x: b.ringX, z: b.ringZ, t: t.lob.flight, flight: t.lob.flight, fromX: b.x, fromZ: b.z };
			out.push({ type: 'throw', fromX: b.x, fromZ: b.z, x: b.ringX, z: b.ringZ, flightMs: t.lob.flight * 1000 });
			b.state = 'lob-recover';
			b.timer = t.lob.recover;
			break;
		}
		case 'sweep-tell': {
			if (heir && b.timer > b.tellTotal * 0.3) look();
			b.timer -= dt;
			if (b.timer > 0) break;
			// Shoved sideways, towards whichever rail is on the heir's side of its arm.
			const axis = deckAxis(arena);
			const side = { x: -axis.z, z: axis.x };
			const sign = (heir ? (heir.x - b.x) * side.x + (heir.z - b.z) * side.z : 1) >= 0 ? 1 : -1;
			const push = { x: b.fx * 0.4 + side.x * sign, z: b.fz * 0.4 + side.z * sign };
			const len = Math.hypot(push.x, push.z) || 1;
			out.push({
				type: 'attack',
				attack: 'sweep',
				origin: { x: b.x + b.fx * t.sweep.reach, z: b.z + b.fz * t.sweep.reach },
				direction: { x: push.x / len, z: push.z / len },
				radius: t.sweep.hitRadius,
				damage: t.sweep.damage,
				knockback: t.sweep.knockback,
			});
			b.state = 'sweep';
			b.timer = 0.2;
			break;
		}
		case 'sweep': {
			b.timer -= dt;
			if (b.timer <= 0) {
				b.state = 'recover';
				b.timer = t.sweep.recover;
			}
			break;
		}
		case 'stuck':
		case 'lob-recover':
		case 'recover': {
			b.timer -= dt;
			if (b.timer <= 0) backToStalk(b);
			break;
		}
		case 'stagger': {
			b.timer -= dt;
			if (b.timer > 0) break;
			b.state = 'retreat';
			b.timer = t.retreat.time;
			break;
		}
		case 'retreat': {
			const away = heir ? towards(heir, b, -b.fx, -b.fz) : { x: -b.fx, z: -b.fz, d: 0 };
			const moved = collide(arena, b.x + away.x * t.retreat.speed * dt, b.z + away.z * t.retreat.speed * dt, t.radius);
			b.x = moved.x;
			b.z = moved.z;
			look();
			b.timer -= dt;
			// It answers a broken guard at once, and the answer can't be staggered.
			if (b.timer <= 0) {
				if (heir) out.push(start(b, choose(b, heir, arena), heir));
				else backToStalk(b);
			}
			break;
		}
		case 'kneel':
			b.kneelTime += dt;
			break;
		case 'friendly': {
			const dir = towards(b, b.rest, b.fx, b.fz);
			if (dir.d > 0.1) {
				const step = Math.min(dir.d, t.speed * dt);
				const moved = collide(arena, b.x + dir.x * step, b.z + dir.z * step, t.radius);
				b.x = moved.x;
				b.z = moved.z;
				b.fx = dir.x;
				b.fz = dir.z;
			} else look();
			break;
		}
		case 'fallen':
			break;
	}

	if (b.state !== 'friendly') {
		const p = collide(arena, b.x, b.z, t.radius);
		b.x = p.x;
		b.z = p.z;
	}
	return out;
}

/**
 * A landed hit: chips poise (dash strikes twice as fast) and, once it breaks,
 * staggers it out of a wind-up. The stuck club and the throw's recovery are
 * already openings, and its armoured answer can't be staggered. Returns whether it staggered.
 */
export function hitTroll(b: TrollBrain, hit: { direction: { x: number; z: number }; knockback: number; amount: number; heavy: boolean }): boolean {
	if (b.state === 'kneel' || b.state === 'fallen' || b.state === 'friendly') return false;
	if (b.state === 'guard') provokeTroll(b);
	b.kx += hit.direction.x * hit.knockback * b.tuning.knockScale;
	b.kz += hit.direction.z * hit.knockback * b.tuning.knockScale;
	b.poise -= hit.amount * (hit.heavy ? 2 : 1);
	if (b.poise > 0 || b.armour || b.state === 'stuck' || b.state === 'lob-recover' || b.state === 'slam') return false;
	b.poise = b.tuning.poise;
	b.state = 'stagger';
	b.timer = b.tuning.stagger;
	b.armour = true;
	return true;
}

/** Whether it is open to a full hit: the club stuck in the deck, or recovering from a throw. */
export function trollOpened(b: TrollBrain): boolean {
	return b.state === 'stuck' || b.state === 'lob-recover';
}

/**
 * Damage a hit of `amount` really does. In an opening, all of it. Otherwise
 * its hide turns the blow to a chip of `guard`, and the blows that follow
 * within `glance` seconds do nothing at all, so mashing at its guard is slow
 * work and the fight turns on the stuck club. Call once per landed hit.
 */
export function trollDamageTaken(b: TrollBrain, amount: number): number {
	if (trollOpened(b)) return amount;
	if (b.glance > 0) return 0;
	b.glance = b.tuning.glance;
	return Math.min(amount, b.tuning.guard);
}

export function trollFighting(b: TrollBrain): boolean {
	return b.state !== 'kneel' && b.state !== 'fallen' && b.state !== 'friendly';
}

/** Brought low: it sits down heavily and drops the club. */
export function sitTroll(b: TrollBrain): void {
	b.state = 'kneel';
	b.kneelTime = 0;
	b.kx = b.kz = 0;
}
