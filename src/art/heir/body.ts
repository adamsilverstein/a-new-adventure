import type { HeirAge, HeirLook } from '@core/types';
import { Color } from 'three';
import { PALETTE } from '../palette';

/**
 * Body parameters for one heir. The per-age blocks say "older"; FAMILY says
 * "same house" and never changes; `HeirLook.params` nudges within an age so
 * two heirs of the same age are not twins.
 */
export type HairStyle = 'mop' | 'crop' | 'tied' | 'ring' | 'curls' | 'loose' | 'braid';
export type BeardStyle = 'none' | 'moustache' | 'short' | 'full' | 'long';
export type Gait = 'bouncy' | 'steady' | 'heavy';

/** What makes one face, each about 1 or 0 for the face every heir had before #800. */
export interface Face {
	/** Head width and height multipliers: round to long. */
	wide: number;
	tall: number;
	/** How far the skull draws in at the jaw: small is square. */
	taper: number;
	/** The family nose: length and width multipliers, and how far its tip droops, in head radii. */
	nose: number;
	broad: number;
	droop: number;
	/** How far the brow's outer end rises, in head radii, and its thickness. */
	slant: number;
	heavy: number;
	/** Eye size, and colour. */
	eyes: number;
	iris: number;
}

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
	face: Face;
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

/** The wider run of colours heirs have had since #800, all still of one house: red in the hair, warmth in the skin. */
const TONES = {
	hair: [0xdcae42, 0xbc4a18, 0x8f3418, 0x5c2a18, 0x2c1a16],
	skin: [0xf0bc96, 0xe0a27a, 0xc98a60, 0xa86c46],
	eyes: [0x1c1410, 0x4a2f16, 0x2f5a48, 0x2f5578],
} as const;

/** Tunic colours by age: bright for the young, deep for the adult, earthy for the old. A second age cue after the head. */
const TUNIC: Record<HeirAge, readonly [number, number]> = {
	young: [0x76b03e, 0x5e9a36],
	adult: [0x3d64a8, 0x2f4f8a],
	old: [0x8e6a46, 0x74583e],
};

/** Three to an age since #800, still told apart by it: greens, blues, browns. */
const TUNICS: Record<HeirAge, readonly number[]> = {
	young: [0x8cba38, 0x5a9636, 0x3a865c],
	adult: [0x3d64a8, 0x2a3f78, 0x2f7488],
	old: [0x9c7632, 0x6c523c, 0x744646],
};

type AgeBase = Omit<Body, 'hair' | 'beard' | 'face' | 'colors'>;

