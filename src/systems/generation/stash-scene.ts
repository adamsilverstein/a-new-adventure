import {
	AdditiveBlending,
	BoxGeometry,
	CapsuleGeometry,
	ConeGeometry,
	CylinderGeometry,
	Group,
	type Material,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	PointLight,
	type Scene,
	SphereGeometry,
	TorusGeometry,
} from 'three';
import type { HeirLook } from '@core/types';
import type { PropDef } from '../world/rooms';
import { HIDE_TIMING, STAGE, type StashStatus, openFrame, phase } from './stash';

/** Crest height: above the interact prompt, so the "not yet" stays in view. */
const CREST_Y = 2.6;

/**
 * Placeholder ancestor: a translucent heir shape with a cape and an old man's
 * beard, tinted from the look. #59 swaps this one function for
 * `buildHeir(look).group` from src/art; everything else stays.
 */
export function buildAncestorFigure(look: HeirLook): { group: Group; materials: MeshStandardMaterial[] } {
	const hue = (look.seed % 360) / 360;
	const ghost = tinted;
	const body = ghost(hue, 0.75);
	const cape = ghost(0.6, 0.55);
	const beard = ghost(0, 0.95);
	const group = new Group();
	group.name = 'ancestor';
	const torso = new Mesh(new CapsuleGeometry(0.36, 0.85, 6, 12), body);
	torso.position.y = 0.8;
	const head = new Mesh(new SphereGeometry(0.2, 14, 10), body);
	head.position.y = 1.55;
	const chin = new Mesh(new ConeGeometry(0.15, 0.32, 8), beard);
	chin.position.set(0, 1.36, 0.14);
	chin.rotation.x = Math.PI;
	const back = new Mesh(new BoxGeometry(0.6, 0.95, 0.08), cape);
	back.position.set(0, 0.95, -0.36);
	group.add(torso, head, chin, back);
	return { group, materials: [body, cape, beard] };
}

function tinted(h: number, l: number): MeshStandardMaterial {
	const m = new MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false, roughness: 1 });
	m.color.setHSL(h, 0.35, l);
	m.emissive.setHSL(0.58, 0.5, 0.45);
	return m;
}

/** The family blade: steel, a gold guard, a leather grip. Points down along -y from the guard when placed. */
function buildBlade(): { group: Group; glow: MeshBasicMaterial; steel: MeshStandardMaterial } {
	const steel = new MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.6, roughness: 0.25, emissive: 0xffd27a, emissiveIntensity: 0 });
	const gold = new MeshStandardMaterial({ color: 0xd9a441, metalness: 0.5, roughness: 0.35 });
	const grip = new MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
	const glow = new MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
	const group = new Group();
	group.name = 'ancestor-blade';
	const blade = new Mesh(new BoxGeometry(0.07, 0.85, 0.02), steel);
	blade.position.y = -0.47;
	const guard = new Mesh(new BoxGeometry(0.32, 0.05, 0.06), gold);
	const handle = new Mesh(new CylinderGeometry(0.025, 0.025, 0.2, 6), grip);
	handle.position.y = 0.12;
	const pommel = new Mesh(new SphereGeometry(0.04, 8, 6), gold);
	pommel.position.y = 0.24;
	const halo = new Mesh(new SphereGeometry(0.4, 16, 12), glow);
	halo.position.y = -0.35;
	halo.scale.set(0.5, 1.4, 0.5);
	group.add(blade, guard, handle, pommel, halo);
	return { group, glow, steel };
}

/**
 * The stash's set pieces on top of world/'s chest marker: a lid that opens,
 * the crest tell above it, the blade, the grandfather's flicker and a warm
 * light. Purely cosmetic; index.ts drives it from the save and the clock.
 */
export class StashScene {
	readonly root = new Group();
	private readonly lid = new Group();
	private readonly crest: Mesh;
	/** The bar across a locked crest: "not yet" by shape, not only colour. */
	private readonly bar: Mesh;
	private readonly crestMat = new MeshStandardMaterial({ color: 0x6b5a3a, metalness: 0.4, roughness: 0.5, emissive: 0xffc35a, emissiveIntensity: 0 });
	private readonly blade = buildBlade();
	private readonly light = new PointLight(0xffcf7a, 0, 6, 1.5);
	private ancestor: { group: Group; materials: MeshStandardMaterial[] } | null = null;
	private readonly owned: (Material | { dispose(): void })[] = [];
	status: StashStatus = 'unclaimed';
	/** Seconds left on the "not yet" shudder. */
	private refusing = 0;

	constructor(
		private readonly scene: Scene,
		readonly prop: PropDef,
	) {
		this.root.name = `stash:${prop.id}`;
		this.root.position.set(prop.x, 0, prop.z);
		this.root.rotation.y = prop.rotation ?? 0;

		// A lid over the marker's top, hinged at the back.
		this.lid.position.set(0, 0.62, -0.42);
		const slab = new Mesh(new BoxGeometry(1.26, 0.12, 0.86), new MeshStandardMaterial({ color: 0x4a2f5c, roughness: 0.7 }));
		slab.position.set(0, 0.06, 0.43);
		this.lid.add(slab);

		this.crest = new Mesh(new TorusGeometry(0.3, 0.07, 8, 6), this.crestMat);
		this.crest.position.set(0, CREST_Y, 0.1);
		this.bar = new Mesh(new BoxGeometry(0.62, 0.09, 0.06), this.crestMat);
		this.bar.rotation.z = -Math.PI / 4;
		this.crest.add(this.bar);
		this.light.position.set(0, 1.1, 0.4);
		this.blade.group.visible = false;
		this.root.add(this.lid, this.crest, this.light, this.blade.group);
		this.owned.push(this.crestMat, this.blade.glow, this.blade.steel);
		scene.add(this.root);
	}

