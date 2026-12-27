import { collide, type Arena } from './arena';
import { hidden, type Hunt, type HuntState, stepHunt } from './hunt';
import { FORMS, type FormTuning, type StagForm } from './tuning';

/**
 * The guardian's fight, as a pure state machine (index.ts turns its actions
 * into events). It circles at a distance, then either charges (long tell, aim
 * locks before it goes, so a dash to the side dodges it) or, if the heir is
 * close, sweeps its antlers. A charge that hits a tree or the edge dazes it:
 * that is the opening the heir is meant to punish.
 */
export type BrainState =
	| 'waiting'
	| 'circle'
	| 'charge-tell'
	| 'charge'
	| 'dazed'
	| 'sweep-tell'
	| 'sweep'
	| 'recover'
	| 'stagger'
	| 'retreat'
	| HuntState
	| 'kneel'
	| 'fallen'
	| 'friendly';

export interface Brain {
	form: StagForm;
	tuning: FormTuning;
	state: BrainState;
	/** Seconds left in the current state. */
	timer: number;
	/** Length of the current wind-up, for the view's progress. */
	tellTotal: number;
	x: number;
	z: number;
	/** Unit facing on XZ. */
	fx: number;
	fz: number;
	/** Locked direction of the current attack. */
	aimX: number;
	aimZ: number;
	/** Seconds until the next attack while circling. */
	cooldown: number;
	/** Charges left in this chain. */
	chain: number;
	/** The current attack already landed on the heir, so it stops asking. */
	landed: boolean;
	poise: number;
	/** Set by a stagger: the bound back and the charge after it can't be staggered, so its answer always comes. */
	armour: boolean;
	/** Its first attack, which is always a charge (the fawn's a chain of two), whatever the heir does. */
	opened: boolean;
	/** Its charges out of the trees, while they last, and whether they have begun this fight (hunt.ts). */
	hunt: Hunt | null;
	hunted: boolean;
	/** Seconds spent kneeling. */
	kneelTime: number;
	circleDir: 1 | -1;
	/** Knockback velocity. */
	kx: number;
	kz: number;
	/** Where a friendly guardian stands aside. */
	rest: { x: number; z: number };
}

export type BrainAction =
	| { type: 'telegraph'; attack: 'charge' | 'sweep'; durationMs: number }
	| { type: 'attack'; attack: 'charge' | 'sweep'; origin: { x: number; z: number }; direction: { x: number; z: number }; radius: number }
	| { type: 'attack'; attack: 'rush'; origin: { x: number; z: number }; direction: { x: number; z: number }; radius: number; damage: number; knockback: number }
	/** A charge ended against a tree or the glade's edge. */
	| { type: 'crash'; x: number; z: number };

export interface Target {
	x: number;
	z: number;
	r: number;
}

export function createBrain(form: StagForm, x: number, z: number, circleDir: 1 | -1 = 1): Brain {
	const tuning = FORMS[form];
	return {
		form,
		tuning,
		state: 'waiting',
		timer: tuning.intro,
		tellTotal: 0,
		x,
		z,
		// Faces south, towards the heir walking in.
		fx: 0,
		fz: 1,
		aimX: 0,
		aimZ: 1,
		cooldown: tuning.cooldown,
		chain: 0,
		landed: false,
		poise: tuning.poise,
		armour: false,
		opened: false,
		hunt: null,
		hunted: false,
		kneelTime: 0,
		circleDir,
		kx: 0,
		kz: 0,
		rest: { x, z },
	};
}

/** Unit vector from (x, z) towards the target, or the fallback when on top of it. */
function towards(b: { x: number; z: number }, t: { x: number; z: number }, fx: number, fz: number): { x: number; z: number; d: number } {
	const dx = t.x - b.x;
	const dz = t.z - b.z;
	const d = Math.hypot(dx, dz);
	return d < 1e-4 ? { x: fx, z: fz, d } : { x: dx / d, z: dz / d, d };
}

function face(b: Brain, x: number, z: number): void {
	b.fx = x;
	b.fz = z;
}

function startCharge(b: Brain, tell: number, heir: Target): BrainAction {
	const dir = towards(b, heir, b.fx, b.fz);
	b.state = 'charge-tell';
	b.timer = b.tellTotal = tell;
	b.aimX = dir.x;
	b.aimZ = dir.z;
	return { type: 'telegraph', attack: 'charge', durationMs: tell * 1000 };
}

function startSweep(b: Brain, heir: Target): BrainAction {
	const dir = towards(b, heir, b.fx, b.fz);
	b.state = 'sweep-tell';
	b.timer = b.tellTotal = b.tuning.sweep.telegraph;
	b.aimX = dir.x;
	b.aimZ = dir.z;
	return { type: 'telegraph', attack: 'sweep', durationMs: b.timer * 1000 };
}

function backToCircle(b: Brain): void {
	b.state = 'circle';
	b.cooldown = b.tuning.cooldown;
	b.armour = false;
}

