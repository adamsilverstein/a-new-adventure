import type { RoomId, RoomStateId } from '@core/types';
import type { RoomDef } from './types';
import { backAlley } from './back-alley';
import { cellar } from './cellar';
import { chapel } from './chapel';
import { crackedWall } from './cracked-wall';
import { dashGap } from './dash-gap';
import { FOREST_ROOMS } from './forest';
import { RIVER_ROOMS } from './river';
import { marketStreet } from './market-street';
import { potCorridor } from './pot-corridor';
import { village } from './village';
import { wellYard } from './well-yard';
import { withPrizes } from './prizes';
import { withVariants } from './variants';

export type * from './types';
export { DANGER_BODY_CAP, DANGER_SLOTS, bodiesOf, dangerSpawns, isFirstLook, onFirstLook, type DangerKind, type DangerSlot, type DangerSlots } from './danger';
export { AMBUSH_WAVES, ambushWave, cutOff, fitsAmbush, landInSight, outOfReach, type Ambusher } from './ambush';
export { canReach, settleGrudge, spawnsIn, stayedSpot, thiefSpawn, wearerFor } from './thief';
export { barringKeeper, LEAVES_NO_HEIR, SEAL_KEEPERS } from './keepers';
export { deriveState, type StatePatch } from './derive';
export { VARIANTS, withVariants } from './variants';
export { PRIZES, withPrizes } from './prizes';
export { NAME_PREPOSITIONS, NO_ARTICLE_NAMES, NO_ARTICLE_ROOMS, ROOM_PREPOSITIONS } from './prepositions';
export { FOREST_ROOMS, FOREST_SETS } from './forest';
export { RIVER_NAMES, RIVER_NOTES, RIVER_OPEN, RIVER_PLACES, RIVER_PRIZES, RIVER_ROOMS, RIVER_SETS } from './river';

/**
 * All rooms, keyed by id: base layouts (one file per room) merged with the
 * per-generation states in variants.ts, then each changed state's
 * detour prize from prizes.ts.
 *
 * Graph: village -> pot-corridor -> dash-gap -> cracked-wall -> back-alley
 * loops home through market-street or chapel -> well-yard; cellar hangs off well-yard.
 * The forest starts north of back-alley (see forest/index.ts), and the river north of
 * the forest's seal-stone (see river/index.ts).
 */
export const ROOMS: Record<RoomId, RoomDef> = withPrizes(withVariants([
	village,
	potCorridor,
	dashGap,
	crackedWall,
	backAlley,
	marketStreet,
	chapel,
	wellYard,
	cellar,
	...FOREST_ROOMS,
	...RIVER_ROOMS,
]));

/** The room every run starts in. */
export const START_ROOM: RoomId = village.id;

/** Rooms that have at least one non-base state, i.e. candidates for a generation change. */
export function changeableRooms(rooms: Record<RoomId, RoomDef> = ROOMS): RoomDef[] {
	return Object.values(rooms).filter((r) => Object.keys(r.states).some((s) => s !== 'base'));
}

/** Widest gap the onboarding may ask the heir to dash over, in metres. The heir's dash covers about 3.4 m, so this leaves a generous run-up. */
export const MAX_DASH_GAP = 1.8;

/** Closest a spawn may be to where the heir walks in, so arriving never costs a heart at once. Casters reach further. A tank keeps out of its own sight of the door, so it is met asleep. */
export const SPAWN_CLEARANCE = { melee: 6, ranged: 9, tank: 7 } as const;

/** What a door check may need to know beyond the two joined rooms. Leave out what doesn't apply; missing means base state, unbroken seals. */
export interface DoorWorld {
	/** The state of any room, for `openedBy`. */
	stateOf?: (roomId: RoomId) => RoomStateId;
	/** Whether a seal is broken, for `sealedBy`. */
	sealBroken?: (sealId: string) => boolean;
}

/**
 * Whether a door is barred, given the state of the room it's in and the room behind it.
 * A door is barred if either side's state bars it, unless either side is in a changed
 * state that has dropped a bar its base had: clearing a path from one room opens it from both.
 * Two M3a rules sit on top: a door `openedBy` another room's state opens while that room is
 * in it, and a door `sealedBy` a seal stays shut until the seal breaks, whatever the states say.
 */
