import { NAME_SIGN, nameSprite, signScale } from '@art/caption';
import { cairnGeometry, coinGeometry, sackGeometry } from '@art/loot';
import type { PlayerHandle } from '@core/entities';
import type { Relic } from '@core/kingdom';
import { KEEP_CLEAR, type ScreenRect, keepOnScreen, overlap, overlayBoxes, type Size } from '@core/screen';
import { t } from '@core/strings';
import type { Vec3 } from '@core/types';
import {
	AdditiveBlending,
	CylinderGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Sprite,
	TorusGeometry,
	Vector3,
	type Camera,
} from 'three';

const gold = () => new MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a4a00, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.35, flatShading: true });
/** The sack's and cairn's own copy of the kit's look, so each can be disposed with its mesh. */
const painted = () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });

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
		this.label = nameSprite(t(left ? 'relic.left' : 'relic.name', { heir: relic.heirName }), t('relic.coins', { coins: relic.coins }));
		if (this.label) {
			// Stands on its foot, so it grows up and away from the cairn on a small screen.
			this.label.center.set(0.5, 0);
			this.label.position.set(0, 1.55, 0);
			this.object.add(this.label);
		}
	}

	/** The heir's name and the coins are up over the cairn, for tests. */
	get labelShown(): boolean {
		return this.label?.visible ?? false;
	}

	/** Draw the label large enough to read on a screen `height` pixels tall. */
	sizeLabel(camera: Camera, height: number, textScale: number): void {
		if (!this.label?.visible) return;
		const k = signScale(this.label, NAME_SIGN, NAME_SIGN.letter, camera, height, textScale);
		this.label.scale.set(NAME_SIGN.w * k, NAME_SIGN.h * k, 1);
	}

	/** `fall`: an heir's fall is being watched, and the light, there to be found by, would stand across it. */
	frame(realDt: number, near: boolean, fall = false): void {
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

/** One coin's flight, seconds. */
export const FLIGHT_S = 0.42;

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

	/** Returns when the last coin lands, ms from now. */
	stream(from: Vec3, to: Vec3, count: number): number {
		for (let i = 0; i < count; i++) {
			const mesh = new Mesh(this.coinGeometry, this.coinMaterial);
			mesh.rotation.x = Math.PI / 2;
			mesh.visible = false;
			this.object.add(mesh);
			this.flyers.push({ mesh, from: new Vector3(from.x, from.y, from.z), to: new Vector3(to.x, to.y, to.z), delay: i * 0.035, t: 0 });
		}
		return ((count - 1) * 0.035 + FLIGHT_S) * 1000;
	}

	frame(realDt: number): void {
		for (let i = this.flyers.length - 1; i >= 0; i--) {
			const f = this.flyers[i];
			if (f.delay > 0) {
				f.delay -= realDt;
				continue;
			}
			f.t += realDt / FLIGHT_S;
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

/** How far a line rises, and how far down from over someone's head it is beside it, metres. */
const RISE = 1.2;
const BESIDE_DROP = 1.6;
/** Room kept round the heir: how far to each side, and how tall they are, metres. */
const HEIR = { half: 0.6, tall: 1.8 };
/** What it keeps off besides the HUD's corners: a line over a speaker, and the place for captions, where one comes up with it. */
const SAID = '.hud-bark[data-anchor="world"], .hud-captions';
/** A place won't do with more than this share of the heir hidden, or with this share of the line over the HUD, a caption and them. */
const TOO_MUCH = 0.1;

/** "+12" style captions that rise and fade over a world point, in the DOM overlay. */
export class FloatText {
	private readonly root: HTMLElement | null;
	/** `size` is measured on the first frame it is laid out, so a label near a wall can be kept on screen (#339). */
	private items: { el: HTMLElement; at: Vector3; t: number; seconds: number; size: Size | null; body: number; heir: Vec3 | null; aside: number; down: number; waited: boolean }[] = [];
	private readonly v = new Vector3();

	constructor(private readonly overlay: HTMLElement | undefined) {
		if (!overlay || typeof document === 'undefined') {
			this.root = null;
			return;
		}
		this.root = document.createElement('div');
		this.root.className = 'loot-float';
		Object.assign(this.root.style, { position: 'absolute', inset: '0', pointerEvents: 'none', overflow: 'hidden' });
		overlay.appendChild(this.root);
	}

	/**
	 * `seconds` is how long it takes to rise and fade; a line to read wants longer than a number. `body`: `at` is over
	 * someone this many metres to each side, so with no room above them it goes beside them, or under them, where it
	 * covers least of them, of the HUD and of the `heir` standing by. With no clear place at all it isn't shown.
	 */
	show(text: string, at: Vec3, big = false, seconds = 1.3, body = 0, heir: Vec3 | null = null): HTMLElement | null {
		if (!this.root) return null;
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
		this.items.push({ el, at: new Vector3(at.x, at.y, at.z), t: 0, seconds, size: null, body, heir, aside: 0, down: 0, waited: false });
		return el;
	}

	/** Take a line down before its time. */
	drop(el: HTMLElement | null): void {
		el?.remove();
		this.items = this.items.filter((i) => i.el !== el);
	}

	frame(realDt: number, camera: Camera): void {
		if (!this.root || !this.items.length) return;
		const screen = { width: this.root.clientWidth, height: this.root.clientHeight };
		for (let i = this.items.length - 1; i >= 0; i--) {
			const item = this.items[i];
			// A frame unseen: a caption that comes with it is laid out by then, and it can keep off where that ends up.
			if (item.body && !item.waited) {
				item.waited = true;
				item.el.style.opacity = '0';
				continue;
			}
			item.t += realDt / item.seconds;
			this.v.copy(item.at).setY(item.at.y + item.t * RISE).project(camera);
			if (!item.size) {
				item.size = { width: item.el.offsetWidth, height: item.el.offsetHeight };
				if (item.body && !this.place(item, item.size, screen, camera)) {
					item.el.remove();
					this.items.splice(i, 1);
					continue;
				}
				this.v.copy(item.at).setY(item.at.y + item.t * RISE).project(camera);
			}
			// Centred on its point, but never past the screen's edge: a hit by a wall still reads in full.
			const at = keepOnScreen({ x: (this.v.x * 0.5 + 0.5) * screen.width + item.aside, y: (-this.v.y * 0.5 + 0.5) * screen.height + item.down }, item.size, screen);
			item.el.style.left = `${at.x}px`;
			item.el.style.top = `${at.y}px`;
			item.el.style.opacity = String(Math.max(0, 1 - item.t * item.t));
			if (item.t >= 1) {
				item.el.remove();
				this.items.splice(i, 1);
			}
		}
	}

	/** Move a line that is over someone to where, all the way up, it covers least. False if everywhere covers too much of the heir or the HUD. */
	private place(item: { at: Vector3; aside: number; down: number; body: number; heir: Vec3 | null }, size: Size, screen: Size, camera: Camera): boolean {
		const x = (v: Vector3) => (v.x * 0.5 + 0.5) * screen.width;
		const y = (v: Vector3) => (-v.y * 0.5 + 0.5) * screen.height;
		const { at, body, heir } = item;
		const spot = (up: number) => this.v.copy(at).setY(at.y + up).project(camera);
		const middle = x(spot(0));
		const half = Math.abs(x(this.v.copy(at).setX(at.x + body).project(camera)) - middle);
		const them = { left: middle - half, right: middle + half, top: y(spot(-0.4)), bottom: y(spot(-at.y)) };
		const clear = this.overlay ? overlayBoxes(this.overlay, `${KEEP_CLEAR}, ${SAID}`) : [];
		let lowest = them.bottom;
		let stands: ScreenRect | null = null;
		if (heir) {
			const hx = x(this.v.set(heir.x, heir.y, heir.z).project(camera));
			const bottom = y(this.v);
			const reach = Math.abs(x(this.v.set(heir.x + HEIR.half, heir.y, heir.z).project(camera)) - hx);
			lowest = Math.max(lowest, bottom);
			stands = { left: hx - reach, right: hx + reach, top: y(this.v.set(heir.x, heir.y + HEIR.tall, heir.z).project(camera)), bottom };
			clear.push(stands);
		}
		const covers = ({ aside, drop, down }: { aside: number; drop: number; down: number }) => {
			const from = keepOnScreen({ x: middle + aside, y: y(spot(-drop)) + down }, size, screen);
			const to = keepOnScreen({ x: middle + aside, y: y(spot(RISE - drop)) + down }, size, screen);
			const path = { left: from.x - size.width / 2, right: from.x + size.width / 2, top: to.y - size.height / 2, bottom: from.y + size.height / 2 };
			const hides = clear.reduce((sum, box) => sum + overlap(path, box), 0);
			const free = hides <= size.width * size.height * TOO_MUCH && (!stands || overlap(path, stands) <= (stands.right - stands.left) * (stands.bottom - stands.top) * TOO_MUCH);
			return { free, covers: hides + overlap(path, them) };
		};
		// Of two as good, the first: over the head, then on the side with more of the screen left, then below. Then part of the way to a side.
		const side = (middle > screen.width / 2 ? -1 : 1) * (size.width / 2 + half);
		// In px, as the letters are: on a small screen they are tall next to the figures, and still have to clear their feet.
		const under = lowest + size.height / 2 - y(spot(RISE));
		const over = { drop: 0, down: 0 };
		const beside = { drop: BESIDE_DROP, down: 0 };
		const below = { drop: 0, down: under };
		const places = [
			{ aside: 0, ...over },
			{ aside: side, ...beside },
			{ aside: -side, ...beside },
			{ aside: 0, ...below },
			...[side / 2, -side / 2, side, -side].flatMap((aside) => [{ aside, ...over }, { aside, ...below }]),
		];
		const free = places.map((p) => ({ ...p, ...covers(p) })).filter((p) => p.free);
		if (!free.length) return false;
		const best = free.reduce((a, b) => (b.covers < a.covers ? b : a));
		item.aside = best.aside;
		item.down = best.down;
		at.y -= best.drop;
		return true;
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
