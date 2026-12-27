import type { GameEvents } from '@core/events';
import type { GuardianMemory } from '@core/kingdom';
import type { TrollState } from './troll';
import type { GuardianForm } from './tuning';

/**
 * How each guardian comes on (#635), as pure timing: one shot of about two and
 * a half seconds before the fight. The Old Stag rises out of the mist, antlers
 * first. Its fawn stands alone, with the shade of the stag the family slew
 * behind it. Old Tollan comes up out of his river and over the rail. camera/
 * flies the path, views.ts and troll-view.ts wear the pose, scenery.ts has the
 * mist, the light and the water, and title.ts the name.
 */
export const ENTRANCE_ID = 'guardian-entrance';

/** The whole shot for a family's first meeting with this guardian, the last part of it for a later heir's, one still picture under reduced motion. */
export type EntranceKind = 'full' | 'short' | 'still';

/** Milliseconds into the full shot. */
interface Beats {
	/** Where a short one comes in. */
	short: number;
	/** The blow of the moment: a hoof, a landing. The mist flies apart from here. */
	strike: number;
	title: number;
	end: number;
}

export const ENTRANCE_BEATS: Record<GuardianForm, Beats> = {
	'old-stag': { short: 1000, strike: 1450, title: 1600, end: 2700 },
	fawn: { short: 1000, strike: 1500, title: 1650, end: 2700 },
	troll: { short: 560, strike: 1200, title: 1450, end: 2600 },
};

/** The way back to the game's own framing. */
const RETURN_MS = 750;
/** The shafts come back over the last of it, with the camera up again: from low down they whiten the far trees, which play never shows. */
const SHAFTS_MS = 600;
const STILL_MS = 1900;
/** How far the fawn turns its head to the camera, radians. */
const FAWN_TURN = 0.4;
/** A key still held from the door never skips it. */
const SKIP_AFTER_MS = 350;

type Key = NonNullable<GameEvents['cinematic:request']['path']>[number];
type At = { x: number; z: number };

/** Low and close, looking up at it: metres from where it stands. */
const PATHS: Record<GuardianForm, readonly { atMs: number; y: number; x?: number; distance: number; pitchDeg: number; yawDeg: number }[]> = {
	'old-stag': [
		{ atMs: 0, y: 2.2, distance: 9.2, pitchDeg: 4, yawDeg: -38 },
		{ atMs: 1450, y: 2.8, distance: 6.4, pitchDeg: -7, yawDeg: -26 },
		{ atMs: 2700, y: 2.4, distance: 7.8, pitchDeg: -3, yawDeg: -14 },
	],
	fawn: [
		{ atMs: 0, y: 2.2, distance: 8.2, pitchDeg: 3, yawDeg: 44 },
		{ atMs: 1250, y: 2.1, distance: 7.2, pitchDeg: -3, yawDeg: 40 },
		{ atMs: 2700, y: 1.5, distance: 4.9, pitchDeg: -1, yawDeg: 36 },
	],
	troll: [
		{ atMs: 0, x: 1.6, y: 0.9, distance: 7.6, pitchDeg: 8, yawDeg: -24 },
		{ atMs: 1000, x: 0.8, y: 2.3, distance: 8.4, pitchDeg: 1, yawDeg: -22 },
		{ atMs: 2600, x: 0, y: 1.9, distance: 6.2, pitchDeg: -7, yawDeg: -12 },
	],
};

export interface Entrance {
	form: GuardianForm;
	kind: EntranceKind;
	/** Where in the full shot it starts, and how long it runs from there before the camera leaves. */
	from: number;
	lasts: number;
}

/** Which entrance this heir gets, or none: they have met it, or it means them no harm. `memory` is from before this meeting. */
export function entranceFor(form: GuardianForm, memory: GuardianMemory, generation: number, still: boolean): Entrance | null {
	if (memory.met.includes(generation)) return null;
	const beats = ENTRANCE_BEATS[form];
	if (still) return { form, kind: 'still', from: beats.end, lasts: STILL_MS };
	// The fawn shares the stag's record: only a meeting after the stag fell was with the fawn.
	const slain = Math.max(0, ...(memory.deeds ?? []).filter((d) => d.outcome === 'slain').map((d) => d.generation));
	const known = memory.met.some((g) => form !== 'fawn' || g > slain);
	return known ? { form, kind: 'short', from: beats.short, lasts: beats.end - beats.short } : { form, kind: 'full', from: 0, lasts: beats.end };
}

