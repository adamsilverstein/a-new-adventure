import type { RoomId, RoomStateId } from '@core/types';
import { deriveState } from './derive';
import type { RoomDef, RoomStateDef } from './types';
import { marketStreet } from './market-street';
import { potCorridor } from './pot-corridor';
import { wellYard } from './well-yard';

/**
 * Per-generation room states, kept apart from the base layouts so
 * generation/ (#7) can author and tune them without touching the room files.
 * Every entry needs a door `tell`; `validateRooms()` checks it.
 *
 * The three village rooms each move twice (M2 #63): the M1 change, then a
 * third state that follows it (`from`), with a different tell so the second
 * change reads as new on the door.
 */
const collapsed = deriveState(potCorridor.states.base, {
	label: 'Floor collapsed across the middle',
	tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
	deeds: ['died', 'smashed'],
	removeProps: ['pot-row-1', 'pot-row-2', 'pot-row-3', 'pot-row-4', 'pot-row-5', 'pot-row-6'],
	addBlocks: [
		{ id: 'collapse', kind: 'gap', x: 0, z: 0, w: 1.5, d: 6 },
		{ id: 'collapse-rubble-1', kind: 'rubble', x: -1.4, z: 2.2, w: 1, d: 1.2, h: 0.4 },
		{ id: 'collapse-rubble-2', kind: 'rubble', x: 1.5, z: -2.3, w: 1.2, d: 1, h: 0.5 },
	],
	addProps: [{ id: 'pot-fallen', kind: 'pot', x: 4.5, z: 1.5, loot: 3 }],
});

// Same lone rusher as the base yard: an heir coming back to look at the flood shouldn't lose a heart for it.
const flooded = deriveState(wellYard.states.base, {
	label: 'The well overflowed and flooded the yard',
	tell: { kind: 'flooded', label: 'tell.flooded' },
	deeds: ['time', 'visited', 'died'],
	removeProps: ['pot-1', 'pot-3'],
	addBlocks: [{ id: 'flood', kind: 'water', x: -1, z: 0, w: 16, d: 14 }],
	addProps: [
		{ id: 'barrel-drift-1', kind: 'barrel', x: 2, z: 3, loot: 4 },
		{ id: 'barrel-drift-2', kind: 'barrel', x: 3.2, z: 4.1, loot: 4 },
	],
});

const openedWall = deriveState(marketStreet.states.base, {
	label: 'The shop front fell in, opening the back room',
	tell: { kind: 'opened-wall', label: 'tell.opened-wall' },
	deeds: ['smashed', 'fought'],
	removeBlocks: ['shop-front'],
	addBlocks: [
		{ id: 'shop-rubble-1', kind: 'rubble', x: 3.8, z: 2, w: 1, d: 1, h: 0.5 },
		{ id: 'shop-rubble-2', kind: 'rubble', x: 4, z: 6, w: 0.8, d: 1.2, h: 0.4 },
	],
	addProps: [{ id: 'shop-chest', kind: 'chest', x: 6, z: 4, rotation: -Math.PI / 2, loot: 12 }],
});

