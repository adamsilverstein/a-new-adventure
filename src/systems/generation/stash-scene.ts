import {
	AdditiveBlending,
	Group,
	type Material,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	PointLight,
	type Scene,
	SphereGeometry,
} from 'three';
import { atAge, buildHeir, kit } from '@art/index';
import { isShared } from '@art/kit/cache';
import { STASH_HINGE } from '@art/kit/props';
import { bladeGeometry, crestBarGeometry, crestGeometry } from '@art/loot';
import type { HeirLook } from '@core/types';
import type { PropDef } from '../world/rooms';
import { chestToRoom, HIDE_TIMING, STAGE, type StashStatus, openFrame, phase } from './stash';

/** Crest height: above the interact prompt, so the "not yet" stays in view. */
const CREST_Y = 2.6;

/** player/'s HEIR_SCALE (#104), so the grandfather stands as tall as the heir beside him. Systems can't import each other. */
const ANCESTOR_SCALE = 1.15;

/**
 * The grandfather: src/art's heir for the stored look, aged old, on its own
 * translucent copy of the heir material (`ownMaterial()` keeps the warm rim).
 * Only a faint warm glow on top, so his cape, sash and hair keep the family's colours (#173).
 */
export function buildAncestorFigure(look: HeirLook): { group: Group; materials: MeshStandardMaterial[]; dispose(): void } {
	const heir = buildHeir(atAge(look, 'old'));
	heir.group.name = 'ancestor';
	heir.group.scale.setScalar(ANCESTOR_SCALE);
	heir.pose('idle');
	const ghost = heir.ownMaterial();
	ghost.transparent = true;
	ghost.depthWrite = false;
	ghost.opacity = 0;
	ghost.emissive.setHSL(0.11, 0.45, 0.13);
	return { group: heir.group, materials: [ghost], dispose: () => heir.dispose() };
}

/** The family blade: steel, a gold guard, a leather grip. Points down along -y from the guard when placed. */
function buildBlade(): { group: Group; glow: MeshBasicMaterial; steel: MeshStandardMaterial } {
	const steel = new MeshStandardMaterial({ color: 0xdfe6ee, metalness: 0.6, roughness: 0.25, emissive: 0xffd27a, emissiveIntensity: 0, flatShading: true });
	const gold = new MeshStandardMaterial({ color: 0xd9a441, metalness: 0.5, roughness: 0.35, flatShading: true });
	const grip = new MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8, flatShading: true });
	const glow = new MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending });
	const group = new Group();
	group.name = 'ancestor-blade';
	const parts = bladeGeometry();
	const halo = new Mesh(new SphereGeometry(0.4, 16, 12), glow);
	halo.position.y = -0.35;
	halo.scale.set(0.5, 1.4, 0.5);
	group.add(new Mesh(parts.steel, steel), new Mesh(parts.gold, gold), new Mesh(parts.grip, grip), halo);
	return { group, glow, steel };
}

/** The stash's warm light, dark until a stash wants it. One for the whole game: a scene that gains or loses a light rebuilds every shader in it. */
export function createStashLight(scene: Scene): PointLight {
	const light = new PointLight(0xffcf7a, 0, 6, 1.5);
	light.name = 'stash:light';
	scene.add(light);
	return light;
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
	private ancestor: { group: Group; materials: MeshStandardMaterial[]; dispose(): void } | null = null;
	private readonly owned: (Material | { dispose(): void })[] = [];
	status: StashStatus = 'unclaimed';
	/** Seconds left on the "not yet" shudder. */
	private refusing = 0;

	constructor(
		private readonly scene: Scene,
		readonly prop: PropDef,
		private readonly light: PointLight,
	) {
		this.root.name = `stash:${prop.id}`;
		this.root.position.set(prop.x, 0, prop.z);
		this.root.rotation.y = prop.rotation ?? 0;

		// The marker chest's lid, hinged at the back.
		this.lid.position.set(0, STASH_HINGE.y, STASH_HINGE.z);
		this.lid.add(kit.stashLid());
		// The chest under it casts the shadow; the lid's own would be one more draw call.
		this.lid.traverse((o) => (o.castShadow = false));

		this.crest = new Mesh(crestGeometry(), this.crestMat);
		this.crest.position.set(0, CREST_Y, 0.1);
		this.bar = new Mesh(crestBarGeometry(), this.crestMat);
		this.bar.rotation.z = -Math.PI / 4;
		this.crest.add(this.bar);
		const { x, y, z } = chestToRoom(prop, { x: 0, y: 1.1, z: 0.4 });
		this.light.position.set(x, y, z);
		this.blade.group.visible = false;
		this.root.add(this.lid, this.crest, this.blade.group);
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
			this.ancestor = buildAncestorFigure(look);
			this.ancestor.group.position.set(STAGE.ancestor.x, STAGE.ancestor.y, STAGE.ancestor.z);
			this.root.add(this.ancestor.group);
			this.owned.push(this.ancestor);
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
		this.light.intensity = 0;
		this.scene.remove(this.root);
		this.root.traverse((o) => {
			if (o instanceof Mesh && !isShared(o.geometry)) o.geometry.dispose();
		});
		for (const m of this.owned) m.dispose();
	}
}