	/** The child tried the lock: the crest shudders and flashes cold. */
	refuse(): void {
		this.refusing = 0.6;
	}

	/** Idle look for the status: the crest dark and slow while locked, gold and turning once it may open. */
	idle(seconds: number, realDt = 0): void {
		const s = this.status;
		this.crest.visible = s === 'locked' || s === 'ready';
		this.refusing = Math.max(0, this.refusing - realDt);
		if (s === 'locked') {
			const r = this.refusing / 0.6;
			this.crestMat.emissive.setHex(r > 0 ? 0x7fb4ff : 0xffc35a);
			this.crestMat.emissiveIntensity = r > 0 ? 1.2 * r : 0.3 + 0.1 * Math.sin(seconds * 1.2);
			this.bar.visible = true;
			this.crest.rotation.y = Math.sin(seconds * 60) * 0.25 * r;
			this.light.intensity = 0;
		} else if (s === 'ready') {
			this.crestMat.emissive.setHex(0xffc35a);
			this.bar.visible = false;
			this.crestMat.emissiveIntensity = 0.9 + 0.3 * Math.sin(seconds * 3);
			this.crest.rotation.y = seconds * 1.4;
			this.light.intensity = 1.2 + 0.4 * Math.sin(seconds * 3);
		}
		this.crest.position.y = CREST_Y + Math.sin(seconds * 1.6) * 0.05;
	}

	/** The first heir lays the blade down: `ms` from the kneel. */
	hide(ms: number): void {
		const T = HIDE_TIMING;
		this.lid.rotation.x = -1.6 * (phase(ms, T.lidOpen) - phase(ms, T.lidClose));
		const placed = phase(ms, T.place);
		this.blade.group.visible = ms < T.lidClose[1];
		this.setBlade(-0.62 * (1 - placed), 1.15 - 0.6 * placed, 0.42 * (1 - placed), 0, 0.15);
		this.crest.visible = placed > 0.9;
		this.crestMat.emissiveIntensity = placed > 0.9 ? 0.6 * (1 - phase(ms, T.lidClose)) + 0.1 : 0;
	}

	/** The grandchild's opening: `ms` from the press. */
	open(ms: number, look: HeirLook): void {
		const f = openFrame(ms);
		if (!this.ancestor) {
			this.ancestor = buildAncestorFigure({ ...look, age: 'old' });
			this.ancestor.group.position.set(STAGE.ancestor.x, STAGE.ancestor.y, STAGE.ancestor.z);
			this.root.add(this.ancestor.group);
			this.owned.push(...this.ancestor.materials);
		}
		for (const m of this.ancestor.materials) m.opacity = 0.6 * f.ancestor;
		this.ancestor.group.visible = f.ancestor > 0.01;
		// Laid right back, so the lid never hides the grandfather.
		this.lid.rotation.x = -2.3 * f.lid;
		this.crest.visible = ms < 1200;
		this.bar.visible = false;
		this.crestMat.emissiveIntensity = 1.5 * (1 - phase(ms, [600, 1200]));

		// In the grandfather's hands, down into the chest, then up into the heir's.
		this.blade.group.visible = f.ancestor > 0.05 || f.place > 0;
		if (f.lift > 0) {
			const k = STAGE.kneel;
			this.setBlade(k.x * 0.55 * f.lift, 0.45 + 0.8 * f.lift, k.z + 0.1 * f.lift, Math.PI * f.lift, f.glow);
		} else {
			const a = STAGE.ancestor;
			this.setBlade((a.x - 0.3) * (1 - f.place), 1.25 - 0.8 * f.place, (a.z + 0.45) * (1 - f.place), 0, 0.2 * f.ancestor);
		}
		this.light.intensity = 0.6 * f.ancestor + 2.2 * Math.max(0, f.glow);
	}

	/** Blade at a point in the chest's frame, turned `flip` about z (0 point down, pi point up), glowing `glow`. */
	private setBlade(x: number, y: number, z: number, flip: number, glow: number): void {
		const g = this.blade.group;
		g.position.set(x, y, z);
		g.rotation.set(0, 0, flip);
		this.blade.glow.opacity = Math.min(0.55, 0.35 * glow);
		this.blade.steel.emissiveIntensity = 0.9 * glow;
	}

	/** After the opening: the heir carries the blade, so only the open chest stays. */
	settle(): void {
		this.blade.group.visible = false;
		if (this.ancestor) this.ancestor.group.visible = false;
		this.crest.visible = false;
		this.lid.rotation.x = -2.3;
		this.light.intensity = 0;
	}

	dispose(): void {
		this.scene.remove(this.root);
		this.root.traverse((o) => {
			if (o instanceof Mesh) o.geometry.dispose();
		});
		for (const m of this.owned) m.dispose();
	}
}
