import { Color, DirectionalLight, Fog, type Scene, Vector3 } from 'three';
import { LIGHT_NAMES, placeSun } from '../lighting';
import { RIM } from '../rim';
import { ATMOSPHERE, MAX_DOORS, MAX_GLOWS } from './atmosphere';
import { type Hour, HOURS, underHour } from './hours';
import { blendMood, darkenMood, type Mood, type MoodPlace, moodFor } from './moods';

/** A warm (or runelit) light in a room: it lights what's round it and flickers if it's a flame. */
export interface Glow {
	x: number;
	y: number;
	z: number;
	/** How far it lights, metres. */
	reach: number;
	color: number;
	strength: number;
	flame?: boolean;
}

/** What world/ says about a room as the heir walks in. */
export interface AirRoom {
	place: MoodPlace;
	/** How far from the village, 0 to 1. */
	distance: number;
	halfWidth: number;
	halfDepth: number;
	glows: readonly Glow[];
	/** Its one strong light: a point the middle of it crosses, half its width in metres and its strength, 0 to 1. */
	lane?: { x: number; z: number; w: number; strength?: number };
	/** Where its doorways stand. */
	doors?: readonly { x: number; z: number }[];
}

/** Seconds a new room's mood takes to settle, so a door never jumps from one light to the next. */
const SETTLE = 1.1;

/** Colours of light by what gives it. */
export const FLAME = 0xff9a4a;
export const LAMP = 0xffa858;

interface State {
	room: AirRoom | null;
	from: Mood;
	to: Mood;
	now: Mood;
	/** 0 to 1 through the change. */
	t: number;
	still: boolean;
	lit: { x: number; y: number; z: number; reach: number; color: Color; flame: boolean }[];
}

const lit = (g: Glow): State['lit'][number] => ({ x: g.x, y: g.y, z: g.z, reach: g.reach, color: new Color(g.color).multiplyScalar(g.strength), flame: g.flame !== false });

const start = moodFor('village', 0);
const state: State = { room: null, from: start, to: start, now: start, t: 1, still: false, lit: [] };
let moved = true;
let raining = false;
export const airRains = (): boolean => raining;
const asked = (key: string): string | null => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(key));
/** The hour of this heir's life. */
export const airHour = (): Hour => HOURS[(asked('hour') ?? 'day') as keyof typeof HOURS] ?? HOURS.day;
const hourIn = (place: MoodPlace): Hour => (place === 'village' ? { ...airHour(), ...airHour().village } : airHour());

/** How dark the room has been made, 0 to 1, and where that is going. */
const dim = { from: 0, to: 0, now: 0, t: 1, seconds: 1 };

/** Walk into a room: its light eases in from the last room's, or is there at once at the start of a run. */
export function enterAir(room: AirRoom, atOnce = false): void {
	state.from = state.now;
	const hour = hourIn(room.place);
	raining = room.place !== 'indoors' && !!hour.rain;
	state.to = room.place === 'indoors' ? moodFor(room.place, room.distance) : underHour(moodFor(room.place, room.distance), hour, Number(asked('lean') ?? 1));
	state.t = atOnce || state.still || !state.room ? 1 : 0;
	state.room = room;
	// `from` is what is on screen, so a room left dark eases into the next one.
	Object.assign(dim, { from: 0, to: 0, now: 0, t: 1 });
	for (let i = 0; i < MAX_DOORS; i++) ATMOSPHERE.atmDoors.value[i]!.set(room.doors?.[i]?.x ?? 1e4, room.doors?.[i]?.z ?? 1e4);
	const { lane } = room;
	if (lane) ATMOSPHERE.atmLane.value.set(lane.x, lane.z, lane.w, lane.strength ?? 1);
	else ATMOSPHERE.atmLane.value.w = 0;
	relight(room.glows);
	moved = true;
}

/** Change what gives light in the room the heir is in: a lamp was lit. */
export function relight(glows: readonly Glow[]): void {
	state.lit = glows.slice(0, MAX_GLOWS).map(lit);
}

/**
 * Take the light out of the room over `seconds` of game time: 0 is its own light, 1 is night, whatever the room.
 * It lasts until it is changed or the heir enters a room. Only for looks: without a GPU, or on the last quality step, it doesn't show.
 */
