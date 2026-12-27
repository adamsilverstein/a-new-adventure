import { Color, DirectionalLight, Fog, type Scene, Vector3 } from 'three';
import { LIGHT_NAMES, placeSun } from '../lighting';
import { RIM } from '../rim';
import { ATMOSPHERE, MAX_DOORS, MAX_GLOWS } from './atmosphere';
import { blendMood, type Mood, type MoodPlace, moodFor } from './moods';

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

const start = moodFor('village', 0);
const state: State = { room: null, from: start, to: start, now: start, t: 1, still: false, lit: [] };
let moved = true;

/** Walk into a room: its light eases in from the last room's, or is there at once at the start of a run. */
export function enterAir(room: AirRoom, atOnce = false): void {
	state.from = state.now;
	state.to = moodFor(room.place, room.distance);
	state.t = atOnce || state.still || !state.room ? 1 : 0;
	state.room = room;
	for (let i = 0; i < MAX_DOORS; i++) ATMOSPHERE.atmDoors.value[i]!.set(room.doors?.[i]?.x ?? 1e4, room.doors?.[i]?.z ?? 1e4);
	const { lane } = room;
	if (lane) ATMOSPHERE.atmLane.value.set(lane.x, lane.z, lane.w, lane.strength ?? 1);
	else ATMOSPHERE.atmLane.value.w = 0;
	state.lit = room.glows.slice(0, MAX_GLOWS).map((g) => ({ x: g.x, y: g.y, z: g.z, reach: g.reach, color: new Color(g.color).multiplyScalar(g.strength), flame: g.flame !== false }));
	moved = true;
}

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
	const m = (state.now = state.t >= 1 ? state.to : blendMood(state.from, state.to, k));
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
	u.atmInk.value = 1 + (1 - m.saturation) * 1.4;
	// The duller the place, the brighter and wider the heir's own edge.
	RIM.rimStrength.value = 1.2 + (1 - m.saturation) * 3.2;
	RIM.rimPower.value = 2.1;
	if (state.room) u.atmRoom.value.set(state.room.halfWidth, state.room.halfDepth);
	return true;
}
