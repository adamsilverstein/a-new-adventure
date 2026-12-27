import { nameSprite } from '@art/caption';
import { glintFrames, HEIR_ORDER, strokeMaterial } from '@art/strokes';
import type { Grudge } from '@core/kingdom';
import { prefersReducedMotion } from '@core/motion';
import { nameplate, nameplateBox, screenBoxOf } from '@core/nameplate';
import { overlap, overlayBoxes, type ScreenRect } from '@core/screen';
import { t } from '@core/strings';
import { type BufferGeometry, type Camera, Group, type Material, Matrix4, Mesh, Quaternion, type Sprite, Vector3 } from 'three';

/** How near the heir comes before the name shows, metres, and how long it takes to come and go. */
const NEAR = 9;
const FADE = 0.25;
const HEIGHT = { rusher: 2.4, caster: 3 } as const;
/** With no room for the name over its head (`TOP`, normalised) it goes under its feet, so it is never cut off and never on its face. */
const BELOW = -0.7;
const TOP = 0.96;
/** The least it is tall on screen, px at 100% text, so that the line under the name can be read on a phone; and the most of the screen's width. */
const LEAST = 48;
const WIDEST = 0.5;
/** Seconds between looks at where the HUD stands: asking lays the page out. */
const LOOK = 0.25;
/** The heir's size for keeping the name off them, metres, with a little air. */
const HEIR = { half: 0.45, height: 1.9 } as const;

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
	private readonly size = new Vector3();
	private hud: ScreenRect[] = [];
	private lookIn = 0;
	/** Under its feet, and not over its head. */
	private below = false;

	constructor(grudge: Pick<Grudge, 'name' | 'heirName' | 'kind'>, body: Group) {
		this.height = HEIGHT[grudge.kind];
		this.sprite = nameSprite(grudge.name, t('thief.cape', { heir: grudge.heirName }));
		if (!this.sprite) return;
		this.size.copy(this.sprite.scale);
		this.sprite.name = 'enemy:thief-name';
		this.sprite.material.opacity = 0;
		this.sprite.visible = false;
		body.add(this.sprite);
	}

	/** The fight has started. */
	hide(): void {
		this.over = true;
	}

	/** `heir`: who is to read it, or null, and `away`: how far off they are, metres. */
	frame(realDt: number, heir: { x: number; z: number } | null, away: number, camera: Camera, overlay?: HTMLElement): void {
		if (!this.sprite) return;
		const { material } = this.sprite;
		const near = !this.over && heir !== null && away < NEAR;
		// It changes places only while unseen, so it never jumps while it is read.
		if (near) {
			this.look(realDt, overlay);
			this.enlarge(camera, overlay);
			if (material.opacity === 0) this.below = !this.fits(false, camera, overlay);
			this.sprite.position.y = this.at(this.below);
		}
		// Never over the heir. Once it has been up, that close is close enough to be done with it.
		const onHeir = near && this.touches(heir, camera);
		if (onHeir && material.opacity >= 1) this.over = true;
		const wanted = near && !onHeir;
		const shown = wanted && this.fits(this.below, camera, overlay);
		material.opacity = Math.min(1, Math.max(0, material.opacity + (shown ? realDt : -realDt) / FADE));
		this.sprite.visible = material.opacity > 0;
		if (this.sprite.visible) nameplate.shown = this.sprite;
		else if (nameplate.shown === this.sprite) nameplate.shown = null;
	}

	private touches(heir: { x: number; z: number }, camera: Camera): boolean {
		const name = nameplateBox(camera, this.sprite);
		const body = screenBoxOf(camera, heir, HEIR.half, HEIR.height);
		return !!name && !!body && name.x0 < body.x1 && name.x1 > body.x0 && name.y0 < body.y1 && name.y1 > body.y0;
	}

	private look(realDt: number, overlay?: HTMLElement): void {
		this.lookIn -= realDt;
		if (!overlay || this.lookIn > 0) return;
		this.lookIn = LOOK;
		this.hud = overlayBoxes(overlay);
	}

	/** On a small screen, or with larger text, it is drawn bigger than the body it belongs to. */
	private enlarge(camera: Camera, overlay?: HTMLElement): void {
		const { scale } = this.sprite!;
		scale.copy(this.size);
		const box = overlay && nameplateBox(camera, this.sprite);
		if (!box) return;
		const tall = ((box.y1 - box.y0) / 2) * overlay.clientHeight;
		const wide = (box.x1 - box.x0) / 2;
		const text = parseFloat(overlay.style.getPropertyValue('--text-scale')) || 1;
		scale.multiplyScalar(Math.max(1, Math.min((LEAST * text) / tall, WIDEST / wide)));
	}

	/** The middle of the name: a bigger one grows away from the body. */
	private at(below: boolean): number {
		const more = (this.sprite!.scale.y - this.size.y) / 2;
		return below ? BELOW - more : this.height + more;
	}

	/** Whether it would be clear of the HUD there, and over the head under the top of the screen too. */
	private fits(below: boolean, camera: Camera, overlay?: HTMLElement): boolean {
		const { position } = this.sprite!;
		const was = position.y;
		position.y = this.at(below);
		const box = nameplateBox(camera, this.sprite);
		position.y = was;
		if (!box) return true;
		if (!below && box.y1 > TOP) return false;
		if (!overlay) return true;
		const [w, h] = [overlay.clientWidth / 2, overlay.clientHeight / 2];
		const rect = { left: (box.x0 + 1) * w, right: (box.x1 + 1) * w, top: (1 - box.y1) * h, bottom: (1 - box.y0) * h };
		return this.hud.every((b) => overlap(rect, b) === 0);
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
/** Its way home, in game seconds and metres. `worn` is how small it has gathered by the time it is on the heir's back. */
const FLIGHT = { time: 0.42, lift: 0.75, side: 0.45, worn: 0.42, shoulders: 1.15, ripple: 0.2, swing: 0.22 } as const;
/** Each drawing of the glint, and with reduced motion how long the cape takes to go. */
const GLINT_STEP = 0.05;
const FADE_AWAY = 0.5;
/** Above the heir, who is drawn over every other stroke. */
const GLINT_ORDER = HEIR_ORDER + 0.1;
const UP = new Vector3(0, 1, 0);

const smooth = (t: number) => {
	const u = Math.min(1, Math.max(0, t));
	return u * u * (3 - 2 * u);
};

interface Wearer {
	position: Vector3;
	facing: Vector3;
}

/**
 * The heir's cape once its thief is beaten: it comes off, streams in an arc to the next heir's shoulders and goes out
 * there in a glint. With reduced motion, or with no heir to go to, it fades where it is.
 */
export class LooseCape {
	/** The cloth, then the glint. */
	readonly group = new Group();
	private at = 0;
	private readonly geometry: BufferGeometry;
	private readonly rest: Float32Array;
	/** The middle of its collar, which leads the way, in the cloth's own space; and where that was when it came off. */
	private readonly neck: Vector3;
	private readonly start: Vector3;
	private readonly from: Quaternion;
	private readonly size: number;
	private readonly height: number;
	private readonly glint: Mesh;
	private readonly frames = glintFrames();
	private readonly calm = prefersReducedMotion();
	private fading = false;
	private readonly end = new Vector3();
	private readonly spot = new Vector3();
	private readonly ahead = new Vector3();
	private readonly x = new Vector3();
	private readonly z = new Vector3();
	private readonly basis = new Matrix4();
	private readonly turn = new Quaternion();

	constructor(private readonly mesh: Mesh) {
		// Every cape of a kind shares its cloth, and this one is about to ripple.
		this.geometry = mesh.geometry = mesh.geometry.clone();
		this.rest = Float32Array.from(this.geometry.getAttribute('position').array);
		this.geometry.computeBoundingBox();
		const { min, max } = this.geometry.boundingBox!;
		this.height = max.y - min.y;
		this.neck = new Vector3(0, max.y, 0);
		this.from = mesh.quaternion.clone();
		this.size = mesh.scale.x;
		this.start = this.neck.clone().multiplyScalar(this.size).applyQuaternion(this.from).add(mesh.position);
		mesh.frustumCulled = false;
		this.glint = new Mesh(this.frames[0], strokeMaterial());
		(this.glint.material as Material).depthTest = false;
		this.glint.renderOrder = GLINT_ORDER;
		this.glint.visible = false;
		this.group.name = 'enemy:loose-cape';
		this.group.add(mesh, this.glint);
	}

	/** Returns false once it is gone. `dt` in game seconds. */
	frame(dt: number, heir: Wearer | null, camera: Camera): boolean {
		if (!this.fading && (this.calm || !heir)) {
			this.fading = true;
			this.at = 0;
		}
		this.at += dt;
		if (this.fading) return this.fade();
		const u = Math.min(1, this.at / FLIGHT.time);
		this.end.copy(heir!.position).setY(heir!.position.y + FLIGHT.shoulders);
		if (u < 1) {
			this.fly(u, heir!);
			return true;
		}
		this.mesh.visible = false;
		const frame = Math.floor((this.at - FLIGHT.time) / GLINT_STEP);
		if (frame >= this.frames.length) return false;
		this.glint.visible = true;
		this.glint.geometry = this.frames[frame]!;
		this.glint.position.copy(this.end);
		this.glint.quaternion.copy(camera.quaternion);
		return true;
	}

	/** Where the collar is, `u` of the way along. */
	private along(u: number, out: Vector3): Vector3 {
		const s = smooth(u);
		const bow = Math.sin(u * Math.PI);
		out.lerpVectors(this.start, this.end, s);
		// Out to one side as well as up, so from above it is an arc too.
		const dx = this.end.x - this.start.x;
		const dz = this.end.z - this.start.z;
		const far = Math.hypot(dx, dz) || 1;
		return out.set(out.x - (dz / far) * bow * FLIGHT.side, out.y + bow * FLIGHT.lift, out.z + (dx / far) * bow * FLIGHT.side);
	}

	private fly(u: number, heir: Wearer): void {
		const { mesh, spot, ahead, x, z } = this;
		this.along(Math.min(1, u + 0.04), ahead);
		this.along(u, spot);
		// Collar first, the cloth streaming behind with its red side up.
		ahead.sub(spot);
		if (ahead.lengthSq() < 1e-8) ahead.copy(UP);
		ahead.normalize();
		z.copy(UP).negate().addScaledVector(ahead, ahead.y);
		if (z.lengthSq() < 1e-4) z.copy(heir.facing);
		z.normalize();
		x.crossVectors(ahead, z);
		this.turn.setFromRotationMatrix(this.basis.makeBasis(x, ahead, z));
		mesh.quaternion.slerpQuaternions(this.from, this.turn, smooth(u / 0.35));
		// Down onto their back, the way they face.
		mesh.quaternion.slerp(this.turn.setFromAxisAngle(UP, Math.atan2(heir.facing.x, heir.facing.z)), smooth((u - 0.7) / 0.3));
		mesh.scale.setScalar(this.size * (1 + (FLIGHT.worn - 1) * smooth(u)));
		mesh.position.copy(this.neck).multiplyScalar(-mesh.scale.x).applyQuaternion(mesh.quaternion).add(spot);
		this.ripple(u);
	}

	/** Off a back it falls flat and long, and waves run down it to the hem, which is free. */
	private ripple(u: number): void {
		const position = this.geometry.getAttribute('position');
		const loose = smooth(u / 0.4);
		for (let i = 0; i < position.count; i++) {
			const px = this.rest[i * 3]!;
			const py = this.rest[i * 3 + 1]!;
			const pz = this.rest[i * 3 + 2]!;
			const down = (this.neck.y - py) / this.height;
			const wave = Math.sin(down * 8 + px * 3 - u * 20) * FLIGHT.ripple * down;
			const swing = Math.sin(down * 4.5 - u * 13) * FLIGHT.swing * down;
			// Gathered at the collar, wider to the hem: a cloth and not the hollow of a back.
			const width = 1 - loose * (0.55 - 0.3 * down);
			const long = this.neck.y - down * this.height * (1 + 0.3 * loose);
			position.setXYZ(i, px * width + swing * loose, py + (long - py) * loose, pz * (1 - 0.92 * loose) + wave * loose);
		}
		position.needsUpdate = true;
		this.geometry.computeVertexNormals();
	}

	private fade(): boolean {
		this.glint.visible = false;
		const material = this.mesh.material as Material;
		material.transparent = true;
		material.opacity = Math.max(0, 1 - this.at / FADE_AWAY);
		return this.at < FADE_AWAY;
	}

	dispose(): void {
		this.group.removeFromParent();
		this.geometry.dispose();
		(this.mesh.material as Material).dispose();
		(this.glint.material as Material).dispose();
		for (const f of this.frames) f.dispose();
	}
}
