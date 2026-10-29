import type { Quaternion, Vector3 } from 'three';
import { Bone, Euler, Skeleton } from 'three';
import type { Body } from './body';

/**
 * The one shared rig. Every heir, at every age, has exactly these bones with
 * these names and this hierarchy; only rest offsets and rest rotations differ.
 * Bones are axis-aligned with the model (Y up, facing +Z), so a clip authored
 * as "rotate UpperLeg.L about X" means the same thing on every variant.
 */
export const BONES = [
	['Root', null],
	['Hips', 'Root'],
	['Spine', 'Hips'],
	['Chest', 'Spine'],
	['Neck', 'Chest'],
	['Head', 'Neck'],
	['Cape', 'Chest'],
	['UpperArm.L', 'Chest'],
	['LowerArm.L', 'UpperArm.L'],
	['Hand.L', 'LowerArm.L'],
	['UpperArm.R', 'Chest'],
	['LowerArm.R', 'UpperArm.R'],
	['Hand.R', 'LowerArm.R'],
	['UpperLeg.L', 'Hips'],
	['LowerLeg.L', 'UpperLeg.L'],
	['Foot.L', 'LowerLeg.L'],
	['UpperLeg.R', 'Hips'],
	['LowerLeg.R', 'UpperLeg.R'],
	['Foot.R', 'LowerLeg.R'],
] as const;

export type BoneName = (typeof BONES)[number][0];

export const ANKLE_H = 0.08;
const HIP_DROP = 0.04;

/** Derived measurements every builder needs. */
export function measure(p: Body) {
	const thigh = p.legLen * 0.5;
	const shin = p.legLen * 0.5;
	// Bent knees lower the hips; keep the feet on the floor.
	const kneeDrop = thigh * (1 - Math.cos(p.posture.knee)) + shin * (1 - Math.cos(p.posture.knee));
	const hipH = p.legLen + HIP_DROP + ANKLE_H - kneeDrop;
	const spineOff = p.torsoLen * 0.22;
	const chestOff = p.torsoLen * 0.33;
	/** Neck base above the Chest bone. */
	const neckY = p.torsoLen - spineOff - chestOff;
	const hipW = p.waistR * 0.55;
	return { thigh, shin, hipH, spineOff, chestOff, neckY, hipW, shoulderY: neckY * 0.82, capeZ: -p.chestR * 0.55 };
}

export interface Rig {
	skeleton: Skeleton;
	root: Bone;
	bones: Record<BoneName, Bone>;
	/** Bind pose per bone, used to retarget the shared delta clips. */
	rest: Record<BoneName, { position: Vector3; quaternion: Quaternion }>;
	hipH: number;
}

export function buildRig(p: Body): Rig {
	const m = measure(p);
	const k = p.posture;
	const layout: Record<BoneName, { pos: [number, number, number]; rot?: [number, number, number] }> = {
		Root: { pos: [0, 0, 0] },
		Hips: { pos: [0, m.hipH, 0] },
		Spine: { pos: [0, m.spineOff, 0], rot: [k.spine, 0, 0] },
		Chest: { pos: [0, m.chestOff, 0], rot: [k.chest, 0, 0] },
		Neck: { pos: [0, m.neckY, p.chestR * 0.05], rot: [k.neck, 0, 0] },
		Head: { pos: [0, p.neckLen, 0], rot: [k.head, 0, 0] },
		// Undo the hunch so the old heir's cape hangs straight down instead of sticking out.
		Cape: { pos: [0, m.shoulderY, m.capeZ], rot: [-(k.spine + k.chest), 0, 0] },
		'UpperArm.L': { pos: [p.shoulderW, m.shoulderY, 0], rot: [-(k.spine + k.chest) * 0.8, 0, 0.12] },
		'LowerArm.L': { pos: [0, -p.upperArm, 0], rot: [-0.08, 0, 0] },
		'Hand.L': { pos: [0, -p.foreArm, 0] },
		'UpperArm.R': { pos: [-p.shoulderW, m.shoulderY, 0], rot: [-(k.spine + k.chest) * 0.8, 0, -0.12] },
		'LowerArm.R': { pos: [0, -p.upperArm, 0], rot: [-0.08, 0, 0] },
		'Hand.R': { pos: [0, -p.foreArm, 0] },
		'UpperLeg.L': { pos: [m.hipW, -HIP_DROP, 0], rot: [-k.knee, 0, 0] },
		'LowerLeg.L': { pos: [0, -m.thigh, 0], rot: [k.knee * 2, 0, 0] },
		'Foot.L': { pos: [0, -m.shin, 0], rot: [-k.knee, 0, 0] },
		'UpperLeg.R': { pos: [-m.hipW, -HIP_DROP, 0], rot: [-k.knee, 0, 0] },
		'LowerLeg.R': { pos: [0, -m.thigh, 0], rot: [k.knee * 2, 0, 0] },
		'Foot.R': { pos: [0, -m.shin, 0], rot: [-k.knee, 0, 0] },
	};

	const bones = {} as Record<BoneName, Bone>;
	const rest = {} as Rig['rest'];
	for (const [name, parent] of BONES) {
		const b = new Bone();
		b.name = name;
		const { pos, rot } = layout[name];
		b.position.set(...pos);
		if (rot) b.quaternion.setFromEuler(new Euler(rot[0], rot[1], rot[2], 'YXZ'));
		rest[name] = { position: b.position.clone(), quaternion: b.quaternion.clone() };
		bones[name] = b;
		if (parent) bones[parent].add(b);
	}
	const root = bones.Root;
	root.updateMatrixWorld(true);
	const skeleton = new Skeleton(BONES.map(([n]) => bones[n]));
	return { skeleton, root, bones, rest, hipH: m.hipH };
}
