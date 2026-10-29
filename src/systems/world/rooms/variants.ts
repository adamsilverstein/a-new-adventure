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
 * These three are the reference set for M1, one per brief tell:
 * collapsed floor, flooded room, opened wall.
 */
export const VARIANTS: Record<RoomId, Record<RoomStateId, RoomStateDef>> = {
	[potCorridor.id]: {
		collapsed: deriveState(potCorridor.states.base, {
			label: 'Floor collapsed across the middle',
			tell: { kind: 'collapsed-floor', label: 'tell.collapsed-floor' },
			removeProps: ['pot-row-1', 'pot-row-2', 'pot-row-3', 'pot-row-4', 'pot-row-5', 'pot-row-6'],
			addBlocks: [
				{ id: 'collapse', kind: 'gap', x: 0, z: 0, w: 2, d: 6 },
				{ id: 'collapse-rubble-1', kind: 'rubble', x: -1.6, z: 2.2, w: 1, d: 1.2, h: 0.4 },
				{ id: 'collapse-rubble-2', kind: 'rubble', x: 1.7, z: -2.3, w: 1.2, d: 1, h: 0.5 },
			],
			addProps: [{ id: 'pot-fallen', kind: 'pot', x: 4.5, z: 1.5, loot: 3 }],
		}),
	},
	[wellYard.id]: {
		flooded: deriveState(wellYard.states.base, {
			label: 'The well overflowed and flooded the yard',
			tell: { kind: 'flooded', label: 'tell.flooded' },
			removeProps: ['pot-1', 'pot-3'],
			addBlocks: [{ id: 'flood', kind: 'water', x: -1, z: 0, w: 16, d: 14 }],
			addProps: [
				{ id: 'barrel-drift-1', kind: 'barrel', x: 2, z: 3, loot: 4 },
				{ id: 'barrel-drift-2', kind: 'barrel', x: 3.2, z: 4.1, loot: 4 },
			],
			spawns: [
				{ id: 'rusher-1', kind: 'rusher', x: -5, z: -5 },
				{ id: 'caster-1', kind: 'caster', x: -6, z: 5 },
			],
		}),
	},
	[marketStreet.id]: {
		'opened-wall': deriveState(marketStreet.states.base, {
			label: 'The shop front fell in, opening the back room',
			tell: { kind: 'opened-wall', label: 'tell.opened-wall' },
			removeBlocks: ['shop-front'],
			addBlocks: [
				{ id: 'shop-rubble-1', kind: 'rubble', x: 3.8, z: 2, w: 1, d: 1, h: 0.5 },
				{ id: 'shop-rubble-2', kind: 'rubble', x: 4, z: 6, w: 0.8, d: 1.2, h: 0.4 },
			],
			addProps: [{ id: 'shop-chest', kind: 'chest', x: 6, z: 4, rotation: -Math.PI / 2, loot: 12 }],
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