export const VARIANTS: Record<RoomId, Record<RoomStateId, RoomStateDef>> = {
	[potCorridor.id]: {
		collapsed,
		// The village filled the middle of the hole and stacked fresh pots across the way, so the onboarding wall is back.
		bridged: deriveState(collapsed, {
			label: 'Villagers built a causeway through the collapse and restocked the pots',
			tell: { kind: 'cleared', label: 'tell.cleared' },
			from: ['collapsed'],
			deeds: ['visited', 'time', 'smashed'],
			removeBlocks: ['collapse', 'collapse-rubble-1', 'collapse-rubble-2'],
			addBlocks: [
				{ id: 'collapse-n', kind: 'gap', x: 0, z: -2, w: 1.5, d: 2 },
				{ id: 'collapse-s', kind: 'gap', x: 0, z: 2, w: 1.5, d: 2 },
				{ id: 'spoil-1', kind: 'rubble', x: -3.5, z: -2.4, w: 1.2, d: 0.9, h: 0.5 },
				{ id: 'spoil-2', kind: 'rubble', x: 3.5, z: 2.3, w: 1.2, d: 0.9, h: 0.5 },
			],
			addProps: [
				{ id: 'pot-stack-1', kind: 'pot', x: -1.6, z: -0.9, loot: 2 },
				{ id: 'pot-stack-2', kind: 'pot', x: -1.6, z: 0, loot: 2 },
				{ id: 'pot-stack-3', kind: 'pot', x: -1.6, z: 0.9, loot: 2 },
				{ id: 'crate-causeway', kind: 'crate', x: 6.5, z: -2, loot: 5 },
			],
		}),
	},
	[wellYard.id]: {
		flooded,
		// The flood drained back into a pond round the well and the yard grew wild; thickets steer the heir without closing a door.
		overgrown: deriveState(flooded, {
			label: 'The flood drained to a pond and the yard grew wild',
			tell: { kind: 'overgrown', label: 'tell.overgrown' },
			from: ['flooded'],
			deeds: ['visited', 'time', 'fought'],
			removeBlocks: ['flood'],
			addBlocks: [
				{ id: 'pond', kind: 'water', x: -3, z: -1, w: 6, d: 5 },
				{ id: 'thicket-1', kind: 'rubble', x: 0.5, z: 3.5, w: 2, d: 1.5, h: 0.9 },
				{ id: 'thicket-2', kind: 'rubble', x: -6.5, z: -2, w: 1.5, d: 2.5, h: 0.9 },
				{ id: 'thicket-3', kind: 'rubble', x: 4.5, z: -5.5, w: 2.5, d: 1.2, h: 0.9 },
			],
			addProps: [
				{ id: 'pot-moss-1', kind: 'pot', x: 1.8, z: 5, loot: 2 },
				{ id: 'pot-moss-2', kind: 'pot', x: -0.8, z: 5.2, loot: 2 },
				{ id: 'crate-washed', kind: 'crate', x: -7, z: 5, loot: 5 },
			],
		}),
	},
	[marketStreet.id]: {
		'opened-wall': openedWall,
		// The shopkeeper cleared the rubble and stacked crates across the gap: smash back in for the new stock.
		barricaded: deriveState(openedWall, {
			label: 'The shopkeeper barricaded the broken shop front with crates',
			tell: { kind: 'barricaded', label: 'tell.barricaded' },
			from: ['opened-wall'],
			deeds: ['smashed', 'fought', 'died'],
			removeBlocks: ['shop-rubble-1', 'shop-rubble-2'],
			addProps: [
				{ id: 'barricade-1', kind: 'crate', x: 4.5, z: 1.6, loot: 2 },
				{ id: 'barricade-2', kind: 'crate', x: 4.5, z: 2.7, loot: 2 },
				{ id: 'barricade-3', kind: 'crate', x: 4.5, z: 3.8, loot: 2 },
				{ id: 'barricade-4', kind: 'crate', x: 4.5, z: 4.9, loot: 2 },
				{ id: 'barricade-5', kind: 'crate', x: 4.5, z: 6, loot: 2 },
				{ id: 'stock-barrel-1', kind: 'barrel', x: 6, z: 2, loot: 5 },
				{ id: 'stock-barrel-2', kind: 'barrel', x: 6, z: 6, loot: 5 },
			],
		}),
	},
};

/** Merge variant states into room definitions. Returns new objects; inputs are untouched. */
export function withVariants(
	rooms: RoomDef[],
	variants: Record<RoomId, Record<RoomStateId, RoomStateDef>> = VARIANTS,
): Record<RoomId, RoomDef> {
	const out: Record<RoomId, RoomDef> = {};
	for (const room of rooms) out[room.id] = { ...room, states: { ...room.states, ...(variants[room.id] ?? {}) } };
	return out;
}
