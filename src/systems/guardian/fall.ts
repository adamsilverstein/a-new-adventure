import type { GameEvents } from '@core/events';
import type { GuardianMemory } from '@core/kingdom';
import type { Arena } from './arena';
import type { EntranceKind } from './entrance';
import type { GuardianForm } from './tuning';

/**
 * How a slain guardian goes down (#637), as pure timing: one low shot, with no words on the screen until it lies
 * still. views.ts and troll-kit-body.ts wear the pose, camera/ flies the path and bloom.ts grows the flowers.
 */
export const FALL_ID = 'guardian-fall';

/** Seconds into the fall: the body hits the ground, and the last of it (a head) comes to rest. */
export const FALL_BEATS = { deer: { land: 1.15, down: 2.35 }, troll: { land: 1.3, down: 2.5 } } as const;
export const fallBeats = (form: GuardianForm) => FALL_BEATS[form === 'troll' ? 'troll' : 'deer'];

/** Milliseconds of it before the camera leaves. A family that has seen one fall gets the fall, and not the long look after it. */
const LASTS: Record<EntranceKind, number> = { full: 4400, short: 2900, still: 1900 };
const RETURN_MS = 750;
const SKIP_AFTER_MS = 350;

const unit = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v));

/** Its eyes fall shut as its head comes to rest. */
const lidsAt = (t: number, down: number): number => smooth((t - down + 0.5) / 0.6);

/** A deer: its forelegs give, it goes over with its head still up, and the head follows last. `t` in seconds, the rest 0..1. */
export function fallAt(t: number): { kneel: number; raise: number; roll: number; down: number; breath: number; light: number; lids: number } {
	const { land, down } = FALL_BEATS.deer;
	return {
		// Down on its knees, then the legs come loose as it lies.
		kneel: 1 - 0.62 * smooth((t - 0.8) / 0.7),
		raise: smooth(t / 0.5),
		roll: unit((t - 0.55) / (land - 0.55)) ** 2 - Math.sin(unit((t - land) / 0.25) * Math.PI) * 0.03,
		// Slowly, then all at once.
		down: unit((t - land - 0.15) / (down - land - 0.15)) ** 2.2,
		breath: smooth((t - land) / 0.4) * 0.5 + smooth((t - down - 0.2) / 1.2) * 0.5,
		light: 1 - smooth((t - 1.5) / 1.5),
		lids: lidsAt(t, down),
	};
}

/** The troll: it slumps where it sits, tips slowly over on to its back, its arms come down after it, and its head rolls to one side. */
export function trollFallAt(t: number): { slump: number; over: number; arms: number; head: number; lids: number } {
	const { land, down } = FALL_BEATS.troll;
	const over = unit((t - 0.5) / (land - 0.5)) ** 2.4;
	return {
		slump: smooth(t / 0.45) * (1 - over),
		over: over - Math.sin(unit((t - land) / 0.3) * Math.PI) * 0.05,
		arms: unit((t - land + 0.15) / 0.45) ** 2,
		head: smooth((t - land - 0.3) / (down - land - 0.3)),
		lids: lidsAt(t, down),
	};
}

/** Which shot this heir gets. `memory` is from before this fall. */
export function fallKind(form: GuardianForm, memory: GuardianMemory, still: boolean): EntranceKind {
	if (still) return 'still';
	const slain = (memory.deeds ?? []).filter((d) => d.outcome === 'slain').length;
	// The first of them was the stag.
	return slain > (form === 'fawn' ? 1 : 0) ? 'short' : 'full';
}

type At = { x: number; z: number };

/** Which way a deer goes over: 1 to its right, as `LIES` has it, or -1 to its left. */
export type Side = 1 | -1;

/** Away from the heir, so they stand before its face and not in among its antlers. The troll goes straight back. */
export const fallSide = (form: GuardianForm, at: At, f: At, heir: At | null): Side =>
	form !== 'troll' && heir && (heir.x - at.x) * f.z - (heir.z - at.z) * f.x < 0 ? -1 : 1;

/** Where its body ends up round the spot it fell from, in its own frame: the middle, and half its width and length. */
export const LIES: Record<GuardianForm, { x: number; z: number; w: number; l: number }> = {
	'old-stag': { x: -1.15, z: 0.45, w: 0.95, l: 1.85 },
	fawn: { x: -0.7, z: 0.2, w: 0.6, l: 1.1 },
	troll: { x: 0, z: -1.4, w: 1.3, l: 1.7 },
};

/** A point of its own frame in the room. `f` is the way it faced. */
const inRoom = (at: At, f: At, x: number, z: number): At => ({ x: at.x + f.z * x + f.x * z, z: at.z - f.x * x + f.z * z });

