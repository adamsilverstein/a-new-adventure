import type { ChangeReason, RoomArea, RoomId, RoomStateId } from '@core/types';

/**
 * Room data format, shared by world/ (#4, builds rooms) and generation/ (#7,
 * picks which state each room is in). This folder is the one place other
 * systems may import from world/, and only for these types and the data.
 *
 * Coordinates are room-local metres: origin at the room centre, +x east
 * (screen right), +z south (towards the camera), y up.
 */

export type WallSide = 'north' | 'south' | 'east' | 'west';

export interface DoorDef {
	id: string;
	side: WallSide;
	/** Metres from the centre of that wall along it (+ is east for north/south walls, south for east/west). */
	offset: number;
	/** Default 2. */
	width?: number;
	to: RoomId;
	/** Door id in the target room the heir arrives through. */
	toDoor: string;
	/** A seal id: the door stays shut until that seal is broken (the forest seal's north door, M3a). */
	sealedBy?: string;
	/**
	 * Open while another room is in one of these states, even if neither joined room's
	 * state opens it: the old ford's door opens when the bridge has fallen. It also wins over
	 * `blockedDoors`, so a flooded ford can't soft-lock the seal once the bridge is down.
	 */
	openedBy?: { roomId: RoomId; states: RoomStateId[] };
}

/**
 * What a door shows when the room behind it has changed. Must read without
 * colour alone (shape, value, motion) - world/ renders it, settings.colourSafe
 * may swap palettes.
 */
export interface DoorTell {
	kind: 'collapsed-floor' | 'flooded' | 'opened-wall' | 'overgrown' | 'scorched' | 'barricaded' | 'cleared' | 'mended' | 'silted';
	/** String-table key for an optional caption, e.g. `tell.flooded`. */
	label: string;
}

/** Static greybox geometry. */
export interface BlockDef {
	/** Optional, unique within the room. Lets a changed state remove it (see `deriveState`). */
	id?: string;
	/**
	 * `tree` blocks like a pillar; a changed state cuts it away like a wall. A `plank` is
	 * walkable floor in its own rectangle, not laid over a `gap` block: give it an id, and
	 * `block:break` turns that rectangle into a gap for the visit, so it must be dashable.
	 */
	kind: 'wall' | 'pillar' | 'platform' | 'gap' | 'water' | 'rubble' | 'tree' | 'plank';
	x: number;
	z: number;
	/** Size along x. */
	w: number;
	/** Size along z. */
	d: number;
	/** Height; default 3 for walls, 0.05 for water, 0 (a hole) for gaps. */
	h?: number;
}

export type PropKind =
	| 'pot'
	| 'crate'
	| 'barrel'
	| 'cracked-wall'
	| 'chest'
	| 'hidden-chest'
	| 'inherited-chest'
	| 'bank'
	| 'house'
	/** Breakable, 1 hp, burnable by spells. */
	| 'bramble'
	/** Breaks like a cracked wall, 3 hp. */
	| 'rotten-log'
	/** Offers one item per generation (magic/ picks it). */
	| 'shrine'
	/** Crest-locked ancestor chest (see KingdomSave.stashes). */
	| 'stash-chest'
	/** The forest seal (guardian/). */
	| 'seal-stone'
	/** One of a lit pair the heir travels between (world/, M3a). */
	| 'waystone'
	/** Where the troll's toll is paid (guardian/, M3a). */
	| 'toll-post';

export interface PropDef {
	/** Unique within the room across all states, so cleared ids survive state changes. */
	id: string;
	kind: PropKind;
	x: number;
	z: number;
	/** Y rotation in radians. */
	rotation?: number;
	/** Coin value hint for loot/ when smashed or opened. */
	loot?: number;
	/** A detour prize (see prizes.ts): world/ marks it with a glint until it is opened. */
	prize?: boolean;
	/** Glint like a prize without being one: a chest worth pointing at (the Ember chest, #215). */
	glint?: boolean;
}

export interface SpawnDef {
	id: string;
	/** `guardian` spawns are built by guardian/, the rest by enemies/. */
	kind: 'rusher' | 'caster' | 'weak-rusher' | 'swarm' | 'tank' | 'guardian';
	x: number;
	z: number;
	/** Swarm size. Default 1. */
	count?: number;
	/** Casters only: hold this spot and never close in (the river's perched casters). */
	perch?: boolean;
	/** Perched casters only: seconds its first bolt waits on top of the usual, so an heir can see it before it fires. */
	holdFire?: number;
	/** Hits it takes, instead of its kind's. */
	health?: number;
	/** At a first look at the river (see danger.ts): `full` for a rusher that isn't made a weak one, `away` for one who only comes from the next danger level on. */
	firstLook?: 'full' | 'away';
	/** Guardians only: the fight's floor. Leaving it while the guardian kneels spares it; without one, leaving the room does. */
	arena?: { x: number; z: number; w: number; d: number };
}

/** A villager or witness. story/ builds and owns NPCs; world/ only carries the data. */
export interface NpcDef {
	id: string;
	/** Story role, e.g. `blacksmith`, `widow`. story/ maps it to lines and a look. */
	role: string;
	x: number;
	z: number;
	/** Y rotation in radians. */
	facing?: number;
}

/** A lantern on a post, lit: only to look at, so stand it on something solid or out of the way. */
export interface LampDef {
	x: number;
	z: number;
	/** Height of what it stands on. Default 0. */
	y?: number;
	/** Y rotation in radians; at 0 the arm points east. */
	facing?: number;
	/** How brightly it lights what is round it. Default 1.6; less where several stand together. */
	strength?: number;
}

/** One authored state of a room. Every room has `base`; changed states carry a tell. */
export interface RoomStateDef {
	/** Short designer label, e.g. "Floor collapsed into the cellar". */
	label: string;
	/** Shown on every door leading into this room while it's in this state. Required for non-base states. */
	tell?: DoorTell;
	blocks: BlockDef[];
	props: PropDef[];
	spawns: SpawnDef[];
	/** Door ids that are impassable in this state. */
	blockedDoors?: string[];
	/** Earliest generation this state may be chosen in. Default 2. */
	minGeneration?: number;
	/** States this one may follow. Default `['base']`. Lets a room move twice, e.g. base, scorched, regrown. */
	from?: RoomStateId[];
	/** Deeds that favour this state when generation/ picks one. */
	deeds?: ChangeReason[];
	npcs?: NpcDef[];
	lamps?: LampDef[];
}

export interface RoomDef {
	id: RoomId;
	/** String-table key. */
	name: string;
	area: RoomArea;
	size: { width: number; depth: number };
	/** Where the heir appears when the room is the run start, or has no matching door. */
	spawn: { x: number; z: number };
	doors: DoorDef[];
	states: { base: RoomStateDef } & Record<RoomStateId, RoomStateDef>;
	/**
	 * Optional signpost near the heir's start: one arm per door into a changed
	 * room, pointing at it with that tell's icon, so the changes read from the
	 * first screen of a run.
	 */
	tellBoard?: { x: number; z: number };
	/** Grid cell on the map screen: x east, y south (the room axes), village around 0, forest at negative y, the river above it. */
	map?: { x: number; y: number };
	/** Stays as authored however dangerous the kingdom grows (see danger.ts). Teaching rooms always do. */
	gentle?: boolean;
	/** Danger levels this room lags behind the kingdom, for a room that already costs a new heir about two hits as authored. */
	dangerDelay?: number;
	/** Wordless onboarding beat this room teaches, if any. */
	onboarding?: 'pots' | 'pot-corridor' | 'dash-gap' | 'cracked-wall';
}
