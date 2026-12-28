import { type FieldLayout, finish, type GroundField, workField } from '@art/kit/living/field';
import type { Clippings } from '@art/kit/living/clippings';
import { grass, GRASS_SHARE } from '@art/kit/living/grass';
import { type GroundLook, type LaidGround, layGround, livingBanks, livingGround } from '@art/kit/living/ground';
import type { Shore, ShoreLine } from '@art/kit/living/shore';
import { Trample } from '@art/kit/living/trample';
import { Group } from 'three';
import { arrivalPoint, doorPosition, type Rect } from './geometry';
import type { BlockDef, RoomDef, RoomStateDef } from './rooms';

/**
 * The living floor of an outdoor room (#578): reads the room's data into a
 * layout for the ground kit. Visual only: colliders, gaps and pits stay
 * exactly as build.ts makes them.
 */

export interface LivingInput {
	def: RoomDef;
	state: RoomStateDef;
	look: GroundLook;
	seed: number;
	/** What the floor is cut out for. */
	cut: readonly Rect[];
	/** How the ground gives out round each of those. */
	shores: readonly Shore[];
	/** A river room: its holes are water, with wet banks. */
	wet: boolean;
	/** Decks that aren't `plank` blocks: the troll's bridge. */
	decks: readonly Rect[];
	/** Waystones, which are not room data. */
	stones: readonly { x: number; z: number }[];
	sills: readonly Rect[];
}

/** Blocks low enough to step over read as laid boards or steps, not as something to walk round. */
const LOW = 0.35;

/** The room's data as the ground kit wants it. Pure, so it can be tested without a renderer. */
export function livingLayout({ def, state, seed, wet, decks, stones }: LivingInput): FieldLayout {
	const of = (...kinds: BlockDef['kind'][]) => state.blocks.filter((b) => kinds.includes(b.kind));
	const low = of('platform').filter((b) => (b.h ?? 0.6) <= LOW);
	const solids: Rect[] = of('wall', 'pillar', 'platform', 'rubble', 'tree').filter((b) => !low.includes(b));
	for (const p of state.props) if (p.kind === 'house') solids.push({ x: p.x, z: p.z, w: 9, d: 6 });
	const blocked = new Set(state.blockedDoors ?? []);
	const worn = state.blocks.filter((b) => /fire|well|tent|stall|bench/.test(b.id ?? '')).map((b) => ({ x: b.x, z: b.z + b.d * 0.3, r: Math.max(b.w, b.d) * 0.5 + 0.5 }));
	const stops = [def.spawn, ...state.props.filter((p) => ['chest', 'inherited-chest', 'bank', 'shrine', 'seal-stone'].includes(p.kind)).map((p) => ({ x: p.x, z: p.z + 0.9 }))];
	return {
		w: def.size.width,
		d: def.size.depth,
		seed,
		exits: def.doors.map((door) => ({ ...arrivalPoint(def, door), door: doorPosition(def, door), use: blocked.has(door.id) ? 0.62 : 1 })),
		stops,
		solids,
		trees: of('tree'),
		holes: of('gap'),
		shallows: of('water'),
		decks: [...of('plank'), ...low, ...decks],
		worn,
		clear: [
			...state.props.filter((p) => p.kind !== 'house').map((p) => ({ x: p.x, z: p.z, r: 0.75 })),
			...stones.map((p) => ({ x: p.x, z: p.z, r: 0.9 })),
			...(state.npcs ?? []).map((p) => ({ x: p.x, z: p.z, r: 0.45 })),
			...def.doors.map((door) => ({ ...arrivalPoint(def, door), r: 1.3 })),
			...(def.tellBoard ? [{ ...def.tellBoard, r: 0.4 }] : []),
		],
		wet,
	};
}

/** Seconds of extra room a warning keeps after its attack lands. */
const TELL_LINGER = 0.25;
/** Radius cleared round a wind-up, metres: past the widest ring an enemy or a guardian draws, and past the blades in front that would stand over it. */
const TELL_RADIUS = { enemy: 3.1, guardian: 4.2 } as const;
/** Cleared past the ring where a blow is about to land. */
const LANDING_MARGIN = 0.6;
/** Height left on cut grass, as a share. */
const STUBBLE = 0.2;
/** What a swing mows: this far either side of its direction, radians, and out to this many times its radius from the heir, as its crescent is drawn. */
const SWING = { half: 1.3, reach: 1.5 } as const;
/** Milliseconds a frame spends growing a new room's grass, so walking in costs no long frame. */
const GROW_MS = 1.5;

type Point = { x: number; z: number };

/** Someone in the grass. `aim`: the ring where their blow will land, when that isn't round themselves. */
export interface Body extends Point {
	r: number;
	vx: number;
	vz: number;
	aim: (Point & { r: number }) | null;
}

export interface Living {
	group: Group;
	/** Where the ground is drawn to end, round water and pits. */
	shore: readonly ShoreLine[];
	/** Shallows reaching in over deep water: corners of facets, for the river's own water. */
	ford: Float32Array;
	/** Once a frame: whoever is standing or moving in the grass now, the heir first. `gameDt` is game time, which slows and stops while `dt` runs on: warnings last as long as the wind-ups they are for. */
	step(dt: number, gameDt: number, bodies: readonly Body[]): void;
	/** A blade went round in front of `from`: mow what stands there and throw it along the swing. */
	slash(from: Point, r: number, dir: Point): void;
	/** The heir dashed from `from` to `at` since the last frame: lay the grass down along the way. */
	dash(from: Point, at: Point, dir: Point): void;
	/** A blow or a burst: everything leans away from it. */
	blast(at: Point, r: number, strength: number): void;
	/** Burnt off by a spell. */
	burn(at: Point, r: number): void;
	/** An enemy is winding up for `seconds` of game time: keep grass away round it so its ring shows whole. `follow` gives its place while it lives. */
	warn(id: string, at: Point, seconds: number, guardian: boolean, follow: () => Point | null): void;
	/** Something small lies here: coins, a pouch. Grass keeps off it from now on. */
	bare(at: Point, r: number): void;
	setLevel(level: number): void;
	/** `hidden`: cells of grass now out of a warning's way. */
	stats(): { grown: boolean; plants: number; moving: number; hidden: number; clippings: number };
	dispose(): void;
}