export function dimAir(amount: number, seconds = 1): void {
	const to = Math.min(1, Math.max(0, amount));
	if (to === dim.to) return;
	Object.assign(dim, { from: dim.now, to, t: 0, seconds });
}

/** Advance the darkening by a frame of game time, so it holds in a pause and slows in slow motion. Only world/ calls it. */
export function stepDim(gameDt: number): void {
	if (dim.t >= 1 || gameDt <= 0) return;
	dim.t = dim.seconds > 0 ? Math.min(1, dim.t + gameDt / dim.seconds) : 1;
	dim.now = dim.t >= 1 ? dim.to : dim.from + (dim.to - dim.from) * dim.t * dim.t * (3 - 2 * dim.t);
	moved = true;
}

/** How dark the room is made now, 0 to 1, and how dark it will be. */
export const airDim = (): number => dim.now;
export const airDimTo = (): number => dim.to;

/** Reduced motion: mist, leaf light and flames hold still. */
export function holdAir(still: boolean): void {
	state.still = still;
}

/** The mood on screen now. */
export const airMood = (): Mood => state.now;
export const airRoom = (): AirRoom | null => state.room;
/** Whether reduced motion holds the air still. */
export const airStill = (): boolean => state.still;

/** Seconds of drift and flicker so far: it stands still under reduced motion. */
export const airTime = (): number => ATMOSPHERE.atmTime.value;

const sunAt = new Vector3();

/** Advance the air by a frame and write it to the shared uniforms. Returns whether the mood changed. */
export function stepAir(scene: Scene, dt: number): boolean {
	const u = ATMOSPHERE;
	if (!state.still) u.atmTime.value += dt;
	const time = u.atmTime.value;
	for (let i = 0; i < MAX_GLOWS; i++) {
		const g = state.lit[i];
		const at = u.atmGlowPos.value[i]!;
		if (!g) {
			at.w = 0;
			continue;
		}
		const flicker = g.flame && !state.still ? 0.92 + 0.06 * Math.sin(time * 9 + i * 7.3) + 0.04 * Math.sin(time * 15.7 + i * 14.1) : 1;
		at.set(g.x, g.y, g.z, g.reach);
		u.atmGlowColor.value[i]!.copy(g.color).multiplyScalar(flicker);
	}
	if (!scene.fog) scene.fog = new Fog(0x000000, 1000, 2000);
	if (state.t >= 1 && !moved) return false;
	state.t = Math.min(1, state.t + dt / SETTLE);
	const k = state.t * state.t * (3 - 2 * state.t);
	const own = state.t >= 1 ? state.to : blendMood(state.from, state.to, k);
	const m = (state.now = dim.now > 0 ? darkenMood(own, dim.now) : own);
	moved = state.t < 1;

	const sun = scene.getObjectByName(LIGHT_NAMES.sun);
	if (sun instanceof DirectionalLight) {
		// The new room's shadows fall its own way from the first frame: easing them round would sweep the floor.
		placeSun(sun, state.to.azimuth, state.to.elevation);
		u.atmSun.value.copy(sunAt.copy(sun.position).normalize());
		u.atmSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
	}
	m.ramp.forEach((c, i) => u.atmRamp.value[i]!.copy(c));
	u.atmVeil.value.copy(m.veil);
	u.atmLaneColor.value.copy(m.lane).multiplyScalar(m.laneStrength);
	u.atmGobo.value.set(m.goboSize, m.goboCover, m.goboSoft, m.goboDrift);
	u.atmMistLow.value.copy(m.mistLow);
	u.atmMistHigh.value.copy(m.mistHigh);
	u.atmMist.value.set(m.mist, m.mistHeight, m.mistFar, 1);
	u.atmRim.value.copy(m.rim).multiplyScalar(m.rimStrength);
	u.atmKeep.value = 1 / m.saturation;
	u.atmFooting.value = m.footing;
	u.atmWet.value = raining ? 1 : 0;
	u.atmInk.value = 1 + (1 - m.saturation) * 1.4;
	// The duller the place, the brighter and wider the heir's own edge.
	RIM.rimStrength.value = 1.2 + (1 - m.saturation) * 3.2;
	RIM.rimPower.value = 2.1;
	if (state.room) u.atmRoom.value.set(state.room.halfWidth, state.room.halfDepth);
	return true;
}
