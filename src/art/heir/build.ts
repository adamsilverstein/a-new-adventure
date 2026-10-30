import {
	type AnimationClip,
	AnimationMixer,
	BoxGeometry,
	type BufferGeometry,
	CapsuleGeometry,
	Color,
	ConeGeometry,
	CylinderGeometry,
	Euler,
	Float32BufferAttribute,
	Group,
	LatheGeometry,
	LoopOnce,
	type MeshStandardMaterial,
	Matrix4,
	Quaternion,
	SkinnedMesh,
	SphereGeometry,
	TorusGeometry,
	Uint16BufferAttribute,
	Vector2,
	Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HeirLook } from '@core/types';
import { materials } from '../materials';
import { withRim } from '../rim';
import { type Body, bodyFor, FAMILY } from './body';
import { CLIP_NAMES, type ClipName, retarget } from './clips';
import { BONES, type BoneName, buildRig, measure, type Rig } from './rig';

const BONE_INDEX = Object.fromEntries(BONES.map(([n], i) => [n, i])) as Record<BoneName, number>;

interface PartOpts {
	bone: BoneName;
	color: number;
	at?: [number, number, number];
	rot?: [number, number, number];
	scale?: [number, number, number];
	/** Weight ramps from `bone` to `blend.bone` as local Y goes from `from` to `to`. */
	blend?: { bone: BoneName; from: number; to: number };
}

const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
	return t * t * (3 - 2 * t);
};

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
	/** Stop the mixer and free the geometry and any own material. The shared material stays. */
	dispose(): void;
}

/**
 * Assemble one heir from parametric parts onto the shared rig. Each part is
 * placed in its bone's local space, skinned to that bone (optionally blended
 * into a second one), then moved into the bind pose and merged into a single
 * skinned, vertex-coloured mesh: one draw call, one shared material for every
 * heir.
 */
