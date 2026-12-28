import type { EventBus } from './bus';
import type { GameEvents } from './events';
import { STORAGE_PREFIX, type KeyValueStorage } from './storage';
import type { ChangeReason, GuardianDisposition, GuardianOutcome, HeirLook, ItemSource, RoomArea, RoomId, RoomStateId, Vec3 } from './types';
import type { VillageProjectId } from './village';

/**
 * The kingdom's persistent world-state: everything the next heir inherits.
 * One save per kingdom in localStorage. Must stay JSON-serialisable.
 */
export interface KingdomSave {
	version: typeof KINGDOM_SAVE_VERSION;
	kingdomId: string;
	seed: number;
	/** 1-based. Incremented by generation/ on each new heir. */
	generation: number;
	/** `look` is written by generation/ from the seed. Absent in M1 saves: default it. */
	heir: { name: string; generation: number; look?: HeirLook };
	/** Per-room persistent state, keyed by RoomId. Missing room = base state, untouched. */
	rooms: Record<RoomId, RoomRecord>;
	/** Coins safely banked at the family house. */
	bank: number;
	/** Coins the family has given to the village (#700), in all. Written by loot/. Absent in older saves: 0. */
	given?: number;
	/** The project the last gift went to, and which heir gave it (#749). Written by loot/. Absent until one has. */
	gaveTo?: { project: VillageProjectId; generation: number };
	/** What the next heir finds in the inherited chest (written at death or bank, read on the next run). */
	inheritedChest: InheritedChest;
	/** Unbanked loot left where heirs fell. */
	relics: Relic[];
	/** Distinct magic item ids the family owns; copies are counted from `finds`. Written by magic/. */
	items: string[];
	/** Every magic item found, in order. Written by magic/. Feeds stacks, the family tree and storylets. */
	finds: ItemFind[];
	/** Ancestor chests. Written by generation/. */
	stashes: Stash[];
	/** Keyed by guardian id. Written by guardian/. */
	guardians: Record<string, GuardianMemory>;
	/** Keyed by seal id. Written by guardian/. */
	seals: Record<string, SealRecord>;
	history: GenerationRecord[];
	/** Keyed by waystone id. Written by world/. */
	waystones: Record<string, { lit: boolean; generation: number | null }>;
	/** The river's turns, in order. Written by generation/. Feeds the chronicle and the family tree. */
	regionEvents: RegionEvent[];
	/** What the last heir left this one by growing old at home (#589). Written by generation/. Absent after a death and in older saves. */
	gift?: HeirGift | null;
	/** The enemy that has a fallen heir's cape and coins (#638). One at a time. Written by generation/, enemies/ and loot/. Absent when nobody has, and in older saves. */
	grudge?: Grudge;
	/** Namespaced per-system data, so systems can persist without editing this schema. Use `slice()`. */
	systems: Record<string, unknown>;
	/** Write count, so a tab can tell another one stored a newer save. Written by core. Absent in older saves: 0. */
	rev?: number;
}

/** One of the river's turns (D37): a flood, or the silt it leaves when it falls back. */
export interface RegionEvent {
	area: RoomArea;
	kind: 'flood' | 'silt';
	generation: number;
	rooms: RoomId[];
}

export interface RoomRecord {
	/** Which authored state the room is in (see world/rooms). Written by generation/. */
	stateId: RoomStateId;
	/** Generation in which stateId last changed, so world/ can show the door tell. */
	changedInGeneration: number;
	visited: boolean;
	/** Generation that first walked in. Missing in saves from before it was kept. */
	firstVisitedIn?: number;
	/** Prop ids smashed or opened that stay that way (chests, cracked walls). Written by world/. */
	cleared: string[];
	/** Persistent scuff and scorch marks. Written by juice/. Keep it bounded. */
	scuffs: Scuff[];
}

export interface Scuff {
	x: number;
	z: number;
	r: number;
	kind: 'scuff' | 'scorch' | 'crack';
	generation: number;
}

