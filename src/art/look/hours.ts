import { Rng } from '@core/rng';
import { Color } from 'three';
import type { Mood } from './moods';

/**
 * An heir's own hour and weather (#804), laid over a room's mood. It moves what the room has and never replaces it,
 * so the village stays warmer than the river in all of them.
 */
export interface Hour {
	/** The hue of light from deepest shade to full sun, sRGB hex. Each keeps the room's own brightness, times `gain`, so no hour is a darker room to fight in. */
	light?: readonly [number, number, number, number, number];
	gain?: readonly [number, number, number, number, number];
	/** How far the room's light goes towards it, 0 to 1. */
	share?: number;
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
	/** Multiplies how bright enemies' outlines are: they are pale blue, and so is some of this light. */
	ink?: number;
	/** It rains: drops, rings where they land, and wet ground. */
	rain?: boolean;
	/** Lamps are lit behind the windows. */
	lamps?: boolean;
	/** What differs in the village, whose own light is the warmest and whose paths are the palest. */
	village?: Omit<Hour, 'village'>;
}

const brightness = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

export const HOURS = {
	/** What the game has always looked like. */
	day: {},
	dawn: { light: [0x7488bc, 0x9c94bc, 0xd0b4c4, 0xf4ccd0, 0xffe2de], gain: [1.55, 1.6, 1.45, 1.25, 1.1], share: 0.85, flat: 0.15, air: 0xf4dce0, airShare: 0.8, low: 0.68, mist: 0.42, mistFar: 0.3, mistFlat: 0.06, shaft: 0.14, shaftColor: 0xffd8d0, saturation: 0.92, contrast: 0.92, rim: 0.8, footing: 0.9, ink: 1.25, village: { light: [0x7488bc, 0xa09cc0, 0xd4bccc, 0xf0d4dc, 0xfae4e6], gain: [1.75, 1.8, 1.55, 1.2, 1.05], share: 1, mist: 0.55 } },
	rain: { light: [0x70889c, 0x889cac, 0xa6b6c0, 0xb8c6ce, 0xc8d4da], gain: [2.05, 1.95, 1.75, 1.3, 1.15], share: 0.85, flat: 0.55, air: 0xb4c4d0, airShare: 0.8, low: 1.35, mist: 0.08, mistFar: 0.28, mistFlat: 0.05, cover: -0.12, soft: 0.3, shaft: -1, saturation: 0.86, contrast: 0.94, lane: 0.6, rim: 0.9, rimColor: 0xc4dcf4, footing: 1.2, ink: 1.2, rain: true },
	evening: { light: [0x5c48a4, 0x8c68ac, 0xe0a47c, 0xffc484, 0xffd498], gain: [2.1, 2.05, 1.85, 1.45, 1.2], share: 0.8, air: 0xffa05c, airShare: 0.55, low: 0.62, mist: 0.02, mistFar: 0.14, mistFlat: 0.02, shaft: 0.22, shaftColor: 0xff9c48, saturation: 1.04, contrast: 1.03, bloom: 1.15, rim: 0.6, rimColor: 0xffc070, footing: 1, village: { light: [0x5c48a4, 0x8060b0, 0xc49498, 0xf4c49c, 0xffd8a8], gain: [2.6, 2.4, 1.85, 1.15, 0.95], saturation: 0.98 } },
	moon: { light: [0x3450b8, 0x4470cc, 0x6494e4, 0x90b8f6, 0xc4dcff], gain: [2.4, 2.3, 2, 1.5, 1.15], share: 0.85, air: 0x5c88dc, airShare: 0.7, low: 0.7, mist: 0.08, mistFar: 0.16, mistFlat: 0.03, cover: -0.04, soft: -0.06, shaft: 0.12, shaftColor: 0xa8ccff, saturation: 1, contrast: 1.04, bloom: 1.4, lane: 0.75, rim: 1.4, rimColor: 0xa4ccff, footing: 2, ink: 1.6, lamps: true, village: { gain: [2.1, 2, 1.65, 1.15, 0.95] } },
} as const satisfies Record<string, Hour>;

export type HourName = keyof typeof HOURS;
const NAMES = Object.keys(HOURS) as HourName[];
export const isHour = (name: string | null | undefined): name is HourName => NAMES.includes(name as HourName);

/**
 * The hour of an heir's whole life. The first of a family has the day; from then on it runs through all of them,
 * shuffled by the family's seed, before one comes back, and never has the same twice running.
 */
export function hourFor(seed: number, generation: number): HourName {
	const rng = new Rng(seed ^ 0x804);
	let run: HourName[] = ['day', ...rng.shuffle(NAMES.filter((n) => n !== 'day'))];
	for (let left = generation - 1; ; left -= NAMES.length) {
		if (left < NAMES.length) return run[Math.max(0, left)]!;
		const last = run[run.length - 1];
		run = rng.shuffle(NAMES);
		if (run[0] === last) run.push(run.shift()!);
	}
}

/** `mood` in an heir's hour. `lean`: how far, 0 to 1; a guardian's room goes only part of the way. */
export function underHour(mood: Mood, hour: Hour, lean = 1): Mood {
	const m: Mood = { ...mood };
	const by = (k: number) => 1 + (k - 1) * lean;
	if (hour.light) {
		const middle = mood.ramp[2]!;
		m.ramp = mood.ramp.map((c, i) => {
			const own = c.clone().lerp(middle, hour.flat ?? 0);
			const hue = new Color(hour.light![i]!);
			hue.multiplyScalar(brightness(own) / brightness(hue));
			const to = own.lerp(hue, hour.share ?? 1).multiplyScalar(hour.gain?.[i] ?? 1);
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
		m.goboSoft = Math.max(0.06, mood.goboSoft + (hour.soft ?? 0) * lean);
		m.shaftStrength = Math.max(0, mood.shaftStrength + (hour.shaft ?? 0) * lean);
	}
	if (hour.shaftColor !== undefined) m.shaft = mood.shaft.clone().lerp(new Color(hour.shaftColor), 0.75 * lean);
	m.saturation *= by(hour.saturation ?? 1);
	m.contrast *= by(hour.contrast ?? 1);
	m.bloom *= by(hour.bloom ?? 1);
	m.laneStrength *= by(hour.lane ?? 1);
	m.rimStrength = Math.max(mood.rimStrength, (hour.rim ?? 0) * lean);
	if (hour.rimColor !== undefined) m.rim = mood.rim.clone().lerp(new Color(hour.rimColor), 0.6 * lean);
	m.ink *= by(hour.ink ?? 1);
	m.footing = Math.max(mood.footing, (hour.footing ?? 0) * lean);
	return m;
}
