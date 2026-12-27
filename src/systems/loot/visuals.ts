import { cairnGeometry, coinGeometry, sackGeometry } from '@art/loot';
import type { PlayerHandle } from '@core/entities';
import type { Relic } from '@core/kingdom';
import { keepOnScreen, type Size } from '@core/screen';
import { t } from '@core/strings';
import type { Vec3 } from '@core/types';
import {
	AdditiveBlending,
	CanvasTexture,
	CylinderGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Sprite,
	SpriteMaterial,
	TorusGeometry,
	Vector3,
	type Camera,
} from 'three';

const gold = () => new MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a4a00, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.35, flatShading: true });
/** The sack's and cairn's own copy of the kit's look, so each can be disposed with its mesh. */
const painted = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });

/** Text on a canvas sprite. Null outside a DOM (unit tests). */
function labelSprite(lines: string[]): Sprite | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 512;
	canvas.height = 160;
	const g = canvas.getContext('2d');
	if (!g) return null;
	g.fillStyle = 'rgba(20, 14, 6, 0.72)';
	g.beginPath();
	g.roundRect(8, 8, 496, 144, 24);
	g.fill();
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.fillStyle = '#fff3cf';
	g.font = 'bold 52px system-ui, sans-serif';
	g.fillText(lines[0] ?? '', 256, 56);
	g.font = '40px system-ui, sans-serif';
	g.fillText(lines[1] ?? '', 256, 112);
	const sprite = new Sprite(new SpriteMaterial({ map: new CanvasTexture(canvas), depthTest: false, transparent: true }));
	sprite.scale.set(2.4, 0.75, 1);
	sprite.renderOrder = 10;
	// A caption, not geometry: keep it out of others' raycasts.
	sprite.raycast = () => {};
	return sprite;
}

/**
 * Where an ancestor fell: a cairn with their bulging pouch and a pillar of
 * light that reads from across the room by shape and motion, not hue alone.
 */
export class RelicMarker {
	readonly object = new Group();
	private readonly sack: Mesh;
	private readonly beam: Mesh;
	private readonly label: Sprite | null;
	private clock = Math.random() * 10;

	/** `left`: set down at a reload, not a death, so no cairn and a different caption. */
	constructor(
		readonly relic: Relic,
		left = false,
	) {
		this.object.name = `loot:relic:${relic.id}`;
		this.object.position.set(relic.position.x, 0, relic.position.z);
		if (!left) {
			const cairn = new Mesh(cairnGeometry(), painted());
			cairn.position.z = -0.25;
			cairn.castShadow = true;
			// One mesh is big enough for the camera cutaway to fade; a landmark stays solid.
			cairn.userData.noCutaway = true;
			this.object.add(cairn);
		}
		this.sack = new Mesh(sackGeometry(0.34), painted());
		this.sack.castShadow = true;
		this.sack.position.set(0.15, 0.3, 0.3);
		this.object.add(this.sack);
		const coin = coinGeometry(0.12, 0.04);
		const coinMat = gold();
		for (let i = 0; i < 4; i++) {
			const c = new Mesh(coin, coinMat);
			c.position.set(0.15 + Math.cos(i * 1.7) * 0.32, 0.03 + i * 0.01, 0.3 + Math.sin(i * 1.7) * 0.32);
			this.object.add(c);
		}
		this.beam = new Mesh(
			new CylinderGeometry(0.22, 0.4, 7, 16, 1, true),
			new MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }),
		);
		this.beam.name = 'loot:relic:beam';
		this.beam.position.y = 3.5;
		this.object.add(this.beam);
		this.label = labelSprite([t(left ? 'relic.left' : 'relic.name', { heir: relic.heirName }), t('relic.coins', { coins: relic.coins })]);
		if (this.label) {
			this.label.position.set(0, 2, 0);
			this.object.add(this.label);
		}
	}

	/** The heir's name and the coins are up over the cairn, for tests. */
	get labelShown(): boolean {
		return this.label?.visible ?? false;
	}

	/** `fall`: an heir's fall is being watched, and the light, there to be found by, would stand across it. */
	frame(realDt: number, near: boolean, fall: boolean): void {
		this.clock += realDt;
		this.beam.visible = !fall;
		const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3);
		(this.beam.material as MeshBasicMaterial).opacity = 0.14 + 0.16 * pulse;
		this.beam.scale.set(1 + 0.15 * pulse, 1, 1 + 0.15 * pulse);
		this.sack.position.y = 0.3 + 0.04 * Math.sin(this.clock * 2);
		if (this.label) this.label.visible = near;
	}

	dispose(): void {
		this.object.removeFromParent();
		this.object.traverse((o) => {
			if (o instanceof Mesh || o instanceof Sprite) {
				o.geometry.dispose();
				const mat = o.material as MeshBasicMaterial;
				mat.map?.dispose();
				mat.dispose();
			}
		});
	}
}

