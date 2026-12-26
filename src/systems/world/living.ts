import { type FieldLayout, groundField } from '@art/kit/living/field';
import { type GroundLook, livingGround } from '@art/kit/living/ground';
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

export interface Living {
	group: Group;
}

export function buildLiving(input: LivingInput): Living {
	const field = groundField(livingLayout(input));
	const group = new Group();
	group.name = 'living';
	group.add(livingGround({ field, look: input.look, holes: input.cut, sills: input.sills }));
	return { group };
}
