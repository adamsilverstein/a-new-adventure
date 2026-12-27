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

/** Which way it goes over: 1 as `LIES` has it (a deer to its right, the troll's head rolled to its left), or -1 the other way. */
export type Side = 1 | -1;

/** Where its body ends up round the spot it fell from, in its own frame: the middle, and half its width and length. */
export const LIES: Record<GuardianForm, { x: number; z: number; w: number; l: number }> = {
	'old-stag': { x: -1.15, z: 0.45, w: 0.95, l: 1.85 },
	fawn: { x: -0.7, z: 0.2, w: 0.6, l: 1.1 },
	troll: { x: 0, z: -1.4, w: 1.3, l: 1.7 },
};

/** Where its face ends up, and the room its antlers take, in the same frame. */
const HEADS: Record<GuardianForm, { face: At; crown: At & { r: number } }> = {
	'old-stag': { face: { x: -1.2, z: 2.1 }, crown: { x: -1.9, z: 1.8, r: 1 } },
	fawn: { face: { x: -0.7, z: 1.3 }, crown: { x: -0.8, z: 1.3, r: 0.35 } },
	troll: { face: { x: 0, z: -2.6 }, crown: { x: 0, z: -2.6, r: 0.7 } },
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
const BEST: Record<GuardianForm, At> = { 'old-stag': { x: 0.85, z: 0.53 }, fawn: { x: 0.85, z: 0.53 }, troll: { x: 0.9, z: 0.43 } };

/** Whether its face shows to someone out along (`x`, `z`) in that frame: its head nearer them than its hips, or as near. */
const showsFace = (form: GuardianForm, { x, z }: At): boolean => (form === 'troll' ? x > 0.5 && z < 0.05 : x > 0.1 && z > -0.17);

/** The camera stays this many degrees from due south, as the rooms are built to be seen from there. */
const MOST_YAW = 70;
const CLOSE: Record<GuardianForm, number> = { 'old-stag': 7, fawn: 5, troll: 8.2 };
/** How close it comes by the end, against `CLOSE`. */
const PUSH = 0.9;
/** Metres its body reaches to either side of the middle of the shot, and the most the shot moves off it to hold the heir as well. */
const REACH = 1.9;
const ASIDE = 1.3;
const WIDE = 16 / 9;
/** Half the picture's width at a metre away: camera/'s 40 degrees, at 16:9. */
const HALF_WIDE = Math.tan((20 * Math.PI) / 180) * WIDE;

/** How a body comes to lie, and where it is looked at from. */
export interface Fall {
	side: Side;
	/** The way it faces once down: it turns as it goes over, so that its face is to the camera. */
	f: At;
	/** Degrees round from due south. */
	yawDeg: number;
}

/** The middle of the shot: the body's, moved towards the heir once they stand clear of it. */
function middleOf(mid: At, yawDeg: number, heir: At | null): At {
	const a = (yawDeg * Math.PI) / 180;
	const [ax, az] = [Math.cos(a), -Math.sin(a)];
	const off = heir ? (heir.x - mid.x) * ax + (heir.z - mid.z) * az : 0;
	// Halfway between the far end of the body and the heir.
	const aside = Math.sign(off) * Math.min(ASIDE, Math.max(0, (Math.abs(off) + 0.5 - REACH) / 2));
	return { x: mid.x + ax * aside, z: mid.z + az * aside };
}

/** The share of the picture's height the dark bands leave. */
const BANDS = 0.82;
/** The end of the shot: what it looks at, metres up, and degrees down. */
const END = { y: 0.75, pitchDeg: 12 };

/** Where a spot on the ground is at the end of the shot, from its middle: 1 is the edge of the picture across, and the edge of the dark band down. */
export function inShot(form: GuardianForm, at: At, { side, f, yawDeg }: Fall, heir: At | null, p: At): { across: number; down: number } {
	const { x, z } = middleOf(lyingAt(form, at, f, side), yawDeg, heir);
	const a = (yawDeg * Math.PI) / 180;
	const [dx, dz] = [p.x - x, p.z - z];
	const [near, pitch] = [CLOSE[form] * PUSH, (END.pitchDeg * Math.PI) / 180];
	const flat = near * Math.cos(pitch) - (dx * Math.sin(a) + dz * Math.cos(a));
	const low = END.y + near * Math.sin(pitch);
	const depth = flat * Math.cos(pitch) + low * Math.sin(pitch);
	if (flat < 0.5) return { across: Infinity, down: Infinity };
	return { across: (dx * Math.cos(a) - dz * Math.sin(a)) / (depth * HALF_WIDE), down: (low * Math.cos(pitch) - flat * Math.sin(pitch)) / ((depth * HALF_WIDE) / WIDE) / BANDS };
}

/**
 * How it goes down: the least turn that shows its face from the south side, with no tree in the way and the heir
 * whole in the picture, clear of the body.
 */
export function planFall(form: GuardianForm, at: At, facing: At, heir: At | null, arena: Arena): Fall {
	const from = Math.atan2(facing.x, facing.z);
	const near = CLOSE[form] * PUSH;
	// He goes straight back, along his deck, unless there is no other way.
	const stiff = form === 'troll' ? 60 : 150;
	let best: Fall = { side: 1, f: facing, yawDeg: 0 };
	let most = -Infinity;
	for (const side of [1, -1] as const) {
		for (let turn = -180; turn < 180; turn += 10) {
			const a = from + (turn * Math.PI) / 180;
			const f = turn === 0 ? facing : { x: Math.sin(a), z: Math.cos(a) };
			const spot = ({ x, z }: At) => inRoom(at, f, x * side, z);
			const mid = spot(LIES[form]);
			const { crown } = HEADS[form];
			const head = spot(crown);
			let lies = -Math.abs(turn) / stiff;
			for (const p of [mid, head, spot({ x: LIES[form].x, z: LIES[form].z - LIES[form].l * 0.8 })]) {
				if (arena.boxes.some((b) => p.x > b.minX - 0.3 && p.x < b.maxX + 0.3 && p.z > b.minZ - 0.3 && p.z < b.maxZ + 0.3)) lies -= 0.6;
				// Off the side of the deck is water; past its end is the bank.
				const { bounds: b } = arena;
				if (b && (Math.abs(p.x - b.x) > b.w / 2 - 0.5 || Math.abs(p.z - b.z) > b.d / 2 + 1.5)) lies -= 0.8;
			}
			if (heir && (underBody(form, f, heir.x - mid.x, heir.z - mid.z) || Math.hypot(heir.x - head.x, heir.z - head.z) < crown.r + 0.4)) lies -= 2;
			if (lies <= most - 1) continue;
			for (let yawDeg = -MOST_YAW; yawDeg <= MOST_YAW; yawDeg += 10) {
				const y = (yawDeg * Math.PI) / 180;
				const [dx, dz] = [Math.sin(y), Math.cos(y)];
				const seen = { x: (dx * f.z - dz * f.x) * side, z: dx * f.x + dz * f.z };
				if (!showsFace(form, seen)) continue;
				let score = lies + seen.x * BEST[form].x + seen.z * BEST[form].z - Math.abs(yawDeg) / 400;
				// Round a deck they are water, which hides nothing.
				for (const b of arena.bounds ? [] : arena.boxes) {
					// The nearest the line of sight comes to the middle of it.
					const [bx, bz] = [(b.minX + b.maxX) / 2 - mid.x, (b.minZ + b.maxZ) / 2 - mid.z];
					const along = Math.min(near, Math.max(0, bx * dx + bz * dz));
					if (along > 0.5 && Math.hypot(bx - dx * along, bz - dz * along) < (b.maxX - b.minX) / 2 + 1) score -= 0.8;
				}
				if (heir) {
					/** How far a spot is nearer the camera than the heir, and to the side of them. */
					const past = (p: At) => [(p.x - heir.x) * dx + (p.z - heir.z) * dz, Math.abs((p.x - heir.x) * dz - (p.z - heir.z) * dx)] as const;
					const [ahead, beside] = past(mid);
					if (ahead < 0 && beside < 1.4) score -= 1.6;
					// Behind the body they are lost up to the waist.
					const along = Math.abs(dz * f.x - dx * f.z);
					if (ahead > 0 && beside < along * LIES[form].l + Math.sqrt(1 - along ** 2) * LIES[form].w) score -= 0.9;
					const [over, by] = past(head);
					if (over > 0 && by < crown.r + 0.3) score -= 1.2;
					if (over < 0 && by < 0.8) score -= 1.6;
					const { across, down } = inShot(form, at, { side, f, yawDeg }, heir, heir);
					if (Math.abs(across) > 0.85) score -= 3;
					if (down > 0.92) score -= 3;
				}
				if (score > most) [most, best] = [score, { side, f, yawDeg }];
			}
		}
	}
	return best;
}

/** What to ask of camera/ for it, and how long until the camera leaves. A picture narrower than 16:9 is taken from further off, so it holds as much. */
export function fallShot(form: GuardianForm, kind: EntranceKind, at: At, fall: Fall, heir: At | null, aspect = WIDE): GameEvents['cinematic:request'] {
	const { yawDeg } = fall;
	const { x, z } = middleOf(lyingAt(form, at, fall.f, fall.side), yawDeg, heir);
	const near = CLOSE[form] * Math.max(1, WIDE / aspect);
	// Straight in, never round: a turn would bring trees into the way that were not.
	const key = (atMs: number, y: number, distance: number, pitchDeg: number) => ({ atMs, focus: { x, y, z }, distance, pitchDeg, yawDeg });
	const last = key(LASTS.full, END.y, near * PUSH, END.pitchDeg);
	const path = kind === 'still' ? [{ ...last, atMs: 0 }] : [key(0, 1.5, near * 1.3, 9), key(fallBeats(form).land * 1000, 0.9, near * 1.05, 10), last];
	const returns = kind === 'still' ? 0 : RETURN_MS;
	return { id: FALL_ID, focus: last.focus, distance: last.distance, pushMs: returns, holdMs: LASTS[kind] - returns, skipAfterMs: SKIP_AFTER_MS, path };
}

/** The way it faces `t` seconds in, as an angle from +z: round by the shorter way, and done as it hits the ground. */
export function turnAt(form: GuardianForm, from: At, to: At, t: number): number {
	const a = Math.atan2(from.x, from.z);
	const by = Math.atan2(to.x * from.z - to.z * from.x, to.x * from.x + to.z * from.z);
	return a + by * smooth((t - 0.2) / (fallBeats(form).land - 0.2));
}

export const fallLasts = (kind: EntranceKind): number => LASTS[kind];