/** The pouch slung behind the heir. It swells with what they carry, so a fat pouch looks like something to lose. */
export class PouchSack {
	readonly object = new Group();
	private readonly body: Mesh;
	private squash = 0;
	private shown = 0;
	/** Out of shot while a cinematic frames the heir up close (the grandfather's chest, the seal). */
	hidden = false;

	constructor() {
		this.object.name = 'loot:pouch';
		this.body = new Mesh(sackGeometry(0.22), painted());
		this.body.castShadow = true;
		this.object.add(this.body);
		this.object.visible = false;
	}

	/** Called on every pickup: a little squash so the pouch visibly takes the coin. */
	bump(): void {
		this.squash = 1;
	}

	frame(realDt: number, heir: PlayerHandle | null, pouch: number): void {
		const target = heir && pouch > 0 && !this.hidden ? pouchScale(pouch) : 0;
		this.shown += (target - this.shown) * Math.min(1, realDt * 10);
		this.squash = Math.max(0, this.squash - realDt * 5);
		this.object.visible = !!heir && this.shown > 0.05;
		if (!heir || !this.object.visible) return;
		const f = heir.facing;
		this.object.position.set(heir.position.x - f.x * 0.34, heir.position.y + 0.95, heir.position.z - f.z * 0.34);
		const s = this.shown;
		this.body.scale.set(s * (1 + 0.25 * this.squash), s * (1 - 0.2 * this.squash), s * (1 + 0.25 * this.squash));
	}

	dispose(): void {
		this.object.removeFromParent();
		this.object.traverse((o) => {
			if (o instanceof Mesh) {
				o.geometry.dispose();
				(o.material as MeshStandardMaterial).dispose();
			}
		});
	}
}

/**
 * Sack size for a pouch: grows fast at first, then slowly. Capped at about
 * half a metre across (40-odd coins), so a full pouch reads as a pack on the
 * heir's back, not a second body (QA P4).
 */
export function pouchScale(pouch: number): number {
	return Math.min(1.15, 0.5 + 0.18 * Math.log2(1 + pouch / 4));
}

interface Flyer {
	mesh: Mesh;
	from: Vector3;
	to: Vector3;
	delay: number;
	t: number;
}

/**
 * Banking: the pouch empties into the bank as an arc of coins and a ring
 * bursts off the bank on the last one. Real time, purely visual.
 */
export class BankFx {
	readonly object = new Group();
	private flyers: Flyer[] = [];
	private rings: { mesh: Mesh; t: number }[] = [];
	private readonly coinGeometry = coinGeometry(0.15);
	private readonly coinMaterial = gold();
	private readonly ringGeometry = new TorusGeometry(0.6, 0.06, 8, 32);

	constructor() {
		this.object.name = 'loot:bank-fx';
	}

	get busy(): boolean {
		return this.flyers.length > 0 || this.rings.length > 0;
	}

	stream(from: Vec3, to: Vec3, count: number): void {
		for (let i = 0; i < count; i++) {
			const mesh = new Mesh(this.coinGeometry, this.coinMaterial);
			mesh.rotation.x = Math.PI / 2;
			mesh.visible = false;
			this.object.add(mesh);
			this.flyers.push({ mesh, from: new Vector3(from.x, from.y, from.z), to: new Vector3(to.x, to.y, to.z), delay: i * 0.035, t: 0 });
		}
	}

