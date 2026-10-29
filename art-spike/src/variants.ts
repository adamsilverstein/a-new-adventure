/**
 * The three age variants. Everything that says "same family" is in FAMILY and
 * never changes per age; everything that says "older" is in the per-age block.
 */

export type AgeId = 'young' | 'adult' | 'old';

export type HairStyle = 'mop' | 'tied' | 'ring';
export type BeardStyle = 'none' | 'short' | 'long';

export interface AgeParams {
	id: AgeId;
	label: string;
	/** Hip joint to ankle, metres. */
	legLen: number;
	/** Hips to neck base. */
	torsoLen: number;
	neckLen: number;
	headR: number;
	shoulderW: number;
	upperArm: number;
	foreArm: number;
	/** Limb thickness multiplier. */
	girth: number;
	waistR: number;
	chestR: number;
	/** Rest-pose rotations (radians, about X) that make the posture. */
	posture: { spine: number; chest: number; neck: number; head: number; knee: number };
	hair: HairStyle;
	beard: BeardStyle;
	/** Brow thickness multiplier (old brows get bushy). */
	brow: number;
	colors: { hair: number; skin: number; tunic: number };
}

/** Family markers: constant across every heir. */
export const FAMILY = {
	cape: 0xa32a2a,
	gold: 0xd8a838,
	/** Nose length relative to head radius: the family nose. */
	nose: 0.8,
	trousers: 0x3a3530,
	boots: 0x5a3a24,
	belt: 0x4a2e1c,
	blade: 0xc9ccd4,
	eyes: 0x1c1410,
};

export const VARIANTS: Record<AgeId, AgeParams> = {
	young: {
		id: 'young',
		label: 'Young (about 16)',
		legLen: 0.68,
		torsoLen: 0.44,
		neckLen: 0.06,
		headR: 0.118,
		shoulderW: 0.16,
		upperArm: 0.24,
		foreArm: 0.21,
		girth: 0.82,
		waistR: 0.115,
		chestR: 0.13,
		posture: { spine: -0.04, chest: 0, neck: 0, head: 0.04, knee: 0 },
		hair: 'mop',
		beard: 'none',
		brow: 0.8,
		colors: { hair: 0x8a3b1e, skin: 0xe2a57e, tunic: 0x5f8a4a },
	},
	adult: {
		id: 'adult',
		label: 'Adult (about 35)',
		legLen: 0.8,
		torsoLen: 0.55,
		neckLen: 0.08,
		headR: 0.112,
		shoulderW: 0.21,
		upperArm: 0.29,
		foreArm: 0.26,
		girth: 1.08,
		waistR: 0.15,
		chestR: 0.18,
		posture: { spine: 0, chest: 0, neck: 0, head: 0, knee: 0 },
		hair: 'tied',
		beard: 'short',
		brow: 1,
		colors: { hair: 0x7a3419, skin: 0xdc9f78, tunic: 0x3f5f8a },
	},
	old: {
		id: 'old',
		label: 'Old (about 70)',
		legLen: 0.76,
		torsoLen: 0.53,
		neckLen: 0.07,
		headR: 0.112,
		shoulderW: 0.19,
		upperArm: 0.28,
		foreArm: 0.25,
		girth: 0.95,
		waistR: 0.175,
		chestR: 0.16,
		posture: { spine: 0.22, chest: 0.2, neck: -0.18, head: -0.16, knee: 0.14 },
		hair: 'ring',
		beard: 'long',
		brow: 1.35,
		colors: { hair: 0xe8e4dc, skin: 0xd8a088, tunic: 0x7a6248 },
	},
};

export const AGE_IDS: AgeId[] = ['young', 'adult', 'old'];