export interface InheritedChest {
	itemId: string | null;
	/** `text` is the whole letter, for the Family tab; `short` is what play shows (#634), absent in older saves and for the founder's. */
	note: { text: string; short?: string; author: string } | null;
	/** True once this generation's heir has opened it. */
	opened: boolean;
}

/** The heir takes a relic up by walking within this distance of it. loot/ picks it up; story/ knows one landed on is no news. */
export const RELIC_RECOVER_RADIUS = 1.3;

export interface Relic {
	id: string;
	roomId: RoomId;
	position: Vec3;
	coins: number;
	generation: number;
	heirName: string;
}

/**
 * A rusher or caster that felled an heir and kept what it took. The coins stay in `relics` the whole time, so
 * however a grudge ends they lie where the heir fell.
 */
export interface Grudge {
	name: string;
	kind: 'rusher' | 'caster';
	roomId: RoomId;
	/** The spawn wearing the cape: the killer's, or a stand-in's once the killer's was gone. */
	spawnId: string;
	/** Whose cape it is, and the generation they were. */
	heirName: string;
	generation: number;
	/** The relic it carries, or null when the heir had no coins. */
	relicId: string | null;
}

/** The relics lying on the ground: all but the one an enemy carries. */
export function lyingRelics(save: Pick<KingdomSave, 'relics' | 'grudge'>): Relic[] {
	const held = save.grudge?.relicId;
	return held ? save.relics.filter((r) => r.id !== held) : save.relics;
}

export interface GenerationRecord {
	generation: number;
	heirName: string;
	cause: 'died' | 'banked' | 'quit';
	roomId: RoomId | null;
	coinsBanked: number;
	coinsLost: number;
	/** M2 additions, absent in M1 saves. For the family tree: who they were, what they changed and found. */
	look?: HeirLook;
	changes?: { roomId: RoomId; from: RoomStateId; to: RoomStateId; reason: ChangeReason }[];
	/** Item ids found during this heir's run. */
	finds?: string[];
	/** Coins from this heir's relics that a later heir picked up, and who. */
	recovered?: { coins: number; by: string }[];
	/** Who took this heir's cape back, and the enemy they took it from (#638). */
	cape?: { by: string; from: string };
	/** The whole letter this heir left the next one (#634). Absent in older saves. */
	letter?: string;
	/** The shield this heir made for the next one, when they came home (`cause: 'banked'`). */
	gift?: { tier: GiftTier; to: string };
}

/** How well a gift is made, from the coins its giver brought home. */
export type GiftTier = 1 | 2 | 3;

/** A plain shield from an heir who came home (#589): it turns a few blows in one life, then it is gone. */
export interface HeirGift {
	kind: 'shield';
	tier: GiftTier;
	/** Blows it can still turn. 0 once it has split. */
	left: number;
	from: string;
}

export interface ItemFind {
	itemId: string;
	generation: number;
	heirName: string;
	roomId: RoomId | null;
	source: ItemSource;
}

/** An heirloom one heir hid for a later one (the grandfather's chest). */
export interface Stash {
	id: string;
	roomId: RoomId;
	/** The `stash-chest` prop it sits in. */
	propId: string;
	itemId: string;
	position: Vec3;
	hiddenBy: { name: string; generation: number; look: HeirLook };
	/** First generation whose heir may open it. */
	opensFrom: number;
	opened: boolean;
}

/** What a guardian remembers of the family. */
export interface GuardianMemory {
	/** Generations that met it. */
	met: number[];
	fought: number;
	spared: number;
	slain: number;
	/** Tolls paid. Absent in M2 saves; filled with 0 on load. */
	paid: number;
	/** The guardian's gift has been given (the troll's, once). Absent in M2 saves; filled with false on load. */
	gifted: boolean;
	lastOutcome: GuardianOutcome | null;
	disposition: GuardianDisposition;
	/** Each generation's ending and its heir, oldest first, so lines can name who paid or spared. Absent in older saves. */
	deeds?: { generation: number; heirName: string; outcome: GuardianOutcome }[];
}

