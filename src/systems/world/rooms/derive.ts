import type { BlockDef, DoorTell, PropDef, RoomStateDef, SpawnDef } from './types';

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
	return state;
}
