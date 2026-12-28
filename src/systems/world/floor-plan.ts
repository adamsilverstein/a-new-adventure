import { INDOOR_ROOMS } from './indoors';
import type { RoomStateId } from '@core/types';
import { type Rect, sillRect, WALL_THICKNESS } from './geometry';
import type { LivingInput } from './living';
import type { Shore } from '@art/kit/living/shore';
import { type BridgeLayout, bridgeLayout, disjoint, meets, without } from './river';
import type { BlockDef, RoomDef, RoomStateDef } from './rooms';
import { waystonesIn } from './waystones';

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
	/** Channels: open water in every gap and under every plank of a river room, and in any gap elsewhere that a stream runs into. Joined where they touch. */
	deepWater: Rect[];
	/** Walkable shallows: water blocks, drawn just below the floor so the heir wades. */
	shallows: Rect[];
	/** Dry drops, with how deep each looks. */
	pits: { area: Rect[]; depths: number[] };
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
	const pools = state.blocks.filter((b) => b.kind === 'water' && !bridgeRiver.includes(b));
	const drops = [...holes, ...planks];
	// Flagstones keep their pools on the floor and their pits plain.
	const streams = wet || (pools.length > 0 && !INDOOR_ROOMS.has(def.id));
	const channels = wet ? drops : streams ? reached(drops, pools) : [];
	const deepWater = disjoint([...bridgeRiver, ...channels]);
	const shallows = streams ? without(disjoint(pools), deepWater) : [];
	const dry = disjoint(drops.filter((r) => !channels.includes(r)));
	return { bridge, holes, planks, deepWater, shallows, pits: { area: dry, depths: dry.map((r) => pitDepth(def, r)) }, cut: [...deepWater, ...shallows, ...dry] };
}

/** The drops a stream runs into, directly or through one another. */
function reached(drops: readonly Rect[], pools: readonly Rect[]): Rect[] {
	const found: Rect[] = [];
	for (let grew = true; grew; ) {
		grew = false;
		for (const r of drops) {
			if (found.includes(r) || ![...pools, ...found].some((o) => meets(o, r))) continue;
			found.push(r);
			grew = true;
		}
	}
	return found;
}

/** How deep a pit looks. Shallower near the camera's side, so none shows under the low south wall (QA P3). */
export const pitDepth = (def: RoomDef, r: Rect): number => Math.min(2.5, 0.6 + (def.size.depth / 2 + WALL_THICKNESS - (r.z + r.d / 2)) * 1.2);

/** What a room's living ground is worked out from, or null where the floor is stone. The same for a room next door as for the one being built. */
export function groundInput(def: RoomDef, state: RoomStateDef, plan: FloorPlan, wet: boolean): LivingInput | null {
	if (INDOOR_ROOMS.has(def.id)) return null;
	const decks = plan.bridge ? [plan.bridge.rect] : [];
	const boards = [...decks, ...plan.planks.map(({ x, z, w, d }) => ({ x, z, w, d }))];
	const shores: Shore[] = [
		{ kind: 'deep', area: plan.deepWater, ford: plan.shallows, decks: boards },
		{ kind: 'ford', area: plan.shallows, joined: plan.deepWater },
		{ kind: 'pit', ...plan.pits, decks: boards },
	];
	const look = state.tell?.kind === 'scorched' ? 'ash' : def.area === 'forest' || def.area === 'river' ? def.area : 'village';
	return { def, state, look, seed: seedFor(def.id, 'ground'), cut: plan.cut, shores: shores.filter((s) => s.area.length), wet, decks, stones: waystonesIn(def.id), sills: def.doors.map((door) => sillRect(def, door)) };
}
