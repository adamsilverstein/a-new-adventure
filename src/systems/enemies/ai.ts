import type { Vec2 } from '@core/types';
import { HOME_EXIT_CALM, SPAWN_GRACE, TUNING, type EnemyKind, type EnemyTuning } from './tuning';

export type BrainState = 'spawning' | 'idle' | 'chase' | 'telegraph' | 'lunge' | 'recover' | 'stagger' | 'open' | 'dead';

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

/**
 * Advance one fixed step. `target` is the heir, or null when there is nobody
 * to fight (dead, cutscene). Returns requests for the system to emit.
 */
export function stepBrain(b: Brain, dt: number, target: Vec2 | null): BrainAction[] {
	const out: BrainAction[] = [];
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

		case 'stagger':
		case 'recover':
			b.timer -= dt;
			if (b.timer <= 0) b.state = target ? 'chase' : 'idle';
			return out;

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
			face();
			if (t.melee) {
				// A slow turner waits until the heir is in front of it.
				const faced = t.turn === undefined || b.fx * dx + b.fz * dz >= dist * 0.8;
				if (faced && dist <= (b.steady > 0 ? t.melee.answerRange : t.melee.range)) {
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
				if (b.cooldown <= 0 && dist <= t.aggro) {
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
				b.timer = t.melee.lungeTime;
				b.swung = false;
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
			move(b.fx, b.fz, m.lungeSpeed);
			b.timer -= dt;
			// One hit request per lunge, at its midpoint, so a dash away or sideways during the tell escapes.
			if (!b.swung && b.timer <= m.lungeTime / 2) {
				b.swung = true;
				const ahead = m.ahead ?? t.radius * 0.8;
				out.push({ type: 'attack', origin: { x: b.x + b.fx * ahead, z: b.z + b.fz * ahead }, direction: { x: b.fx, z: b.fz }, radius: m.hitRadius });
			}
			if (b.timer <= 0) {
				b.state = 'recover';
				b.steady = 0;
				b.timer = t.recover;
			}
			return out;
		}
	}
	return out;
}
