import type { RoomStateId } from '@core/types';
import { type Rect, sillRect } from './geometry';
import type { LivingInput } from './living';
import { type BridgeLayout, bridgeLayout, disjoint, meets, without } from './river';
import type { BlockDef, RoomDef, RoomStateDef } from './rooms';
import { waystonesIn } from './waystones';

/** Indoor rooms get flagstones instead of grass. */
export const INDOOR_ROOMS: ReadonlySet<string> = new Set(['cellar', 'chapel']);

/** Stable per-room, per-piece seed, so a room looks the same on every visit. */
export function seedFor(roomId: string, key: string): number {
	let h = 2166136261;
	for (const ch of `${roomId}:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
	return h >>> 0;
}

/** A room's floor and what it is cut round. */
export interface FloorPlan {
	/** The troll's bridge, in a river room that has one. */
	bridge: BridgeLayout | null;
	holes: Rect[];
	planks: BlockDef[];
	/** River channels: open water in every gap and under every plank, joined into one river where they touch. */
	deepWater: Rect[];
	/** Walkable shallows: water blocks, drawn just below the floor so the heir wades. */
	shallows: Rect[];
	/** Everything the ground is cut out for. Round river water too, though the heir still walks on the shallows and the bridge deck. */
	cut: Rect[];
}

/** `wet`: built with the river kit. */
export function floorPlan(def: RoomDef, state: RoomStateDef, stateId: RoomStateId, wet: boolean): FloorPlan {
	const bridge = wet ? bridgeLayout(def.states.base, state, stateId) : null;
	/** The river under the bridge: the bridge's own footprint and the water blocks either side of it. */
	const bridgeRiver: Rect[] = bridge ? [bridge.rect, ...state.blocks.filter((b) => b.kind === 'water' && meets(b, bridge.rect))] : [];
	const holes: Rect[] = state.blocks.filter((b) => b.kind === 'gap');
	const planks = state.blocks.filter((b) => b.kind === 'plank');
	const deepWater = wet ? disjoint([...bridgeRiver, ...holes, ...planks]) : [];
	const shallows = wet ? without(disjoint(state.blocks.filter((b) => b.kind === 'water' && !bridgeRiver.includes(b))), deepWater) : [];
	return { bridge, holes, planks, deepWater, shallows, cut: wet ? [...deepWater, ...shallows] : [...holes, ...planks] };
}

/** What a room's living ground is worked out from, or null where the floor is stone. The same for a room next door as for the one being built. */
export function groundInput(def: RoomDef, state: RoomStateDef, plan: FloorPlan, wet: boolean): LivingInput | null {
	if (INDOOR_ROOMS.has(def.id)) return null;
	const look = state.tell?.kind === 'scorched' ? 'ash' : def.area === 'forest' || def.area === 'river' ? def.area : 'village';
	return { def, state, look, seed: seedFor(def.id, 'ground'), cut: plan.cut, wet, decks: plan.bridge ? [plan.bridge.rect] : [], stones: waystonesIn(def.id), sills: def.doors.map((door) => sillRect(def, door)) };
}
