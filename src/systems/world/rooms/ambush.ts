import { ADDED_ID } from '@core/danger';
import { Rng } from '@core/rng';
import type { RoomStateId } from '@core/types';
import { floorSpots, type DangerKind, type Spot } from './danger';
import type { RoomDef, SpawnDef } from './types';

type WaveKind = Exclude<DangerKind, 'tank'>;

/**
 * Who comes when the doors slam (#588), by danger level: two waves each. The first level is for an
 * heir with three hearts and no finds, so it brings one full rusher, alone, after two weak ones.
 */
export const AMBUSH_WAVES: readonly (readonly (readonly WaveKind[])[])[] = [
	[['weak-rusher', 'weak-rusher'], ['rusher']],
	[['weak-rusher', 'rusher'], ['caster', 'weak-rusher']],
	[
		['rusher', 'rusher'],
		['caster', 'swarm'],
	],
	[
		['rusher', 'caster', 'weak-rusher'],
		['swarm', 'rusher'],
	],
];

const SWARM_COUNT = 4;
/** Metres from the heir: past every lunge, so nobody arrives already in reach, and near enough to be on screen. Then from each other. */
const FROM_HEIR = 4.5;
const IN_SIGHT = 7;
const APART = 2;

/**
 * Where a wave arrives: floor the heir can walk to, by the rules danger places enemies by (#569).
 * Their ids carry `ADDED_ID`, so they pay half and don't make the room likelier to change.
 */
export function ambushWave(room: RoomDef, stateId: RoomStateId, level: number, wave: number, heir: Spot, seed: number): SpawnDef[] {
	const state = room.states[stateId] ?? room.states.base;
	const kinds = AMBUSH_WAVES[Math.min(level, AMBUSH_WAVES.length - 1)]?.[wave] ?? [];
	const rng = new Rng(seed).fork(`ambush:${room.id}:${wave}`);
	const far = (p: Spot, q: Spot, d: number) => Math.hypot(p.x - q.x, p.z - q.z) >= d;
	const spots = floorSpots(room, state).filter((p) => far(p, heir, FROM_HEIR));
	const out: SpawnDef[] = [];
	for (const kind of kinds) {
		const free = spots.filter((p) => out.every((s) => far(p, s, APART)));
		if (!free.length) break;
		// Hemmed in by water or walls, the nearest spot there is.
		const seen = free.filter((p) => !far(p, heir, IN_SIGHT));
		const nearest = () => free.reduce((a, b) => (Math.hypot(a.x - heir.x, a.z - heir.z) <= Math.hypot(b.x - heir.x, b.z - heir.z) ? a : b));
		out.push({ id: `${ADDED_ID}wave-${wave + 1}-${out.length + 1}`, kind, ...(seen.length ? rng.pick(seen) : nearest()), ...(kind === 'swarm' && { count: SWARM_COUNT }) });
	}
	return out;
}