export function buildHeir(look: HeirLook): HeirModel {
	const p = bodyFor(look);
	const rig = buildRig(p);
	const m = measure(p);
	const parts: BufferGeometry[] = [];
	const g = p.girth;
	const c = p.colors;

	const add = (geo: BufferGeometry, o: PartOpts) => {
		const local = new Matrix4().compose(
			new Vector3(...(o.at ?? [0, 0, 0])),
			new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')),
			new Vector3(...(o.scale ?? [1, 1, 1])),
		);
		geo.applyMatrix4(local);
		geo.deleteAttribute('uv');
		const pos = geo.getAttribute('position');
		const n = pos.count;
		const idx = new Uint16Array(n * 4);
		const wts = new Float32Array(n * 4);
		const col = new Float32Array(n * 3);
		const rgb = new Color().setHex(o.color);
		for (let i = 0; i < n; i++) {
			const w = o.blend ? smooth(o.blend.from, o.blend.to, pos.getY(i)) : 0;
			idx[i * 4] = BONE_INDEX[o.bone];
			idx[i * 4 + 1] = o.blend ? BONE_INDEX[o.blend.bone] : 0;
			wts[i * 4] = 1 - w;
			wts[i * 4 + 1] = w;
			col.set([rgb.r, rgb.g, rgb.b], i * 3);
		}
		geo.setAttribute('skinIndex', new Uint16BufferAttribute(idx, 4));
		geo.setAttribute('skinWeight', new Float32BufferAttribute(wts, 4));
		geo.setAttribute('color', new Float32BufferAttribute(col, 3));
		geo.applyMatrix4(rig.bones[o.bone].matrixWorld);
		parts.push(geo);
	};

	const lathe = (pts: [number, number][], seg = 18) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
	// Capsule between a joint and the next one, hanging down local -Y.
	const limb = (bone: BoneName, len: number, r: number, color: number, blendTo?: BoneName) =>
		add(new CapsuleGeometry(r, len, 4, 10), {
			bone,
			color,
			at: [0, -len / 2, 0],
			...(blendTo ? { blend: { bone: blendTo, from: -len * 0.8, to: -len * 1.1 } } : {}),
		});

	// --- Torso: tunic from waist to shoulders, blended Spine -> Chest.
	const torsoTop = m.chestOff + m.neckY;
	const wr = p.waistR;
	const cr = p.chestR;
	add(
		lathe([
			[0.001, -0.06],
			[wr * 0.98, -0.05],
			[wr, torsoTop * 0.2],
			[(wr + cr) / 2, torsoTop * 0.5],
			[cr, torsoTop * 0.75],
			[cr * 0.92, torsoTop * 0.92],
			[cr * 0.55, torsoTop * 1.0],
			[0.001, torsoTop * 1.01],
		]),
		{ bone: 'Spine', color: c.tunic, scale: [1.12, 1, 0.74], blend: { bone: 'Chest', from: m.chestOff * 0.6, to: m.chestOff * 1.3 } },
	);
	// Skirt of the tunic, rigid to the hips (short so swinging legs don't poke through much).
	add(
		// Points run bottom to top so the faces wind outwards.
		lathe([
			[wr * 1.36, -0.2],
			[wr * 1.3, -0.17],
			[wr * 1.12, -0.04],
			[wr * 0.95, 0.08],
		]),
		{ bone: 'Hips', color: c.tunic, scale: [1.12, 1, 0.84] },
	);
	add(new TorusGeometry(wr * 1.02, 0.022, 6, 20), { bone: 'Hips', color: FAMILY.belt, at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0], scale: [1.12, 0.78, 1] });
	add(new BoxGeometry(0.06, 0.05, 0.02), { bone: 'Hips', color: FAMILY.gold, at: [0, 0.06, wr * 0.8] });

	// --- Neck and head.
	add(new CylinderGeometry(0.045 * g + 0.005, 0.05 * g + 0.005, p.neckLen + 0.04, 10), { bone: 'Neck', color: c.skin, at: [0, p.neckLen / 2, 0] });
	const hr = p.headR;
	const hc: [number, number, number] = [0, hr * 0.95, 0.01];
	add(new SphereGeometry(hr, 18, 14), { bone: 'Head', color: c.skin, at: hc, scale: [0.92, 1.05, 1] });
	// Jaw: wider and squarer with age.
	add(new SphereGeometry(hr * 0.72, 14, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), {
		bone: 'Head',
		color: c.skin,
		at: [0, hr * 0.62, hr * 0.12],
		scale: [1.0, 0.9, 1],
	});
	// The family nose: long, with a bulb, pointing slightly down.
	const nl = hr * FAMILY.nose;
	add(new ConeGeometry(hr * 0.24, nl, 10), { bone: 'Head', color: c.skin, at: [0, hr * 0.84, hr * 0.86 + nl * 0.4], rot: [Math.PI / 2 + 0.5, 0, 0], scale: [0.8, 1, 1] });
	add(new SphereGeometry(hr * 0.2, 10, 8), { bone: 'Head', color: c.skin, at: [0, hr * 0.64, hr * 0.86 + nl * 0.74] });
	for (const s of [-1, 1]) {
		add(new SphereGeometry(hr * 0.11, 8, 6), { bone: 'Head', color: FAMILY.eyes, at: [s * hr * 0.36, hr * 1.04, hr * 0.84] });
		add(new SphereGeometry(hr * 0.22, 8, 6), { bone: 'Head', color: c.skin, at: [s * hr * 0.9, hr * 0.92, -hr * 0.05], scale: [0.45, 1, 0.8] });
		// The family brow: straight, heavy, angled up at the outer end.
		add(new BoxGeometry(hr * 0.5, hr * 0.12 * p.brow, hr * 0.16 * p.brow), {
			bone: 'Head',
			color: c.hair,
			at: [s * hr * 0.36, hr * 1.2 + hr * 0.05 * (p.brow - 1), hr * 0.86],
			rot: [0, -s * 0.25, s * 0.18],
		});
	}

	// Hair: the age signal from above.
	if (p.hair !== 'ring') {
		add(new SphereGeometry(hr * 1.08, 18, 10, 0, Math.PI * 2, 0, p.hair === 'mop' ? 1.75 : p.hair === 'crop' ? 1.4 : 1.55), {
			bone: 'Head',
			color: c.hair,
			at: hc,
			rot: [-0.4, 0, 0],
			scale: [0.95, 1.05, 1.05],
		});
		if (p.hair === 'mop') {
			// Messy fringe and tufts.
			for (const [x, z, rx, rz] of [
				[-0.5, 0.75, 0.9, 0.3],
				[0, 0.85, 1.0, 0],
				[0.5, 0.75, 0.9, -0.3],
				[0.2, -0.2, -0.3, -0.6],
				[-0.3, 0.1, 0.2, 0.7],
			] as const) {
				add(new ConeGeometry(hr * 0.22, hr * 0.5, 6), { bone: 'Head', color: c.hair, at: [x * hr, hr * 1.75, z * hr], rot: [rx, 0, rz] });
			}
		} else if (p.hair === 'tied') {
			// Tied back: a short tail and a band in the family colour.
			add(new CapsuleGeometry(hr * 0.16, hr * 0.5, 3, 8), { bone: 'Head', color: c.hair, at: [0, hr * 0.85, -hr * 1.15], rot: [0.5, 0, 0] });
			add(new TorusGeometry(hr * 0.17, hr * 0.06, 5, 10), { bone: 'Head', color: FAMILY.cape, at: [0, hr * 1.15, -hr * 1.02], rot: [Math.PI / 2 + 0.5, 0, 0] });
		}
	} else {
		// Bald crown with a ring of hair round the sides and back, above the ears.
		add(new SphereGeometry(hr * 1.07, 18, 6, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, 0.85, 0.9), { bone: 'Head', color: c.hair, at: hc, rot: [-0.35, 0, 0] });
	}
	if (p.beard === 'short' || p.beard === 'full') {
		const f = p.beard === 'full' ? 1.15 : 1;
		add(new SphereGeometry(hr * 0.78 * f, 14, 6, 0, Math.PI, Math.PI * 0.5, Math.PI * 0.42 * f), { bone: 'Head', color: c.hair, at: [0, hr * 0.68, hr * 0.22] });
		add(new BoxGeometry(hr * 0.7, hr * 0.12, hr * 0.12), { bone: 'Head', color: c.hair, at: [0, hr * 0.5, hr * 0.95] });
	} else if (p.beard === 'long') {
		add(new ConeGeometry(hr * 0.62, hr * 1.5, 12), {
			bone: 'Head',
			color: c.hair,
			at: [0, hr * 0.05, hr * 0.62],
			rot: [Math.PI + 0.35, 0, 0],
			scale: [1, 1, 0.55],
		});
		add(new BoxGeometry(hr * 0.9, hr * 0.16, hr * 0.14), { bone: 'Head', color: c.hair, at: [0, hr * 0.52, hr * 0.95], rot: [0, 0, 0] });
	}

	// --- Family cape, collar and brooch. The biggest surface the camera sees.
	const capeLen = m.shoulderY + m.spineOff + m.chestOff + m.thigh * p.cape;
	const capeTop = m.shoulderY + 0.05;
	const capeBlend = { bone: 'Cape' as const, from: capeTop - 0.12, to: capeTop - capeLen * 0.7 };
	// Hung from the shoulders and swung back against the hunch, so the old heir's cape falls straight.
	const hunch = p.posture.spine + p.posture.chest;
	const capeRot: [number, number, number] = [-hunch * 0.8, 0, 0];
	const capeZ = -0.02 - hunch * 0.22;
	add(new CylinderGeometry(cr * 0.85, cr * 1.55, capeLen, 14, 6, true, Math.PI - 1.35, 2.7).translate(0, -capeLen / 2, 0), {
		bone: 'Chest',
		color: FAMILY.cape,
		at: [0, capeTop, capeZ],
		rot: capeRot,
		scale: [1.25, 1, 0.9],
		blend: capeBlend,
	});
	add(new CylinderGeometry(cr * 1.57, cr * 1.6, 0.05, 14, 1, true, Math.PI - 1.35, 2.7).translate(0, 0.03 - capeLen, 0), {
		bone: 'Chest',
		color: FAMILY.gold,
		at: [0, capeTop, capeZ],
		rot: capeRot,
		scale: [1.25, 1, 0.9],
		blend: capeBlend,
	});
	add(new TorusGeometry(cr * 0.62, 0.035, 6, 16), { bone: 'Chest', color: FAMILY.cape, at: [0, m.neckY * 0.98, 0], rot: [Math.PI / 2, 0, 0], scale: [1.15, 0.85, 1] });
	add(new SphereGeometry(0.035, 10, 8), { bone: 'Chest', color: FAMILY.gold, at: [0, m.neckY * 0.93, cr * 0.62] });
	// Heirloom sash, shoulder to hip, so the family colour also shows from the front.
	add(new TorusGeometry(cr * 1.02, 0.03, 6, 24).rotateX(Math.PI / 2).scale(1.14, 1, 0.8).rotateZ(-0.62), {
		bone: 'Chest',
		color: FAMILY.cape,
		at: [0, m.neckY * 0.3, 0.005],
		blend: { bone: 'Spine', from: 0, to: -m.chestOff * 0.6 },
	});

	// --- Arms.
	for (const s of ['L', 'R'] as const) {
		add(new SphereGeometry(0.068 * g, 10, 8), { bone: `UpperArm.${s}`, color: c.tunic });
		limb(`UpperArm.${s}`, p.upperArm, 0.048 * g, c.tunic, `LowerArm.${s}`);
		limb(`LowerArm.${s}`, p.foreArm, 0.04 * g, c.skin, `Hand.${s}`);
		add(new CylinderGeometry(0.048 * g, 0.044 * g, 0.06, 10), { bone: `LowerArm.${s}`, color: FAMILY.boots, at: [0, -p.foreArm * 0.78, 0] });
		add(new SphereGeometry(0.046 * g, 10, 8), { bone: `Hand.${s}`, color: c.skin, at: [0, -0.035, 0.005], scale: [0.85, 1, 1] });
	}

	// --- Legs and boots.
	for (const s of ['L', 'R'] as const) {
		limb(`UpperLeg.${s}`, m.thigh, 0.062 * g, FAMILY.trousers, `LowerLeg.${s}`);
		limb(`LowerLeg.${s}`, m.shin, 0.05 * g, FAMILY.trousers);
		add(new CylinderGeometry(0.064 * g, 0.058 * g, m.shin * 0.45, 10), { bone: `LowerLeg.${s}`, color: FAMILY.boots, at: [0, -m.shin * 0.8, 0] });
		add(new CapsuleGeometry(0.052 * g, 0.1, 3, 10), { bone: `Foot.${s}`, color: FAMILY.boots, at: [0, -0.035, 0.05], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.75] });
	}

	// --- The heirloom sword, held point-down and a little forward.
	const blade = 0.62;
	const swordRot: [number, number, number] = [-0.35, 0, 0];
	const sword = (geo: BufferGeometry, y: number, color: number) => {
		geo.translate(0, -y, 0);
		add(geo, { bone: 'Hand.R', color, at: [0, -0.04, 0.01], rot: swordRot });
	};
	sword(new CylinderGeometry(0.016, 0.016, 0.13, 8), 0, FAMILY.belt);
	sword(new SphereGeometry(0.026, 8, 6), -0.075, FAMILY.gold);
	sword(new BoxGeometry(0.2, 0.025, 0.035), 0.075, FAMILY.gold);
	sword(new BoxGeometry(0.05, blade, 0.012), 0.08 + blade / 2, FAMILY.blade);
	sword(new ConeGeometry(0.025, 0.06, 4).rotateY(Math.PI / 4).scale(1, 1, 0.24).rotateX(Math.PI), 0.08 + blade + 0.03, FAMILY.blade);

	const geometry = mergeGeometries(parts, false);
	for (const part of parts) part.dispose();
	geometry.computeBoundingSphere();
	const mesh = new SkinnedMesh(geometry, materials.heir);
	mesh.name = `heir-${p.age}`;
	mesh.castShadow = true;
	mesh.frustumCulled = false;
	mesh.add(rig.root);
	mesh.bind(rig.skeleton);
	const group = new Group();
	group.name = `heir-${p.age}`;
	group.add(mesh);
	const triangles = (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;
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
	const dispose = () => {
		mixer.stopAllAction();
		mixer.uncacheRoot(group);
		geometry.dispose();
		own?.dispose();
	};
	return { group, clips, mixer, pose, mesh, rig, body: p, triangles, height, ownMaterial, dispose };
}
