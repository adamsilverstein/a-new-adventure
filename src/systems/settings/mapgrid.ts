import { lyingRelics, type KingdomSave, type RegionEvent } from '@core/kingdom';
import type { RoomArea, RoomId, RoomStateId } from '@core/types';
import type { DoorTell, RoomDef, WallSide } from '../world/rooms';
import { knownRooms, openWays, type Goal, type Way } from './goal';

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
	area: RoomArea;
	cell: Cell;
	stateId: RoomStateId;
	/** Designer label of the current state, for changed rooms. */
	stateLabel: string | null;
	tell: DoorTell | null;
	changedInGeneration: number;
	/** The river's turn that made this change, when it wasn't an heir's doing. */
	turn: RegionEvent['kind'] | null;
	current: boolean;
	relics: { coins: number; heirName: string }[];
	/** An enemy here has a fallen heir's cape, and any coins they carried (#638). Those coins are not among `relics`. */
	thief?: { name: string; heirName: string; coins: number };
	/** A crest-locked ancestor chest is still waiting here. */
	stash: boolean;
	/** Walls with a door into another known room. */
	links: WallSide[];
	/** Open doors into rooms nobody has visited (#437). `goal` marks the one that leads towards the next seal. */
	ways: MapWay[];
	/** The next seal to break is in this room. */
	goal: boolean;
}

export type MapWay = Pick<Way, 'side' | 'shift'> & {
	goal: boolean;
	/** Marked as the nearest way not yet taken, not as one towards a seal (#571). */
	nearest?: true;
};

/**
 * Known rooms only: visited ones, plus the room the heir is standing in. Unvisited rooms stay hidden;
 * a known room's `ways` say where one lies. `goal` (see `nextGoal`) puts the goal mark on its room or way.
 */
export function mapRooms(
	save: Readonly<KingdomSave>,
	rooms: Record<RoomId, RoomDef>,
	currentRoom: RoomId | null,
	layout = layoutRooms(rooms),
	goal: Goal | null = null,
): MapRoom[] {
	const known = knownRooms(save, rooms, currentRoom);
	const ways = openWays(save, rooms, known);
	return [...known].sort().map((roomId) => {
		const def = rooms[roomId];
		const record = save.rooms[roomId];
		const stateId = record?.stateId ?? 'base';
		const state = def.states[stateId];
		const changed = stateId !== 'base' && !!state;
		const changedIn = record?.changedInGeneration ?? 0;
		return {
			roomId,
			area: def.area,
			cell: layout.get(roomId) ?? { x: 0, y: 0 },
			stateId,
			stateLabel: changed ? state.label : null,
			tell: changed ? (state.tell ?? null) : null,
			changedInGeneration: changedIn,
			turn: (changed && (save.regionEvents ?? []).find((e) => e.generation === changedIn && e.rooms.includes(roomId))?.kind) || null,
			current: roomId === currentRoom,
			...(save.grudge?.roomId === roomId && { thief: { name: save.grudge.name, heirName: save.grudge.heirName, coins: save.relics.find((r) => r.id === save.grudge!.relicId)?.coins ?? 0 } }),
			relics: lyingRelics(save).filter((r) => r.roomId === roomId).map((r) => ({ coins: r.coins, heirName: r.heirName })),
			stash: save.stashes.some((s) => s.roomId === roomId && !s.opened),
			links: [...new Set(def.doors.filter((d) => known.has(d.to)).map((d) => d.side))],
			ways: ways
				.filter((w) => w.roomId === roomId)
				.map((w) => {
					const marked = goal?.way?.roomId === roomId && goal.way.doorId === w.doorId;
					return { side: w.side, shift: w.shift, goal: marked, ...(marked && goal.nearest ? { nearest: true as const } : {}) };
				}),
			goal: !!goal?.known && goal.seal?.roomId === roomId,
		};
	});
}

export interface MapBand {
	area: RoomArea;
	/** First and last map row holding a known room of this area. */
	from: number;
	to: number;
}

/**
 * One band of map rows per region with a known room, north first. Regions sit
 * in rows of their own (the river at y -10 to -14, above the forest); if two
 * ever share a row there are no bands, since they would overlap.
 */
export function mapBands(known: readonly Pick<MapRoom, 'area' | 'cell'>[]): MapBand[] {
	const bands = new Map<RoomArea, MapBand>();
	for (const { area, cell } of known) {
		const band = bands.get(area);
		if (!band) bands.set(area, { area, from: cell.y, to: cell.y });
		else {
			band.from = Math.min(band.from, cell.y);
			band.to = Math.max(band.to, cell.y);
		}
	}
	const sorted = [...bands.values()].sort((a, b) => a.from - b.from);
	return sorted.some((band, i) => i > 0 && band.from <= sorted[i - 1]!.to) ? [] : sorted;
}