export function doorBlocked(rooms: Record<RoomId, RoomDef>, roomId: RoomId, stateId: RoomStateId, doorId: string, behindStateId: RoomStateId, world: DoorWorld = {}): boolean {
	const room = rooms[roomId];
	const door = room?.doors.find((d) => d.id === doorId);
	if (!room || !door) return false;
	const behind = rooms[door.to];
	const back = behind?.doors.find((d) => d.id === door.toDoor);
	const seal = door.sealedBy ?? back?.sealedBy;
	if (seal && !(world.sealBroken?.(seal) ?? false)) return true;
	const opener = door.openedBy ?? back?.openedBy;
	if (opener && opener.states.includes(world.stateOf?.(opener.roomId) ?? 'base')) return false;
	const bars = (r: RoomDef | undefined, s: RoomStateId, id: string) => Boolean(r?.states[s]?.blockedDoors?.includes(id));
	const opens = (r: RoomDef | undefined, s: RoomStateId, id: string) => s !== 'base' && bars(r, 'base', id) && !bars(r, s, id);
	if (opens(room, stateId, doorId) || opens(behind, behindStateId, door.toDoor)) return false;
	return bars(room, stateId, doorId) || bars(behind, behindStateId, door.toDoor);
}

/** Rooms reachable from `start` through doors. */
export function reachableRooms(start: RoomId = START_ROOM, rooms: Record<RoomId, RoomDef> = ROOMS): Set<RoomId> {
	const seen = new Set<RoomId>();
	const queue = [start];
	while (queue.length) {
		const id = queue.shift()!;
		if (seen.has(id) || !rooms[id]) continue;
		seen.add(id);
		for (const door of rooms[id].doors) queue.push(door.to);
	}
	return seen;
}

/** Closest an NPC may stand to a door (threshold or arrival point) or a prop, so it never blocks a way through or a smash. */
export const NPC_CLEARANCE = 2;

