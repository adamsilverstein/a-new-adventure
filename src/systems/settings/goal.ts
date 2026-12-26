import type { KingdomSave } from '@core/kingdom';
import type { RoomArea, RoomId } from '@core/types';
import { barringKeeper, doorBlocked, type DoorDef, type RoomDef, type WallSide } from '../world/rooms';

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

/** One door on a route: go through `doorId` of `roomId`. */
export interface Step {
	roomId: RoomId;
	doorId: string;
}

/**
 * The shortest route from `from` to `to` through doors open now, door by door; empty when already there,
 * null when none leads there. Of two routes as short, the one through fewer unvisited rooms wins, so it
 * leads on from where the family has been.
 */
export function route(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, known: ReadonlySet<RoomId>, from: RoomId, to: RoomId): Step[] | null {
	if (!rooms[from] || !rooms[to]) return null;
	// Steps first, unvisited rooms second: one number, since no route has a thousand rooms.
	const cost = new Map<RoomId, number>([[from, 0]]);
	const via = new Map<RoomId, Step>();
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
	if (from !== to && !via.has(to)) return null;
	const steps: Step[] = [];
	for (let id = to; id !== from; id = via.get(id)!.roomId) steps.unshift(via.get(id)!);
	return steps;
}

/** The first door out of the known rooms on the route to `to`. Null when `to` is known, or no open route reaches it. */
export function wayToward(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, known: ReadonlySet<RoomId>, from: RoomId, to: RoomId): Step | null {
	if (known.has(to)) return null;
	const steps = route(save, rooms, known, from, to);
	return steps?.find((step, i) => known.has(step.roomId) && !known.has(steps[i + 1]?.roomId ?? to)) ?? null;
}

/** The way not yet taken with the fewest doors between it and `from` (#571), or null when none can be reached. `into` limits it to ways into some rooms. */
export function nearestWay(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, known: ReadonlySet<RoomId>, from: RoomId, into: (room: RoomDef) => boolean = () => true): Step | null {
	let best: { way: Step; steps: number } | null = null;
	for (const { roomId, doorId, to } of openWays(save, rooms, known)) {
		if (!into(rooms[to]!)) continue;
		const steps = route(save, rooms, known, from, roomId)?.length;
		if (steps !== undefined && steps < (best?.steps ?? Infinity)) best = { way: { roomId, doorId }, steps };
	}
	return best?.way ?? null;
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

/** The next goal and where its mark goes: on the seal's room once known, else on a way out of the known rooms. */
export interface Goal {
	/** Null once every seal is broken and only ways not yet taken are left. */
	seal: Seal | null;
	/** The seal's room is known, so the mark sits on it. */
	known: boolean;
	/** Else the way to take: towards the seal when an open route leads there, or the nearest one not yet taken. */
	way: Step | null;
	/** `way` is only the nearest, not one towards a seal. */
	nearest?: true;
}

/** Null when there is nothing left to point at. */
export function nextGoal(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, start: RoomId, currentRoom: RoomId | null): Goal | null {
	const seal = nextSeal(save, rooms, start);
	const known = knownRooms(save, rooms, currentRoom);
	if (seal && known.has(seal.roomId)) return { seal, known: true, way: null };
	const toward = seal && currentRoom ? wayToward(save, rooms, known, currentRoom, seal.roomId) : null;
	if (toward) return { seal, known: false, way: toward };
	const way = currentRoom ? nearestWay(save, rooms, known, currentRoom) : null;
	if (way) return { seal, known: false, way, nearest: true };
	return seal ? { seal, known: false, way: null } : null;
}

/**
 * What the pointer leads to (#571): the goal the map's star marks, once play may point at it (`goalShown`). Until
 * then the seal is left out and it is the nearest way not yet taken. In the room where the pot trail starts, a way
 * into a teaching room not yet seen comes before nearer ones, since that is where the pots lead.
 */
export function pointerGoal(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, start: RoomId, currentRoom: RoomId): Goal | null {
	if (goalShown(save, currentRoom)) return nextGoal(save, rooms, start, currentRoom);
	const known = knownRooms(save, rooms, currentRoom);
	const trail = rooms[currentRoom]?.onboarding === 'pots' ? nearestWay(save, rooms, known, currentRoom, (room) => room.onboarding !== undefined) : null;
	const way = trail ?? nearestWay(save, rooms, known, currentRoom);
	return way && { seal: null, known: false, way, nearest: true };
}

/** What to point at in the heir's own room to lead to the goal's mark (#571), and how many doors away the mark is. */
export interface Pointing {
	target: { doorId: string } | { propId: string } | { spawnId: string };
	steps: number;
}

export function pointTo(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, goal: Goal | null, from: RoomId): Pointing | null {
	const mark = goal?.known ? goal.seal?.roomId : goal?.way?.roomId;
	if (!goal || !mark) return null;
	const steps = route(save, rooms, knownRooms(save, rooms, from), from, mark);
	if (!steps) return null;
	if (steps[0]) return { target: { doorId: steps[0].doorId }, steps: steps.length };
	return { target: goal.way ? { doorId: goal.way.doorId } : { propId: goal.seal!.sealId }, steps: 0 };
}

/**
 * What the pointer shows from `from` (#571). While its keeper bars the next seal, the stone answers nobody, so the
 * pointer leads to the keeper by the shortest open way, and in its room to the keeper itself. A friendly one lets
 * the heir by as they walk on, so there it leads on to the seal. The map's star stays on the seal.
 */
export function pointerTo(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, start: RoomId, from: RoomId): Pointing | null {
	const goal = pointerGoal(save, rooms, start, from);
	const keeper = goal?.seal ? barringKeeper(save, goal.seal.sealId) : null;
	const lair = keeper && Object.values(rooms).find((r) => r.states.base.spawns.some((s) => s.id === keeper))?.id;
	if (!keeper || !lair) return pointTo(save, rooms, goal, from);
	const known = knownRooms(save, rooms, from);
	const steps = route(save, rooms, known, from, lair);
	if (steps?.[0]) return { target: { doorId: steps[0].doorId }, steps: steps.length };
	if (steps) {
		const past = save.guardians[keeper]?.disposition === 'friendly' ? route(save, rooms, known, from, goal!.seal!.roomId) : null;
		return past?.[0] ? { target: { doorId: past[0].doorId }, steps: 0 } : { target: { spawnId: keeper }, steps: 0 };
	}
	// No way to the keeper is open: anywhere new.
	const way = nearestWay(save, rooms, known, from);
	return way && pointTo(save, rooms, { seal: null, known: false, way, nearest: true }, from);
}

/** Whether the family has seen every room there is. */
export function seenAll(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>): boolean {
	return Object.keys(rooms).every((id) => save.rooms[id]?.visited);
}
