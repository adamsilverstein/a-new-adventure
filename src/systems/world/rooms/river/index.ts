import type { RoomId, RoomStateId } from '@core/types';
import type { PropDef, RoomDef } from '../types';
import * as bridgeFootFile from './bridge-foot';
import * as drownedOrchardFile from './drowned-orchard';
import * as ferryLandingFile from './ferry-landing';
import * as fishersHutFile from './fishers-hut';
import * as heronIslandFile from './heron-island';
import * as millRaceFile from './mill-race';
import * as oldFordFile from './old-ford';
import * as otterHoltFile from './otter-holt';
import * as reedShallowsFile from './reed-shallows';
import * as riverSealFile from './river-seal';
import * as ruinedBridgeFile from './ruined-bridge';
import * as steppingStonesFile from './stepping-stones';
import * as tollHouseFile from './toll-house';
import * as weirFile from './weir';
import * as willowGateFile from './willow-gate';
import type { PlaceLine, RiverRoomContent } from './content';

/** Each room's module, in map order: its RoomDef and any `content` it exports. */
const FILES = [
	willowGateFile,
	reedShallowsFile,
	millRaceFile,
	ferryLandingFile,
	drownedOrchardFile,
	tollHouseFile,
	steppingStonesFile,
	heronIslandFile,
	fishersHutFile,
	weirFile,
	otterHoltFile,
	bridgeFootFile,
	ruinedBridgeFile,
	oldFordFile,
	riverSealFile,
];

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
	willowGateFile.willowGate,
	reedShallowsFile.reedShallows,
	millRaceFile.millRace,
	ferryLandingFile.ferryLanding,
	drownedOrchardFile.drownedOrchard,
	tollHouseFile.tollHouse,
	steppingStonesFile.steppingStones,
	heronIslandFile.heronIsland,
	fishersHutFile.fishersHut,
	weirFile.weir,
	otterHoltFile.otterHolt,
	bridgeFootFile.bridgeFoot,
	ruinedBridgeFile.ruinedBridge,
	oldFordFile.oldFord,
	riverSealFile.riverSeal,
];

const content = (i: number): RiverRoomContent => (FILES[i] as { content?: RiverRoomContent }).content ?? {};

/** Each river room's detour prizes by state, merged into prizes.ts's table. */
export const RIVER_PRIZES: Record<RoomId, Record<RoomStateId, PropDef[]>> = Object.fromEntries(
	RIVER_ROOMS.flatMap((room, i) => (content(i).prizes ? [[room.id, content(i).prizes!]] : [])),
);

/** Heir's-note lines for river changes, registered by generation/ with its own. */
export const RIVER_NOTES: Record<string, string> = Object.assign({}, ...RIVER_ROOMS.map((_, i) => content(i).notes ?? {}));

/** Place lines for river states, with their room; story/ builds the storylets. */
export const RIVER_PLACES: (PlaceLine & { room: RoomId })[] = RIVER_ROOMS.flatMap((room, i) => (content(i).places ?? []).map((p) => ({ ...p, room: room.id })));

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