/** Advance one fixed step. `heir` is null when the heir can't be targeted (dead, in a cutscene), `seen` whether it can be made out (hunt.ts). */
export function stepBrain(b: Brain, dt: number, heir: Target | null, arena: Arena, seen: () => boolean = () => true): BrainAction[] {
	const t = b.tuning;
	const out: BrainAction[] = [];

	// Knockback slides it a little (it is heavy) and fades fast.
	if (b.state !== 'charge' && (b.kx !== 0 || b.kz !== 0)) {
		b.x += b.kx * dt;
		b.z += b.kz * dt;
		const decay = Math.exp(-10 * dt);
		b.kx *= decay;
		b.kz *= decay;
		if (Math.hypot(b.kx, b.kz) < 0.05) b.kx = b.kz = 0;
	}

	switch (b.state) {
		case 'waiting': {
			if (heir) {
				const dir = towards(b, heir, b.fx, b.fz);
				face(b, dir.x, dir.z);
			}
			b.timer -= dt;
			if (b.timer <= 0) {
				b.state = 'circle';
				b.cooldown = t.cooldown * 0.5;
			}
			break;
		}
		case 'circle': {
			if (!heir) break;
			const dir = towards(b, heir, b.fx, b.fz);
			face(b, dir.x, dir.z);
			// Close the distance to `holdDistance` while sidling round the heir.
			const radial = Math.max(-1, Math.min(1, (dir.d - t.holdDistance) / 2));
			let vx = dir.x * radial - dir.z * b.circleDir * 0.6;
			let vz = dir.z * radial + dir.x * b.circleDir * 0.6;
			const len = Math.hypot(vx, vz) || 1;
			vx = (vx / len) * t.speed;
			vz = (vz / len) * t.speed;
			const moved = collide(arena, b.x + vx * dt, b.z + vz * dt, t.radius);
			if (moved.blocked) b.circleDir = b.circleDir === 1 ? -1 : 1;
			b.x = moved.x;
			b.z = moved.z;
			b.cooldown -= dt;
			// Crowding it draws a quick sweep rather than a wait.
			const close = dir.d <= t.sweep.range + heir.r;
			if (close && b.opened) b.cooldown = Math.min(b.cooldown, 0.35);
			if (b.cooldown <= 0) {
				if (close && b.opened) out.push(startSweep(b, heir));
				else {
					b.opened = true;
					b.chain = t.charge.chain;
					out.push(startCharge(b, t.charge.telegraph, heir));
				}
			}
			break;
		}
		case 'charge-tell': {
			// The aim follows the heir, then locks for the end of the wind-up.
			if (heir && b.timer > b.tellTotal * (1 - t.charge.trackShare)) {
				const dir = towards(b, heir, b.aimX, b.aimZ);
				b.aimX = dir.x;
				b.aimZ = dir.z;
			}
			face(b, b.aimX, b.aimZ);
			b.timer -= dt;
			if (b.timer <= 0) {
				b.state = 'charge';
				b.timer = t.charge.time;
				b.landed = false;
			}
			break;
		}
		case 'charge': {
			const moved = collide(arena, b.x + b.aimX * t.charge.speed * dt, b.z + b.aimZ * t.charge.speed * dt, t.radius);
			b.x = moved.x;
			b.z = moved.z;
			if (!b.landed) {
				out.push({ type: 'attack', attack: 'charge', origin: { x: b.x + b.aimX * t.radius * 0.5, z: b.z + b.aimZ * t.radius * 0.5 }, direction: { x: b.aimX, z: b.aimZ }, radius: t.charge.hitRadius });
			}
			b.timer -= dt;
			if (moved.blocked) {
				out.push({ type: 'crash', x: b.x + b.aimX * t.radius, z: b.z + b.aimZ * t.radius });
				b.state = 'dazed';
				b.timer = t.dazed;
				b.chain = 0;
			} else if (b.timer <= 0) {
				b.chain--;
				if (b.chain > 0 && heir) out.push(startCharge(b, t.charge.telegraph * t.charge.chainTell, heir));
				else {
					b.state = 'recover';
					b.timer = t.chargeRecover + (b.landed ? 0 : t.missRecover);
				}
			}
			break;
		}
		case 'sweep-tell': {
			if (heir && b.timer > b.tellTotal * 0.3) {
				const dir = towards(b, heir, b.aimX, b.aimZ);
				b.aimX = dir.x;
				b.aimZ = dir.z;
			}
			face(b, b.aimX, b.aimZ);
			b.timer -= dt;
			if (b.timer <= 0) {
				out.push({
					type: 'attack',
					attack: 'sweep',
					origin: { x: b.x + b.aimX * t.sweep.reach, z: b.z + b.aimZ * t.sweep.reach },
					direction: { x: b.aimX, z: b.aimZ },
					radius: t.sweep.hitRadius,
				});
				b.state = 'sweep';
				b.timer = 0.2;
			}
			break;
		}
		case 'sweep': {
			b.timer -= dt;
			if (b.timer <= 0) {
				b.state = 'recover';
				b.timer = t.recover;
			}
			break;
		}
		case 'recover':
		case 'dazed': {
			b.timer -= dt;
			if (b.timer <= 0) backToCircle(b);
			break;
		}
		case 'stagger': {
			b.timer -= dt;
			if (b.timer > 0) break;
			// It answers a broken guard: bound clear of the heir, then charge.
			b.state = 'retreat';
			b.timer = t.retreat.time;
			break;
		}
		case 'retreat': {
			const away = heir ? towards(heir, b, b.fx, b.fz) : { x: -b.fx, z: -b.fz, d: 0 };
			const moved = collide(arena, b.x + away.x * t.retreat.speed * dt, b.z + away.z * t.retreat.speed * dt, t.radius);
			if (moved.blocked && heir) {
				// Backed into a tree: slide round the heir instead.
				const side = collide(arena, b.x - away.z * b.circleDir * t.retreat.speed * dt, b.z + away.x * b.circleDir * t.retreat.speed * dt, t.radius);
				b.x = side.x;
				b.z = side.z;
			} else {
				b.x = moved.x;
				b.z = moved.z;
			}
			if (heir) {
				const look = towards(b, heir, b.fx, b.fz);
				face(b, look.x, look.z);
			}
			b.timer -= dt;
			if (b.timer <= 0) {
				if (heir) {
					b.opened = true;
					b.chain = t.charge.chain;
					out.push(startCharge(b, t.charge.telegraph, heir));
				} else backToCircle(b);
			}
			break;
		}
		case 'bound':
		case 'lurk':
		case 'lurk-tell':
		case 'rush':
		case 'skid':
			if (stepHunt(b, dt, heir, arena, seen, out)) {
				backToCircle(b);
				b.cooldown = t.hunt!.rest;
				b.poise = t.poise;
			}
			break;
		case 'kneel':
			b.kneelTime += dt;
			break;
		case 'friendly': {
			const dir = towards(b, b.rest, b.fx, b.fz);
			if (dir.d > 0.1) {
				const step = Math.min(dir.d, t.speed * 0.6 * dt);
				const moved = collide(arena, b.x + dir.x * step, b.z + dir.z * step, t.radius);
				b.x = moved.x;
				b.z = moved.z;
				face(b, dir.x, dir.z);
			} else if (heir) {
				// At rest it turns to watch the heir go by.
				const look = towards(b, heir, b.fx, b.fz);
				face(b, look.x, look.z);
			}
			break;
		}
		case 'fallen':
			break;
	}

	if (b.state !== 'charge' && b.state !== 'friendly' && b.state !== 'rush' && !hidden(b)) {
		const p = collide(arena, b.x, b.z, t.radius);
		b.x = p.x;
		b.z = p.z;
	}
	return out;
}

