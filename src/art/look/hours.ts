import { Color } from 'three';
import type { Mood } from './moods';

/**
 * An heir's own hour and weather (#804), laid over a room's mood. It moves what the room has and never replaces it,
 * so the village stays warmer than the river in all of them.
 */
export interface Hour {
	/** Multiplies light from deepest shade to full sun, sRGB hex, times `gain`. */
	tint?: readonly [number, number, number, number, number];
	gain?: number;
	/** Pulls the ramp's ends to its middle, 0 to 1: an overcast sky. */
	flat?: number;
	/** The colour of its air, and how far mist, distance and veil go towards it. */
	air?: number;
	airShare?: number;
	/** The sun's height, as a share of the room's own. */
	low?: number;
	/** Added to the room's. */
	mist?: number;
	mistFar?: number;
	mistFlat?: number;
	cover?: number;
	soft?: number;
	shaft?: number;
	shaftColor?: number;
	/** Multiply the room's. */
	saturation?: number;
	contrast?: number;
	bloom?: number;
	lane?: number;
	/** At least this much edge light on enemies, and light on their legs. */
	rim?: number;
	rimColor?: number;
	footing?: number;
	rain?: number;
}

export const HOURS = {
	/** What the game has always looked like. */
	day: {},
	dawn: { tint: [0xf0e4ff, 0xffe8f8, 0xffece8, 0xffe6d8, 0xfff0e4], gain: 1.3, flat: 0.12, air: 0xf8d4cc, airShare: 0.7, low: 0.78, mist: 0.4, mistFar: 0.3, mistFlat: 0.06, shaft: 0.16, shaftColor: 0xffd0b0, saturation: 0.95, contrast: 0.92, rim: 0.8, footing: 0.9 },
	rain: { tint: [0xe4ecff, 0xe0ecfc, 0xdce8f2, 0xccdce8, 0xc4d6e6], gain: 1.55, flat: 0.5, air: 0xa8bac8, airShare: 0.8, low: 1.3, mist: 0.1, mistFar: 0.28, mistFlat: 0.05, cover: -0.12, soft: 0.25, shaft: -1, saturation: 0.82, contrast: 0.97, lane: 0.6, rim: 0.9, rimColor: 0xc4dcf4, footing: 1.2, rain: 1 },
	evening: { tint: [0xf4ccff, 0xffd0e4, 0xffd8b4, 0xffcc80, 0xffc66c], gain: 1.4, air: 0xffa050, airShare: 0.6, low: 0.72, mist: 0.03, mistFar: 0.16, mistFlat: 0.02, cover: -0.08, shaft: 0.24, shaftColor: 0xff9c48, saturation: 1.05, contrast: 1.02, bloom: 1.15, rim: 0.6, rimColor: 0xffc070, footing: 1 },
	moon: { tint: [0x7c94ff, 0x7ca4ff, 0x84b0ff, 0x98c0ff, 0xc0dcff], gain: 1.15, air: 0x4c78d0, airShare: 0.7, mist: 0.12, mistFar: 0.16, mistFlat: 0.03, cover: 0.02, shaft: 0.12, shaftColor: 0xa8ccff, saturation: 1, contrast: 1.04, bloom: 1.35, lane: 0.75, rim: 1.4, rimColor: 0xa4ccff, footing: 2 },
} as const satisfies Record<string, Hour>;

/** `mood` in an heir's hour. `lean`: how far, 0 to 1; a guardian's room goes only part of the way. */
export function underHour(mood: Mood, hour: Hour, lean = 1): Mood {
	const m: Mood = { ...mood };
	const by = (k: number) => 1 + (k - 1) * lean;
	if (hour.tint) {
		const middle = mood.ramp[2]!;
		m.ramp = mood.ramp.map((c, i) => {
			const to = c.clone().lerp(middle, i === 2 ? 0 : hour.flat ?? 0).multiply(new Color(hour.tint![i]!)).multiplyScalar(hour.gain ?? 1);
			return c.clone().lerp(to, lean);
		});
	}
	if (hour.air !== undefined) {
		const air = new Color(hour.air);
		const share = (hour.airShare ?? 0) * lean;
		m.mistHigh = mood.mistHigh.clone().lerp(air, share);
		m.mistLow = mood.mistLow.clone().lerp(air.clone().multiplyScalar(0.3), share);
		m.deepHigh = mood.deepHigh.clone().lerp(air, share);
		m.deepLow = mood.deepLow.clone().lerp(air.clone().multiplyScalar(0.14), share * 0.8);
		m.deepTree = mood.deepTree.clone().lerp(air.clone().multiplyScalar(0.08), share * 0.8);
	}
	m.elevation = mood.elevation * by(hour.low ?? 1);
	m.mist += (hour.mist ?? 0) * lean;
	m.mistFar += (hour.mistFar ?? 0) * lean;
	m.mistFlat += (hour.mistFlat ?? 0) * lean;
	if (mood.goboCover > 0) {
		m.goboCover = Math.max(0.05, mood.goboCover + (hour.cover ?? 0) * lean);
		m.goboSoft = mood.goboSoft + (hour.soft ?? 0) * lean;
		m.shaftStrength = Math.max(0, mood.shaftStrength + (hour.shaft ?? 0) * lean);
	}
	if (hour.shaftColor !== undefined) m.shaft = mood.shaft.clone().lerp(new Color(hour.shaftColor), 0.75 * lean);
	m.saturation *= by(hour.saturation ?? 1);
	m.contrast *= by(hour.contrast ?? 1);
	m.bloom *= by(hour.bloom ?? 1);
	m.laneStrength *= by(hour.lane ?? 1);
	m.rimStrength = Math.max(mood.rimStrength, (hour.rim ?? 0) * lean);
	if (hour.rimColor !== undefined) m.rim = mood.rim.clone().lerp(new Color(hour.rimColor), 0.6 * lean);
	m.footing = Math.max(mood.footing, (hour.footing ?? 0) * lean);
	return m;
}
