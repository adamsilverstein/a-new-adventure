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

/** The heir's height, with room for a raised sword. */
const HEIR = 2;

/** Share of the half-screen the pair may use: the bar and the hearts are at the top, thumbs and the spell at the bottom. */
const TOP = 0.78;
const BOTTOM = 0.66;
const SIDE = 0.85;
/** Furthest the camera pulls out to fit both, as a share of its usual distance. */
export const WIDEST = 1.45;

/** How far north and south of the focus the picture reaches at `distance`: north for something `height` tall, south for feet. */
function reach(rig: CameraRig, distance: number, height: number): { north: number; south: number } {
	const p = (rig.pitchDeg * Math.PI) / 180;
	const tan = Math.tan((rig.fovDeg * Math.PI) / 360);
	const up = distance * Math.sin(p);
	const back = distance * Math.cos(p);
	return {
		north: (up - height) / Math.tan(p - Math.atan(TOP * tan)) - back,
		south: back - up / Math.tan(p + Math.atan(BOTTOM * tan)),
	};
}

/**
 * The framing for a fight with a guardian (#635): the usual one round `focus`, moved as little as
 * it takes to have the whole of both in the picture, and pulled out (to `WIDEST`) only once they
 * are too far apart for that. The heir comes first: past the widest, it is the guardian that is cut.
 */
export function frameDuel(focus: Vec2, heir: Vec2, foe: Foe, rig: CameraRig, aspect: number): Vec2 & { distance: number } {
	const bounds = (distance: number, at: Vec2, height: number) => {
		const { north, south } = reach(rig, distance, height);
		return { least: at.z - south, most: at.z + north };
	};
	/** Metres to spare between the furthest north and the furthest south the focus may be; negative when the two don't fit. */
	const spare = (distance: number) => {
		const a = bounds(distance, heir, HEIR);
		const b = bounds(distance, foe, foe.height);
		return Math.min(a.most, b.most) - Math.max(a.least, b.least);
	};
	const part = Math.min(1, Math.max(0, (DUEL_FADE - Math.hypot(foe.x - heir.x, foe.z - heir.z)) / (DUEL_FADE - DUEL_RANGE)));
	if (part === 0) return { x: focus.x, z: focus.z, distance: rig.distance };
	const usual = spare(rig.distance);
	// Every reach grows in step with the distance, so where the spare turns 0 lies on a line.
	const k = usual >= 0 ? 0 : Math.min(1, usual / (usual - spare(rig.distance * WIDEST)));
	const distance = rig.distance * (1 + (WIDEST - 1) * k);
	let { x, z } = focus;
	// The heir's bounds last, so they win.
	for (const b of [bounds(distance, foe, foe.height), bounds(distance, heir, HEIR)]) z = Math.max(b.least, Math.min(b.most, z));
	const across = Math.tan((rig.fovDeg * Math.PI) / 360) * distance * aspect * SIDE;
	const gap = across - foe.half;
	x = Math.max(Math.min(x, foe.x + gap), foe.x - gap);
	x = Math.max(Math.min(x, heir.x + across - 1), heir.x - across + 1);
	return { x: focus.x + (x - focus.x) * part, z: focus.z + (z - focus.z) * part, distance: rig.distance + (distance - rig.distance) * part };
}