/**
 * A landed hit. Heavy, so it barely moves; enough damage breaks its poise and
 * staggers it out of a wind-up. Dash strikes (`heavy`) break poise twice as
 * fast. A charge is committed and a dazed stag is already open, so neither
 * staggers. Returns whether it staggered.
 */
export function hitBrain(b: Brain, hit: { direction: { x: number; z: number }; knockback: number; amount: number; heavy: boolean }): boolean {
	if (b.state === 'kneel' || b.state === 'fallen' || b.state === 'friendly' || b.state === 'rush' || hidden(b)) return false;
	if (b.state === 'waiting') backToCircle(b);
	b.kx += hit.direction.x * hit.knockback * b.tuning.knockScale;
	b.kz += hit.direction.z * hit.knockback * b.tuning.knockScale;
	b.poise -= hit.amount * (hit.heavy ? 2 : 1);
	if (b.poise > 0 || b.armour || b.state === 'charge' || b.state === 'dazed' || b.state === 'skid') return false;
	b.poise = b.tuning.poise;
	b.state = 'stagger';
	b.timer = b.tuning.stagger;
	b.armour = true;
	return true;
}

/** Brought low: it kneels and stops fighting. */
export function kneelBrain(b: Brain): void {
	b.state = 'kneel';
	b.hunt = null;
	b.kneelTime = 0;
	b.kx = b.kz = 0;
}

export function fallBrain(b: Brain): void {
	b.state = 'fallen';
}

/** Let the heir pass: walk to `rest` and stand there. */
export function befriendBrain(b: Brain, rest: { x: number; z: number }): void {
	b.state = 'friendly';
	b.rest = { ...rest };
	b.kx = b.kz = 0;
}

/** Whether it is in a state that can hurt the heir or be fought. */
export function fighting(b: Brain): boolean {
	return b.state !== 'kneel' && b.state !== 'fallen' && b.state !== 'friendly';
}

/** Whether it is open to a full hit: dazed by a crash, or getting its feet back after an attack. */
export function opened(b: Brain): boolean {
	return b.state === 'dazed' || b.state === 'recover' || b.state === 'skid';
}

/**
 * Damage a hit of `amount` really does. In an opening, all of it; otherwise its
 * antlers turn the blow to a chip of `guard`, however strong the weapon, so a
 * better blade shortens the fight only by punishing its openings well.
 */
export function damageTaken(b: Brain, amount: number): number {
	if (hidden(b)) return 0;
	return opened(b) ? amount : Math.min(amount, b.tuning.guard);
}