/** A room's ground worked out: nothing in play changes it. */
interface Groundwork {
	field: GroundField;
	laid: LaidGround;
}

/** Rooms whose ground is kept: the one the heir is in, those next door and the way they came. */
const KEPT = 10;
const kept = new Map<string, Groundwork>();

/** Work out a room's ground a step at a time, before anyone walks into it. The slow half of building a floor, and the same however it is split. */
export function* prepareGround(input: LivingInput): Generator<void, Groundwork> {
	const layout = livingLayout(input);
	// Everything it is made from, so a room whose state has changed is worked out again.
	const key = JSON.stringify([layout, input.look, input.cut, input.shores, input.sills]);
	let work = kept.get(key);
	if (!work) {
		const field = yield* workField(layout);
		work = { field, laid: yield* layGround({ field, look: input.look, holes: input.cut, shores: input.shores, bare: layout.clear!.map((c) => ({ x: c.x, z: c.z, w: c.r * 2, d: c.r * 2 })), sills: input.sills }) };
	}
	// Last used goes to the back; the front is the one to forget.
	kept.delete(key);
	kept.set(key, work);
	if (kept.size > KEPT) kept.delete(kept.keys().next().value!);
	return work;
}

export function buildLiving(input: LivingInput, clippings: Clippings | null): Living {
	const { field, laid } = finish(prepareGround(input));
	const group = new Group();
	group.name = 'living';
	const floor = livingGround(laid);
	const trample = new Trample(field.w, field.d);
	const short = input.state.spawns.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'guardian' ? 7 : 2.6 }));
	const plants = grass({ field, look: input.look, trample, short });
	const banks = livingBanks(laid);
	group.add(floor, plants.group, ...banks);
	const warnings = new Map<string, { at: Point; left: number; r: number; follow: () => Point | null }>();
	/** Throw up a few blades from a cell, coloured as the grass there is. */
	const throwBlades = (x: number, z: number, dir: Point, n: number) => {
		if (!clippings || field.at('grow', x, z) < 0.3) return;
		const { root, tip } = plants.colourAt(x, z);
		for (let i = 0; i < n; i++) clippings.throw(x, z, dir.x, dir.z, i % 3 ? tip.clone().multiplyScalar(1.5) : root.clone().lerp(tip, 0.6));
	};
	/** The frame that built the room has done enough, and the screen is still black. */
	let fresh = true;
	return {
		group,
		shore: laid.shore,
		ford: laid.ford,
		step(dt, gameDt, bodies) {
			if (!fresh) plants.grow(GROW_MS);
			fresh = false;
			for (const b of bodies) {
				const speed = Math.hypot(b.vx, b.vz);
				const k = speed > 0.2 ? Math.min(1, speed / 5) / speed : 0;
				trample.part(b.x, b.z, b.r + 0.45, 0.85, b.vx * k, b.vz * k);
				if (b.aim) trample.clear(b.aim.x, b.aim.z, b.aim.r + LANDING_MARGIN);
			}
			for (const [id, w] of warnings) {
				w.left -= gameDt;
				const at = w.follow() ?? w.at;
				if (w.left <= 0) warnings.delete(id);
				else trample.clear(at.x, at.z, w.r);
			}
			trample.update(dt);
		},
		slash(from, r, dir) {
			trample.sweep(from.x + dir.x * r, from.z + dir.z * r, r + 0.4, dir.x, dir.z, 0.7);
			trample.cut(from.x, from.z, r * SWING.reach, STUBBLE, (x, z) => throwBlades(x, z, dir, 3), { x: dir.x, z: dir.z, half: SWING.half });
		},
		dash(from, at, dir) {
			// Close enough together that a slow frame leaves one trail, not a row of prints.
			const n = Math.max(1, Math.ceil(Math.hypot(at.x - from.x, at.z - from.z) / 0.25));
			for (let i = 1; i <= n; i++) trample.trail(from.x + ((at.x - from.x) * i) / n, from.z + ((at.z - from.z) * i) / n, 0.75, dir.x, dir.z);
			if (trample.standing(at.x, at.z) > STUBBLE) throwBlades(at.x, at.z, { x: -dir.x * 0.4, z: -dir.z * 0.4 }, 1);
		},
		blast: (at, r, strength) => trample.part(at.x, at.z, r, strength),
		burn: (at, r) => trample.cut(at.x, at.z, r, 0.08),
		warn(id, at, seconds, guardian, follow) {
			warnings.set(id, { at, left: seconds + TELL_LINGER, r: guardian ? TELL_RADIUS.guardian : TELL_RADIUS.enemy, follow });
		},
		bare: (at, r) => trample.cut(at.x, at.z, r, 0.06),
		setLevel: (level) => plants.setShare(GRASS_SHARE[Math.min(level, GRASS_SHARE.length - 1)]!),
		stats: () => ({ grown: plants.grown, plants: plants.count, moving: trample.moving, hidden: trample.hiddenCells, clippings: clippings?.count ?? 0 }),
		dispose() {
			floor.geometry.dispose();
			for (const m of banks) m.geometry.dispose();
			plants.dispose();
			trample.dispose();
		},
	};
}
