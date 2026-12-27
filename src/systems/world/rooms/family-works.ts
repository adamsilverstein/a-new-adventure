import { projectStep, type VillageProjectId } from '@core/village';
import { arrivalPoint, doorPosition, doorWidth, inRect, inward } from '../geometry';
import type { LampDef, RoomDef, RoomStateDef } from './types';

/** What the family's coins build (#700), as the rooms show it. */

/** Where an heir stands to give to each project, in the village. */
export const GIVE_SPOTS: Record<VillageProjectId, { x: number; z: number }> = { house: { x: -9.8, z: -3.9 }, lamps: { x: -9.9, z: -0.9 } };

/** Where the coin sign for a project stands: just behind whoever gives. */
export const signSpot = (project: VillageProjectId) => ({ x: GIVE_SPOTS[project].x - 0.6, z: GIVE_SPOTS[project].z - 0.25 });

/** The posts by the village path, one for each step of the lamps: the first lit is the first third of the river's. */
export const PATH_POSTS: readonly LampDef[] = [{ x: -13, z: -1.3 }, { x: -9.9, z: -1.5 }, { x: -6.2, z: -1.5 }];

/** The river's rooms, from the gate to the seal: each step of the lamps lights a row. */
export const LAMP_ROOMS: readonly (readonly string[])[] = [
	['willow-gate', 'reed-shallows', 'stepping-stones', 'mill-race', 'heron-island'],
	['ferry-landing', 'fishers-hut', 'drowned-orchard', 'weir', 'otter-holt'],
	['toll-house', 'bridge-foot', 'ruined-bridge', 'old-ford', 'river-seal'],
];

/** Room round a lamp's post. */
const CLEAR = 0.35;

/** The family's lamps in a river room: one inside each door on dry, open floor, so the way on shows from the way in. */
export function riverLamps(def: RoomDef, state: RoomStateDef, given: number): LampDef[] {
	const row = LAMP_ROOMS.findIndex((rooms) => rooms.includes(def.id));
	if (row < 0 || projectStep(given, 'lamps') <= row) return [];
	const lamps: LampDef[] = [];
	const free = (x: number, z: number): boolean =>
		Math.abs(x) < def.size.width / 2 - CLEAR &&
		Math.abs(z) < def.size.depth / 2 - CLEAR &&
		!state.blocks.some((b) => inRect({ x, z }, b, -CLEAR)) &&
		![...state.props, ...state.spawns, ...(state.npcs ?? [])].some((p) => Math.hypot(p.x - x, p.z - z) < 1) &&
		!def.doors.some((d) => Math.hypot(arrivalPoint(def, d).x - x, arrivalPoint(def, d).z - z) < 1);
	for (const door of def.doors) {
		const at = doorPosition(def, door);
		// The room's own lanterns already show this one.
		if (state.lamps?.some((l) => Math.hypot(l.x - at.x, l.z - at.z) < 4)) continue;
		const n = inward(door.side);
		const spots = [0.6, 1, 1.5, 2, 2.6].flatMap((deep) => [0.5, 0.9, 1.4, 2, 2.6].flatMap((aside) => [1, -1].map((s) => ({ s, x: at.x + n.x * deep + n.z * s * (doorWidth(door) / 2 + aside), z: at.z + n.z * deep + n.x * s * (doorWidth(door) / 2 + aside) }))));
		const spot = spots.find(({ x, z }) => free(x, z));
		if (!spot) continue;
		// The arm reaches towards the way through.
		const [dx, dz] = [-n.z * spot.s, -n.x * spot.s];
		lamps.push({ x: spot.x, z: spot.z, facing: Math.atan2(-dz, dx) });
	}
	return lamps;
}
