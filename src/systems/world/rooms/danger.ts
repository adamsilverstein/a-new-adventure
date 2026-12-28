import { ADDED_ID } from '@core/danger';
import { Rng } from '@core/rng';
import type { RoomArea, RoomStateId } from '@core/types';
import { waystonesIn } from '../waystones';
import { NPC_CLEARANCE, SPAWN_CLEARANCE, arrival } from '.';
import { behindProp, hiddenFrom, propGap } from './footprints';
import type { PropKind, RoomDef, RoomStateDef, SpawnDef } from './types';

/** Kinds danger may add. A new enemy kind joins by appearing in `DANGER_SLOTS`. */
export type DangerKind = Exclude<SpawnDef['kind'], 'guardian'>;

/**
 * One extra enemy: the kind on the list the room has fewest of (the earlier one on a tie),
 * so groups grow mixed. A kind with no fair spot in the room is passed over.
 */
export interface DangerSlot {
	kinds: readonly DangerKind[];
	/** Swarm size, when the slot lands on a swarm. */
	count?: number;
}

/** What each danger level adds in a region, on top of the levels below. Index 0 is level 0: nothing. */
export type DangerSlots = Record<RoomArea, readonly (readonly DangerSlot[])[]>;

export const DANGER_SLOTS: DangerSlots = {
	// Nothing heals on the road north, so the village grows last and least.
	village: [[], [], [{ kinds: ['weak-rusher'] }], []],
	// Level 1 can come from two finds alone, before the stag, so the forest starts small.
	forest: [[], [{ kinds: ['weak-rusher'] }], [{ kinds: ['caster', 'rusher'] }], [{ kinds: ['swarm', 'rusher', 'caster'], count: 4 }]],
	river: [[], [{ kinds: ['caster', 'rusher'] }], [{ kinds: ['rusher', 'caster'] }], [{ kinds: ['swarm', 'rusher', 'caster'], count: 4 }]],
	castle: [[]],
};

/** Whether a family is having its first look at the river (#783): danger 1, the least there is there. From the next level on it bites. */
export const isFirstLook = (area: RoomArea | undefined, level: number): boolean => area === 'river' && level === 1;

/** Hits a weak rusher takes on a first look at the river when no other rusher stands with it: one alone at one hit is no fight. */
const LONE_HEALTH = 2;

/**
 * A room's enemies as a first look at the river has them (#783): its rushers are weak ones. The one with an heir's cape
 * (`thief`) has grown since and stays full, and a gentle room was measured for beginners as it is. A spawn's own `firstLook` says otherwise.
 */
export function onFirstLook(room: RoomDef, spawns: readonly SpawnDef[], thief: string | null): SpawnDef[] {
	if (room.gentle) return [...spawns];
	const here = spawns.filter((s) => s.firstLook !== 'away' || s.id === thief);
	const alone = here.filter((s) => s.kind === 'rusher' || s.kind === 'weak-rusher').length === 1;
	return here.map((s) => (s.kind === 'rusher' && s.firstLook !== 'full' && s.id !== thief ? { ...s, kind: 'weak-rusher', ...(alone && { health: LONE_HEALTH }) } : s));
}

/** Most bodies danger fills a room to: swarm-hive overgrown's ten, the busiest authored room, so no frame costs more than one already shipped. */
export const DANGER_BODY_CAP = 10;

/** Bodies in a list of spawns. A swarm that leaves its size to the region counts as the biggest a swarm may be. */
export function bodiesOf(spawns: readonly SpawnDef[]): number {
	return spawns.reduce((n, s) => n + (s.kind === 'swarm' ? (s.count ?? 8) : 1), 0);
}

const CELL = 0.5;
/** Metres kept from walls, prop and block faces, and other spawns. */
export const MARGIN = { wall: 1, prop: 0.6, block: 0.5, spawn: 1.5 } as const;
/** Metres kept from doors. A swarm hovers up to 2.2 m from its spawn point, so it starts further off than a rusher. */
export function clearanceOf(kind: DangerKind): number {
	if (kind === 'caster') return SPAWN_CLEARANCE.ranged;
	if (kind === 'swarm') return 8;
	return kind === 'tank' ? SPAWN_CLEARANCE.tank : SPAWN_CLEARANCE.melee;
}
/** Someone up to this far from open floor, metres, against a wall or a pot, is taken to stand on it. */
const FOOTING = 1.5;
/** Props that seal off what is behind them until the heir breaks them. */
const SEALING: ReadonlySet<PropKind> = new Set(['cracked-wall', 'rotten-log']);
/** Extras join the room's own fight: this close to one of its enemies. */
const NEAR_FIGHT = 8;

export interface Spot {
	x: number;
	z: number;
}

