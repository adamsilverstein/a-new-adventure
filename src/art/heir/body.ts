import type { HeirAge, HeirLook } from '@core/types';
import { Color } from 'three';
import { PALETTE } from '../palette';

/**
 * Body parameters for one heir. The per-age blocks say "older"; FAMILY says
 * "same house" and never changes; `HeirLook.params` nudges within an age so
 * two heirs of the same age are not twins.
 */
export type HairStyle = 'mop' | 'crop' | 'tied' | 'ring';
export type BeardStyle = 'none' | 'short' | 'full' | 'long';
export type Gait = 'bouncy' | 'steady' | 'heavy';

export interface Body {
	age: HeirAge;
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
	/** Cape length below the hips, as a fraction of the thigh. The young heir's cape is short: one to grow into. */
	cape: number;
	hair: HairStyle;
	beard: BeardStyle;
	/** Brow thickness multiplier (old brows get bushy). */
	brow: number;
	gait: Gait;
	colors: { hair: number; skin: number; tunic: number };
}

/** Family markers: constant across every heir. */
export const FAMILY = {
	cape: PALETTE.family,
	gold: PALETTE.familyGold,
	/** Nose length relative to head radius: the family nose. */
	nose: 0.8,
	trousers: 0x4a3a30,
	boots: 0x6a4026,
	belt: 0x4e2f1c,
	blade: 0xd4d6dc,
	eyes: 0x1c1410,
	/** Family hair runs auburn to chestnut, then greys. */
	hair: [0x9a3e1c, 0x6e2e18] as const,
	skin: [0xe8ad84, 0xd2956c] as const,
};

/** Tunic colours by age: bright for the young, deep for the adult, earthy for the old. A second age cue after the head. */
const TUNIC: Record<HeirAge, readonly [number, number]> = {
	young: [0x76b03e, 0x5e9a36],
	adult: [0x3d64a8, 0x2f4f8a],
	old: [0x8e6a46, 0x74583e],
};

type AgeBase = Omit<Body, 'hair' | 'beard' | 'colors'>;

const AGES: Record<HeirAge, AgeBase> = {
	young: {
		age: 'young',
		legLen: 0.64,
		torsoLen: 0.42,
		neckLen: 0.05,
		// Big head on a small body: the read that holds when you only see one heir.
		headR: 0.138,
		shoulderW: 0.15,
		upperArm: 0.23,
		foreArm: 0.2,
		girth: 0.8,
		waistR: 0.11,
		chestR: 0.125,
		posture: { spine: -0.06, chest: 0, neck: 0, head: 0.06, knee: 0 },
		cape: 0.25,
		brow: 0.75,
		gait: 'bouncy',
	},
	adult: {
		age: 'adult',
		legLen: 0.8,
		torsoLen: 0.55,
		neckLen: 0.08,
		headR: 0.11,
		shoulderW: 0.215,
		upperArm: 0.29,
		foreArm: 0.26,
		girth: 1.1,
		waistR: 0.15,
		chestR: 0.185,
		posture: { spine: 0, chest: 0, neck: 0, head: 0, knee: 0 },
		cape: 0.95,
		brow: 1,
		gait: 'steady',
	},
	old: {
		age: 'old',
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
		cape: 0.95,
		brow: 1.35,
		gait: 'heavy',
	},
};

/** Read a look param in [0, 1], defaulting what an older save lacks. */
export function param(look: HeirLook, key: LookParam, fallback = 0.5): number {
	const v = look.params[key];
	return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
}

/**
 * The `HeirLook.params` keys, each in [0, 1]. They come from the family seed
 * and generation only, never the age, so the same heir young and old shares
 * them ("same face, older").
 */
export const LOOK_PARAMS = ['height', 'build', 'hairTone', 'skinTone', 'tunicShade', 'hairStyle', 'beard'] as const;
export type LookParam = (typeof LOOK_PARAMS)[number];

const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t).getHex();

/** Resolve a look into body measurements, styles and colours. */
export function bodyFor(look: HeirLook): Body {
	const base = AGES[look.age] ?? AGES.adult;
	const height = 0.96 + 0.08 * param(look, 'height');
	const build = 0.92 + 0.16 * param(look, 'build');
	const style = param(look, 'hairStyle', 0);
	const beard = param(look, 'beard', 0);
	const hairTone = mix(FAMILY.hair[0], FAMILY.hair[1], param(look, 'hairTone'));
	const age = base.age;
	return {
		...base,
		legLen: base.legLen * height,
		torsoLen: base.torsoLen * height,
		upperArm: base.upperArm * height,
		foreArm: base.foreArm * height,
		girth: base.girth * build,
		waistR: base.waistR * build,
		chestR: base.chestR * build,
		hair: age === 'old' ? 'ring' : age === 'young' ? (style < 0.5 ? 'mop' : 'crop') : style < 0.5 ? 'tied' : 'crop',
		beard: age === 'young' ? 'none' : age === 'adult' ? (beard < 0.34 ? 'none' : beard < 0.67 ? 'short' : 'full') : beard < 0.4 ? 'short' : 'long',
		colors: {
			// Greys with age; keeps a trace of the family auburn.
			hair: age === 'old' ? mix(0xece6dc, hairTone, 0.08) : hairTone,
			skin: mix(FAMILY.skin[0], FAMILY.skin[1], param(look, 'skinTone')),
			tunic: mix(TUNIC[age][0], TUNIC[age][1], param(look, 'tunicShade')),
		},
	};
}