	frame(realDt: number): void {
		const DURATION = 0.42;
		for (let i = this.flyers.length - 1; i >= 0; i--) {
			const f = this.flyers[i];
			if (f.delay > 0) {
				f.delay -= realDt;
				continue;
			}
			f.t += realDt / DURATION;
			const k = Math.min(1, f.t);
			f.mesh.visible = true;
			f.mesh.position.lerpVectors(f.from, f.to, k);
			f.mesh.position.y += Math.sin(k * Math.PI) * 1.6;
			f.mesh.rotation.z += realDt * 14;
			if (k >= 1) {
				f.mesh.removeFromParent();
				this.flyers.splice(i, 1);
				if (this.flyers.length === 0) this.ring(f.to);
			}
		}
		for (let i = this.rings.length - 1; i >= 0; i--) {
			const r = this.rings[i];
			r.t += realDt / 0.5;
			r.mesh.scale.setScalar(1 + r.t * 2.2);
			(r.mesh.material as MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - r.t));
			if (r.t >= 1) {
				r.mesh.removeFromParent();
				(r.mesh.material as MeshBasicMaterial).dispose();
				this.rings.splice(i, 1);
			}
		}
	}

	clear(): void {
		for (const f of this.flyers) f.mesh.removeFromParent();
		for (const r of this.rings) r.mesh.removeFromParent();
		this.flyers = [];
		this.rings = [];
	}

	dispose(): void {
		this.clear();
		this.coinGeometry.dispose();
		this.coinMaterial.dispose();
		this.ringGeometry.dispose();
		this.object.removeFromParent();
	}

	private ring(at: Vector3): void {
		const mesh = new Mesh(this.ringGeometry, new MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.9, depthWrite: false }));
		mesh.rotation.x = Math.PI / 2;
		mesh.position.set(at.x, 0.15, at.z);
		this.object.add(mesh);
		this.rings.push({ mesh, t: 0 });
	}
}

/** "+12" style captions that rise and fade over a world point, in the DOM overlay. */
export class FloatText {
	private readonly root: HTMLElement | null;
	/** `size` is measured on the first frame it is laid out, so a label near a wall can be kept on screen (#339). */
	private items: { el: HTMLElement; at: Vector3; t: number; seconds: number; size: Size | null }[] = [];
	private readonly v = new Vector3();

	constructor(overlay: HTMLElement | undefined) {
		if (!overlay || typeof document === 'undefined') {
			this.root = null;
			return;
		}
		this.root = document.createElement('div');
		this.root.className = 'loot-float';
		Object.assign(this.root.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
		overlay.appendChild(this.root);
	}

	/** `seconds` is how long it takes to rise and fade; a line to read wants longer than a number. */
	show(text: string, at: Vec3, big = false, seconds = 1.3): void {
		if (!this.root) return;
		const el = document.createElement('div');
		el.textContent = text;
		el.setAttribute('role', 'status');
		Object.assign(el.style, {
			position: 'absolute',
			transform: 'translate(-50%, -50%)',
			font: `bold ${big ? 2 : 1.4}em var(--ui-text, system-ui, sans-serif)`,
			color: '#fff3cf',
			textShadow: '0 2px 0 #3a2400, 0 0 8px rgba(0,0,0,0.6)',
			whiteSpace: 'nowrap',
		});
		this.root.appendChild(el);
		this.items.push({ el, at: new Vector3(at.x, at.y, at.z), t: 0, seconds, size: null });
	}

	frame(realDt: number, camera: Camera): void {
		if (!this.root || !this.items.length) return;
		const screen = { width: this.root.clientWidth, height: this.root.clientHeight };
		for (let i = this.items.length - 1; i >= 0; i--) {
			const item = this.items[i];
			item.t += realDt / item.seconds;
			this.v.copy(item.at).setY(item.at.y + item.t * 1.2).project(camera);
			item.size ??= { width: item.el.offsetWidth, height: item.el.offsetHeight };
			// Centred on its point, but never past the screen's edge: a hit by a wall still reads in full.
			const at = keepOnScreen({ x: (this.v.x * 0.5 + 0.5) * screen.width, y: (-this.v.y * 0.5 + 0.5) * screen.height }, item.size, screen);
			item.el.style.left = `${at.x}px`;
			item.el.style.top = `${at.y}px`;
			item.el.style.opacity = String(Math.max(0, 1 - item.t * item.t));
			if (item.t >= 1) {
				item.el.remove();
				this.items.splice(i, 1);
			}
		}
	}

	clear(): void {
		for (const item of this.items) item.el.remove();
		this.items = [];
	}

	dispose(): void {
		this.clear();
		this.root?.remove();
	}
}
