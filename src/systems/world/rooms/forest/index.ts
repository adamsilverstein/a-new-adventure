import type { RoomDef } from '../types';
import { bramblePath } from './bramble-path';
import { emberHollow } from './ember-hollow';
import { fallenOak } from './fallen-oak';
import { forestEdge } from './forest-edge';
import { guardianGlade } from './guardian-glade';
import { hunterBlind } from './hunter-blind';
import { mossyBridge } from './mossy-bridge';
import { mushroomRing } from './mushroom-ring';
import { oldShrine } from './old-shrine';
import { sealStone } from './seal-stone';
import { stagApproach } from './stag-approach';
import { sunkenPath } from './sunken-path';
import { swarmHive } from './swarm-hive';
import { thornMaze } from './thorn-maze';
import { woodcutterCamp } from './woodcutter-camp';

/**
 * The fifteen forest rooms, north of the village through the back alley's gate.
 * One file per room, so each room team edits only its own files.
 *
 * Graph: forest-edge -> bramble-path -> ember-hollow -> mossy-bridge -> woodcutter-camp,
 * which forks into branch A (fallen-oak, swarm-hive, mushroom-ring) and branch B
 * (hunter-blind, sunken-path, old-shrine). Both meet at thorn-maze, then
 * stag-approach -> guardian-glade -> seal-stone. woodcutter-camp's shortcut back
 * to forest-edge is blocked in base.
 */
export const FOREST_ROOMS: RoomDef[] = [
	forestEdge,
	bramblePath,
	emberHollow,
	mossyBridge,
	woodcutterCamp,
	fallenOak,
	swarmHive,
	mushroomRing,
	hunterBlind,
	sunkenPath,
	oldShrine,
	thornMaze,
	stagApproach,
	guardianGlade,
	sealStone,
];

/** Rooms per level team (14-m2-brief.md, The forest). */
export const FOREST_SETS = {
	a: ['forest-edge', 'bramble-path', 'ember-hollow', 'mossy-bridge', 'woodcutter-camp', 'fallen-oak', 'swarm-hive', 'mushroom-ring'],
	b: ['hunter-blind', 'sunken-path', 'old-shrine', 'thorn-maze', 'stag-approach', 'guardian-glade', 'seal-stone'],
} as const;
