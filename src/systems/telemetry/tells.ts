import type { RoomStateId } from '@core/types';
import { tellBoardDoors, type DoorDef, type RoomDef, type WallSide } from '../world/rooms';
import type { TellSpot } from './recorder';

/**
 * Where world/ draws a door tell's icon, door-local: `x` along the door, `z`
 * metres into the room. Mirrors world/tells.ts `tellAnchors` (#94);
 * tests/telemetry-tells.test.ts pins the two together.
 */
export function tellIconAnchor(side: WallSide): { x: number; z: number } {
	if (side === 'north') return { x: 0, z: 0.9 };
	if (side === 'south') return { x: 0, z: 1.8 };
	return { x: side === 'east' ? 1.2 : -1.2, z: 2.6 };
}

/** Centre of a door on its wall, room-local. Mirrors world/geometry's doorPosition; rooms build at the origin. */
export function doorCentre(def: RoomDef, door: DoorDef): { x: number; z: number } {
	const hw = def.size.width / 2;
	const hd = def.size.depth / 2;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

const INWARD: Record<WallSide, { x: number; z: number }> = { north: { x: 0, z: 1 }, south: { x: 0, z: -1 }, east: { x: -1, z: 0 }, west: { x: 1, z: 0 } };

/** World position of a door tell's icon, with the same door-local frame world/ builds it in. */
export function doorTellSpot(def: RoomDef, door: DoorDef): { x: number; z: number } {
	const p = doorCentre(def, door);
	const n = INWARD[door.side];
	const a = tellIconAnchor(door.side);
	return { x: p.x + n.x * a.z + n.z * a.x, z: p.z + n.z * a.z - n.x * a.x };
}

/**
 * Every tell in `def` for a changed room behind one of its doors: the icon over
 * the door, and the room's tell-board arm. `stateOf` reads the save.
 */
export function tellSpots(def: RoomDef, rooms: Readonly<Record<string, RoomDef>>, stateOf: (roomId: string) => RoomStateId): TellSpot[] {
	const spots: TellSpot[] = [];
	// world/ builds no board arm for a door beside the board (its own caption shows there).
	const boardDoors = tellBoardDoors(def);
	for (const door of def.doors) {
		const target = rooms[door.to];
		const stateId = stateOf(door.to);
		if (!target || stateId === 'base' || !target.states[stateId]?.tell) continue;
		spots.push({ roomId: door.to, via: 'door', ...doorTellSpot(def, door) });
		if (def.tellBoard && boardDoors.includes(door)) spots.push({ roomId: door.to, via: 'board', ...def.tellBoard });
	}
	return spots;
}
