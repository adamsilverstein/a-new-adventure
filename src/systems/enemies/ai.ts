import type { Vec2 } from '@core/types';
import { ALARM, steerTo } from './alarm';
import { SPRING, leapt } from './spring';
import { HOME_EXIT_CALM, SPAWN_GRACE, TUNING, type EnemyKind, type EnemyTuning } from './tuning';

export type BrainState = 'spawning' | 'idle' | 'alarmed' | 'chase' | 'telegraph' | 'lunge' | 'recover' | 'stagger' | 'spring' | 'open' | 'dead';

/** One enemy's simulation state on the XZ plane. Pure data so the AI is unit-testable without Three. */
export interface Brain {
	kind: EnemyKind;
	tuning: EnemyTuning;
	state: BrainState;
	/** Seconds left in the current timed state. */
	timer: number;
	x: number;
	z: number;
	/** Unit facing. Locked during wind-up and lunge so the attack goes where the tell pointed. */
	fx: number;
	fz: number;
	/** Knockback velocity, decays every step. */
	kx: number;
	kz: number;
	/** Ranged: seconds until the next wind-up may start. */
	cooldown: number;
	/** Ranged: which way to circle the heir. */
	strafe: 1 | -1;
	/** Melee: the hit request for this lunge has been sent. */
	swung: boolean;
	/** Seconds left of shrugging hits off (`EnemyTuning.steady`), the stagger included. */
	steady: number;
	/** Seconds left before an idle enemy notices the heir beyond `HOME_EXIT_CALM.wake`. */
	calm: number;
	/** Ranged: the spot a perched caster holds. It never closes or circles, and walks back here after a knockback. */
	perch: Vec2 | null;
	/** Hit while it was fading in: up as soon as the fade is over, however far off the heir is. */
	roused: boolean;
	/** Woken by a neighbour (alarm.ts): the angle round the heir it comes in at, and how long it may take. `there` once it is round, waiting for the others. */
	flank: { angle: number; left: number; there: boolean } | null;
	/** Springing back from a masher (spring.ts), and until the counter is over: which way and how far it leaps, then how fast it comes back. */
	spring: { dir: Vec2; distance: number; speed: number } | null;
	/** It has sprung back once, and won't again. */
	sprung: boolean;
	/** Where it is walking to this step, when that isn't the heir. */
	via: Vec2 | null;
	/** Its armour is on. Always false for a kind that wears none. */
	armoured: boolean;
	/** Times the armour has been knocked off. */
	breaks: number;
	/** While it is off: damage left before it goes back under early. */
	nerve: number;
}

export interface BrainOptions {
	/** Area-adjusted numbers (`tuningFor`); the base numbers by default. */
	tuning?: EnemyTuning;
	/** Ranged only: hold the spawn point. */
	perch?: boolean;
	/** Seconds before the first wind-up may start; half the cooldown by default. */
	firstShot?: number;
}

export type BrainAction =
	| { type: 'telegraph'; durationMs: number }
	| { type: 'attack'; origin: Vec2; direction: Vec2; radius: number }
	| { type: 'projectile'; origin: Vec2; velocity: Vec2 };

export function createBrain(kind: EnemyKind, x: number, z: number, strafe: 1 | -1 = 1, calm = 0, opts: BrainOptions = {}): Brain {
	const tuning = opts.tuning ?? TUNING[kind];
	return {
		kind,
		tuning,
		state: 'spawning',
		timer: SPAWN_GRACE,
		x,
		z,
		fx: 0,
		fz: 1,
		kx: 0,
		kz: 0,
		cooldown: opts.firstShot ?? (tuning.ranged?.cooldown ?? 0) / 2,
		strafe,
		swung: false,
		steady: 0,
		calm,
		perch: opts.perch && tuning.ranged ? { x, z } : null,
		roused: false,
		flank: null,
		via: null,
		spring: null,
		sprung: false,
		armoured: tuning.armour !== undefined,
		breaks: 0,
		nerve: 0,
	};
}

/**
 * A hit landed. The first one knocks back and interrupts, red tell included: aggression is rewarded.
 * Until the enemy has answered with an attack, or `steady` runs out, it shrugs the rest off, so
 * mashing can't hold it in place. With no `steady` time (the village) every hit is a first one.
 * Returns whether it shrugged this one off.
 */
export function staggerBrain(b: Brain, direction: Vec2, knockback: number): boolean {
	if (b.state === 'dead') return false;
	b.calm = 0;
	// Hit on its way round: it turns on the heir there and then.
	b.flank = null;
	if (b.state === 'spring') return true;
	const reeling = b.state === 'stagger';
	const shrugs = b.tuning.steady > 0;
	if (shrugs && b.steady > 0 && !reeling) return true;
	const len = Math.hypot(direction.x, direction.z) || 1;
	b.kx = (direction.x / len) * knockback;
	b.kz = (direction.z / len) * knockback;
	if (shrugs && reeling) return false;
	b.state = 'stagger';
	b.timer = b.tuning.stagger;
	b.steady = shrugs ? b.tuning.stagger + b.tuning.steady : 0;
	return false;
}

