import { buildHeir, buildShield, strapToArm, type HeirClip, type HeirModel } from '@art/index';
import type { HeirGift } from '@core/kingdom';
import type { HeirLook } from '@core/types';
import { type AnimationAction, BoxGeometry, DoubleSide, Group, LoopOnce, Mesh, MeshBasicMaterial, type MeshStandardMaterial, Quaternion, RingGeometry, Vector3 } from 'three';

/** Body half-height plus radius: the collider's centre sits this high above the feet. */
export const BODY_CENTRE = 0.85;

const SWING_TIME = 0.11;
const FLASH_TIME = 0.09;
/** Ground covered by one walk cycle, in leg lengths. Sets the walk's playback rate from speed so feet don't skate. */
const STRIDE_LEGS = 4.4;
/** Forward lean at full run speed, radians. */
const RUN_LEAN = 0.12;
/** Seconds a replaced one-shot takes to fade out under the next, so a dash into a swing doesn't pop. */
const CROSSFADE = 0.08;
/** Size of the art heir on screen: 1.15x art's true size (1.48-1.73 m) so it reads at the game camera. The collider never changes with it. */
export const HEIR_SCALE = 1.15;

const ROLL = new Quaternion();
const Z_AXIS = new Vector3(0, 0, 1);

/** One-shot clips layered over the idle and walk blend. */
type OneShotClip = Exclude<HeirClip, 'idle' | 'walk'>;

/**
 * How each one-shot plays: start partway in so the key pose lands on the
 * first frames (input feel), at a rate, for a length of real seconds before
 * it fades back to idle or walk.
 */
const ONE_SHOTS: Record<OneShotClip, { start: number; rate: number; length: number; fadeIn: number; fadeOut: number }> = {
	// The clip's lunge is in by 0.07 s; skip most of it. Ends early on dash end.
	dash: { start: 0.05, rate: 1.6, length: 0.3, fadeIn: 0.03, fadeOut: 0.1 },
	// Just before the sweep, so the blade crosses with the swing arc.
	attack: { start: 0.11, rate: 1.5, length: 0.23, fadeIn: 0.02, fadeOut: 0.12 },
	// Down over 0.48 s, held, then up.
	kneel: { start: 0, rate: 1, length: 1.2, fadeIn: 0.08, fadeOut: 0.3 },
};

interface OneShot {
	clip: OneShotClip;
	action: AnimationAction;
	weight: number;
	left: number;
}

const lookKey = (look: HeirLook) => `${look.seed}:${look.age}:${JSON.stringify(look.params)}`;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * The heir on screen: src/art's parametric heir (#51) for this generation's
 * look, with its clips driven from the motor's state, plus the swing arc, the
 * dash streak and squash. All motion here is cosmetic and runs in real time;
 * the clips alone freeze through hit-stop, so the blow lands on a held pose.
 */