/** Where the heir arrives through `door`: 1.5 m inside it. Mirrors world/geometry's arrivalPoint. */
export function arrival(room: RoomDef, door: RoomDef['doors'][number]): { x: number; z: number } {
	const hw = room.size.width / 2 - 1.5;
	const hd = room.size.depth / 2 - 1.5;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

/** Seconds from a door at which a running heir counts as on their way out of it, and the metres their line may miss it by. */
export const LEAVING = { seconds: 2.5, aside: 3, speed: 1 } as const;

/** Whether an heir here, moving like this, is running for a door and nearly there: whatever starts now, they won't see much of it. */
export function leaving(room: RoomDef, at: { x: number; z: number }, velocity: { x: number; z: number }): boolean {
	const speed = Math.hypot(velocity.x, velocity.z);
	if (speed < LEAVING.speed) return false;
	return room.doors.some((door) => {
		const to = arrival(room, door);
		const [dx, dz] = [to.x - at.x, to.z - at.z];
		const ahead = (dx * velocity.x + dz * velocity.z) / speed;
		const aside = Math.abs(dx * velocity.z - dz * velocity.x) / speed;
		return ahead > 0 && ahead <= speed * LEAVING.seconds && aside <= LEAVING.aside;
	});
}

/**
 * A tell board skips doors this close to it: the door's own caption shows within 6 m,
 * so an arm there would only repeat it.
 */
export const TELL_BOARD_SKIP_M = 6;

/** Doors a room's tell board may carry an arm for (when the room behind is changed). */
export function tellBoardDoors(room: RoomDef): RoomDef['doors'] {
	const board = room.tellBoard;
	if (!board) return [];
	return room.doors.filter((d) => {
		const t = threshold(room, d);
		return Math.hypot(t.x - board.x, t.z - board.z) >= TELL_BOARD_SKIP_M;
	});
}

/** Middle of the doorway, on the wall line. */
function threshold(room: RoomDef, door: RoomDef['doors'][number]): { x: number; z: number } {
	const hw = room.size.width / 2;
	const hd = room.size.depth / 2;
	if (door.side === 'north') return { x: door.offset, z: -hd };
	if (door.side === 'south') return { x: door.offset, z: hd };
	if (door.side === 'east') return { x: hw, z: door.offset };
	return { x: -hw, z: door.offset };
}

/** Data-integrity checks. Returns human-readable problems; empty means valid. */
export function validateRooms(rooms: Record<RoomId, RoomDef> = ROOMS): string[] {
	const problems: string[] = [];
	const mapCells = new Map<string, RoomId>();
	for (const [key, room] of Object.entries(rooms)) {
		if (key !== room.id) problems.push(`${key}: key does not match id ${room.id}`);
		if (room.map) {
			const cell = `${room.map.x},${room.map.y}`;
			const other = mapCells.get(cell);
			if (other) problems.push(`${room.id}: map cell ${cell} is taken by ${other}`);
			mapCells.set(cell, room.id);
		}
		for (const stateId of Object.values(room.states).flatMap((s) => s.from ?? [])) {
			if (!room.states[stateId]) problems.push(`${room.id}: a state follows unknown state ${stateId}`);
		}
		for (const door of room.doors) {
			const target = rooms[door.to];
			if (!target) {
				problems.push(`${room.id}.${door.id}: leads to unknown room ${door.to}`);
				continue;
			}
			// Only the room: its states may land later than the door (ruined-bridge's `fallen` comes with the bridge chain, W2-03).
			if (door.openedBy && !rooms[door.openedBy.roomId]) problems.push(`${room.id}.${door.id}: opened by unknown room ${door.openedBy.roomId}`);
			else if (door.openedBy) {
				const opener = rooms[door.openedBy.roomId];
				// Checked once the opener has states of its own, so a stub can name a state that lands later.
				if (Object.keys(opener.states).length > 1) {
					for (const s of door.openedBy.states) if (!opener.states[s]) problems.push(`${room.id}.${door.id}: opened by unknown state ${door.openedBy.roomId}/${s}`);
				}
			}
			const back = target.doors.find((d) => d.id === door.toDoor);
			if (!back) problems.push(`${room.id}.${door.id}: ${door.to} has no door ${door.toDoor}`);
			else if (back.to !== room.id || back.toDoor !== door.id) {
				problems.push(`${room.id}.${door.id}: ${door.to}.${back.id} does not lead back`);
			}
		}
		const { width, depth } = room.size;
		const inside = (x: number, z: number) => Math.abs(x) < width / 2 && Math.abs(z) < depth / 2;
		if (!inside(room.spawn.x, room.spawn.z)) problems.push(`${room.id}: spawn is outside the room`);
		for (const door of room.doors) {
			const along = door.side === 'north' || door.side === 'south' ? width : depth;
			if (Math.abs(door.offset) + (door.width ?? 2) / 2 > along / 2 - 0.5) problems.push(`${room.id}.${door.id}: door runs off its wall`);
			if (room.doors.some((d) => d !== door && d.id === door.id)) problems.push(`${room.id}: door id ${door.id} is used twice`);
		}
		const propIds = new Map<string, string>();
		for (const [stateId, state] of Object.entries(room.states)) {
			if (stateId !== 'base' && !state.tell) problems.push(`${room.id}/${stateId}: changed state needs a door tell`);
			const blockIds = state.blocks.flatMap((b) => (b.id ? [b.id] : []));
			if (new Set(blockIds).size !== blockIds.length) problems.push(`${room.id}/${stateId}: duplicate block id`);
			for (const block of state.blocks) {
				if ((block.kind === 'gap' || block.kind === 'plank') && Math.min(block.w, block.d) > MAX_DASH_GAP) {
					problems.push(`${room.id}/${stateId}: ${block.kind} ${block.id ?? ''} is wider than a dash (${MAX_DASH_GAP} m)`);
				}
				if (block.kind === 'plank' && !block.id) problems.push(`${room.id}/${stateId}: plank needs an id`);
			}
			for (const spawn of state.spawns) {
				if (spawn.kind === 'tank' && state.spawns.some((s) => s !== spawn && s.kind === 'tank')) problems.push(`${room.id}/${stateId}: more than one tank`);
				if (spawn.perch && spawn.kind !== 'caster') problems.push(`${room.id}/${stateId}: spawn ${spawn.id} perches but isn't a caster`);
				if (spawn.arena) {
					const a = spawn.arena;
					if (spawn.kind !== 'guardian') problems.push(`${room.id}/${stateId}: spawn ${spawn.id} has an arena but isn't a guardian`);
					if (Math.abs(a.x) + a.w / 2 > width / 2 || Math.abs(a.z) + a.d / 2 > depth / 2) problems.push(`${room.id}/${stateId}: arena of ${spawn.id} runs outside the room`);
				}
				const clearance = spawn.kind === 'caster' ? SPAWN_CLEARANCE.ranged : spawn.kind === 'tank' ? SPAWN_CLEARANCE.tank : SPAWN_CLEARANCE.melee;
				for (const door of room.doors) {
					const at = arrival(room, door);
					if (Math.hypot(at.x - spawn.x, at.z - spawn.z) < clearance) {
						problems.push(`${room.id}/${stateId}: spawn ${spawn.id} is within ${clearance} m of the ${door.id} door`);
					}
				}
			}
			for (const prop of state.props) {
				if (!inside(prop.x, prop.z)) problems.push(`${room.id}/${stateId}: prop ${prop.id} is outside the room`);
				if (state.props.some((p) => p !== prop && p.id === prop.id)) problems.push(`${room.id}/${stateId}: prop id ${prop.id} is used twice`);
				const seen = propIds.get(prop.id);
				if (seen && seen !== prop.kind) problems.push(`${room.id}: prop id ${prop.id} reused for a different kind`);
				propIds.set(prop.id, prop.kind);
			}
			for (const npc of state.npcs ?? []) {
				if (!inside(npc.x, npc.z)) problems.push(`${room.id}/${stateId}: npc ${npc.id} is outside the room`);
				if (state.npcs!.some((n) => n !== npc && n.id === npc.id)) problems.push(`${room.id}/${stateId}: npc id ${npc.id} is used twice`);
				for (const door of room.doors) {
					const at = arrival(room, door);
					const sill = threshold(room, door);
					if (Math.min(Math.hypot(at.x - npc.x, at.z - npc.z), Math.hypot(sill.x - npc.x, sill.z - npc.z)) < NPC_CLEARANCE) {
						problems.push(`${room.id}/${stateId}: npc ${npc.id} is within ${NPC_CLEARANCE} m of the ${door.id} door`);
					}
				}
				for (const prop of state.props) {
					if (Math.hypot(prop.x - npc.x, prop.z - npc.z) < NPC_CLEARANCE) problems.push(`${room.id}/${stateId}: npc ${npc.id} is within ${NPC_CLEARANCE} m of prop ${prop.id}`);
				}
				for (const block of state.blocks) {
					if (block.kind === 'water') continue;
					if (Math.abs(npc.x - block.x) < block.w / 2 + 0.5 && Math.abs(npc.z - block.z) < block.d / 2 + 0.5) {
						problems.push(`${room.id}/${stateId}: npc ${npc.id} stands in block ${block.id ?? block.kind}`);
					}
				}
			}
			for (const doorId of state.blockedDoors ?? []) {
				if (!room.doors.some((d) => d.id === doorId)) problems.push(`${room.id}/${stateId}: blocks unknown door ${doorId}`);
			}
			// On the river, `barricaded` means barred (#95): its tell shows on every door into the room, so the state must bar them all.
			if (room.area === 'river' && state.tell?.kind === 'barricaded') {
				for (const door of room.doors) {
					if (!state.blockedDoors?.includes(door.id)) problems.push(`${room.id}/${stateId}: barricaded tell on the ${door.id} door, which this state leaves open`);
					// `openedBy` wins over bars, so such a door can be open whatever this state says.
					const back = rooms[door.to]?.doors.find((d) => d.id === door.toDoor);
					if (door.openedBy || back?.openedBy) problems.push(`${room.id}/${stateId}: barricaded tell on the ${door.id} door, which another room's state can open`);
				}
			}
		}
	}
	if (rooms[START_ROOM]) {
		const reachable = reachableRooms(START_ROOM, rooms);
		for (const id of Object.keys(rooms)) if (!reachable.has(id)) problems.push(`${id}: not reachable from ${START_ROOM}`);
	}
	return problems;
}

export { GIVE_SPOTS, PATH_POSTS, riverLamps, signSpot } from './family-works';
