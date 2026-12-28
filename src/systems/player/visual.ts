import { buildHeir, buildShield, cutFrames, dashLines, groundFrames, heavyFrames, type HeirClip, type HeirModel, STROKE_ORDER, strapToArm, strokeMaterial, thrustFrames } from '@art/index';
import { CONTACT } from '@art/heir/clips';
import { HEIR_ORDER } from '@art/strokes';
import { prefersReducedMotion } from '@core/motion';
import type { HeirGift } from '@core/kingdom';
import type { HeirLook } from '@core/types';
import { type AnimationAction, type BufferGeometry, Group, LoopOnce, LoopRepeat, Mesh, type MeshStandardMaterial, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { Ghosts } from './ghosts';
import { HiddenHeir } from './hidden';

/** Body half-height plus radius: the collider's centre sits this high above the feet. */
export const BODY_CENTRE = 0.85;

/** Seconds each drawn frame of a swing holds: two screen frames at 60 Hz, as drawn animation is shot. */
const STEP = 1 / 30;
/** Longer than any mark stays up once its pause ends. */
const OVER_TIME = 0.4;
/**
 * How far the second drawing of the heir comes towards the camera over what felled them, in depth
 * steps: about 6 m from the game camera, past the top of a raised club. Only the depth moves, so nothing shifts on screen.
 */
const LIFT_UNITS = -60000;
/** Game seconds a dying heir takes to reach the ground, and then the cape. Both are seen at a quarter of the speed. */
export const FALLS_IN = 0.18;
const CAPE_SETTLES = 0.24;
/** Half a lying body's thickness, metres: they tip about their feet, which would leave that much of them in the ground. */
const LIES_UP = 0.2;
/** How far the cape billows, radians. */
const CAPE_LIFT = 0.9;
const FLASH_TIME = 0.05;
/** Length of the speed lines at full stretch, metres, and how fast they catch up once the dash ends. */
const LINES = { length: 2.8, catchUp: 26 } as const;
/** Metres into a dash each silhouette is left at, and the seconds it stands. */
const GHOSTS = { at: [0, 1.1, 2.2], hold: 0.17 } as const;
/** Lying flat in front of the heir between swings. */
const SWING_Y = 0.6;
/** Ground covered by one walk cycle, in leg lengths. Sets the walk's playback rate from speed so feet don't skate. */
const STRIDE_LEGS = 4.4;
/** Forward lean at full run speed, radians. */
const RUN_LEAN = 0.12;
/** At full stride (#640): how much further forward they lean and how far the cape flies out, radians, and how fast both come and go. */
const STRIDE = { lean: 0.09, cape: 0.75, flap: 0.12, rate: 7 } as const;
/** Seconds a replaced one-shot takes to fade out under the next, so a dash into a swing doesn't pop. */
const CROSSFADE = 0.08;
/** Size of the art heir on screen: 1.15x art's true size (1.48-1.73 m) so it reads at the game camera. The collider never changes with it. */
export const HEIR_SCALE = 1.15;

const ROLL = new Quaternion();
const X_AXIS = new Vector3(1, 0, 0);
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
	// A swing hits on the step it is pressed, so its first frame is the blade meeting its mark: the hit pause
	// holds that pose, and the follow-through after it is the weight. Recovery outlasts each one.
	attack: { start: 0.42 * CONTACT - 0.016, rate: 1.1, length: 0.23, fadeIn: 0.02, fadeOut: 0.12 },
	backhand: { start: 0.42 * CONTACT - 0.016, rate: 1.1, length: 0.23, fadeIn: 0.02, fadeOut: 0.12 },
	slam: { start: 0.6 * CONTACT - 0.016, rate: 1.1, length: 0.34, fadeIn: 0.02, fadeOut: 0.14 },
	thrust: { start: 0.5 * CONTACT - 0.016, rate: 1, length: 0.27, fadeIn: 0.02, fadeOut: 0.13 },
	hurt: { start: 0, rate: 1, length: 0.3, fadeIn: 0.016, fadeOut: 0.12 },
	guard: { start: 0, rate: 1, length: 0.3, fadeIn: 0.016, fadeOut: 0.12 },
	// Down over 0.48 s, held, then up.
	kneel: { start: 0, rate: 1, length: 1.2, fadeIn: 0.08, fadeOut: 0.3 },
	// Over and over, for as long as they are in the boat. In and out at once: the picture is dark at one end, and the step aboard is at the other.
	row: { start: 0, rate: 1, length: Infinity, fadeIn: 0.05, fadeOut: 0.01 },
};

