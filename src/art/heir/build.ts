import { type AnimationClip, AnimationMixer, type BufferGeometry, Group, LoopOnce, type MeshStandardMaterial, SkinnedMesh, Vector3 } from 'three';
import type { HeirLook } from '@core/types';
import { materials } from '../materials';
import { withRim } from '../rim';
import { type Body, bodyFor } from './body';
import { CLIP_NAMES, type ClipName, retarget } from './clips';
import { addCape, addClothes } from './clothes';
import { addHead } from './head';
import { addArms, addLegs } from './limbs';
import { buildRig, measure, type Rig } from './rig';
import { loft } from './shapes';
import { Skin } from './skin';
import { addSword } from './sword';

export type HeirClip = ClipName;

export interface HeirModel {
	/** Feet at the origin, facing +Z. Add to the scene and drive with an AnimationMixer on `group`. */
	group: Group;
	/** Every clip by name, baked for this heir's rig and gait. */
	clips: Record<HeirClip, AnimationClip>;
	/** A mixer on `group`. Call `mixer.update(dt)` each frame, or use `pose()` for stills. */
	mixer: AnimationMixer;
	/** Freeze on `clip` at `t` seconds: for portraits, the family tree and screenshots. */
	pose(clip: HeirClip, t?: number): void;
	/** The one skinned mesh (one draw call). Its material is shared: clone before changing it. */
	mesh: SkinnedMesh;
	rig: Rig;
	body: Body;
	triangles: number;
	/** Top of the head, metres: for name tags and bark bubbles. */
	height: number;
	/**
	 * Give this heir its own copy of the shared material, rim included, and
	 * return it: for the ancestor flicker's translucency or a hit flash. Never
	 * change the shared one. Freed with the heir.
	 */
	ownMaterial(): MeshStandardMaterial;
	/** The same heir with no sword in hand, for `mesh`: made the first time it is asked for. */
	emptyHanded(): BufferGeometry;
	/** Stop the mixer and free the geometry, the bones and any own material. The shared material stays. */
	dispose(): void;
}

/**
 * Assemble one heir from parametric parts onto the shared rig. Each part is
 * placed in its bone's local space, skinned to that bone (optionally blended
 * into a second one), then moved into the bind pose and merged into a single
 * skinned, vertex-coloured mesh: one draw call, one shared material for every
 * heir.
 *
 * `sword: false` leaves the hand empty, for an heir who has passed it on.
 */
export function buildHeir(look: HeirLook, { sword = true }: { sword?: boolean } = {}): HeirModel {
	const p = bodyFor(look);
	const rig = buildRig(p);
	const m = measure(p);
	const skin = new Skin(rig, look.seed);
	addCape(skin, p, m);
	addLegs(skin, p, m);
	const neck = 0.05 * p.girth + 0.005;
	skin.add(loft([{ y: -0.03, rx: neck * 1.1 }, { y: p.neckLen * 0.5, rx: neck * 0.94 }, { y: p.neckLen + 0.04, rx: neck }], 9), { bone: 'Neck', color: p.colors.skin });
	addClothes(skin, p, m);
	addHead(skin, p);
	addArms(skin, p);
	const body = skin.count;
	if (sword) addSword(skin);

	const geometry = skin.build();
	const mesh = new SkinnedMesh(geometry, materials.heir);
	mesh.name = `heir-${p.age}`;
	mesh.castShadow = true;
	mesh.frustumCulled = false;
	mesh.add(rig.root);
	mesh.bind(rig.skeleton);
	const group = new Group();
	group.name = `heir-${p.age}`;
	group.add(mesh);
	const triangles = geometry.getAttribute('position').count / 3;
	const clips = Object.fromEntries(CLIP_NAMES.map((n) => [n, retarget(n, rig, p.gait)])) as Record<HeirClip, AnimationClip>;
	const height = rig.bones.Head.getWorldPosition(new Vector3()).y + p.headR * 2.1;
	const mixer = new AnimationMixer(group);
	const pose = (clip: HeirClip, t = 0) => {
		mixer.stopAllAction();
		// Once and clamped, so t = duration holds the last frame instead of wrapping.
		const action = mixer.clipAction(clips[clip]).setLoop(LoopOnce, 1);
		action.clampWhenFinished = true;
		action.play();
		mixer.setTime(t);
	};
	let own: MeshStandardMaterial | null = null;
	const ownMaterial = () => {
		// clone() drops onBeforeCompile, so the rim is put back on the copy.
		own ??= withRim(materials.heir.clone());
		mesh.material = own;
		return own;
	};
	let bare: BufferGeometry | null = null;
	const emptyHanded = () => (bare ??= skin.without(geometry, body, skin.count));
	const dispose = () => {
		mixer.stopAllAction();
		mixer.uncacheRoot(group);
		geometry.dispose();
		bare?.dispose();
		// Frees the bone texture the renderer made for it.
		rig.skeleton.dispose();
		own?.dispose();
	};
	return { group, clips, mixer, pose, mesh, rig, body: p, triangles, height, ownMaterial, emptyHanded, dispose };
}