export interface SealRecord {
	broken: boolean;
	generation: number | null;
	heirName: string | null;
	outcome: GuardianOutcome | null;
}

export const KINGDOM_SAVE_VERSION = 1 as const;
const keyFor = (kingdomId: string) => `${STORAGE_PREFIX}kingdom:${kingdomId}`;
const triesKey = (kingdomId: string): string => `${STORAGE_PREFIX}tries:${kingdomId}`;

export function newKingdom(kingdomId: string, seed: number): KingdomSave {
	return {
		version: KINGDOM_SAVE_VERSION,
		kingdomId,
		seed,
		generation: 1,
		heir: { name: 'Aldric', generation: 1 },
		rooms: {},
		bank: 0,
		inheritedChest: { itemId: null, note: null, opened: false },
		relics: [],
		items: [],
		finds: [],
		stashes: [],
		guardians: {},
		seals: {},
		history: [],
		waystones: {},
		regionEvents: [],
		systems: {},
	};
}

/** A save's write count, 0 when it has none or it is not a count (a hand-edited save). */
function revOf(save: KingdomSave | null): number {
	const rev: unknown = save?.rev;
	return typeof rev === 'number' && Number.isInteger(rev) && rev > 0 ? rev : 0;
}

/** A guardian's memory with the M3a fields an M2 save lacks. */
function withGuardianDefaults(memory: GuardianMemory): GuardianMemory {
	return { ...memory, paid: memory.paid ?? 0, gifted: memory.gifted ?? false };
}

export class KingdomStore {
	private data: KingdomSave;
	/** `kingdom:stale` has gone out. */
	private staleSent = false;

	constructor(
		private readonly storage: KeyValueStorage,
		private readonly bus: EventBus<GameEvents>,
		readonly kingdomId: string,
		seed: number,
	) {
		this.data = this.read(this.raw()) ?? newKingdom(kingdomId, seed);
	}

	/** Read-only view. Mutate through `update()` so saves stay consistent. */
	get(): Readonly<KingdomSave> {
		return this.data;
	}

	/** Mutate the save in place. Does not persist; call `save()` at checkpoints (room enter, death, bank). */
	update(mutator: (save: KingdomSave) => void): void {
		mutator(this.data);
	}

	/** Room record, created at the base state if absent. */
	room(roomId: RoomId): RoomRecord {
		let rec = this.data.rooms[roomId];
		if (!rec) {
			rec = { stateId: 'base', changedInGeneration: 0, visited: false, cleared: [], scuffs: [] };
			this.data.rooms[roomId] = rec;
		}
		return rec;
	}

	/** The heir walks into a room. */
	visit(roomId: RoomId): void {
		const rec = this.room(roomId);
		if (!rec.visited) rec.firstVisitedIn = this.data.generation;
		rec.visited = true;
	}

	/** Whether the family knew the room before this heir. An older save doesn't say who was first, but before the founder there was no one. */
	knewBefore(roomId: RoomId): boolean {
		const { visited, firstVisitedIn = 1 } = this.room(roomId);
		return visited && firstVisitedIn < this.data.generation;
	}

	/** A system's private persisted slice, created from `init` if absent. */
	slice<T>(systemId: string, init: () => T): T {
		if (!(systemId in this.data.systems)) this.data.systems[systemId] = init();
		return this.data.systems[systemId] as T;
	}

	/**
	 * Persists the whole save. Writes nothing once another tab has stored a newer one (see `checkStale()`),
	 * or when storage already holds exactly this save.
	 */
	save(): void {
		const raw = this.raw();
		if (this.checkStale(raw)) return;
		const rev = revOf(this.data);
		// A boot saves a kingdom it has not changed: writing it would make every other tab on it stale.
		const unchanged = raw !== null && raw === JSON.stringify({ ...this.data, rev });
		if (!unchanged && !this.write(rev + 1)) return;
		this.bus.emit('kingdom:saved', { kingdomId: this.kingdomId, generation: this.data.generation });
	}

