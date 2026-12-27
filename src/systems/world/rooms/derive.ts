import type { ChangeReason, RoomStateId } from '@core/types';
import type { BlockDef, DoorTell, LampDef, NpcDef, PropDef, RoomStateDef, SpawnDef } from './types';

/** A changed room state described as edits to another state, usually `base`. */
export interface StatePatch {
	label: string;
	tell: DoorTell;
	/** Block ids to drop, e.g. the wall an `opened-wall` state knocks down. */
	removeBlocks?: string[];
	addBlocks?: BlockDef[];
	/** Prop ids to drop. */
	removeProps?: string[];
	addProps?: PropDef[];
	/** Replaces the spawn list when given. */
	spawns?: SpawnDef[];
	blockedDoors?: string[];
	minGeneration?: number;
	from?: RoomStateId[];
	deeds?: ChangeReason[];
	/** Replaces the NPC list when given. */
	npcs?: NpcDef[];
	/** Replaces the lanterns when given. */
	lamps?: LampDef[];
}

/**
 * Build a per-generation state from a base state, so variants stay in sync
 * with the base layout and only spell out what changed.
 */
export function deriveState(from: RoomStateDef, patch: StatePatch): RoomStateDef {
	const dropBlocks = new Set(patch.removeBlocks ?? []);
	const dropProps = new Set(patch.removeProps ?? []);
	const state: RoomStateDef = {
		label: patch.label,
		tell: patch.tell,
		blocks: [...from.blocks.filter((b) => !b.id || !dropBlocks.has(b.id)), ...(patch.addBlocks ?? [])],
		props: [...from.props.filter((p) => !dropProps.has(p.id)), ...(patch.addProps ?? [])],
		spawns: patch.spawns ?? [...from.spawns],
	};
	const blocked = patch.blockedDoors ?? from.blockedDoors;
	if (blocked) state.blockedDoors = [...blocked];
	if (patch.minGeneration !== undefined) state.minGeneration = patch.minGeneration;
	if (patch.from) state.from = [...patch.from];
	if (patch.deeds) state.deeds = [...patch.deeds];
	const npcs = patch.npcs ?? from.npcs;
	if (npcs) state.npcs = npcs.map((n) => ({ ...n }));
	const lamps = patch.lamps ?? from.lamps;
	if (lamps) state.lamps = lamps.map((l) => ({ ...l }));
	return state;
}
