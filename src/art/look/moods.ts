import { Color } from 'three';

/**
 * The light and air of one place. Shade leans violet and teal and light leans
 * gold in the village; the further out, the colder, dimmer and mistier (#573).
 * Colours are sRGB hex, as in `PALETTE`.
 */
interface MoodSource {
	/** Where the sun or moon stands: azimuth (0 = the camera's side) and elevation, radians. Behind the room, it throws shafts and shadows towards the camera. */
	azimuth: number;
	elevation: number;
	/** Light from deepest shade to full sun. Multiplies the surface's colour, times `gain`. */
	ramp: readonly [number, number, number, number, number];
	gain: number;
	/** Added over shade: the colour of the air. */
	veil: number;
	/** Broken light: size of an opening (m), share of the floor in shade (0 = open sky), softness and drift (m/s). */
	goboSize: number;
	goboCover: number;
	goboSoft: number;
	goboDrift: number;
	mistLow: number;
	mistHigh: number;
	/** Mist pooled on the floor, its height (m), and mist far off, 0..1. */
	mist: number;
	mistHeight: number;
	mistFar: number;
	/** How much of `mistHigh` the last quality step, which has no mist, lays over the whole room instead: without it a pale room would go dark there (#668). */
	mistFlat: number;
	shaft: number;
	shaftStrength: number;
	/** The colour of a room's one strong light, where it has one, and its strength. */
	lane: number;
	laneStrength: number;
	/** The sea of mist past the walls and the treetops in it. */
	deepLow: number;
	deepHigh: number;
	deepTree: number;
	/** Edge light on enemies and villagers. */
	rim: number;
	rimStrength: number;
	/** Light on enemies' legs: under 1 on pale ground, over 1 on dark. */
	footing: number;
	/** How much brighter than its place alone would make it an enemy's outline is drawn. */
	ink: number;
	/** Dims pale, shallow water, which cold light would make the brightest thing in the room. */
	shallows: number;
	saturation: number;
	contrast: number;
	vignette: number;
	bloom: number;
}

type ColourKey = 'veil' | 'mistLow' | 'mistHigh' | 'shaft' | 'lane' | 'deepLow' | 'deepHigh' | 'deepTree' | 'rim';

/** A mood with its colours in linear light, ready to blend. */
export type Mood = { [K in keyof MoodSource]: K extends 'ramp' ? Color[] : K extends ColourKey ? Color : number } & {
	/** Light on open ground, half way from shade to sun: all the last quality step has. */
	open: Color;
};

const COLOURS: ReadonlySet<string> = new Set<ColourKey>(['veil', 'mistLow', 'mistHigh', 'shaft', 'lane', 'deepLow', 'deepHigh', 'deepTree', 'rim']);

const resolve = <M extends Partial<MoodSource>>(m: M): Pick<Mood, (keyof M & keyof Mood) | 'open'> => {
	const out = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Array.isArray(v) ? (v as number[]).map((h) => new Color(h).multiplyScalar(m.gain ?? 1)) : COLOURS.has(k) ? new Color(v as number) : v]));
	const ramp = out.ramp as Color[];
	return { ...out, open: ramp[2]!.clone().lerp(ramp[3]!, 0.35) } as unknown as Pick<Mood, (keyof M & keyof Mood) | 'open'>;
};

const VILLAGE = resolve({
	azimuth: -1.0,
	elevation: 0.66,
	ramp: [0x2c5a86, 0x47809e, 0xa8b0a8, 0xffe0b4, 0xfff4d4],
	gain: 1.3,
	veil: 0x1c1a4a,
	goboSize: 5.5,
	goboCover: 0.27,
	goboSoft: 0.16,
	goboDrift: 0.4,
	mistLow: 0x7a5a90,
	mistHigh: 0xf4b884,
	mist: 0,
	mistHeight: 1.4,
	mistFar: 0.1,
	mistFlat: 0,
	shaft: 0xffc070,
	shaftStrength: 0.05,
	lane: 0xffe0b0,
	laneStrength: 1.3,
	deepLow: 0x5c3e80,
	deepHigh: 0xf8b478,
	deepTree: 0x4c3868,
	rim: 0xffd8a0,
	rimStrength: 0.25,
	footing: 1,
	ink: 1,
	shallows: 1,
	saturation: 0.95,
	contrast: 1.1,
	vignette: 0.25,
	bloom: 0.7,
});

