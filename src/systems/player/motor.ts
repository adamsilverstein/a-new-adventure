import { dashChargeCount, dashRechargeScale, noMods, type HeirMods, type Vec2 } from '@core/types';
import type { Tuning } from './tuning';

/** One fixed step of intent, already in world XZ (+z towards the camera). */
export interface MotorInput {
	move: Vec2;
	dash: boolean;
	attack: boolean;
	/** Where the attack should go, e.g. towards the mouse. Null: move direction, else facing. */
	aim: Vec2 | null;
}

export interface Swing {
	/** 0, 1, 2 for the combo; -1 for a dash strike. */
	combo: number;
	direction: Vec2;
	reach: number;
	radius: number;
	damage: number;
	knockback: number;
}

export interface MotorStep {
	/** Desired displacement this step, before collision. */
	delta: Vec2;
	dashStarted: Vec2 | null;
	dashEnded: boolean;
	swing: Swing | null;
}

/** Metres a second below which a throw counts as over. What is left of it then carries the heir a few centimetres. */
const THROWN = 0.5;

const len = (v: Vec2): number => Math.hypot(v.x, v.z);
const norm = (v: Vec2): Vec2 => {
	const l = len(v);
	return l > 1e-6 ? { x: v.x / l, z: v.z / l } : { x: 0, z: 0 };
};

/**
 * The heir's movement and action state machine, free of Three and Rapier so
 * the feel can be unit-tested step by step.
 *
 * Priorities: dash cancels attack recovery; attack mid-dash becomes a dash
 * strike; presses that arrive while busy are buffered briefly.
 */
export class HeirMotor {
	/** Planar run velocity (excludes dash and knockback). */
	velocity: Vec2 = { x: 0, z: 0 };
	knockback: Vec2 = { x: 0, z: 0 };
	facing: Vec2 = { x: 0, z: 1 };
	dashLeft = 0;
	dashDir: Vec2 = { x: 0, z: 1 };
	/** Recharge left after the last dash ended; at 0 every dash comes back. */
	dashCooldown = 0;
	/** Dashes spent since the last recharge. */
	dashesUsed = 0;
	/** Attack recovery left; movement is slowed and new swings wait. */
	recovery = 0;
	combo = -1;
	sinceSwing = Infinity;
	/** The family's item bonuses (magic:changed). Survives `reset()`; the owner sets it. */
	mods: HeirMods = noMods();
	/** Run speed as a share of the tuned one: over 1 once the heir has hit their stride. Dashes and lunges take no notice. */
	pace = 1;
	private quick = false;
	private dashBuffer = 0;
	private attackBuffer = 0;

	constructor(public tuning: Tuning) {}

	/** Bigger, harder finishers and dash strikes (the founder's gauntlets). */
	get heavy(): boolean {
		return this.mods.smashRadius > 1 || this.mods.smashDamage > 0;
	}

	get dashing(): boolean {
		return this.dashLeft > 0;
	}

	/** A blow is carrying the heir. */
	get thrown(): boolean {
		return len(this.knockback) >= THROWN;
	}

	/** Dashes ready now and the most there can be (two with the kingfisher feather). */
	get dashCharges(): { left: number; max: number } {
		const max = dashChargeCount(this.mods);
		return { left: Math.max(0, max - this.dashesUsed), max };
	}

