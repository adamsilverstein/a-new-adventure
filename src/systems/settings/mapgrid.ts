import type { KingdomSave } from '@core/kingdom';
import type { RoomId, RoomStateId } from '@core/types';
import type { DoorTell, RoomDef, WallSide } from '../world/rooms';

export type Cell = { x: number; y: number };

const STEP: Record<WallSide, Cell> = { north: { x: 0, y: -1 }, south: { x: 0, y: 1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 } };

/**
 * A grid cell for every room: its `map` cell when authored, else one step
 * from an already placed neighbour through the door's wall (the nearest free
 * cell if that is taken). Deterministic, so the map never reshuffles.
 */
export function layoutRooms(rooms: Record<RoomId, RoomDef>): Map<RoomId, Cell> {
	const placed = new Map<RoomId, Cell>();
	const taken = new Set<string>();
	const key = (c: Cell) => `${c.x},${c.y}`;
	const put = (id: RoomId, c: Cell) => {
		placed.set(id, c);
		taken.add(key(c));
	};
	const ids = Object.keys(rooms).sort();
	for (const id of ids) {
		const cell = rooms[id].map;
		if (cell && !taken.has(key(cell))) put(id, { x: cell.x, y: cell.y });
	}
	const nearestFree = (c: Cell): Cell => {
		for (let r = 0; ; r++) {
			for (let dy = -r; dy <= r; dy++) {
				for (let dx = -r; dx <= r; dx++) {
					if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
					const next = { x: c.x + dx, y: c.y + dy };
					if (!taken.has(key(next))) return next;
				}
			}
		}
	};
	for (;;) {
		const queue = [...placed.keys()];
		while (queue.length) {
			const id = queue.shift()!;
			const from = placed.get(id)!;
			for (const door of rooms[id]?.doors ?? []) {
				if (placed.has(door.to) || !rooms[door.to]) continue;
				put(door.to, nearestFree({ x: from.x + STEP[door.side].x, y: from.y + STEP[door.side].y }));
				queue.push(door.to);
			}
		}
		const rest = ids.find((id) => !placed.has(id));
		if (!rest) return placed;
		put(rest, nearestFree({ x: 0, y: 0 }));
	}
}

export interface MapRoom {
	roomId: RoomId;
	cell: Cell;
	stateId: RoomStateId;
	/** Designer label of the current state, for changed rooms. */
	stateLabel: string | null;
	tell: DoorTell | null;
	changedInGeneration: number;
	current: boolean;
	relics: { coins: number; heirName: string }[];
	/** A crest-locked ancestor chest is still waiting here. */
	stash: boolean;
	/** Walls with a door into another known room. */
	links: WallSide[];
}

/** Known rooms only: visited ones, plus the room the heir is standing in. Unvisited rooms stay hidden. */
export function mapRooms(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>, currentRoom: RoomId | null, layout = layoutRooms(rooms)): MapRoom[] {
	const known = new Set(Object.entries(save.rooms).filter(([id, r]) => r.visited && rooms[id]).map(([id]) => id));
	if (currentRoom && rooms[currentRoom]) known.add(currentRoom);
	return [...known].sort().map((roomId) => {
		const def = rooms[roomId];
		const record = save.rooms[roomId];
		const stateId = record?.stateId ?? 'base';
		const state = def.states[stateId];
		const changed = stateId !== 'base' && !!state;
		return {
			roomId,
			cell: layout.get(roomId) ?? { x: 0, y: 0 },
			stateId,
			stateLabel: changed ? state.label : null,
			tell: changed ? (state.tell ?? null) : null,
			changedInGeneration: record?.changedInGeneration ?? 0,
			current: roomId === currentRoom,
			relics: save.relics.filter((r) => r.roomId === roomId).map((r) => ({ coins: r.coins, heirName: r.heirName })),
			stash: save.stashes.some((s) => s.roomId === roomId && !s.opened),
			links: [...new Set(def.doors.filter((d) => known.has(d.to)).map((d) => d.side))],
		};
	});
}