/** What to ask of camera/ for it. */
export function entranceShot(e: Entrance, at: At): GameEvents['cinematic:request'] {
	const keys: Key[] = PATHS[e.form].map(({ atMs, x = 0, y, distance, pitchDeg, yawDeg }) => ({ atMs: atMs - e.from, focus: { x: at.x + x, y, z: at.z }, distance, pitchDeg, yawDeg }));
	const last = keys[keys.length - 1]!;
	const returns = e.kind === 'still' ? 0 : RETURN_MS;
	return { id: ENTRANCE_ID, focus: last.focus, distance: last.distance, pushMs: returns, holdMs: e.lasts - returns, skipAfterMs: SKIP_AFTER_MS, path: e.kind === 'still' ? [{ ...last, atMs: 0 }] : keys };
}

const unit = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const span = (ms: number, from: number, to: number) => smooth(unit((ms - from) / (to - from)));

/** The body for one moment of it. */
export interface EntrancePose {
	/** Metres off its spot, before it has reached it. */
	offset: { x: number; y: number; z: number };
	/** 0..1: folded down on its knees. */
	kneel: number;
	/** The neck's pitch, radians: down is positive. */
	pitch: number;
	/** The neck's turn, radians: towards the camera, which stands to one side. */
	turn: number;
	/** 0..1: the antlers and eyes blaze. */
	flare: number;
	/** The cool outline that says it will fight. */
	outline: boolean;
	/** The troll's body holds the pose of this state, `tell` of the way into it. */
	state: TrollState;
	tell: number;
	/** 0..1: the slain stag's shade behind its fawn. */
	shade: number;
}

/** The set round it for one moment. */
export interface EntranceSet {
	/** 0..1: how thick the mist is. */
	mist: number;
	/** 0..1: how far it has been blown apart. */
	part: number;
	/** 0..1: the light behind it. */
	halo: number;
	/** 0..1: how far the sun's shafts are kept off the picture. */
	clear: number;
	/** Milliseconds since it broke the water, or null. */
	splash: number | null;
	/** 0..1: the name is up. */
	title: number;
}

/** Everything on stage `ms` into the full shot. Past `end` it is the plain guardian on its spot. */
export function entranceAt(form: GuardianForm, ms: number): { pose: EntrancePose; set: EntranceSet } {
	const { strike, title, end } = ENTRANCE_BEATS[form];
	const after = span(ms, end, end + RETURN_MS * 0.7);
	const pose: EntrancePose = { offset: { x: 0, y: 0, z: 0 }, kneel: 0, pitch: 0, turn: 0, flare: 0, outline: ms >= end, state: 'guard', tell: 1, shade: 0 };
	const set: EntranceSet = { mist: 1 - after, part: span(ms, strike, end + 200), halo: 0, clear: 1 - span(ms, end + RETURN_MS - SHAFTS_MS, end + RETURN_MS), splash: null, title: span(ms, title, title + 200) * (1 - after) };
	if (form === 'troll') {
		const LEAP = 560;
		const u = unit((ms - LEAP) / (strike - LEAP));
		// Well under until then, or the club gives it away.
		pose.offset = ms < LEAP ? { x: 4.3, y: -8, z: -0.6 } : { x: 4.3 * (1 - u), y: -3.8 * (1 - u) + Math.sin(u * Math.PI) * 2.6, z: -0.6 * (1 - u) };
		// Club overhead all the way across, brought down on the boards as it lands, then it draws itself up.
		pose.state = ms < strike ? 'slam-tell' : ms < strike + 420 ? 'slam' : 'guard';
		set.splash = ms >= LEAP ? ms - LEAP : null;
		set.halo = 0.35 + 0.65 * span(ms, LEAP, strike);
		set.halo *= 1 - after;
		return { pose, set };
	}
	const fawn = form === 'fawn';
	pose.kneel = fawn ? 0 : 1 - span(ms, 150, 1250);
	// Down until it is nearly up, then thrown back past level at the strike, and lowered to look at the heir.
	const up = span(ms, fawn ? 700 : 650, strike);
	pose.pitch = (fawn ? 0.9 : 1.15) * (1 - up) - 0.2 * up * (1 - span(ms, strike + 100, strike + 700));
	// Out of its bow it looks into the camera with both ears up, and at the heir as the shot ends.
	if (fawn) pose.turn = FAWN_TURN * up * (1 - after);
	pose.flare = span(ms, strike - 200, strike) * (1 - 0.6 * span(ms, strike + 300, end)) * (1 - after);
	pose.shade = fawn ? span(ms, 0, 500) * (1 - span(ms, strike - 250, strike + 500)) : 0;
	set.halo = (0.4 + 0.6 * span(ms, 300, strike)) * (1 - after);
	return { pose, set };
}