	step(dt: number, input: MotorInput): MotorStep {
		const t = this.tuning;
		const out: MotorStep = { delta: { x: 0, z: 0 }, dashStarted: null, dashEnded: false, swing: null };
		const move = len(input.move) > 1 ? norm(input.move) : input.move;
		const moving = len(move) > 0.15;
		if (moving && !this.dashing) this.facing = norm(move);

		this.dashBuffer = input.dash ? t.buffer : Math.max(0, this.dashBuffer - dt);
		this.attackBuffer = input.attack ? t.buffer : Math.max(0, this.attackBuffer - dt);
		this.dashCooldown = Math.max(0, this.dashCooldown - dt);
		if (this.dashCooldown <= 0 && !this.dashing) this.dashesUsed = 0;
		this.recovery = Math.max(0, this.recovery - dt);
		this.sinceSwing += dt;

		// A spare charge (the kingfisher feather) skips the cooldown, so two dashes chain with no gap.
		if (this.dashBuffer > 0 && !this.dashing && this.dashCharges.left > 0) {
			this.dashBuffer = 0;
			this.dashesUsed++;
			// An attack mashed before the dash must not turn the dodge into an instant dash strike.
			this.attackBuffer = 0;
			this.recovery = 0;
			this.dashDir = moving ? norm(move) : { ...this.facing };
			this.facing = { ...this.dashDir };
			// The fleet feather lengthens the dash rather than speeding it up, so contact checks stay as dense.
			this.dashLeft = t.dashTime * this.mods.dashDistance;
			out.dashStarted = { ...this.dashDir };
		}

		if (this.attackBuffer > 0 && this.recovery <= 0) {
			this.attackBuffer = 0;
			const dir = input.aim && len(input.aim) > 1e-6 ? norm(input.aim) : this.dashing ? { ...this.dashDir } : moving ? norm(move) : { ...this.facing };
			this.facing = dir;
			if (this.dashing) {
				// Dash strike: the dash-smash. Ends the dash and keeps its momentum as a lunge.
				this.endDash(out);
				this.combo = -1;
				this.recovery = t.dashStrikeRecovery;
				this.velocity = { x: dir.x * t.runSpeed, z: dir.z * t.runSpeed };
				out.swing = { combo: -1, direction: dir, reach: t.attackReach, radius: t.dashStrikeRadius, damage: t.dashStrikeDamage, knockback: t.dashStrikeKnockback };
			} else {
				this.combo = this.sinceSwing <= t.comboWindow && this.combo >= 0 ? (this.combo + 1) % 3 : 0;
				const c = this.combo;
				this.recovery = t.attackRecovery[c];
				this.velocity = { x: dir.x * t.attackLunge[c], z: dir.z * t.attackLunge[c] };
				out.swing = { combo: c, direction: dir, reach: t.attackReach, radius: t.attackRadius[c], damage: t.attackDamage[c], knockback: t.attackKnockback[c] };
			}
			out.swing.damage += this.mods.attackDamage;
			if (out.swing.combo !== 0 && out.swing.combo !== 1) {
				out.swing.radius *= this.mods.smashRadius;
				out.swing.damage += this.mods.smashDamage;
				// The bridge iron's heavier knockback rides on smash damage, which has no field of its own.
				out.swing.knockback *= 1 + t.smashKnockback * this.mods.smashDamage;
			}
			this.sinceSwing = 0;
		}

		if (this.dashing) {
			const d = Math.min(dt, this.dashLeft);
			out.delta.x += this.dashDir.x * t.dashSpeed * d;
			out.delta.z += this.dashDir.z * t.dashSpeed * d;
			this.dashLeft -= dt;
			if (this.dashLeft <= 1e-9) {
				this.endDash(out);
				const exit = moving ? norm(move) : this.dashDir;
				this.velocity = { x: exit.x * t.runSpeed * t.dashExitScale, z: exit.z * t.runSpeed * t.dashExitScale };
			}
		} else {
			const scale = this.recovery > 0 ? t.attackMoveScale : 1;
			const top = t.runSpeed * this.pace;
			const target = { x: move.x * top * scale, z: move.z * top * scale };
			const k = 1 - Math.exp(-t.runResponse * dt);
			// Lunges decay through the same approach, so they read as a quick step.
			this.velocity.x += (target.x - this.velocity.x) * k;
			this.velocity.z += (target.z - this.velocity.z) * k;
			// Easing off lags behind the pace; losing the stride mustn't.
			if (this.quick && len(this.velocity) > top) {
				const { x, z } = norm(this.velocity);
				this.velocity = { x: x * top, z: z * top };
			}
			this.quick = this.pace > 1;
			if (len(this.velocity) < 0.01 && !moving) this.velocity = { x: 0, z: 0 };
			out.delta.x += this.velocity.x * dt;
			out.delta.z += this.velocity.z * dt;
		}

		out.delta.x += this.knockback.x * dt;
		out.delta.z += this.knockback.z * dt;
		const decay = Math.exp(-t.knockbackDecay * dt);
		this.knockback.x *= decay;
		this.knockback.z *= decay;
		return out;
	}

	push(impulse: Vec2): void {
		this.knockback.x += impulse.x;
		this.knockback.z += impulse.z;
	}

	reset(): void {
		this.velocity = { x: 0, z: 0 };
		this.knockback = { x: 0, z: 0 };
		this.dashLeft = 0;
		this.dashCooldown = 0;
		this.dashesUsed = 0;
		this.recovery = 0;
		this.combo = -1;
		this.sinceSwing = Infinity;
		this.dashBuffer = 0;
		this.attackBuffer = 0;
	}

	private endDash(out: MotorStep): void {
		this.dashLeft = 0;
		this.dashCooldown = this.tuning.dashCooldown * dashRechargeScale(this.mods);
		out.dashEnded = true;
	}
}
