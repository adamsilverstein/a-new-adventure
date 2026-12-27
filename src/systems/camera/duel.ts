import type { Vec2 } from '@core/types';
import type { CameraRig } from './framing';

/** What the picture has to hold beside the heir: a guardian, by where it stands and how tall it is. */
export interface Foe extends Vec2 {
	height: number;
	/** Half its width, metres: antlers and all. */
	half: number;
}

/** How tall and how wide each guardian stands, by its form (the damageable's subkind). */
export const FOE_SIZE: Record<string, { height: number; half: number }> = {
	'old-stag': { height: 3.9, half: 1.4 },
	fawn: { height: 2.7, half: 0.9 },
	troll: { height: 3.6, half: 1.6 },
};

/**
 * Up to `DUEL_RANGE` metres from the heir a guardian is wholly part of the picture, and from `DUEL_FADE` on not at all,
 * as the troll is seen from the bridge's far end. In between the framing fades, so no step swings the camera.
 */
export const DUEL_RANGE = 13;
export const DUEL_FADE = 19;
/**
 * Where they don't both fit however far it pulls out, the framing holds on for `UNFIT_GRACE` metres, with only the tips
 * of the guardian cut off, and is gone `UNFIT_FADE` later: one half in the picture tells less than an heir in the middle of it.
 */
const UNFIT_GRACE = 1.5;
const UNFIT_FADE = 5;

/** The heir's height, with room for a raised sword. */
const HEIR = 2;

/** The part of the screen that is free for the heir, as shares of the half-screen from its middle to each side. */
export interface Clear {
	top: number;
	bottom: number;
	left: number;
	right: number;
	/** Beside the thumbs' places, for an heir whose feet are lower than `below` (from the middle down, minus up). Above that the sides are free. */
	thumbs: { left: number; right: number; below: number };
	/** Beside the menu buttons in the top left corner, for an heir whose head is higher than `above`. */
	menu: { left: number; above: number };
}

/** Where the framing wants them with nothing in the way: the bar and the hearts are at the top, thumbs and the spell at the bottom. */
const CLEAR: Clear = { top: 0.78, bottom: 0.66, left: 0.85, right: 0.85, thumbs: { left: 0.85, right: 0.85, below: 1 }, menu: { left: 0.85, above: 1 } };
/** How far short of the thumbs' places or the menu buttons the sides begin to close in, as a share of the half-screen: running past them moves the picture aside gently. */
const CLOSES_OVER = 0.4;
/** What the framing leaves between the heir and the edge of that, so a step doesn't put them on it. */
const SPARE = 0.04;
/** The furthest the clear part ever reaches: with no box nearer, the framing has its usual room. */
export const OPEN: Clear = { top: CLEAR.top + SPARE, bottom: CLEAR.bottom + SPARE, left: CLEAR.left + SPARE, right: CLEAR.right + SPARE, thumbs: { left: CLEAR.left + SPARE, right: CLEAR.right + SPARE, below: 1 }, menu: { left: CLEAR.left + SPARE, above: 1 } };
/** Half the heir's width, metres, with an arm out. */
const HEIR_HALF = 0.6;

/** Furthest the camera pulls out to fit both, as a share of its usual distance. */
export const WIDEST = 1.45;

const tanHalf = (rig: CameraRig) => Math.tan((rig.fovDeg * Math.PI) / 360);

/** How far north and south of the focus the picture reaches at `distance`: north for something `height` tall, south for feet. */
function reach(rig: CameraRig, distance: number, height: number, { top, bottom }: Clear): { north: number; south: number } {
	const p = (rig.pitchDeg * Math.PI) / 180;
	const tan = tanHalf(rig);
	const up = distance * Math.sin(p);
	const back = distance * Math.cos(p);
	return {
		north: (up - height) / Math.tan(p - Math.atan(top * tan)) - back,
		south: back - up / Math.tan(p + Math.atan(bottom * tan)),
	};
}

const within = (v: number, least: number, most: number) => Math.max(least, Math.min(most, v));

/** Where the focus may be, west to east, to have the heir clear at `distance` with the focus at `z`. */
function heirAcross(heir: Vec2, z: number, distance: number, rig: CameraRig, aspect: number, clear: Clear): { least: number; most: number } {
	const p = (rig.pitchDeg * Math.PI) / 180;
	// The head is nearer the camera than the feet, so it is the first to go off the side.
	const tan = tanHalf(rig);
	const depth = distance - (heir.z - z) * Math.cos(p) - HEIR * Math.sin(p);
	const half = tan * aspect * depth;
	// How low on the screen their feet are, and how high their head.
	const low = ((heir.z - z) * Math.sin(p)) / (tan * (distance - (heir.z - z) * Math.cos(p)));
	const high = (HEIR * Math.cos(p) - (heir.z - z) * Math.sin(p)) / (tan * depth);
	const { thumbs, menu } = clear;
	const closed = within((low - thumbs.below) / CLOSES_OVER + 1, 0, 1);
	const closedUp = within((high - menu.above) / CLOSES_OVER + 1, 0, 1);
	const left = clear.left + Math.min((thumbs.left - clear.left) * closed, (menu.left - clear.left) * closedUp);
	const right = clear.right + (thumbs.right - clear.right) * closed;
	return { least: heir.x + HEIR_HALF - right * half, most: heir.x - HEIR_HALF + left * half };
}