/** Floor an extra may stand on: on the grid, off every block and prop, and walkable from an open door, or from `from` if given. */
export function floorSpots(room: RoomDef, state: RoomStateDef, from?: Spot): Spot[] {
	const hw = room.size.width / 2;
	const hd = room.size.depth / 2;
	const nx = Math.floor(room.size.width / CELL) + 1;
	const nz = Math.floor(room.size.depth / CELL) + 1;
	const at = (i: number): Spot => ({ x: -hw + (i % nx) * CELL, z: -hd + Math.floor(i / nx) * CELL });
	const open = Array.from({ length: nx * nz }, (_, i) => {
		const { x, z } = at(i);
		if (Math.abs(x) > hw - MARGIN.block || Math.abs(z) > hd - MARGIN.block) return false;
		if (state.props.some((p) => SEALING.has(p.kind) && propGap(p, { x, z }) < MARGIN.block)) return false;
		return state.blocks.every((b) => b.kind === 'water' || Math.max(Math.abs(x - b.x) - b.w / 2, Math.abs(z - b.z) - b.d / 2) >= MARGIN.block);
	});
	// Flood from the doors. A plank may break, a gap needs a dash and a cracked wall needs breaking, so none counts as a way.
	const reached = new Set<number>();
	const queue: number[] = [];
	const visit = (i: number) => {
		if (!open[i] || reached.has(i)) return;
		reached.add(i);
		queue.push(i);
	};
	if (from) {
		let nearest = -1;
		let best = FOOTING;
		open.forEach((is, i) => {
			const d = is ? Math.hypot(at(i).x - from.x, at(i).z - from.z) : Infinity;
			if (d < best) [nearest, best] = [i, d];
		});
		if (nearest >= 0) visit(nearest);
	} else for (const door of room.doors) {
		if (state.blockedDoors?.includes(door.id)) continue;
		const a = arrival(room, door);
		visit(Math.round((a.z + hd) / CELL) * nx + Math.round((a.x + hw) / CELL));
	}
	for (let head = 0; head < queue.length; head++) {
		const i = queue[head]!;
		const col = i % nx;
		if (col > 0) visit(i - 1);
		if (col < nx - 1) visit(i + 1);
		visit(i - nx);
		visit(i + nx);
	}
	const off = (p: Spot, q: Spot, d: number) => Math.hypot(p.x - q.x, p.z - q.z) >= d;
	return queue
		.map(at)
		.filter((p) => Math.abs(p.x) <= hw - MARGIN.wall && Math.abs(p.z) <= hd - MARGIN.wall && state.props.every((q) => propGap(q, p) >= MARGIN.prop) && (state.npcs ?? []).every((q) => off(p, q, NPC_CLEARANCE)));
}

/** Picks from some spots those in sight of every open door if there are any, else of as many as can be, so whoever stands there is a threat to read and not an ambush. */
export function inSight(room: RoomDef, state: RoomStateDef): (spots: readonly Spot[]) => Spot[] {
	const open = room.doors.filter((d) => !state.blockedDoors?.includes(d.id)).map((d) => arrival(room, d));
	const sights = new Map<Spot, number>();
	const seenFrom = (p: Spot): number => {
		let n = sights.get(p);
		if (n === undefined) sights.set(p, (n = behindProp(state, p) ? 0 : open.filter((d) => !hiddenFrom(state, d, p)).length));
		return n;
	};
	return (spots) => {
		const best = Math.max(...spots.map(seenFrom));
		return spots.filter((p) => seenFrom(p) === best);
	};
}

/**
 * The enemies danger adds to a room (#569), by the rules authored spawns follow. The same for the
 * same kingdom seed, and a level only ever adds to the one below. None where the room has no fight
 * of its own, where a guardian or a tank stands (that room is hard enough), or in a teaching or `gentle` room.
 */
export function dangerSpawns(room: RoomDef, stateId: RoomStateId, level: number, seed: number, slots: DangerSlots = DANGER_SLOTS): SpawnDef[] {
	const state = room.states[stateId] ?? room.states.base;
	const grown = level - (room.dangerDelay ?? 0);
	if (grown <= 0 || room.gentle || room.onboarding || !state.spawns.length || state.spawns.some((s) => s.kind === 'guardian' || s.kind === 'tank')) return [];
	const wanted = slots[room.area].slice(0, grown + 1).flat();
	if (!wanted.length) return [];

	const floor = floorSpots(room, state);
	const doors = [...room.doors.map((d) => arrival(room, d)), ...waystonesIn(room.id).map((w) => w.arrive)];
	const mostSeen = inSight(room, state);
	const rng = new Rng(seed).fork(`danger:${room.id}:${stateId}`);
	const extra: SpawnDef[] = [];
	for (const slot of wanted) {
		const all = [...state.spawns, ...extra];
		const has = (kind: DangerKind) => all.filter((s) => s.kind === kind).length;
		for (const kind of [...slot.kinds].sort((a, b) => has(a) - has(b))) {
			const id = `${ADDED_ID}${extra.length + 1}`;
			const spawn: Omit<SpawnDef, 'x' | 'z'> = { id, kind, ...(kind === 'swarm' && slot.count ? { count: slot.count } : {}) };
			if (bodiesOf([...all, { ...spawn, x: 0, z: 0 }]) > DANGER_BODY_CAP) continue;
			if (kind === 'tank' && has('tank')) continue;
			const spots = floor.filter((p) => {
				const to = (q: Spot) => Math.hypot(p.x - q.x, p.z - q.z);
				return doors.every((d) => to(d) >= clearanceOf(kind)) && all.every((s) => to(s) >= MARGIN.spawn) && state.spawns.some((s) => to(s) <= NEAR_FIGHT);
			});
			if (!spots.length) continue;
			extra.push({ ...spawn, ...rng.pick(mostSeen(spots)) });
			break;
		}
	}
	return extra;
}
