import type { Landmark } from '@art/kit/index';
import type { RoomId } from '@core/types';
import { ROOMS, START_ROOM } from './rooms';

/** Rooms walked through to get to each room from the village, by the shortest way. */
const STEPS: ReadonlyMap<RoomId, number> = (() => {
	const steps = new Map<RoomId, number>([[START_ROOM, 0]]);
	// A map visits what is added while it is being walked, so this goes room by room outwards.
	for (const [id, n] of steps) for (const door of ROOMS[id]?.doors ?? []) if (!steps.has(door.to)) steps.set(door.to, n + 1);
	return steps;
})();

const FURTHEST = Math.max(...STEPS.values());

/** How far a room is from the village, from 0 there to 1 at the far end of the river: how worn and overgrown its pieces are. */
export const wildness = (room: RoomId): number => (STEPS.get(room) ?? 0) / FURTHEST;

/**
 * The landmark in a wooded room's boundary: a big piece the room is known by. Its first is on the
 * north side, where the camera looks; a second, if there is one, on the longest side wall.
 * Neighbouring rooms never share one.
 */
export const LANDMARKS: Partial<Record<RoomId, readonly [Landmark, Landmark?]>> = {
	'forest-edge': ['great-oak'],
	'bramble-path': ['golden'],
	'woodcutter-camp': ['crag', 'golden'],
	'ember-hollow': ['watch-stone', 'crag'],
	'mossy-bridge': ['arch'],
	'fallen-oak': ['toadstools', 'watch-stone'],
	'hunter-blind': ['great-oak', 'watch-stone'],
	'swarm-hive': ['golden', 'great-oak'],
	'sunken-path': ['crag', 'toadstools'],
	'mushroom-ring': ['toadstools', 'watch-stone'],
	'old-shrine': ['arch', 'watch-stone'],
	'thorn-maze': ['crag', 'golden'],
	'stag-approach': ['watch-stone', 'toadstools'],
	'guardian-glade': ['great-oak', 'arch'],
	'seal-stone': ['crag', 'toadstools'],
	'willow-gate': ['arch'],
	'reed-shallows': ['heron', 'net-poles'],
	'stepping-stones': ['crag', 'boat-ribs'],
	'ferry-landing': ['net-poles', 'great-oak'],
	'mill-race': ['golden', 'watch-stone'],
	'heron-island': ['heron', 'golden'],
	'drowned-orchard': ['boat-ribs', 'heron'],
	'fishers-hut': ['net-poles', 'boat-ribs'],
	'toll-house': ['watch-stone', 'arch'],
	weir: ['heron', 'golden'],
	'bridge-foot': ['great-oak', 'boat-ribs'],
	'old-ford': ['boat-ribs', 'golden'],
	'otter-holt': ['crag', 'net-poles'],
	'ruined-bridge': ['arch', 'heron'],
	'river-seal': ['watch-stone', 'crag'],
};