/** How a swing is drawn: the clip, its frames, and the arc's roll about facing. */
interface SwingArt {
	clip: OneShotClip;
	frames: BufferGeometry[];
	mirror: boolean;
	roll: number;
}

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
 * look, with its clips driven from the motor's state, plus the drawn
 * swings, the dash's lines and silhouettes, and squash. All motion here is cosmetic and runs in
 * real time; the clips and the swing hold through hit-stop, so the blow lands on a held pose.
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
	/** Split by the blow now held in the hit pause. */
	private splitting = false;
	/** The shield's part of `over`. */
	private shieldOver: Mesh | null = null;
	private idle: AnimationAction | null = null;
	private walk: AnimationAction | null = null;
	/** Walk playback rate per metre per second, for this heir's legs and gait. */
	private walkRate = 0;
	/** How fast the game runs, so that whoever rows keeps time with the boat. */
	pace = 1;
	/** The model's own geometry, sword and all, once it has been swapped. */
	private armed: BufferGeometry | null = null;
	/** At the oars, whatever clip plays: a blow there plays its own over the row. */
	private seated = false;
	private oneShot: OneShot | null = null;
	/** Two actions per one-shot (the second on a copy of the clip), so a clip can restart while its last play fades out. */
	private shots: Record<OneShotClip, [AnimationAction, AnimationAction]> | null = null;
	/** One-shots that were replaced, fading out under the current one. */
	private fading: { action: AnimationAction; weight: number }[] = [];
	/** The last few one-shots started, newest last: dashes and swings are over between test polls. */
	readonly played: HeirClip[] = [];
	private readonly strokes = strokeMaterial();
	private readonly cut = cutFrames();
	private readonly heavy = heavyFrames();
	private readonly lance = thrustFrames();
	private readonly ground = groundFrames();
	private readonly swing: Mesh;
	private readonly slam: Mesh;
	private readonly streak: Mesh;
	private readonly ghosts = new Ghosts();
	/** Combo hits 1 to 3, then the dash strike. */
	private readonly arts: Record<number, SwingArt> = {
		0: { clip: 'attack', frames: this.cut, mirror: false, roll: 0.2 },
		1: { clip: 'backhand', frames: this.cut, mirror: true, roll: -0.2 },
		2: { clip: 'slam', frames: this.heavy, mirror: false, roll: 0.45 },
		[-1]: { clip: 'thrust', frames: this.lance, mirror: false, roll: 0 },
	};
	private art = this.arts[0]!;
	/** Seconds into the swing's frames, or Infinity between swings. */
	private swingAt = Infinity;
	/** Metres into the dash. */
	private dashed = 0;
	private readonly here = new Vector3();
	/** The heir's own mesh a second time, drawn after the marks. Shares its geometry, bones and flash. */
	private over: SkinnedMesh | null = null;
	private overLeft = 0;
	/** A guardian may stand in front (camera/): the heir's outline shows through it where it does. */
	behindFigure = false;
	private hidden: HiddenHeir | null = null;
	private ghostsLeft = 0;
	private lines = 0;
	/** Drawn far too small to see on the first frame, so the first swing doesn't wait for a shader. */
	private warmed = false;
	private yaw = 0;
	private moving = 0;
	/** 0 at the ordinary run, 1 at full stride, eased. */
	private stride = 0;
	/** How the clip has the cape, before the stride lifts it. */
	private readonly capeRest = new Quaternion();
	private flap = 0;
	/** Squash (<1) or stretch (>1) along the up axis, springing back to 1. */
	private squash = 1;
	private squashVel = 0;
	private flashLeft = 0;
	private fallen = 0;
	dead = false;
	/** Seconds since the body came to rest. */
	private lain = 0;

	constructor() {
		this.rig.name = 'heir-rig';
		this.turn.name = 'heir-turn';
		// Yaw last, so lean and the fall tip along facing.
		this.turn.rotation.order = 'YXZ';
		this.rig.add(this.turn);
		this.upright.name = 'heir-upright';
		this.turn.add(this.upright);

		const stroke = (name: string, geometry: BufferGeometry, y: number) => {
			const m = new Mesh(geometry, this.strokes);
			m.name = name;
			m.position.y = y;
			m.renderOrder = STROKE_ORDER;
			m.visible = false;
			// Its frames differ in size, and it is never far from the heir the camera follows.
			m.frustumCulled = false;
			this.turn.add(m);
			return m;
		};
		this.swing = stroke('heir-swing', this.cut[1]!, SWING_Y);
		this.slam = stroke('heir-slam', this.ground[0]!, 0.06);
		// Not in `turn`, whose lean would dip the far side of the marks into the ground.
		this.rig.add(this.slam);
		this.streak = stroke('heir-streak', dashLines(), BODY_CENTRE);
		this.rig.add(this.ghosts.group);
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
		this.stride = 0;
		// Own copy of the shared material for the hit flash.
		this.material = model.ownMaterial();
		model.group.scale.setScalar(HEIR_SCALE);
		// After everything else solid, so an enemy's shape showing through a tank never covers them (enemies/hidden.ts).
		model.mesh.renderOrder = 1;
		this.upright.add(model.group);
		this.model = model;
		this.armed = null;
		this.seated = false;
		this.ghosts.setHeir(model.mesh);
		const front = this.material.clone();
		// clone() leaves these behind; without them the copy would be lit differently.
		front.onBeforeCompile = this.material.onBeforeCompile;
		front.customProgramCacheKey = this.material.customProgramCacheKey;
		front.emissive = this.material.emissive;
		// Sorted with the see-through things, at full strength. Only what the camera could see of the heir passes the depth test.
		Object.assign(front, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
		this.over = new SkinnedMesh(model.mesh.geometry, front);
		this.over.name = 'heir-over';
		this.over.bind(model.mesh.skeleton, model.mesh.bindMatrix);
		this.over.renderOrder = HEIR_ORDER;
		this.over.receiveShadow = model.mesh.receiveShadow;
		this.over.frustumCulled = false;
		this.over.userData.noCutaway = true;
		this.over.visible = false;
		model.mesh.add(this.over);
		this.hidden = new HiddenHeir(model.mesh, model.height);
		this.drawOver();
		this.idle = model.mixer.clipAction(model.clips.idle).play();
		this.walk = model.mixer.clipAction(model.clips.walk).play();
		this.walk.setEffectiveWeight(0);
		this.walkRate = model.clips.walk.duration / (model.body.legLen * STRIDE_LEGS);
		const pair = (clip: OneShotClip): [AnimationAction, AnimationAction] => [model.mixer.clipAction(model.clips[clip]), model.mixer.clipAction(model.clips[clip].clone())];
		this.shots = { dash: pair('dash'), attack: pair('attack'), backhand: pair('backhand'), slam: pair('slam'), thrust: pair('thrust'), hurt: pair('hurt'), guard: pair('guard'), kneel: pair('kneel'), row: pair('row') };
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
		this.shield.renderOrder = this.model.mesh.renderOrder;
		// A blow it turns in the boat leaves it more worn, and still put away.
		this.shield.visible = !this.seated;
		this.model.rig.bones['LowerArm.L'].add(this.shield);
		if (!this.over) return;
		this.shieldOver = new Mesh(this.shield.geometry, this.over.material);
		this.shieldOver.name = 'shield-over';
		this.shieldOver.renderOrder = HEIR_ORDER;
		this.shieldOver.receiveShadow = this.shield.receiveShadow;
		this.shieldOver.userData.noCutaway = true;
		this.shieldOver.visible = false;
		this.shield.add(this.shieldOver);
		// Drawn now, so its shader isn't built on the first blow.
		this.drawOver();
	}

	/** The last blow it could take: still held up through the hit pause, then gone. */
	splitShield(): void {
		this.splitting = this.shield !== null;
	}

	private dropShield(): void {
		this.splitting = false;
		this.shield?.removeFromParent();
		this.shield?.geometry.dispose();
		this.shield = null;
		this.shieldOver = null;
		this.shieldKey = '';
	}

	private play(clip: OneShotClip): void {
		if (!this.model || !this.shots) return;
		const def = ONE_SHOTS[clip];
		const last = this.oneShot;
		if (last && last.weight > 0) this.fading.push({ action: last.action, weight: last.weight });
		else last?.action.stop();
		// The pair's free action; if both are busy, cut the older fade short.
		const busy = (a: AnimationAction) => a === last?.action || this.fading.some((f) => f.action === a);
		const action = this.shots[clip].find((a) => !busy(a)) ?? this.shots[clip][0];
		this.fading = this.fading.filter((f) => f.action !== action);
		if (clip === 'row') action.reset().setLoop(LoopRepeat, Infinity);
		else action.reset().setLoop(LoopOnce, 1);
		action.clampWhenFinished = true;
		action.time = def.start;
		action.timeScale = def.rate;
		action.setEffectiveWeight(0).play();
		this.played.push(clip);
		if (this.played.length > 8) this.played.shift();
		this.oneShot = { clip, action, weight: 0, left: def.length };
	}

	/** Swings and dashes snap the body round so the arc and streak point the right way on their first frame. */
	private snapTo(dir: { x: number; z: number }): void {
		this.yaw = Math.atan2(dir.x, dir.z);
		this.turn.rotation.y = this.yaw;
	}

	/** @param radius Hit radius; the arc scales with it so bigger hits look bigger. */
	onSwing(combo: number, dir: { x: number; z: number }, radius: number): void {
		this.snapTo(dir);
		this.art = this.arts[combo] ?? this.arts[0]!;
		// A hair in, so three frame times never round down to a third drawing of the first frame.
		this.swingAt = 1e-3;
		this.swing.scale.set(this.art.mirror ? -radius : radius, radius, radius);
		this.swing.rotation.z = this.art.roll;
		const heavy = combo === 2 || combo === -1;
		// The slam's marks fill the circle it hits, which sits this far ahead.
		this.slam.scale.setScalar(radius);
		this.slam.position.set(dir.x * 0.85, 0.06, dir.z * 0.85);
		this.play(this.art.clip);
		this.kick(heavy ? 0.75 : 0.85);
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
		this.dashed = 0;
		// Held silhouettes are stills, but a trail of them is a lot of motion: one is enough to show where from.
		this.ghostsLeft = prefersReducedMotion() ? 1 : GHOSTS.at.length;
		this.lines = 0;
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

	/** At the oars, the sword and the shield put away, until set false (a cinematic whose id ends `:row`, #724). */
	get rowing(): boolean {
		return this.seated;
	}

	set rowing(on: boolean) {
		if (on === this.seated || !this.model) return;
		this.seated = on;
		if (on) this.play('row');
		else if (this.oneShot?.clip === 'row') this.oneShot.left = 0;
		const { mesh } = this.model;
		this.armed ??= mesh.geometry;
		mesh.geometry = on ? this.model.emptyHanded() : this.armed;
		if (this.over) this.over.geometry = mesh.geometry;
		if (this.shield) this.shield.visible = !on;
	}

	/** Draw the heir over the fight's marks for a moment: a blow landed, and its star may lie between them and the camera. */
	drawOver(seconds = OVER_TIME): void {
		this.overLeft = seconds;
	}

	onHit(): void {
		this.flashLeft = FLASH_TIME;
		if (!this.dead) this.play('hurt');
		this.kick(0.8);
	}

	/** The shield took a blow travelling along `dir`: turned to it, board up, with no flash, as nothing landed. */
	onBlock(dir: { x: number; z: number }): void {
		if (!this.shield) return this.onHit();
		if (dir.x || dir.z) this.snapTo({ x: -dir.x, z: -dir.z });
		this.play('guard');
		this.kick(0.92);
	}

	reset(): void {
		this.rowing = false;
		this.dead = false;
		this.fallen = 0;
		if (this.stride > 0) this.model?.rig.bones.Cape.quaternion.copy(this.capeRest);
		this.stride = 0;
		this.squash = 1;
		this.squashVel = 0;
		this.swingAt = Infinity;
		this.lines = 0;
		this.ghosts.clear();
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

	/** The hit pause lands on the step the blow does, before its clip has faded in: go straight to the pose, so contact is what's held. */
	private holdPose(): void {
		const shot = this.oneShot;
		if (!shot || shot.weight >= 1 || shot.left <= 0) return;
		shot.weight = 1;
		shot.action.setEffectiveWeight(1);
		for (const f of this.fading) f.action.stop();
		this.fading = [];
		this.idle!.setEffectiveWeight(0);
		this.walk!.setEffectiveWeight(0);
		this.model!.mixer.update(0);
	}

	/** Blend idle and walk by speed, layer the one-shot over them, and step the mixer. */
	private animate(dt: number, speed: number, frozen: boolean, stride: number): void {
		if (!this.model || !this.idle || !this.walk) return;
		if (frozen) {
			this.holdPose();
			return;
		}
		this.moving = this.dead ? 0 : smooth((speed - 0.3) / 2.2);
		this.walk.timeScale = Math.max(0.5, speed * this.walkRate);
		if (this.seated && !this.oneShot) this.play('row');
		const shot = this.oneShot;
		let over = 0;
		// Replaced one-shots fade out underneath the current one (crossfade).
		for (const f of this.fading) f.weight -= dt / CROSSFADE;
		for (const f of this.fading) if (f.weight <= 0) f.action.stop();
		this.fading = this.fading.filter((f) => f.weight > 0);
		if (shot) {
			const def = ONE_SHOTS[shot.clip];
			if (shot.clip === 'row') shot.action.timeScale = this.pace;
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
		// The mixer leaves a bone alone while its pose holds, so the cape goes back to the clip's first.
		const cape = this.model.rig.bones.Cape;
		if (this.stride > 0) cape.quaternion.copy(this.capeRest);
		this.model.mixer.update(dt);
		this.capeRest.copy(cape.quaternion);
		this.stride += (stride - this.stride) * (1 - Math.exp(-STRIDE.rate * dt));
		if (stride === 0 && this.stride < 0.005) this.stride = 0;
		this.flap += dt * 17;
		if (this.stride > 0) cape.rotateX(this.stride * (1 - over) * (STRIDE.cape + STRIDE.flap * Math.sin(this.flap)));
		if (this.dead) this.drawCape(dt);
	}

	/** The cape goes up as the heir goes down, and comes to rest last, after one slow flutter. */
	private drawCape(dt: number): void {
		this.lain = this.fallen < 1 ? 0 : this.lain + dt;
		const u = Math.min(1, this.lain / CAPE_SETTLES);
		const lift = this.fallen < 1 ? CAPE_LIFT * this.fallen : CAPE_LIFT * (1 - u) ** 2 * (0.55 + 0.45 * Math.cos(u * Math.PI * 3));
		const { rest, bones } = this.model!.rig;
		bones.Cape.quaternion.copy(rest.Cape.quaternion).multiply(ROLL.setFromAxisAngle(X_AXIS, lift));
	}

	/**
	 * @param offset Interpolation offset from the simulated position.
	 * @param facing Unit facing on XZ.
	 * @param speed Planar speed, drives the walk.
	 * @param frozen True in hit-stop: the clips hold their pose.
	 * @param stride 0 to 1: how far into their stride they are. With less motion asked for, only their speed shows it.
	 */
	update(realDt: number, offset: Vector3, facing: Vector3, speed: number, dashing: boolean, frozen = false, stride = 0): void {
		const dt = Math.min(realDt, 0.05);
		const targetYaw = Math.atan2(facing.x, facing.z);
		let dy = targetYaw - this.yaw;
		dy = Math.atan2(Math.sin(dy), Math.cos(dy));
		// Braced behind the shield, the body stays turned to the blow; a swing or a dash ends it.
		if (this.oneShot?.clip === 'guard' && this.oneShot.left > 0) dy = 0;
		if (this.splitting && !frozen) this.dropShield();
		this.yaw += dy * (1 - Math.exp(-35 * dt));
		this.turn.rotation.y = this.yaw;

		this.animate(dt, speed, frozen, prefersReducedMotion() ? 0 : stride);

		// Critically damped-ish spring back to 1.
		const k = 380;
		const c = 22;
		this.squashVel += (-(this.squash - 1) * k - this.squashVel * c) * dt;
		this.squash += this.squashVel * dt;
		// Gentler than the capsule's (0.8 and 1.35): the dash clip already throws the body forward.
		const stretch = dashing ? 0.9 : this.squash;
		this.turn.scale.set(1 / Math.sqrt(stretch), stretch, dashing ? 1.18 : 1 / Math.sqrt(stretch));

		this.drawSwing(dt, frozen);
		this.overLeft = Math.max(0, this.overLeft - dt);
		// A fallen heir is never lost under what felled them.
		const lifted = this.dead;
		const over = lifted || this.overLeft > 0;
		if (this.over) {
			this.over.visible = over;
			// Lifted clear of the heir's own depth, it has to sort its near side from its far side itself.
			// Its material is its own: the shield's is the whole room's, and must never be lifted.
			const lift = lifted ? { depthWrite: true, polygonOffsetFactor: 0, polygonOffsetUnits: LIFT_UNITS } : { depthWrite: false, polygonOffsetFactor: -1, polygonOffsetUnits: -1 };
			Object.assign(this.over.material, lift);
		}
		if (this.shieldOver) this.shieldOver.visible = over;
		this.hidden?.show(this.behindFigure && !this.dead && !this.seated);
		this.flashLeft = Math.max(0, this.flashLeft - dt);
		this.material?.emissive.setScalar(this.flashLeft > 0 ? 0.9 : 0);

		if (this.dead) this.fallen = Math.min(1, this.fallen + dt / FALLS_IN);
		// Slow to tip, then quick to the ground.
		this.turn.rotation.x = this.fallen * this.fallen * (Math.PI / 2) * 0.95 + (RUN_LEAN * this.moving * Math.min(1, speed / 7) + STRIDE.lean * this.stride) * (1 - this.fallen);

		this.turn.position.y = LIES_UP * this.fallen * this.fallen;

		this.rig.position.copy(offset);
		this.drawDash(dt, speed, dashing, frozen);
		// A roll about world z, carried into turn's frame: turn^-1 * Rz * turn.
		// None for one who lies there: it would lift their head off the ground or sink it.
		const roll = this.screenRoll * (1 - this.fallen);
		if (roll === 0) this.upright.quaternion.identity();
		else this.upright.quaternion.copy(this.turn.quaternion).invert().multiply(ROLL.setFromAxisAngle(Z_AXIS, roll)).multiply(this.turn.quaternion);
	}

	/** Step the swing's drawn frames. The hit pause holds the full sweep on screen. */
	private drawSwing(dt: number, frozen: boolean): void {
		const { frames } = this.art;
		const frame = Math.floor(this.swingAt / STEP);
		const on = frame < frames.length;
		this.swing.visible = on;
		if (on) this.swing.geometry = frames[frame]!;
		else {
			this.swing.rotation.z = 0;
			if (!this.warmed) {
				this.warmed = true;
				this.swing.visible = true;
				this.swing.scale.setScalar(1e-4);
			}
		}
		const slam = this.art.clip === 'slam' ? this.ground[frame] : undefined;
		this.slam.visible = slam !== undefined;
		if (slam) this.slam.geometry = slam;
		this.swingAt = frozen ? Math.max(this.swingAt, Math.min(this.swingAt + dt, STEP * 1.5)) : this.swingAt + dt;
	}

	/** The speed lines grow out of the dash's start, then run to catch the heir up; silhouettes stay where they fell. */
	private drawDash(dt: number, speed: number, dashing: boolean, frozen: boolean): void {
		const { here } = this;
		if (this.model) this.rig.getWorldPosition(here);
		if (this.model && this.ghostsLeft > 0 && dashing) {
			const n = GHOSTS.at.length - this.ghostsLeft;
			if (this.dashed >= GHOSTS.at[n]!) {
				this.ghostsLeft--;
				this.rig.updateWorldMatrix(true, true);
				this.ghosts.drop(this.model.mesh, GHOSTS.hold, here.x, here.z);
			}
		}
		if (!dashing) this.ghostsLeft = 0;
		if (!frozen) {
			if (dashing) this.dashed += speed * dt;
			this.ghosts.update(dt, here.x, here.z);
			this.lines = dashing ? Math.min(LINES.length, this.lines + speed * dt) : Math.max(0, this.lines - LINES.catchUp * dt);
		} else this.ghosts.update(0, here.x, here.z);
		this.streak.visible = this.lines > 0.05;
		// Thinner as they go, so they are drawn into the heir and not wiped away.
		this.streak.scale.set(dashing ? 1 : 0.35 + 0.65 * (this.lines / LINES.length), 1, Math.max(0.01, this.lines));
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
		this.ghosts.clearHeir();
		(this.over?.material as MeshStandardMaterial | undefined)?.dispose();
		this.over?.removeFromParent();
		this.over = null;
		this.hidden?.dispose();
		this.hidden = null;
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
		for (const g of [...this.cut, ...this.heavy, ...this.lance, ...this.ground, this.streak.geometry]) g.dispose();
		this.strokes.dispose();
		this.ghosts.dispose();
	}
}
