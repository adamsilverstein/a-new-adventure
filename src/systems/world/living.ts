import { type FieldLayout, groundField } from '@art/kit/living/field';
import type { Clippings } from '@art/kit/living/clippings';
import { grass, GRASS_SHARE } from '@art/kit/living/grass';
import { type GroundLook, livingGround } from '@art/kit/living/ground';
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
/** Radius cleared round a wind-up, metres: past the widest ring an enemy or a guardian draws. */
const TELL_RADIUS = { enemy: 2.5, guardian: 3.6 } as const;
/** Height left on cut grass, as a share. */
const STUBBLE = 0.26;

type Point = { x: number; z: number };

export interface Living {
	group: Group;
	/** Once a frame: whoever is standing or moving in the grass now, the heir first. */
	step(dt: number, bodies: readonly { x: number; z: number; r: number; vx?: number; vz?: number }[]): void;
	/** A blade went through here: cut what stands and throw it along the swing. */
	slash(at: Point, r: number, dir: Point): void;
	/** The heir dashed: lay the grass down along the way. */
	dash(at: Point, dir: Point): void;
	/** A blow or a burst: everything leans away from it. */
	blast(at: Point, r: number, strength: number): void;
	/** Burnt off by a spell. */
	burn(at: Point, r: number): void;
	/** An enemy is winding up: keep the grass down round it so its ring shows whole. `follow` gives its place while it lives. */
	warn(id: string, at: Point, seconds: number, guardian: boolean, follow: () => Point | null): void;
	/** Something small lies here: coins, a pouch. Grass keeps off it from now on. */
	bare(at: Point, r: number): void;
	setLevel(level: number): void;
	stats(): { plants: number; moving: number; clippings: number };
	dispose(): void;
}

export function buildLiving(input: LivingInput, clippings: Clippings | null): Living {
	const layout = livingLayout(input);
	const field = groundField(layout);
	const group = new Group();
	group.name = 'living';
	const floor = livingGround({ field, look: input.look, holes: input.cut, sills: input.sills });
	const trample = new Trample(layout.w, layout.d);
	const short = input.state.spawns.map((s) => ({ x: s.x, z: s.z, r: s.kind === 'guardian' ? 7 : 2.6 }));
	const plants = grass({ field, look: input.look, trample, short });
	group.add(floor, plants.group);
	const warnings = new Map<string, { at: Point; left: number; r: number; follow: () => Point | null }>();
	/** Throw up a few blades from a cell, coloured as the grass there is. */
	const throwBlades = (x: number, z: number, dir: Point, n: number) => {
		if (!clippings || field.at('grow', x, z) < 0.3) return;
		const { root, tip } = plants.colourAt(x, z);
		for (let i = 0; i < n; i++) clippings.throw(x, z, dir.x, dir.z, i % 2 ? tip : root.clone().lerp(tip, 0.5));
	};
	return {
		group,
		step(dt, bodies) {
			for (const b of bodies) {
				const speed = Math.hypot(b.vx ?? 0, b.vz ?? 0);
				const k = speed > 0.2 ? Math.min(1, speed / 5) / speed : 0;
				trample.part(b.x, b.z, b.r + 0.45, 0.85, (b.vx ?? 0) * k, (b.vz ?? 0) * k);
			}
			for (const [id, w] of warnings) {
				w.left -= dt;
				const at = w.follow() ?? w.at;
				if (w.left <= 0) warnings.delete(id);
				else trample.press(at.x, at.z, w.r);
			}
			trample.update(dt);
		},
		slash(at, r, dir) {
			trample.sweep(at.x, at.z, r + 0.5, dir.x, dir.z, 0.7);
			trample.cut(at.x, at.z, r, STUBBLE, (x, z) => throwBlades(x, z, dir, 2));
		},
		dash(at, dir) {
			trample.sweep(at.x, at.z, 0.7, dir.x, dir.z, 1);
			if (trample.standing(at.x, at.z) > STUBBLE) throwBlades(at.x, at.z, { x: -dir.x * 0.4, z: -dir.z * 0.4 }, 1);
		},
		blast: (at, r, strength) => trample.part(at.x, at.z, r, strength),
		burn: (at, r) => trample.cut(at.x, at.z, r, 0.08),
		warn(id, at, seconds, guardian, follow) {
			warnings.set(id, { at, left: seconds + TELL_LINGER, r: guardian ? TELL_RADIUS.guardian : TELL_RADIUS.enemy, follow });
		},
		bare: (at, r) => trample.cut(at.x, at.z, r, 0.06),
		setLevel: (level) => plants.setShare(GRASS_SHARE[Math.min(level, GRASS_SHARE.length - 1)]!),
		stats: () => ({ plants: plants.count, moving: trample.moving, clippings: clippings?.count ?? 0 }),
		dispose() {
			floor.geometry.dispose();
			plants.dispose();
			trample.dispose();
		},
	};
}