/** Forest edge: late, low light, colours starting to fade. */
const EDGE = resolve({
	azimuth: -2.0,
	elevation: 0.7,
	ramp: [0x2a4a6a, 0x3f6c7c, 0x86978c, 0xe8cca0, 0xfce8bc],
	gain: 1.2,
	veil: 0x18183a,
	goboSize: 2.6,
	goboCover: 0.42,
	goboSoft: 0.17,
	goboDrift: 0.2,
	mistLow: 0x43566c,
	mistHigh: 0x93a9ae,
	mist: 0.08,
	mistHeight: 1.3,
	mistFar: 0.18,
	mistFlat: 0,
	shaft: 0xffe0a8,
	shaftStrength: 0.22,
	lane: 0xffe0b0,
	laneStrength: 1.3,
	deepLow: 0x363e60,
	deepHigh: 0x9c98a0,
	deepTree: 0x26304c,
	rim: 0xffd090,
	rimStrength: 0.4,
	footing: 1,
	ink: 1,
	shallows: 1,
	saturation: 0.86,
	contrast: 1.12,
	vignette: 0.36,
	bloom: 0.85,
});

/** Deep forest: dim and green-grey, long shadows, close mist. */
const DEEP = resolve({
	azimuth: -2.25,
	elevation: 0.85,
	ramp: [0x23475a, 0x35646c, 0x628a76, 0xbccb84, 0xfff0b0],
	gain: 1.2,
	veil: 0x10202c,
	goboSize: 2.7,
	goboCover: 0.5,
	goboSoft: 0.17,
	goboDrift: 0.16,
	mistLow: 0x264e58,
	mistHigh: 0x86aeb0,
	mist: 0.11,
	mistHeight: 1.3,
	mistFar: 0.24,
	mistFlat: 0,
	shaft: 0xe4ecb4,
	shaftStrength: 0.3,
	lane: 0xffeab0,
	laneStrength: 1.3,
	deepLow: 0x102c36,
	deepHigh: 0x5c8a88,
	deepTree: 0x0e242c,
	rim: 0xa8e0c0,
	rimStrength: 0.6,
	footing: 1,
	ink: 1,
	shallows: 1,
	saturation: 0.78,
	contrast: 1.14,
	vignette: 0.45,
	bloom: 1,
});

/** The river: cold and misty, muted blues and greys. */
const RIVER = resolve({
	azimuth: 2.3,
	elevation: 0.8,
	ramp: [0x1c3a74, 0x2a6690, 0x5298ac, 0x98d0d0, 0xd8f4ec],
	gain: 1.15,
	veil: 0x141a40,
	goboSize: 5,
	goboCover: 0.4,
	goboSoft: 0.2,
	goboDrift: 0.3,
	mistLow: 0x3c5488,
	mistHigh: 0x9cc4d4,
	mist: 0.2,
	mistHeight: 1.4,
	mistFar: 0.3,
	mistFlat: 0.065,
	shaft: 0xffc890,
	shaftStrength: 0.12,
	lane: 0xcfe2f0,
	laneStrength: 0.95,
	deepLow: 0x2c3c74,
	deepHigh: 0xc8b0b8,
	deepTree: 0x20305c,
	rim: 0xa8d0f0,
	rimStrength: 1.5,
	footing: 2.2,
	ink: 1,
	shallows: 1,
	saturation: 0.77,
	contrast: 1.12,
	vignette: 0.36,
	bloom: 1.1,
});

/** The ruined bridge and the river seal: night, moonlight and a few warm lamps. */
const FAR = resolve({
	azimuth: 2.5,
	elevation: 0.8,
	ramp: [0x18225c, 0x25448a, 0x44749c, 0x8cc4c8, 0xd0f0ec],
	gain: 1.05,
	veil: 0x0e1038,
	goboSize: 5,
	goboCover: 0.44,
	goboSoft: 0.2,
	goboDrift: 0.3,
	mistLow: 0x2c4080,
	mistHigh: 0x88b8c8,
	mist: 0.24,
	mistHeight: 1.3,
	mistFar: 0.32,
	mistFlat: 0.052,
	shaft: 0xb0e8e0,
	shaftStrength: 0.1,
	lane: 0xc6e4f0,
	laneStrength: 1,
	deepLow: 0x141c48,
	deepHigh: 0x5088a0,
	deepTree: 0x101838,
	rim: 0x9cc8ff,
	rimStrength: 1.5,
	footing: 2.4,
	ink: 1,
	shallows: 1,
	saturation: 0.74,
	contrast: 1.12,
	vignette: 0.44,
	bloom: 1.3,
});