/** It heard a neighbour being hit. `flank` as in `Brain`; null comes straight on. Only an idle one listens, or one still fading in. */
export function alarmBrain(b: Brain, flank: number | null): boolean {
	if (b.state !== 'idle' && b.state !== 'spawning') return false;
	b.calm = 0;
	b.roused = true;
	if (flank !== null) b.flank = { angle: flank, left: ALARM.flankTime, there: false };
	if (b.tuning.ranged) b.cooldown = Math.min(b.cooldown, ALARM.firstShot);
	if (b.state === 'idle') {
		b.state = 'alarmed';
		b.timer = ALARM.startle;
	}
	return true;
}

/** About to be felled by a masher: it leaps `distance` along `dir`, already winding up, and comes straight back in. */
export function springBrain(b: Brain, way: { dir: Vec2; distance: number }): void {
	b.state = 'spring';
	b.timer = SPRING.time;
	b.spring = { ...way, speed: 0 };
	b.sprung = true;
	b.flank = null;
	b.kx = b.kz = 0;
	// The counter can't be swatted aside, only dodged.
	b.steady = b.tuning.steady;
}

/** Already after the heir when a neighbour is hit: it stops coming straight on and goes round to `flank`. */
export function rallyBrain(b: Brain, flank: number): void {
	b.flank = { angle: flank, left: ALARM.flankTime, there: false };
}

/** Everyone is round: it goes for the heir from where it is. */
export function closeIn(b: Brain): void {
	b.flank = null;
}

/**
 * Advance one fixed step. `target` is the heir, or null when there is nobody
 * to fight (dead, cutscene). `mayAttack` false holds a new wind-up back: another
 * enemy has just started one. Returns requests for the system to emit.
 */
