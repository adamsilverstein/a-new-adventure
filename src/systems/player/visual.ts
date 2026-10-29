import {
	BoxGeometry,
	CapsuleGeometry,
	ConeGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RingGeometry,
	SphereGeometry,
	type Vector3,
} from 'three';

/** Body half-height plus radius: the capsule's centre sits this high above the feet. */
export const BODY_CENTRE = 0.85;

const SWING_TIME = 0.11;
const FLASH_TIME = 0.09;

/**
 * Greybox heir: a warm capsule with a family-colour cape, a nose so facing
 * reads at the camera distance, a swing arc and a dash streak. All motion here
 * is cosmetic and runs in real time, so it keeps going through hit-stop.
 */
export class HeirVisual {
	/** Child of the player root; offset for interpolation, bob and squash. */
	readonly rig = new Group();
	private readonly body: Mesh;
	private readonly bodyMat = new MeshStandardMaterial({ color: 0xd8664a, roughness: 0.6, emissive: 0x000000 });
	private readonly swing: Mesh;
	private readonly swingMat = new MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false });
	private readonly streak: Mesh;
	private readonly streakMat = new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false });
	private yaw = 0;
	private bobPhase = 0;
	/** Squash (<1) or stretch (>1) along the up axis, springing back to 1. */
	private squash = 1;
	private squashVel = 0;
	private swingLeft = 0;
	private flashLeft = 0;
	private fallen = 0;
	private kneel = 0;
	dead = false;
	/** Set while a cinematic kneels the heir (e.g. at the family stash). Eases down and back up. */
	kneeling = false;

	constructor() {
		this.rig.name = 'heir-rig';
		const turn = new Group();
		turn.name = 'heir-turn';
		this.rig.add(turn);

		this.body = new Mesh(new CapsuleGeometry(0.4, 0.9, 6, 12), this.bodyMat);
		this.body.position.y = BODY_CENTRE;
		this.body.castShadow = true;
		turn.add(this.body);

		const cape = new Mesh(new BoxGeometry(0.62, 0.95, 0.1), new MeshStandardMaterial({ color: 0x2f5fa8, roughness: 0.8 }));
		cape.position.set(0, 0.95, -0.38);
		cape.castShadow = true;
		turn.add(cape);

		const nose = new Mesh(new ConeGeometry(0.14, 0.32, 8), new MeshStandardMaterial({ color: 0xf2e2c4 }));
		nose.rotation.x = Math.PI / 2;
		nose.position.set(0, 1.25, 0.42);
		turn.add(nose);

		const head = new Mesh(new SphereGeometry(0.12, 8, 6), new MeshStandardMaterial({ color: 0xc9a227, metalness: 0.3, roughness: 0.4 }));
		head.position.set(0, 1.75, 0);
		head.name = 'heirloom';
		turn.add(head);

		// Flat arc in front of the heir, facing +z in the turn group's space.
		this.swing = new Mesh(new RingGeometry(0.45, 1.5, 20, 1, Math.PI / 2 - 1.1, 2.2), this.swingMat);
		this.swing.rotation.x = Math.PI / 2;
		this.swing.position.y = 0.6;
		this.swing.renderOrder = 2;
		turn.add(this.swing);

		this.streak = new Mesh(new BoxGeometry(0.5, 0.9, 2.4), this.streakMat);
		this.streak.position.set(0, BODY_CENTRE, -1.3);
		turn.add(this.streak);
	}

	private get turn(): Group {
		return this.rig.children[0] as Group;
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
		// Alternate sides so a combo reads as three distinct swings.
		this.swing.scale.set(combo === 1 ? -1 : 1, 1, 1);
		const big = combo === 2 || combo === -1;
		this.swing.scale.multiplyScalar(radius);
		this.kick(big ? 0.75 : 0.85);
	}

	onDash(dir: { x: number; z: number }): void {
		this.snapTo(dir);
		this.kick(0.7);
	}

	onDashEnd(): void {
		this.kick(1.2);
	}

	onHit(): void {
		this.flashLeft = FLASH_TIME;
		this.kick(1.25);
	}

	reset(): void {
		this.dead = false;
		this.fallen = 0;
		this.kneel = 0;
		this.kneeling = false;
		this.squash = 1;
		this.squashVel = 0;
		this.swingLeft = 0;
		this.flashLeft = 0;
	}

	private kick(to: number): void {
		this.squash = to;
		this.squashVel = 0;
	}

	/**
	 * @param offset Interpolation offset from the simulated position.
	 * @param facing Unit facing on XZ.
	 * @param speed Planar speed, drives the bob.
	 */
	update(realDt: number, offset: Vector3, facing: Vector3, speed: number, dashing: boolean): void {
		const dt = Math.min(realDt, 0.05);
		const targetYaw = Math.atan2(facing.x, facing.z);
		let dy = targetYaw - this.yaw;
		dy = Math.atan2(Math.sin(dy), Math.cos(dy));
		this.yaw += dy * (1 - Math.exp(-35 * dt));
		this.turn.rotation.y = this.yaw;

		// Little bounce in the step: hops with run speed.
		this.bobPhase += dt * speed * 2.4;
		const bob = dashing ? 0 : Math.abs(Math.sin(this.bobPhase)) * Math.min(1, speed / 6) * 0.12;

		// Critically damped-ish spring back to 1.
		const k = 380;
		const c = 22;
		this.squashVel += (-(this.squash - 1) * k - this.squashVel * c) * dt;
		this.squash += this.squashVel * dt;
		const stretch = dashing ? 0.8 : this.squash;
		this.turn.scale.set(1 / Math.sqrt(stretch), stretch, dashing ? 1.35 : 1 / Math.sqrt(stretch));

		this.swingLeft = Math.max(0, this.swingLeft - dt);
		this.swingMat.opacity = this.swingLeft > 0 ? 0.25 + 0.6 * (this.swingLeft / SWING_TIME) : 0;
		this.swing.visible = this.swingLeft > 0;

		this.streakMat.opacity = dashing ? 0.35 : Math.max(0, this.streakMat.opacity - dt * 6);
		this.streak.visible = this.streakMat.opacity > 0;

		this.flashLeft = Math.max(0, this.flashLeft - dt);
		this.bodyMat.emissive.setScalar(this.flashLeft > 0 ? 0.9 : 0);

		if (this.dead) this.fallen = Math.min(1, this.fallen + dt * 4);
		this.kneel += ((this.kneeling ? 1 : 0) - this.kneel) * (1 - Math.exp(-8 * dt));
		this.turn.rotation.x = this.fallen * (Math.PI / 2) * 0.95 + this.kneel * 0.3;

		this.rig.position.set(offset.x, offset.y + bob - this.kneel * 0.35, offset.z);
	}
}
