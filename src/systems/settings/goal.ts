import type { KingdomSave } from '@core/kingdom';
import type { RoomArea, RoomId } from '@core/types';
import { doorBlocked, type DoorDef, type RoomDef, type WallSide } from '../world/rooms';

/**
 * Where to go next (#437): the ways out of the known kingdom nobody has
 * taken, and the next seal to break. Pure, read from the room data and the
 * save, so settings/ needs nothing from guardian/.
 */

export interface Seal {
	sealId: string;
	roomId: RoomId;
	area: RoomArea;
}

/** A door from a known room into a room nobody has visited, open now. */
export interface Way {
	roomId: RoomId;
	doorId: string;
	side: WallSide;
	/** Which end of the wall the door is at when the wall has another door: -1 west or north, 1 east or south. 0 alone. */
	shift: -1 | 0 | 1;
	to: RoomId;
}

/** Rooms the family knows: visited ones, plus the one the heir stands in. */
export function knownRooms(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, currentRoom: RoomId | null): Set<RoomId> {
	const known = new Set(Object.entries(save.rooms).filter(([id, r]) => r.visited && rooms[id]).map(([id]) => id));
	if (currentRoom && rooms[currentRoom]) known.add(currentRoom);
	return known;
}

/** The seal a door waits on, read from either side of it. */
const sealOf = (rooms: Record<RoomId, RoomDef>, door: DoorDef): string | undefined => door.sealedBy ?? rooms[door.to]?.doors.find((d) => d.id === door.toDoor)?.sealedBy;

/**
 * Every seal in the order the world opens them: a seal behind a door
 * `sealedBy` another comes after it. Each round takes the seals that can be
 * reached from `start` once the earlier ones are broken, nearest first.
 * Room states are left out, since they change and the order doesn't.
 */
export function sealOrder(rooms: Record<RoomId, RoomDef>, start: RoomId): Seal[] {
	const all = new Map<string, Seal>();
	for (const room of Object.values(rooms)) {
		for (const state of Object.values(room.states)) {
			for (const prop of state.props) if (prop.kind === 'seal-stone' && !all.has(prop.id)) all.set(prop.id, { sealId: prop.id, roomId: room.id, area: room.area });
		}
	}
	const order: Seal[] = [];
	const broken = new Set<string>();
	while (order.length < all.size) {
		const steps = new Map<RoomId, number>([[start, 0]]);
		const queue = [start];
		while (queue.length) {
			const id = queue.shift()!;
			for (const door of rooms[id]?.doors ?? []) {
				const seal = sealOf(rooms, door);
				if (steps.has(door.to) || !rooms[door.to] || (seal && !broken.has(seal))) continue;
				steps.set(door.to, steps.get(id)! + 1);
				queue.push(door.to);
			}
		}
		const round = [...all.values()].filter((s) => !broken.has(s.sealId) && steps.has(s.roomId)).sort((a, b) => steps.get(a.roomId)! - steps.get(b.roomId)!);
		// Seals no door leads to: last, as written.
		const next = round.length ? round : [...all.values()].filter((s) => !broken.has(s.sealId));
		for (const seal of next) {
			order.push(seal);
			broken.add(seal.sealId);
		}
	}
	return order;
}

/** The next seal to break, or null when every seal is broken. */
export function nextSeal(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, start: RoomId): Seal | null {
	return sealOrder(rooms, start).find((s) => !save.seals[s.sealId]?.broken) ?? null;
}

/** Whether a door is barred or sealed right now, as world/ reads it when it builds the room. */
export function doorShut(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, roomId: RoomId, door: DoorDef): boolean {
	const stateOf = (id: RoomId) => save.rooms[id]?.stateId ?? 'base';
	return doorBlocked(rooms, roomId, stateOf(roomId), door.id, stateOf(door.to), { stateOf, sealBroken: (id) => !!save.seals[id]?.broken });
}

/** The ways not yet taken: every open door from a known room into an unvisited one. */
export function openWays(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, known: ReadonlySet<RoomId>): Way[] {
	const ways: Way[] = [];
	for (const roomId of [...known].sort()) {
		const room = rooms[roomId];
		for (const door of room?.doors ?? []) {
			if (known.has(door.to) || !rooms[door.to] || doorShut(save, rooms, roomId, door)) continue;
			const shared = room!.doors.some((d) => d !== door && d.side === door.side);
			ways.push({ roomId, doorId: door.id, side: door.side, shift: shared ? (door.offset < 0 ? -1 : 1) : 0, to: door.to });
		}
	}
	return ways;
}

/**
 * The first door out of the known rooms on the shortest route from `from` to
 * `to`, through doors open now. Of two routes as short, the one through fewer
 * unvisited rooms wins, so the mark leads on from where the family has been.
 * Null when `to` is known, or no open route reaches it.
 */
export function wayToward(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, known: ReadonlySet<RoomId>, from: RoomId, to: RoomId): { roomId: RoomId; doorId: string } | null {
	if (known.has(to) || !rooms[from] || !rooms[to]) return null;
	// Steps first, unvisited rooms second: one number, since no route has a thousand rooms.
	const cost = new Map<RoomId, number>([[from, 0]]);
	const via = new Map<RoomId, { roomId: RoomId; doorId: string }>();
	const open = new Set<RoomId>([from]);
	while (open.size) {
		let id: RoomId | undefined;
		for (const candidate of open) if (id === undefined || cost.get(candidate)! < cost.get(id)!) id = candidate;
		open.delete(id!);
		if (id === to) break;
		for (const door of rooms[id!]!.doors) {
			if (!rooms[door.to] || doorShut(save, rooms, id!, door)) continue;
			const next = cost.get(id!)! + 1000 + (known.has(door.to) ? 0 : 1);
			if (next >= (cost.get(door.to) ?? Infinity)) continue;
			cost.set(door.to, next);
			via.set(door.to, { roomId: id!, doorId: door.id });
			open.add(door.to);
		}
	}
	if (!via.has(to)) return null;
	// Walk back from the goal; the step nearest the heir that leaves the known rooms is the one to mark.
	let first: { roomId: RoomId; doorId: string } | null = null;
	for (let id = to; id !== from; id = via.get(id)!.roomId) {
		const step = via.get(id)!;
		if (known.has(step.roomId) && !known.has(id)) first = step;
	}
	return first;
}

/** Where the pot trail out of the village and the road north to the forest gate meet. */
export const GOAL_FROM_ROOM: RoomId = 'back-alley';

/**
 * Whether play may point at the goal yet (#572). Before the family has seen the back alley, the way to the seal
 * leads north past the teaching rooms, against the pots that lead east to them. The Map tab always has the star.
 */
export function goalShown(save: Readonly<KingdomSave>, currentRoom: RoomId | null): boolean {
	return currentRoom === GOAL_FROM_ROOM || !!save.rooms[GOAL_FROM_ROOM]?.visited;
}

/** The next goal and where its mark goes: on the seal's room once known, else on the way towards it. */
export interface Goal {
	seal: Seal;
	/** The seal's room is known, so the mark sits on it. */
	known: boolean;
	/** Else the way to take, when an open route leads there. */
	way: { roomId: RoomId; doorId: string } | null;
}

export function nextGoal(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, start: RoomId, currentRoom: RoomId | null): Goal | null {
	const seal = nextSeal(save, rooms, start);
	if (!seal) return null;
	const known = knownRooms(save, rooms, currentRoom);
	if (known.has(seal.roomId)) return { seal, known: true, way: null };
	return { seal, known: false, way: currentRoom ? wayToward(save, rooms, known, currentRoom, seal.roomId) : null };
}