export function stepBrain(b: Brain, dt: number, target: Vec2 | null, mayAttack = true): BrainAction[] {
	const out: BrainAction[] = [];
	b.via = null;
	if (b.state === 'dead') return out;

	b.x += b.kx * dt;
	b.z += b.kz * dt;
	const decay = Math.max(0, 1 - 10 * dt);
	b.kx *= decay;
	b.kz *= decay;

	const t = b.tuning;
	const dx = target ? target.x - b.x : 0;
	const dz = target ? target.z - b.z : 0;
	const dist = Math.hypot(dx, dz);
	const face = () => {
		if (dist <= 1e-6) return;
		if (t.turn === undefined) {
			b.fx = dx / dist;
			b.fz = dz / dist;
			return;
		}
		const from = Math.atan2(b.fx, b.fz);
		const by = Math.atan2(dx, dz) - from;
		const short = Math.atan2(Math.sin(by), Math.cos(by));
		const to = from + Math.sign(short) * Math.min(t.turn * dt, Math.abs(short));
		b.fx = Math.sin(to);
		b.fz = Math.cos(to);
	};
	const move = (dirX: number, dirZ: number, speed: number) => {
		b.x += dirX * speed * dt;
		b.z += dirZ * speed * dt;
	};
	if (b.cooldown > 0 && b.state !== 'telegraph') b.cooldown -= dt;
	if (b.steady > 0 && b.state !== 'telegraph' && b.state !== 'lunge') b.steady = Math.max(0, b.steady - dt);
	if (b.calm > 0) b.calm = Math.max(0, b.calm - dt);

	switch (b.state) {
		case 'spawning':
			b.timer -= dt;
			if (b.timer <= 0) b.state = b.roused ? 'chase' : 'idle';
			return out;

		case 'alarmed': {
			// Turns to look, over the first half of the startle.
			if (target && dist > 1e-6) {
				const k = Math.min(1, dt * 14);
				const fx = b.fx + (dx / dist - b.fx) * k;
				const fz = b.fz + (dz / dist - b.fz) * k;
				const l = Math.hypot(fx, fz);
				// Facing dead away, any side will do to turn by.
				if (l > 0.05) [b.fx, b.fz] = [fx / l, fz / l];
				else [b.fx, b.fz] = [-dz / dist, dx / dist];
			}
			b.timer -= dt;
			if (b.timer <= 0) b.state = target ? 'chase' : 'idle';
			return out;
		}

		case 'stagger':
		case 'recover':
			b.timer -= dt;
			if (b.timer <= 0) b.state = target ? 'chase' : 'idle';
			return out;

		case 'spring': {
			const { dir, distance } = b.spring!;
			const before = leapt(1 - b.timer / SPRING.time);
			b.timer = Math.max(0, b.timer - dt);
			const step = (leapt(1 - b.timer / SPRING.time) - before) * distance;
			b.x += dir.x * step;
			b.z += dir.z * step;
			face();
			if (b.timer > 0) return out;
			if (!target) {
				b.spring = null;
				b.state = 'idle';
				return out;
			}
			b.state = 'telegraph';
			b.timer = SPRING.tell;
			return out;
		}

		case 'open':
			b.timer -= dt;
			if (b.timer > 0) return out;
			// Back under, and held shut until it has slammed (armour.ts).
			b.armoured = true;
			b.steady = t.steady;
			b.state = target ? 'chase' : 'idle';
			return out;

		case 'idle':
			if (target && dist <= t.aggro && (b.calm <= 0 || dist <= HOME_EXIT_CALM.wake)) b.state = 'chase';
			return out;

		case 'chase': {
			if (!target) {
				b.state = 'idle';
				return out;
			}
			if (b.flank && t.melee) {
				b.flank.left -= dt;
				b.via = steerTo(b, target, b.flank.angle);
				const wx = b.via.x - b.x;
				const wz = b.via.z - b.z;
				const w = Math.hypot(wx, wz);
				if (w < 0.4) b.flank.there = true;
				// Out of time, or the heir has come to it.
				if (b.flank.left <= 0 || dist < t.melee.range) {
					closeIn(b);
					b.via = null;
				} else {
					if (b.flank.there) face();
					else {
						b.fx = wx / w;
						b.fz = wz / w;
					}
					if (w > 0.05) move(wx / w, wz / w, Math.min(t.speed * (b.flank.there ? 1 : ALARM.hurry), w / dt));
					return out;
				}
			}
			face();
			if (t.melee) {
				// A slow turner waits until the heir is in front of it.
				const faced = t.turn === undefined || b.fx * dx + b.fz * dz >= dist * 0.8;
				if (faced && !mayAttack && dist <= t.melee.answerRange) {
					// Waiting its turn: it prowls just out of reach.
					move(-b.fz * b.strafe - b.fx * 0.4, b.fx * b.strafe - b.fz * 0.4, t.speed * 0.5);
				} else if (faced && dist <= (b.steady > 0 ? t.melee.answerRange : t.melee.range)) {
					b.state = 'telegraph';
					b.timer = t.telegraph;
					out.push({ type: 'telegraph', durationMs: t.telegraph * 1000 });
				} else if (t.turn === undefined) move(b.fx, b.fz, t.speed);
				// It sidles straight at the heir, whichever way it has got round to facing.
				else if (dist > t.melee.range * 0.7) move(dx / dist, dz / dist, t.speed);
			} else if (t.ranged) {
				const r = t.ranged;
				if (b.perch) {
					const hx = b.perch.x - b.x;
					const hz = b.perch.z - b.z;
					const away = Math.hypot(hx, hz);
					if (away > 0.05) {
						const s = Math.min(t.speed, away / dt);
						move(hx / away, hz / away, s);
					}
				} else if (dist < r.near) move(-b.fx, -b.fz, t.speed);
				else if (dist > r.far) move(b.fx, b.fz, t.speed);
				else move(-b.fz * b.strafe, b.fx * b.strafe, t.speed * 0.5);
				if (b.cooldown <= 0 && dist <= t.aggro && mayAttack) {
					b.state = 'telegraph';
					b.timer = t.telegraph;
					out.push({ type: 'telegraph', durationMs: t.telegraph * 1000 });
				}
			}
			return out;
		}

		case 'telegraph':
			// Melee locks its aim at the start of the wind-up; ranged tracks until it fires.
			if (t.ranged && target) face();
			b.timer -= dt;
			if (b.timer > 0) return out;
			if (t.melee) {
				b.state = 'lunge';
				b.timer = b.spring ? SPRING.lungeTime : t.melee.lungeTime;
				b.swung = false;
				// As far as the heir is now, however far they have run in: only stepping aside gets out of its way.
				if (b.spring) b.spring.speed = Math.min(SPRING.lungeSpeed, Math.max(0, dist - t.radius * 1.8) / (SPRING.lungeTime * SPRING.strikeAt));
			} else if (t.ranged) {
				const r = t.ranged;
				const offset = t.radius + r.projectileRadius + 0.05;
				out.push({
					type: 'projectile',
					origin: { x: b.x + b.fx * offset, z: b.z + b.fz * offset },
					velocity: { x: b.fx * r.projectileSpeed, z: b.fz * r.projectileSpeed },
				});
				b.cooldown = r.cooldown;
				b.state = 'recover';
				b.steady = 0;
				b.timer = t.recover;
				b.strafe = b.strafe === 1 ? -1 : 1;
			}
			return out;

		case 'lunge': {
			const m = t.melee!;
			move(b.fx, b.fz, b.spring?.speed ?? m.lungeSpeed);
			b.timer -= dt;
			// One hit request per lunge, at its midpoint, so a dash away or sideways during the tell escapes.
			// The counter to a masher lands as soon as it is close enough, or their next swing would beat it.
			const due = b.spring ? b.timer <= SPRING.lungeTime * (1 - SPRING.strikeAt) || (dist <= SPRING.reach && b.fx * dx + b.fz * dz > dist * 0.8) : b.timer <= m.lungeTime / 2;
			if (!b.swung && due) {
				b.swung = true;
				const ahead = m.ahead ?? t.radius * 0.8;
				out.push({ type: 'attack', origin: { x: b.x + b.fx * ahead, z: b.z + b.fz * ahead }, direction: { x: b.fx, z: b.fz }, radius: m.hitRadius });
			}
			if (b.timer <= 0) {
				b.state = 'recover';
				b.steady = 0;
				b.timer = b.spring ? SPRING.recover : t.recover;
				b.spring = null;
			}
			return out;
		}
	}
	return out;
}
