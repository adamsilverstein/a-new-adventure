import { nameSprite } from '@art/caption';
import type { Grudge } from '@core/kingdom';
import { prefersReducedMotion } from '@core/motion';
import { nameplate, nameplateBox } from '@core/nameplate';
import { t } from '@core/strings';
import { type Camera, type Group, type Material, type Mesh, Quaternion, type Sprite, Vector3 } from 'three';

/** How near the heir comes before the name shows, metres, and how long it takes to come and go. */
const NEAR = 9;
const FADE = 0.25;
const HEIGHT = { rusher: 2.4, caster: 3 } as const;
/** With no room for the name over its head (`TOP`, normalised) it goes under its feet, so it is never cut off and never on its face. */
const BELOW = -0.7;
const TOP = 0.96;

export const THIEF_STRINGS: Record<string, string> = {
	'thief.cape': "It has {heir}'s cape",
};

/**
 * The name over the enemy that has a fallen heir's cape (#638). It goes for good at the first wind-up or the first
 * blow, so nothing hangs over the fight.
 */
export class ThiefName {
	private readonly sprite: Sprite | null;
	private over = false;
	private readonly height: number;

	constructor(grudge: Pick<Grudge, 'name' | 'heirName' | 'kind'>, body: Group) {
		this.height = HEIGHT[grudge.kind];
		this.sprite = nameSprite(grudge.name, t('thief.cape', { heir: grudge.heirName }));
		if (!this.sprite) return;
		this.sprite.name = 'enemy:thief-name';
		this.sprite.material.opacity = 0;
		this.sprite.visible = false;
		body.add(this.sprite);
	}

	/** The fight has started. */
	hide(): void {
		this.over = true;
	}

	/** `away`: metres to the heir, or null when there is none to read it. */
	frame(realDt: number, away: number | null, camera: Camera): void {
		if (!this.sprite) return;
		const { material } = this.sprite;
		const wanted = !this.over && away !== null && away < NEAR;
		// It changes places only while unseen, so it never jumps while it is read.
		if (wanted && material.opacity === 0) this.sprite.position.y = this.fits(this.height, camera) ? this.height : BELOW;
		const shown = wanted && (this.sprite.position.y === BELOW || this.fits(this.height, camera));
		material.opacity = Math.min(1, Math.max(0, material.opacity + (shown ? realDt : -realDt) / FADE));
		this.sprite.visible = material.opacity > 0;
		if (this.sprite.visible) nameplate.shown = this.sprite;
		else if (nameplate.shown === this.sprite) nameplate.shown = null;
	}

	/** Whether all of it would be under the top of the screen at height `y`. */
	private fits(y: number, camera: Camera): boolean {
		const { position } = this.sprite!;
		const was = position.y;
		position.y = y;
		const box = nameplateBox(camera, this.sprite);
		position.y = was;
		return !box || box.y1 <= TOP;
	}

	dispose(): void {
		if (!this.sprite) return;
		if (nameplate.shown === this.sprite) nameplate.shown = null;
		this.sprite.removeFromParent();
		this.sprite.material.map?.dispose();
		this.sprite.material.dispose();
	}
}

/** Seconds of slow motion when it is beaten, long enough to see the cape lift off. */
export const CAPE_MOMENT = 0.7;
/** The loose cape, in game seconds: up and down again, how long it lies there (`busy`: with a fight still on), and how long it takes to go. */
const LOOSE = { air: 0.8, lie: 1.6, busy: 0.3, go: 0.4, lift: 0.9, sway: 0.35 } as const;
/** How thick it is once it lies on the ground, of its depth on a back. */
const FLAT = 0.16;
const DOWN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
const ROLL = new Vector3(0, 0, 1);

/** The heir's cape once its thief is beaten: it lifts off, settles on the ground, and goes. With reduced motion it only lies there. */
export class LooseCape {
	private at = 0;
	private readonly from: Quaternion;
	private readonly lying: Quaternion;
	private readonly depth: number;
	private readonly foot: number;
	private readonly q = new Quaternion();
	private readonly calm = prefersReducedMotion();

	private readonly lie: number;

	constructor(
		readonly mesh: Mesh,
		busy = false,
	) {
		this.lie = busy ? LOOSE.busy : LOOSE.lie;
		this.from = mesh.quaternion.clone();
		// Lying the way its wearer faced.
		const facing = new Vector3(0, 0, 1).applyQuaternion(this.from);
		this.lying = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(facing.x, facing.z)).multiply(DOWN);
		this.depth = mesh.scale.z;
		this.foot = mesh.position.y;
	}

	/** Returns false once it is gone. */
	frame(dt: number): boolean {
		this.at += dt;
		const { mesh, calm } = this;
		const u = calm ? 1 : Math.min(1, this.at / LOOSE.air);
		const settle = u * u * (3 - 2 * u);
		mesh.quaternion.slerpQuaternions(this.from, this.lying, settle);
		if (!calm) mesh.quaternion.multiply(this.q.setFromAxisAngle(ROLL, Math.sin(u * Math.PI * 2) * LOOSE.sway * (1 - u)));
		mesh.scale.z = this.depth * (1 - (1 - FLAT) * settle);
		mesh.position.y = this.foot * (1 - settle) + 0.04 * settle + (calm ? 0 : Math.sin(u * Math.PI) * LOOSE.lift);
		const going = (this.at - LOOSE.air - this.lie) / LOOSE.go;
		if (going > 0) {
			const material = mesh.material as Material;
			material.transparent = true;
			material.opacity = Math.max(0, 1 - going);
		}
		return going < 1;
	}

	dispose(): void {
		this.mesh.removeFromParent();
		(this.mesh.material as Material).dispose();
	}
}
