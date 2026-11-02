import type { KingdomSave, Stash } from '@core/kingdom';
import type { HeirLook, RoomId, Vec3 } from '@core/types';
import type { PropDef, RoomStateDef } from '../world/rooms';

/**
 * The grandfather's chest (D33), as pure rules: the first heir to reach a
 * `stash-chest` leaves the family blade in it, and it opens for that heir's
 * grandchild. Scene and timing live in stash-scene.ts and index.ts.
 */

/** What the first heir leaves behind. magic/ owns its effect. */
export const STASH_ITEM = 'ancestor-blade';
/** Generations until the stash opens: the grandchild of the heir who hid it. */
export const STASH_OPENS_AFTER = 2;

export type StashStatus = 'unclaimed' | 'locked' | 'ready' | 'opened';

export const stashIdFor = (roomId: RoomId, propId: string): string => `${roomId}:${propId}`;

export function stashProps(state: RoomStateDef | undefined): PropDef[] {
	return state?.props.filter((p) => p.kind === 'stash-chest') ?? [];
}

export function findStash(stashes: Stash[], roomId: RoomId, propId: string): Stash | undefined {
	return stashes.find((s) => s.id === stashIdFor(roomId, propId));
}

/** Where a stash stands for the heir of `generation`. */
export function stashStatus(stash: Stash | undefined, generation: number): StashStatus {
	if (!stash) return 'unclaimed';
	if (stash.opened) return 'opened';
	return generation >= stash.opensFrom ? 'ready' : 'locked';
}

/** The heir's look, or a stand-in from the seed for saves written before looks existed. */
export function heirLook(save: KingdomSave): HeirLook {
	return save.heir.look ?? { seed: (Math.imul(save.seed, 2654435761) + save.generation) >>> 0, age: 'adult', params: {} };
}

/** The stash the current heir leaves in `prop`. */
export function newStash(save: KingdomSave, roomId: RoomId, prop: PropDef): Stash {
	const position: Vec3 = { x: prop.x, y: 0, z: prop.z };
	return {
		id: stashIdFor(roomId, prop.id),
		roomId,
		propId: prop.id,
		itemId: STASH_ITEM,
		position,
		hiddenBy: { name: save.heir.name, generation: save.generation, look: heirLook(save) },
		opensFrom: save.generation + STASH_OPENS_AFTER,
		opened: false,
	};
}

/** Milestones of the opening, in ms from the press. The camera's push, hold and return add up to `end`. */
export const OPEN_TIMING = {
	pushMs: 900,
	holdMs: 3600,
	/** A press after this skips to the camera's return (the seal break skips the same way); the blade is still handed over. */
	skipAfterMs: 2000,
	/** The grandfather fades in behind the chest, holding the blade. */
	ancestorIn: [500, 1400],
	lidOpen: [1200, 1600],
	/** He lowers it into the chest... */
	place: [1500, 2400],
	/** ...and flickers out. */
	ancestorOut: [2400, 3000],
	/** The present heir lifts it out. */
	lift: [3000, 3900],
	/** It flares: item granted, heirloom chime. */
	glow: 3900,
	end: 5400,
} as const;

/** Milestones of the hiding, in ms from the moment the heir kneels. */
export const HIDE_TIMING = {
	pushMs: 600,
	holdMs: 1400,
	lidOpen: [150, 450],
	place: [300, 1300],
	lidClose: [1400, 1700],
	end: 2600,
} as const;

/** 0 before `range`, 1 after, smooth in between. */
export function phase(ms: number, [from, to]: readonly [number, number]): number {
	const t = Math.max(0, Math.min(1, (ms - from) / (to - from)));
	return t * t * (3 - 2 * t);
}

/** The opening at `ms`: how visible the grandfather is, where the blade is, how far the lid is open, how bright it glows. */
export function openFrame(ms: number): { ancestor: number; place: number; lift: number; lid: number; glow: number } {
	const T = OPEN_TIMING;
	const fadeIn = phase(ms, T.ancestorIn);
	const fadeOut = phase(ms, T.ancestorOut);
	// A flicker, not a fade: candle-like dips while he is there.
	const flicker = 0.82 + 0.18 * Math.sin(ms * 0.031) * Math.sin(ms * 0.017);
	const flare = ms >= T.glow ? 1 + 0.8 * Math.exp(-(ms - T.glow) / 250) : phase(ms, T.lift);
	return {
		ancestor: fadeIn * (1 - fadeOut) * flicker,
		place: phase(ms, T.place),
		lift: phase(ms, T.lift),
		lid: phase(ms, T.lidOpen),
		glow: flare,
	};
}

/** A point in the chest's frame (+z is the way it faces) to room coordinates. */
export function chestToRoom(prop: PropDef, local: Vec3): Vec3 {
	const r = prop.rotation ?? 0;
	const c = Math.cos(r);
	const s = Math.sin(r);
	return { x: prop.x + local.x * c + local.z * s, y: local.y, z: prop.z - local.x * s + local.z * c };
}

/**
 * The stage, in the chest's frame. The heir kneels at its right side, clear of
 * old-shrine's plinth, turned to the chest's front corner, and the grandfather
 * stands behind its left corner facing out, so the camera (to the south, low)
 * sees both faces, the heir's three-quarter on, and the blade between them (#173).
 */
export const STAGE = {
	kneel: { x: 1.15, y: 0, z: -0.15 },
	/** Where the kneeling heir looks: the chest's front edge, which turns their face towards the camera. */
	lookAt: { x: 0, y: 0, z: 1.1 },
	ancestor: { x: -0.7, y: 0.3, z: -0.75 },
	/** Look-at point for the close-up: between the two heads and the lid. */
	focus: { x: 0.15, y: 1.45, z: -0.4 },
	/**
	 * The art spike asked for heads near 120 px at 720p (about 2.5 m at fov 40). With
	 * #59's heir at 1.15x the standing grandfather's head leaves the top of that frame,
	 * so this sits at 3 m and looks a little higher: both heads in, about 90 px each.
	 */
	distance: 3,
} as const;

/** Unit facing from the kneel spot to `STAGE.lookAt`, in room coordinates. */
export function kneelFacing(prop: PropDef): Vec3 {
	const from = chestToRoom(prop, STAGE.kneel);
	const to = chestToRoom(prop, STAGE.lookAt);
	const dx = to.x - from.x;
	const dz = to.z - from.z;
	const l = Math.hypot(dx, dz) || 1;
	return { x: dx / l, y: 0, z: dz / l };
}