	/**
	 * Times in a row a tab came back to a room and closed before the room had held (#830). Beside the save, not in it, so
	 * opening a second tab still leaves the save, and the first tab, alone.
	 */
	get tries(): number {
		try {
			return Number(this.storage.getItem(triesKey(this.kingdomId))) || 0;
		} catch {
			return 0;
		}
	}

	set tries(n: number) {
		if (n === this.tries) return;
		try {
			if (n) this.storage.setItem(triesKey(this.kingdomId), String(n));
			else this.storage.removeItem(triesKey(this.kingdomId));
		} catch {
			// Storage refused it: the room is tried again next time.
		}
	}

	/** True once storage holds a newer save than this tab loaded or last wrote. Only `reset()` clears it. */
	isStale(): boolean {
		return revOf(this.read(this.raw())) > revOf(this.data);
	}

	/** `isStale()`, sending `kingdom:stale` the first time it is true. */
	checkStale(raw = this.raw()): boolean {
		if (revOf(this.read(raw)) <= revOf(this.data)) return false;
		if (!this.staleSent) {
			this.staleSent = true;
			this.bus.emit('kingdom:stale', { kingdomId: this.kingdomId });
		}
		return true;
	}

	/** Wipe this kingdom and start again at generation 1. Stored at once as the newest save, even from a stale tab. */
	reset(seed = this.data.seed): void {
		const rev = Math.max(revOf(this.read(this.raw())), revOf(this.data)) + 1;
		this.data = newKingdom(this.kingdomId, seed);
		// If the write fails, the old save must not be what the next load finds.
		if (!this.write(rev)) this.storage.removeItem(keyFor(this.kingdomId));
		this.staleSent = false;
		this.bus.emit('kingdom:reset', { kingdomId: this.kingdomId });
	}

	toJSON(): KingdomSave {
		return structuredClone(this.data);
	}

	/** False if storage refused the write. The stamp only moves on when the write lands. */
	private write(rev: number): boolean {
		try {
			this.storage.setItem(keyFor(this.kingdomId), JSON.stringify({ ...this.data, rev }));
		} catch (err) {
			// Quota exceeded or storage blocked: keep playing on in-memory state.
			console.warn('Kingdom save failed', err);
			return false;
		}
		this.data.rev = rev;
		return true;
	}

	private raw(): string | null {
		try {
			return this.storage.getItem(keyFor(this.kingdomId));
		} catch {
			return null;
		}
	}

	/** The save in `raw` with an older save's missing fields filled, or null if this build can't load it. */
	private read(raw: string | null): KingdomSave | null {
		if (!raw) return null;
		try {
			const parsed = JSON.parse(raw) as KingdomSave;
			// Prototype policy: an incompatible save starts a fresh kingdom rather than migrating.
			if (!parsed || parsed.version !== KINGDOM_SAVE_VERSION) return null;
			const save = { ...newKingdom(this.kingdomId, parsed.seed ?? 0), ...parsed };
			save.guardians = Object.fromEntries(Object.entries(save.guardians).map(([id, m]) => [id, withGuardianDefaults(m)]));
			return save;
		} catch {
			return null;
		}
	}
}

/**
 * Checks for a newer save when another tab writes this kingdom, and when the page comes back from
 * the back-forward cache, which hears no storage events. Returns a function that stops listening.
 */
export function watchForNewerSave(kingdom: Pick<KingdomStore, 'checkStale' | 'kingdomId'>, win: Pick<Window, 'addEventListener' | 'removeEventListener'>): () => void {
	const onStorage = (e: Event) => {
		if ((e as StorageEvent).key === keyFor(kingdom.kingdomId)) kingdom.checkStale();
	};
	const onShow = () => void kingdom.checkStale();
	win.addEventListener('storage', onStorage);
	win.addEventListener('pageshow', onShow);
	return () => {
		win.removeEventListener('storage', onStorage);
		win.removeEventListener('pageshow', onShow);
	};
}