/** The cellar and the chapel: torchlit stone, no sky. */
const INDOORS = resolve({
	azimuth: -0.7,
	elevation: 1.0,
	ramp: [0x2c2c56, 0x4a466e, 0x8c7c80, 0xd8b890, 0xffe4b8],
	gain: 1.05,
	veil: 0x14102a,
	goboSize: 5,
	goboCover: 0,
	goboSoft: 0.2,
	goboDrift: 0,
	mistLow: 0x3a3050,
	mistHigh: 0xb08870,
	mist: 0.08,
	mistHeight: 1,
	mistFar: 0.08,
	mistFlat: 0,
	shaft: 0xffd8a0,
	shaftStrength: 0,
	lane: 0xffe0b0,
	laneStrength: 1.3,
	deepLow: 0x120e1c,
	deepHigh: 0x120e1c,
	deepTree: 0x120e1c,
	rim: 0xffd0a0,
	rimStrength: 0.4,
	footing: 1,
	ink: 1,
	shallows: 1,
	saturation: 0.92,
	contrast: 1.1,
	vignette: 0.45,
	bloom: 1,
});

/** `a` to `b` by `t`, colours in linear light. */
export function blendMood(a: Mood, b: Mood, t: number): Mood {
	const out: Record<string, unknown> = {};
	for (const k of Object.keys(a) as (keyof Mood)[]) {
		const x = a[k];
		const y = b[k];
		if (Array.isArray(x)) out[k] = x.map((c, i) => c.clone().lerp((y as Color[])[i]!, t));
		else if (x instanceof Color) out[k] = x.clone().lerp(y as Color, t);
		else out[k] = x + ((y as number) - x) * t;
	}
	return out as unknown as Mood;
}

/**
 * The night a darkened room goes towards. Its own values and no room's, so a room can get clearer without a fight in the dark getting lighter (#639).
 * It says nothing of where the light comes from or the size of its pattern: easing those would sweep the shadows over the floor.
 */
const NIGHT = resolve({
	ramp: [0x1a2048, 0x2c3a6a, 0x4a6288, 0x86a4ba, 0xc8e0e0],
	veil: 0x0c0c26,
	goboCover: 0.42,
	mistLow: 0x2b3a66,
	mistHigh: 0x8da6bc,
	mist: 0.4,
	mistFar: 0.4,
	shaft: 0xa8c8e0,
	shaftStrength: 0.08,
	laneStrength: 0,
	deepLow: 0x141a3c,
	deepHigh: 0x57708e,
	deepTree: 0x12172e,
	rim: 0x9cc8ff,
	rimStrength: 1.5,
	footing: 2.6,
	saturation: 0.7,
	contrast: 1.14,
	vignette: 0.5,
	bloom: 1.3,
});
/** How far it goes. Brown earth takes blue light worse than planks do: all the way, the stag's glade came out twice as dark as the ruined bridge. */
const DEEPEST = 0.75;

/** `mood` with its light gone by `amount`, 0 to 1. */
export function darkenMood(mood: Mood, amount: number): Mood {
	return blendMood(mood, { ...mood, ...NIGHT }, amount * DEEPEST);
}

export type MoodPlace = 'village' | 'forest' | 'river' | 'castle' | 'indoors';

/** Which mood stands at which distance from the village, 0 to 1, in each region. */
const WAY: Record<Exclude<MoodPlace, 'indoors'>, readonly (readonly [number, Mood])[]> = {
	village: [
		[0, VILLAGE],
		[0.25, blendMood(VILLAGE, EDGE, 0.35)],
	],
	forest: [
		[0.15, EDGE],
		[0.5, DEEP],
	],
	river: [
		[0.65, blendMood(DEEP, RIVER, 0.55)],
		[0.78, RIVER],
		[0.94, FAR],
	],
	castle: [[0, FAR]],
};

/** The mood of a room `distance` (0 to 1) from the village. */
export function moodFor(place: MoodPlace, distance: number): Mood {
	if (place === 'indoors') return INDOORS;
	const stops = WAY[place];
	const next = stops.findIndex(([at]) => at >= distance);
	if (next === 0) return stops[0]![1];
	if (next < 0) return stops[stops.length - 1]![1];
	const [a, from] = stops[next - 1]!;
	const [b, to] = stops[next]!;
	return blendMood(from, to, (distance - a) / (b - a));
}
