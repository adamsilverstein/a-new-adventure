import type { RoomDef } from '../types';
import { bridgeFoot } from './bridge-foot';
import { drownedOrchard } from './drowned-orchard';
import { ferryLanding } from './ferry-landing';
import { fishersHut } from './fishers-hut';
import { heronIsland } from './heron-island';
import { millRace } from './mill-race';
import { oldFord } from './old-ford';
import { otterHolt } from './otter-holt';
import { reedShallows } from './reed-shallows';
import { riverSeal } from './river-seal';
import { ruinedBridge } from './ruined-bridge';
import { steppingStones } from './stepping-stones';
import { tollHouse } from './toll-house';
import { weir } from './weir';
import { willowGate } from './willow-gate';

/**
 * The fifteen river rooms (M3a), north of the forest through a door in seal-stone's west wall,
 * which stays sealed until the forest seal is broken. One file per room, so each room
 * team edits only its own files.
 *
 * Graph: willow-gate splits west into the south bank (set A: reed-shallows, mill-race,
 * ferry-landing, drowned-orchard, toll-house) and east into the islands (set B:
 * stepping-stones, heron-island, fishers-hut, weir, otter-holt). They meet at
 * bridge-foot, then ruined-bridge (the troll) and river-seal. The ferry from
 * ferry-landing back to willow-gate is barred in base; the old ford from toll-house to
 * river-seal opens when ruined-bridge has fallen, or when old-ford's own low water does.
 */
export const RIVER_ROOMS: RoomDef[] = [
	willowGate,
	reedShallows,
	millRace,
	ferryLanding,
	drownedOrchard,
	tollHouse,
	steppingStones,
	heronIsland,
	fishersHut,
	weir,
	otterHolt,
	bridgeFoot,
	ruinedBridge,
	oldFord,
	riverSeal,
];

/**
 * Whether breaking the forest seal opens the way to the river. Off in release builds
 * until M3a integration (#289) turns it on, so players on itch don't walk into rooms
 * that are still stubs; on in dev and Playwright builds, where the river is built.
 */
// Read here rather than from core/options: Playwright specs import the room data in Node, where `import.meta.env` is absent.
const env = (import.meta as { env?: { DEV?: boolean; VITE_E2E?: string } }).env;
export const RIVER_OPEN: boolean = Boolean(env?.DEV || env?.VITE_E2E === '1');

/** Rooms per team (15-m3-brief.md, The river). */
export const RIVER_SETS = {
	a: ['willow-gate', 'reed-shallows', 'mill-race', 'ferry-landing', 'drowned-orchard', 'toll-house'],
	b: ['stepping-stones', 'heron-island', 'fishers-hut', 'weir', 'otter-holt'],
	c: ['bridge-foot', 'ruined-bridge', 'old-ford', 'river-seal'],
} as const;

/** Display names, registered by world/. */
export const RIVER_NAMES: Record<string, string> = {
	'room.willow-gate': 'Willow gate',
	'room.reed-shallows': 'Reed shallows',
	'room.mill-race': 'Mill race',
	'room.ferry-landing': 'Ferry landing',
	'room.drowned-orchard': 'Drowned orchard',
	'room.toll-house': 'Toll house',
	'room.stepping-stones': 'Stepping stones',
	'room.heron-island': 'Heron island',
	'room.fishers-hut': "Fisher's hut",
	'room.weir': 'Weir',
	'room.otter-holt': 'Otter holt',
	'room.bridge-foot': 'Bridge foot',
	'room.ruined-bridge': 'Ruined bridge',
	'room.old-ford': 'Old ford',
	'room.river-seal': 'River seal',
};