export const lyingAt = (form: GuardianForm, at: At, f: At, side: Side = 1): At => inRoom(at, f, LIES[form].x * side, LIES[form].z);

/** Whether a spot, in metres from its middle, is under the body. */
export function underBody(form: GuardianForm, f: At, dx: number, dz: number): boolean {
	const { w, l } = LIES[form];
	return Math.abs(dx * f.z - dz * f.x) < w && Math.abs(dx * f.x + dz * f.z) < l;
}

/** The side it looks best from, in its own frame: a deer from before its legs and face, the troll from beside it. */
const BEST: Record<GuardianForm, readonly At[]> = {
	'old-stag': [{ x: 0.85, z: 0.53 }],
	fawn: [{ x: 0.85, z: 0.53 }],
	troll: [{ x: 0.9, z: 0.43 }, { x: -0.9, z: 0.43 }],
};

/** Degrees round from due south to look from: a good side of it, with no tree, and not the heir's back, in the way. */
export function fallYaw(form: GuardianForm, at: At, f: At, heir: At | null, arena: Arena, distance: number, side: Side = 1): number {
	const mid = lyingAt(form, at, f, side);
	let best = 0;
	let most = -Infinity;
	for (let yaw = -70; yaw <= 70; yaw += 10) {
		const a = (yaw * Math.PI) / 180;
		const [dx, dz] = [Math.sin(a), Math.cos(a)];
		let score = Math.max(...BEST[form].map((b) => (f.z * b.x * side + f.x * b.z) * dx + (f.z * b.z - f.x * b.x * side) * dz)) - Math.abs(yaw) / 400;
		for (const b of arena.boxes) {
			// The nearest the line of sight comes to the middle of it.
			const [bx, bz] = [(b.minX + b.maxX) / 2 - mid.x, (b.minZ + b.maxZ) / 2 - mid.z];
			const along = Math.min(distance, Math.max(0, bx * dx + bz * dz));
			if (along > 0.5 && Math.hypot(bx - dx * along, bz - dz * along) < (b.maxX - b.minX) / 2 + 1) score -= 0.8;
		}
		if (heir) {
			const [hx, hz] = [heir.x - mid.x, heir.z - mid.z];
			const along = hx * dx + hz * dz;
			if (along > 0 && Math.abs(hx * dz - hz * dx) < 1.4) score -= 1.6;
		}
		if (score > most) [most, best] = [score, yaw];
	}
	return best;
}

/** Metres its body reaches to either side of the middle of the shot, and the most the shot moves off it to hold the heir as well. */
const REACH = 1.9;
const ASIDE = 1.3;

const CLOSE: Record<GuardianForm, number> = { 'old-stag': 7, fawn: 5, troll: 8.2 };

/** What to ask of camera/ for it, and how long until the camera leaves. */
export function fallShot(form: GuardianForm, kind: EntranceKind, at: At, f: At, heir: At | null, arena: Arena, side: Side = 1): GameEvents['cinematic:request'] {
	const mid = lyingAt(form, at, f, side);
	const near = CLOSE[form];
	const yawDeg = fallYaw(form, at, f, heir, arena, near, side);
	const a = (yawDeg * Math.PI) / 180;
	const [across, down] = [Math.cos(a), -Math.sin(a)];
	const off = heir ? (heir.x - mid.x) * across + (heir.z - mid.z) * down : 0;
	// Halfway between the far end of the body and the heir, once they stand clear of it.
	const aside = Math.sign(off) * Math.min(ASIDE, Math.max(0, (Math.abs(off) + 0.5 - REACH) / 2));
	const middle = { x: mid.x + across * aside, z: mid.z + down * aside };
	// Straight in, never round: a turn would bring trees into the way that were not.
	const key = (atMs: number, y: number, distance: number, pitchDeg: number) => ({ atMs, focus: { x: middle.x, y, z: middle.z }, distance, pitchDeg, yawDeg });
	const last = key(LASTS.full, 0.75, near * 0.9, 12);
	const path = kind === 'still' ? [{ ...last, atMs: 0 }] : [key(0, 1.5, near * 1.3, 9), key(fallBeats(form).land * 1000, 0.9, near * 1.05, 10), last];
	const returns = kind === 'still' ? 0 : RETURN_MS;
	return { id: FALL_ID, focus: last.focus, distance: last.distance, pushMs: returns, holdMs: LASTS[kind] - returns, skipAfterMs: SKIP_AFTER_MS, path };
}

export const fallLasts = (kind: EntranceKind): number => LASTS[kind];