/** `within`, but slowing over the last `soft` metres before a limit instead of stopping dead at it. */
function eased(v: number, least: number, most: number, soft: number): number {
	const over = Math.min(soft, (most - least) / 4);
	if (over <= 0) return within(v, least, most);
	if (v > most - over) return most - over * Math.exp((most - over - v) / over);
	if (v < least + over) return least + over * Math.exp((v - least - over) / over);
	return v;
}

/**
 * `focus` moved as little as it takes to have the whole of the heir in the clear part of the screen.
 * With `soft` metres it begins that much sooner and gently, so an heir on the run is taken up without a jolt.
 */
export function holdHeir(focus: Vec2, heir: Vec2, distance: number, rig: CameraRig, aspect: number, clear: Clear, soft = 0): Vec2 {
	const { north, south } = reach(rig, distance, HEIR, clear);
	const z = eased(focus.z, heir.z - south, heir.z + north, soft);
	const { least, most } = heirAcross(heir, z, distance, rig, aspect, clear);
	return { x: eased(focus.x, least, most, soft), z };
}

/**
 * The framing for a fight with a guardian (#635): the usual one round `focus`, moved as little as
 * it takes to have the whole of both in the picture, and pulled out (to `WIDEST`) only once they
 * are too far apart for that. The heir comes first (#651): they stay in the `clear` part of the
 * screen however far off the guardian is, and once the two can't both fit it goes back to them.
 */
export function frameDuel(focus: Vec2, heir: Vec2, foe: Foe, rig: CameraRig, aspect: number, clear: Clear = OPEN): Vec2 & { distance: number } {
	const { thumbs, menu } = clear;
	const room = {
		top: clear.top - SPARE, bottom: clear.bottom - SPARE, left: clear.left - SPARE, right: clear.right - SPARE,
		thumbs: { left: thumbs.left - SPARE, right: thumbs.right - SPARE, below: thumbs.below - SPARE },
		menu: { left: menu.left - SPARE, above: menu.above - SPARE },
	};
	const bounds = (distance: number, at: Vec2, height: number, side: Clear) => {
		const { north, south } = reach(rig, distance, height, side);
		return { least: at.z - south, most: at.z + north };
	};
	/** Metres to spare between the furthest north and the furthest south the focus may be; negative when the two don't fit. */
	const spare = (distance: number) => {
		const a = bounds(distance, heir, HEIR, room);
		const b = bounds(distance, foe, foe.height, CLEAR);
		return Math.min(a.most, b.most) - Math.max(a.least, b.least);
	};
	const usual = spare(rig.distance);
	const widest = spare(rig.distance * WIDEST);
	// Every reach grows in step with the distance, so where the spare turns 0 lies on a line.
	const k = usual >= 0 ? 0 : Math.min(1, usual / (usual - widest));
	const distance = rig.distance * (1 + (WIDEST - 1) * k);
	let { x, z } = focus;
	const f = bounds(distance, foe, foe.height, CLEAR);
	const h = bounds(distance, heir, HEIR, room);
	// The heir's bounds last, so they win.
	z = within(within(z, f.least, f.most), h.least, h.most);
	const gap = tanHalf(rig) * distance * aspect * CLEAR.left - foe.half;
	const side = heirAcross(heir, z, distance, rig, aspect, room);
	x = within(within(x, foe.x - gap, foe.x + gap), side.least, side.most);
	const unfit = Math.max(0, -widest, foe.x - gap - side.most, side.least - foe.x - gap);
	const apart = Math.hypot(foe.x - heir.x, foe.z - heir.z);
	const part = Math.min(within((DUEL_FADE - apart) / (DUEL_FADE - DUEL_RANGE), 0, 1), within(1 - (unfit - UNFIT_GRACE) / UNFIT_FADE, 0, 1));
	const at = { x: focus.x + (x - focus.x) * part, z: focus.z + (z - focus.z) * part, distance: rig.distance + (distance - rig.distance) * part };
	return { ...holdHeir(at, heir, at.distance, rig, aspect, room), distance: at.distance };
}