export class HeirVisual {
	/** Child of the player root; offset for interpolation and squash. */
	readonly rig = new Group();
	private readonly turn = new Group();
	/** Between `turn` and the art heir: rolls the body alone upright on screen, so the swing arc and streak stay flat (#208). */
	private readonly upright = new Group();
	private screenRoll = 0;
	private model: HeirModel | null = null;
	private material: MeshStandardMaterial | null = null;
	private key = '';
	/** The shield on the heir's arm (#589), and what it was drawn from. */
	private shield: Mesh | null = null;
	private shieldKey = '';
	private idle: AnimationAction | null = null;
	private walk: AnimationAction | null = null;
	/** Walk playback rate per metre per second, for this heir's legs and gait. */
	private walkRate = 0;
	private oneShot: OneShot | null = null;
	/** Two actions per one-shot (the second on a copy of the clip), so a clip can restart while its last play fades out. */
	private shots: Record<OneShotClip, [AnimationAction, AnimationAction]> | null = null;
	/** One-shots that were replaced, fading out under the current one. */
	private fading: { action: AnimationAction; weight: number }[] = [];
	/** The last few one-shots started, newest last: dashes and swings are over between test polls. */
	readonly played: HeirClip[] = [];
	private readonly swing: Mesh;
	private readonly swingMat = new MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
	private readonly streak: Mesh;
	private readonly streakMat = new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false });
	private yaw = 0;
	private moving = 0;
	/** Squash (<1) or stretch (>1) along the up axis, springing back to 1. */
	private squash = 1;
	private squashVel = 0;
	private swingLeft = 0;
	private flashLeft = 0;
	private fallen = 0;
	dead = false;

	constructor() {
		this.rig.name = 'heir-rig';
		this.turn.name = 'heir-turn';
		// Yaw last, so lean and the fall tip along facing.
		this.turn.rotation.order = 'YXZ';
		this.rig.add(this.turn);
		this.upright.name = 'heir-upright';
		this.turn.add(this.upright);

		// Flat arc in front of the heir, facing +z in the turn group's space.
		this.swing = new Mesh(new RingGeometry(0.45, 1.5, 20, 1, Math.PI / 2 - 1.1, 2.2), this.swingMat);
		this.swing.rotation.x = Math.PI / 2;
		this.swing.position.y = 0.6;
		this.swing.renderOrder = 2;
		this.swing.name = 'heir-swing';
		this.turn.add(this.swing);

		this.streak = new Mesh(new BoxGeometry(0.5, 0.9, 2.4), this.streakMat);
		this.streak.position.set(0, BODY_CENTRE, -1.3);
		this.streak.name = 'heir-streak';
		this.turn.add(this.streak);
	}

	/** This generation's heir, or null before the first `setLook()`. */
	get heir(): HeirModel | null {
		return this.model;
	}

	/** The clip with the most weight right now, for debug and tests. */
	get clip(): HeirClip | null {
		if (!this.model) return null;
		if (this.oneShot && this.oneShot.weight >= 0.5) return this.oneShot.clip;
		return this.moving >= 0.5 ? 'walk' : 'idle';
	}

	/** Build the heir for `look`. A no-op when the look is unchanged, so every run:started can call it. */
	setLook(look: HeirLook): void {
		const key = lookKey(look);
		if (key === this.key) return;
		this.key = key;
		this.disposeModel();
		const model = buildHeir(look);
		// Own copy of the shared material for the hit flash.
		this.material = model.ownMaterial();
		model.group.scale.setScalar(HEIR_SCALE);
		// After everything else solid, so an enemy's shape showing through a tank never covers them (enemies/hidden.ts).
		model.mesh.renderOrder = 1;
		this.upright.add(model.group);
		this.model = model;
		this.idle = model.mixer.clipAction(model.clips.idle).play();
		this.walk = model.mixer.clipAction(model.clips.walk).play();
		this.walk.setEffectiveWeight(0);
		this.walkRate = model.clips.walk.duration / (model.body.legLen * STRIDE_LEGS);
		const pair = (clip: OneShotClip): [AnimationAction, AnimationAction] => [model.mixer.clipAction(model.clips[clip]), model.mixer.clipAction(model.clips[clip].clone())];
		this.shots = { dash: pair('dash'), attack: pair('attack'), kneel: pair('kneel') };
		this.oneShot = null;
		this.fading = [];
	}

	/** The shield this heir was given, as worn as it is now. None once it has split. Call after `setLook()`. */
	setShield(gift: HeirGift | null): void {
		const key = gift && gift.left > 0 ? `${gift.tier}:${gift.left}` : '';
		if (key === this.shieldKey) return;
		this.dropShield();
		if (!key || !gift || !this.model) return;
		this.shieldKey = key;
		this.shield = strapToArm(buildShield(gift.tier, gift.tier - gift.left));
		this.model.rig.bones['LowerArm.L'].add(this.shield);
	}

	private dropShield(): void {
		this.shield?.removeFromParent();
		this.shield?.geometry.dispose();
		this.shield = null;
		this.shieldKey = '';
	}

	private play(clip: OneShotClip, reverse = false): void {
		if (!this.model || !this.shots) return;
		const def = ONE_SHOTS[clip];
		const last = this.oneShot;
		if (last && last.weight > 0) this.fading.push({ action: last.action, weight: last.weight });
		else last?.action.stop();
		// The pair's free action; if both are busy, cut the older fade short.
		const busy = (a: AnimationAction) => a === last?.action || this.fading.some((f) => f.action === a);
		const action = this.shots[clip].find((a) => !busy(a)) ?? this.shots[clip][0];
		this.fading = this.fading.filter((f) => f.action !== action);
		action.reset().setLoop(LoopOnce, 1);
		action.clampWhenFinished = true;
		const duration = this.model.clips[clip].duration;
		// Reverse plays the clip back from its start point: the attack's sweep runs the other way (a backhand).
		action.time = reverse ? Math.min(duration, def.start + 0.14) : def.start;
		action.timeScale = reverse ? -def.rate : def.rate;
		action.setEffectiveWeight(0).play();
		this.played.push(clip);
		if (this.played.length > 8) this.played.shift();
		this.oneShot = { clip, action, weight: 0, left: reverse ? (action.time / def.rate) : def.length };
	}

	/** Swings and dashes snap the body round so the arc and streak point the right way on their first frame. */
	private snapTo(dir: { x: number; z: number }): void {
		this.yaw = Math.atan2(dir.x, dir.z);
		this.turn.rotation.y = this.yaw;
	}

	/** @param radius Hit radius; the arc scales with it so bigger hits look bigger. */
	onSwing(combo: number, dir: { x: number; z: number }, radius: number): void {
		this.snapTo(dir);
		this.swingLeft = SWING_TIME;
		// Alternate sides so a combo reads as three distinct swings; the blade follows the arc.
		this.swing.scale.set(combo === 1 ? -1 : 1, 1, 1);
		const big = combo === 2 || combo === -1;
		this.swing.scale.multiplyScalar(radius);
		this.play('attack', combo === 1);
		this.kick(big ? 0.75 : 0.85);
	}

	/** A spell cast (magic/, #64): the attack's forward sweep without the arc. */
	onCast(dir: { x: number; z: number }): void {
		this.snapTo(dir);
		this.play('attack');
		this.kick(0.9);
	}

	onDash(dir: { x: number; z: number }): void {
		this.snapTo(dir);
		this.play('dash');
		this.kick(0.7);
	}

	onDashEnd(): void {
		// Recover now, but still show the lunge when a slow frame held the whole dash.
		if (this.oneShot?.clip === 'dash') this.oneShot.left = Math.min(this.oneShot.left, 0.04);
		this.kick(1.2);
	}

	/** Down on one knee for about a second, then back to idle. */
	kneel(): void {
		this.play('kneel');
	}

	/** True while a cinematic holds the heir on one knee (an id ending `:kneel`, #70): down, held until false, then up. */
	get kneeling(): boolean {
		return this.oneShot?.clip === 'kneel' && this.oneShot.left === Infinity;
	}

	set kneeling(on: boolean) {
		if (on === this.kneeling) return;
		if (on) {
			this.play('kneel');
			if (this.oneShot) this.oneShot.left = Infinity;
		} else if (this.oneShot?.clip === 'kneel') this.oneShot.left = 0;
	}

	onHit(): void {
		this.flashLeft = FLASH_TIME;
		this.kick(1.25);
	}

	reset(): void {
		this.dead = false;
		this.fallen = 0;
		this.squash = 1;
		this.squashVel = 0;
		this.swingLeft = 0;
		this.flashLeft = 0;
		this.stopOneShots();
	}

	private stopOneShots(): void {
		this.oneShot?.action.stop();
		this.oneShot = null;
		for (const f of this.fading) f.action.stop();
		this.fading = [];
	}

	private kick(to: number): void {
		this.squash = to;
		this.squashVel = 0;
	}

	/** Blend idle and walk by speed, layer the one-shot over them, and step the mixer. */
	private animate(dt: number, speed: number, frozen: boolean): void {
		if (!this.model || !this.idle || !this.walk || frozen) return;
		this.moving = this.dead ? 0 : smooth((speed - 0.3) / 2.2);
		this.walk.timeScale = Math.max(0.5, speed * this.walkRate);
		const shot = this.oneShot;
		let over = 0;
		// Replaced one-shots fade out underneath the current one (crossfade).
		for (const f of this.fading) f.weight -= dt / CROSSFADE;
		for (const f of this.fading) if (f.weight <= 0) f.action.stop();
		this.fading = this.fading.filter((f) => f.weight > 0);
		if (shot) {
			const def = ONE_SHOTS[shot.clip];
			shot.weight = shot.left > 0 ? Math.min(1, shot.weight + dt / def.fadeIn) : Math.max(0, shot.weight - dt / def.fadeOut);
			shot.left -= dt;
			if (shot.weight <= 0 && shot.left <= 0) {
				shot.action.stop();
				this.oneShot = null;
			} else {
				shot.action.setEffectiveWeight(shot.weight);
				over = shot.weight;
			}
		}
		for (const f of this.fading) {
			const w = Math.min(f.weight, 1 - over) * (1 - (shot?.weight ?? 0));
			f.action.setEffectiveWeight(w);
			over += w;
		}
		over = Math.min(1, over);
		this.idle.setEffectiveWeight((1 - this.moving) * (1 - over));
		this.walk.setEffectiveWeight(this.moving * (1 - over));
		this.model.mixer.update(dt);
	}

	/**
	 * @param offset Interpolation offset from the simulated position.
	 * @param facing Unit facing on XZ.
	 * @param speed Planar speed, drives the walk.
	 * @param frozen True in hit-stop: the clips hold their pose.
	 */
	update(realDt: number, offset: Vector3, facing: Vector3, speed: number, dashing: boolean, frozen = false): void {
		const dt = Math.min(realDt, 0.05);
		const targetYaw = Math.atan2(facing.x, facing.z);
		let dy = targetYaw - this.yaw;
		dy = Math.atan2(Math.sin(dy), Math.cos(dy));
		this.yaw += dy * (1 - Math.exp(-35 * dt));
		this.turn.rotation.y = this.yaw;

		this.animate(dt, speed, frozen);

		// Critically damped-ish spring back to 1.
		const k = 380;
		const c = 22;
		this.squashVel += (-(this.squash - 1) * k - this.squashVel * c) * dt;
		this.squash += this.squashVel * dt;
		// Gentler than the capsule's (0.8 and 1.35): the dash clip already throws the body forward.
		const stretch = dashing ? 0.9 : this.squash;
		this.turn.scale.set(1 / Math.sqrt(stretch), stretch, dashing ? 1.18 : 1 / Math.sqrt(stretch));

		this.swingLeft = Math.max(0, this.swingLeft - dt);
		this.swingMat.opacity = this.swingLeft > 0 ? 0.25 + 0.6 * (this.swingLeft / SWING_TIME) : 0;
		this.swing.visible = this.swingLeft > 0;

		this.streakMat.opacity = dashing ? 0.35 : Math.max(0, this.streakMat.opacity - dt * 6);
		this.streak.visible = this.streakMat.opacity > 0;

		this.flashLeft = Math.max(0, this.flashLeft - dt);
		this.material?.emissive.setScalar(this.flashLeft > 0 ? 0.9 : 0);

		if (this.dead) this.fallen = Math.min(1, this.fallen + dt * 4);
		this.turn.rotation.x = this.fallen * (Math.PI / 2) * 0.95 + RUN_LEAN * this.moving * Math.min(1, speed / 7) * (1 - this.fallen);

		this.rig.position.copy(offset);
		// A roll about world z, carried into turn's frame: turn^-1 * Rz * turn.
		if (this.screenRoll === 0) this.upright.quaternion.identity();
		else this.upright.quaternion.copy(this.turn.quaternion).invert().multiply(ROLL.setFromAxisAngle(Z_AXIS, this.screenRoll)).multiply(this.turn.quaternion);
	}

	/** Roll the body (only) about world z, radians: player/upright.ts's angle that stands it upright on screen. */
	setScreenRoll(roll: number): void {
		this.screenRoll = roll;
	}

	private disposeModel(): void {
		if (!this.model) return;
		this.stopOneShots();
		this.dropShield();
		this.upright.remove(this.model.group);
		// Also frees the material copy from ownMaterial().
		this.model.dispose();
		this.model = null;
		this.shots = null;
		this.material = null;
		this.idle = null;
		this.walk = null;
	}

	dispose(): void {
		this.disposeModel();
		this.key = '';
		this.swing.geometry.dispose();
		this.streak.geometry.dispose();
		this.swingMat.dispose();
		this.streakMat.dispose();
	}
}
