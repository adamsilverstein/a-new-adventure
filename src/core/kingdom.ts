import type { EventBus } from './bus';
import type { GameEvents } from './events';
import { STORAGE_PREFIX, type KeyValueStorage } from './storage';
import type { RoomId, RoomStateId, Vec3 } from './types';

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
	heir: { name: string; generation: number };
	/** Per-room persistent state, keyed by RoomId. Missing room = base state, untouched. */
	rooms: Record<RoomId, RoomRecord>;
	/** Coins safely banked at the family house. */
	bank: number;
	/** What the next heir finds in the inherited chest (written at death or bank, read on the next run). */
	inheritedChest: InheritedChest;
	/** Unbanked loot left where heirs fell. */
	relics: Relic[];
	/** Magic item ids the family owns. */
	items: string[];
	history: GenerationRecord[];
	/** Namespaced per-system data, so systems can persist without editing this schema. Use `slice()`. */
	systems: Record<string, unknown>;
}

export interface RoomRecord {
	/** Which authored state the room is in (see world/rooms). Written by generation/. */
	stateId: RoomStateId;
	/** Generation in which stateId last changed, so world/ can show the door tell. */
	changedInGeneration: number;
	visited: boolean;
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
	note: { text: string; author: string } | null;
	/** True once this generation's heir has opened it. */
	opened: boolean;
}

export interface Relic {
	id: string;
	roomId: RoomId;
	position: Vec3;
	coins: number;
	generation: number;
	heirName: string;
}

export interface GenerationRecord {
	generation: number;
	heirName: string;
	cause: 'died' | 'banked' | 'quit';
	roomId: RoomId | null;
	coinsBanked: number;
	coinsLost: number;
}

export const KINGDOM_SAVE_VERSION = 1 as const;
const keyFor = (kingdomId: string) => `${STORAGE_PREFIX}kingdom:${kingdomId}`;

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
		history: [],
		systems: {},
	};
}

export class KingdomStore {
	private data: KingdomSave;

	constructor(
		private readonly storage: KeyValueStorage,
		private readonly bus: EventBus<GameEvents>,
		readonly kingdomId: string,
		seed: number,
	) {
		this.data = this.load() ?? newKingdom(kingdomId, seed);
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

	/** A system's private persisted slice, created from `init` if absent. */
	slice<T>(systemId: string, init: () => T): T {
		if (!(systemId in this.data.systems)) this.data.systems[systemId] = init();
		return this.data.systems[systemId] as T;
	}

	save(): void {
		try {
			this.storage.setItem(keyFor(this.kingdomId), JSON.stringify(this.data));
		} catch (err) {
			// Quota exceeded or storage blocked: keep playing on in-memory state.
			console.warn('Kingdom save failed', err);
			return;
		}
		this.bus.emit('kingdom:saved', { kingdomId: this.kingdomId, generation: this.data.generation });
	}

	/** Wipe this kingdom and start again at generation 1. */
	reset(seed = this.data.seed): void {
		this.storage.removeItem(keyFor(this.kingdomId));
		this.data = newKingdom(this.kingdomId, seed);
		this.bus.emit('kingdom:reset', { kingdomId: this.kingdomId });
	}

	toJSON(): KingdomSave {
		return structuredClone(this.data);
	}

	private load(): KingdomSave | null {
		try {
			const raw = this.storage.getItem(keyFor(this.kingdomId));
			if (!raw) return null;
			const parsed = JSON.parse(raw) as KingdomSave;
			// Prototype policy: an incompatible save starts a fresh kingdom rather than migrating.
			if (!parsed || parsed.version !== KINGDOM_SAVE_VERSION) return null;
			// Fill fields an older v1 save may lack.
			return { ...newKingdom(this.kingdomId, parsed.seed ?? 0), ...parsed };
		} catch {
			return null;
		}
	}
}