const AGES: Record<HeirAge, AgeBase> = {
	young: {
		age: 'young',
		legLen: 0.64,
		torsoLen: 0.42,
		neckLen: 0.035,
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
		neckLen: 0.04,
		headR: 0.11,
		shoulderW: 0.205,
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
		neckLen: 0.045,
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
export const LOOK_PARAMS = ['height', 'build', 'hairTone', 'skinTone', 'tunicShade', 'hairStyle', 'beard', 'cut', 'eyes', 'gaze', 'nose', 'broad', 'droop', 'jaw', 'oval', 'brow'] as const;
export type LookParam = (typeof LOOK_PARAMS)[number];

const mix = (a: number, b: number, t: number) => new Color(a).lerp(new Color(b), t).getHex();

/** A colour `t` of the way along `stops`. */
function along(stops: readonly number[], t: number): number {
	const at = t * (stops.length - 1);
	const i = Math.min(stops.length - 2, Math.floor(at));
	return mix(stops[i]!, stops[i + 1]!, at - i);
}

const choose = <T>(t: number, from: readonly (readonly [below: number, T])[]): T => (from.find(([below]) => t < below) ?? from[from.length - 1]!)[1];

/** How bright a colour looks, 0 to 1. */
export const bright = (hex: number): number => (0.3 * (hex >> 16) + 0.59 * ((hex >> 8) & 255) + 0.11 * (hex & 255)) / 255;
/** Hair and skin are at least this far apart in brightness, so a face never melts into its hair (#800). */
export const HAIR_APART = 0.28;

/** Fair hair goes fairer and dark hair darker until it stands off the skin; where white is not enough, the skin gives way. */
function apart(hair: number, skin: number): { hair: number; skin: number } {
	const fair = bright(hair) >= bright(skin);
	for (let i = 0; i < 40 && Math.abs(bright(hair) - bright(skin)) < HAIR_APART; i++) {
		if (fair && bright(hair) >= 0.9) skin = mix(skin, 0x5c3420, 0.05);
		else hair = mix(hair, fair ? 0xfff2c8 : 0x1c1012, 0.08);
	}
	return { hair, skin };
}

const HAIR: Record<HeirAge, readonly (readonly [number, HairStyle])[]> = {
	young: [[0.24, 'mop'], [0.46, 'crop'], [0.68, 'curls'], [0.86, 'loose'], [1, 'braid']],
	adult: [[0.2, 'tied'], [0.4, 'crop'], [0.6, 'loose'], [0.8, 'braid'], [1, 'curls']],
	// Most lose it on top. White whatever the style, so an old head reads from above.
	old: [[0.5, 'ring'], [0.75, 'tied'], [1, 'loose']],
};
const BEARD: Record<HeirAge, readonly (readonly [number, BeardStyle])[]> = {
	young: [[1, 'none']],
	adult: [[0.5, 'none'], [0.62, 'moustache'], [0.82, 'short'], [1, 'full']],
	old: [[0.34, 'none'], [0.46, 'moustache'], [0.62, 'short'], [1, 'long']],
};

/** Hair and beard of a look saved before #800, which has no `cut`: the heir keeps them. */
function stylesBefore(age: HeirAge, style: number, beard: number): Pick<Body, 'hair' | 'beard'> {
	return {
		hair: age === 'old' ? 'ring' : age === 'young' ? (style < 0.5 ? 'mop' : 'crop') : style < 0.5 ? 'tied' : 'crop',
		beard: age === 'young' ? 'none' : age === 'adult' ? (beard < 0.34 ? 'none' : beard < 0.67 ? 'short' : 'full') : beard < 0.4 ? 'short' : 'long',
	};
}

/** Resolve a look into body measurements, styles and colours. */
export function bodyFor(look: HeirLook): Body {
	const base = AGES[look.age] ?? AGES.adult;
	const age = base.age;
	const before = look.params.cut === undefined;
	/** A param as a measure, `mid` at 0.5: what a look without it gets. */
	const about = (key: LookParam, mid: number, by: number) => mid + (param(look, key) - 0.5) * 2 * by;
	const height = about('height', 1, before ? 0.04 : 0.045);
	const build = about('build', 1, before ? 0.08 : 0.15);
	const beard = param(look, 'beard', 0);
	const styles = before ? stylesBefore(age, param(look, 'hairStyle', 0), beard) : { hair: choose(param(look, 'cut'), HAIR[age]), beard: choose(beard, BEARD[age]) };
	const tone = param(look, 'hairTone');
	const hairTone = before ? mix(FAMILY.hair[0], FAMILY.hair[1], tone) : along(TONES.hair, tone);
	// Greys with age; keeps a trace of the family's red, more of it where it was dark.
	const hair = age === 'old' ? mix(0xece6dc, hairTone, before ? 0.08 : 0.06 + 0.2 * tone) : hairTone;
	const skin = before ? mix(FAMILY.skin[0], FAMILY.skin[1], param(look, 'skinTone')) : along(TONES.skin, param(look, 'skinTone'));
	const shade = param(look, 'tunicShade');
	const oval = about('oval', 0, 1);
	return {
		...base,
		...styles,
		legLen: base.legLen * height,
		torsoLen: base.torsoLen * height,
		upperArm: base.upperArm * height,
		foreArm: base.foreArm * height,
		girth: base.girth * build,
		waistR: base.waistR * build,
		chestR: base.chestR * build,
		face: {
			wide: 1 - 0.07 * oval,
			tall: 1 + 0.06 * oval,
			taper: about('jaw', 0.2, 0.14),
			nose: about('nose', 1, 0.3),
			broad: about('broad', 1, 0.28),
			droop: about('droop', 0, 0.08),
			slant: about('brow', 0, 0.09),
			heavy: about('gaze', 1, 0.3),
			eyes: about('gaze', 1, -0.14),
			iris: before ? FAMILY.eyes : along(TONES.eyes, param(look, 'eyes')),
		},
		colors: {
			...(before ? { hair, skin } : apart(hair, skin)),
			tunic: before ? mix(TUNIC[age][0], TUNIC[age][1], shade) : TUNICS[age][Math.min(2, Math.floor(shade * 3))]!,
		},
	};
}
