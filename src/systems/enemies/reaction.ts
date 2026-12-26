import { prefersReducedMotion } from '@core/motion';
import { type Group, Quaternion, Vector3 } from 'three';

/** A blow as a body feels it: a unit direction on XZ, and the knockback speed that says how hard. */
export interface Blow {
	x: number;
	z: number;
	knockback: number;
}

/** Knockback of an ordinary swing, m/s: the blow every size here is set for. */
const ORDINARY = 6;
/** Radians a body rocks back, how far it is squashed, and how high it is lifted, by an ordinary blow. */
const RECOIL = { lean: 0.5, squash: 0.2, lift: 0.14 } as const;
/** How fast a recoil dies away and rocks, per second. */
const SETTLE = 7;
const ROCK = 13;
/** Shiver of a struck body through the hit pause, metres. */
const SHIVER = 0.05;

/** The fall, in seconds: thrown through the air, flat on the ground, then gone to dust in three drawn steps. */
const FALL = { air: 0.3, flat: 0.09, dust: 0.1 } as const;
const DUST_STEPS = [0.85, 0.55, 0.25];

const UP = new Vector3(0, 1, 0);

/**
 * How a struck body moves: rocked back along the blow, squashed and lifted, then settling. A killing
 * blow throws it instead. Only the model moves; where the enemy *is* belongs to its brain, and once
 * beaten it is nowhere, so the fall is all show.
 */
export class Reaction {
	/** Seconds since the last blow let go; Infinity at rest. */
	private at = Infinity;
	private readonly blow = { x: 0, z: 0, force: 0 };
	private clock = 0;
	/** Seconds into the fall, or -1 while alive. */
	private fall = -1;
	private thrown = 0;
	private readonly from = new Vector3();
	private readonly axis = new Vector3();
	private readonly q = new Quaternion();
	private readonly offset = new Vector3();

	/**
	 * @param body Moved by blows. Its parent is the enemy's own group, which may be turned.
	 * @param root The enemy's own group, which a killing blow throws along the ground.
	 * @param middle Height of the body's middle, which it turns about.
	 */
	constructor(
		private readonly body: Group,
		private readonly root: Group,
		private readonly middle: number,
	) {}

	get falling(): boolean {
		return this.fall >= 0;
	}

	/** Past the ground, turning to dust. */
	get dust(): boolean {
		return this.fall >= FALL.air + FALL.flat;
	}

	hit(blow: Blow): void {
		this.blow.x = blow.x;
		this.blow.z = blow.z;
		this.blow.force = Math.min(1.7, 0.6 + (0.4 * blow.knockback) / ORDINARY);
		this.at = 0;
	}

	/** @param distance How far there is room to be thrown, metres. */
	kill(blow: Blow, distance: number): void {
		this.hit(blow);
		this.fall = 0;
		this.thrown = prefersReducedMotion() ? 0 : distance;
		this.from.copy(this.root.position);
	}

	/** Advance in real time; a hit pause holds the blow at its worst. Returns false once a fall is over. */
	update(dt: number, frozen: boolean): boolean {
		this.clock += dt;
		if (this.at === Infinity) return true;
		const calm = prefersReducedMotion();
		// Turned into the body's own frame, which faces its foe.
		const yaw = this.root.rotation.y;
		const x = this.blow.x * Math.cos(yaw) - this.blow.z * Math.sin(yaw);
		const z = this.blow.x * Math.sin(yaw) + this.blow.z * Math.cos(yaw);
		const { force } = this.blow;
		if (frozen) {
			const shiver = calm ? 0 : SHIVER * force * (Math.floor(this.clock * 60) % 2 ? 1 : -1);
			this.pose(x, z, RECOIL.lean * force * (calm ? 0.5 : 1), 1 - RECOIL.squash * force, 0, shiver);
			return true;
		}
		if (this.fall >= 0) return this.tumble(dt, x, z);
		const t = this.at;
		this.at += dt;
		const left = Math.exp(-SETTLE * t);
		if (left < 0.02) {
			this.rest();
			return true;
		}
		const lift = Math.max(0, Math.sin(Math.min(1, t / 0.16) * Math.PI)) * RECOIL.lift * force;
		this.pose(x, z, RECOIL.lean * force * left * Math.cos(ROCK * t) * (calm ? 0.5 : 1), 1 - RECOIL.squash * force * left * Math.cos(ROCK * 1.5 * t), calm ? 0 : lift, 0);
		return true;
	}

	private tumble(dt: number, x: number, z: number): boolean {
		this.fall += dt;
		const air = Math.min(1, this.fall / FALL.air);
		// Fast off the blade, slowing as it lands.
		const along = 1 - (1 - air) * (1 - air);
		this.root.position.set(this.from.x + this.blow.x * this.thrown * along, 0, this.from.z + this.blow.z * this.thrown * along);
		const calm = this.thrown === 0;
		const lean = 0.5 + (calm ? 0.6 : 1.15) * along;
		const lift = calm ? 0 : 0.75 * 4 * air * (1 - air);
		if (air < 1) {
			// Drawn out along its path.
			this.pose(x, z, lean, 1.12, lift, 0);
			return true;
		}
		const down = this.fall - FALL.air;
		// Down with a slap, wide and flat.
		this.pose(x, z, lean, 1, -this.middle * 0.45, 0);
		if (down < FALL.flat) this.body.scale.set(1.18, 0.9, 1.18);
		else {
			const step = DUST_STEPS[Math.floor(((down - FALL.flat) / FALL.dust) * DUST_STEPS.length)];
			if (step === undefined) return false;
			this.body.scale.setScalar(step);
		}
		return true;
	}

	/** Lean `lean` radians away along (x, z), about the body's middle. */
	private pose(x: number, z: number, lean: number, squash: number, lift: number, shiver: number): void {
		const { body, middle } = this;
		this.axis.set(z, 0, -x).normalize();
		body.quaternion.copy(this.q.setFromAxisAngle(this.axis, lean));
		this.offset.copy(UP).multiplyScalar(middle).applyQuaternion(body.quaternion);
		body.position.set(-this.offset.x * squash + x * shiver, middle - this.offset.y * squash + lift, -this.offset.z * squash + z * shiver);
		// Alive, its feet stay near the ground: the squash is taken from the top.
		if (this.fall < 0 && squash < 1) body.position.y -= middle * (1 - squash);
		const wide = 1 / Math.sqrt(squash);
		body.scale.set(wide, squash, wide);
	}

	private rest(): void {
		this.at = Infinity;
		this.body.position.set(0, 0, 0);
		this.body.quaternion.identity();
		this.body.scale.setScalar(1);
	}
}
