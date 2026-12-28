import { lyingRelics, type GenerationRecord, type GiftTier, type KingdomSave, type RegionEvent } from '@core/kingdom';
import type { ChangeReason, GuardianOutcome, HeirLook, ItemSource, RoomArea, RoomId, RoomStateId } from '@core/types';
import type { RoomDef } from '../world/rooms';

/** One heir's dealings with one guardian. `area` is null when no room holds that guardian. */
export interface GuardianDeed {
	guardianId: string;
	area: RoomArea | null;
	outcome: GuardianOutcome | 'met';
}

export interface HeirChange {
	roomId: RoomId;
	from: RoomStateId;
	to: RoomStateId;
	reason: ChangeReason | null;
}

/** One magic item an heir got: how, and in which room. `source` is null when the save doesn't say. */
export interface HeirFind {
	itemId: string;
	source: ItemSource | null;
	roomId: RoomId | null;
}

/** One heir on the family tree, oldest first. */
export interface HeirEntry {
	generation: number;
	name: string;
	look: HeirLook | null;
	/** `living` for the current heir, still on their run. */
	fate: GenerationRecord['cause'] | 'living';
	/** Where they fell. Null for an heir who came home. */
	roomId: RoomId | null;
	coinsBanked: number;
	coinsLost: number;
	/** This heir's relics still lying in the world. */
	waiting: { roomId: RoomId; coins: number }[];
	/** The enemy that has this heir's cape, and how many of their coins (#638). */
	thief: { name: string; roomId: RoomId; coins: number } | null;
	/** Who took the cape back, and from what. */
	cape: { by: string; from: string } | null;
	/** Coins from this heir's relics a later heir picked up, and who. */
	recovered: { coins: number; by: string }[];
	/** Rooms that changed because of this heir, seen by the next one. */
	changes: HeirChange[];
	/** Magic items found during this heir's run, in order. */
	finds: HeirFind[];
	/** What happened at each guardian this heir dealt with, the forest's first. */
	guardians: GuardianDeed[];
	/** Seals this heir broke, the forest's first. */
	seals: { sealId: string; area: RoomArea | null }[];
	/** The river's turns that followed this heir, met by the next one. `rooms` holds only rooms the family has visited. */
	turns: { kind: RegionEvent['kind']; rooms: RoomId[] }[];
	/** The shield they made for the next heir, if they grew old at home (#589). */
	gift: { tier: GiftTier; to: string } | null;
	/** The heirloom this heir hid for a grandchild, if any. */
	stashed: string | null;
	/** The whole letter they left the next heir (#634). Null for the living, and where an older save kept none. */
	letter: string | null;
}

/**
 * The line of heirs from a save. Reads the M2 history fields when they are
 * there and falls back to what an M1 save has: rooms remember the generation
 * they changed in, so heir N changed whatever moved in generation N + 1.
 */
export function familyTree(save: Readonly<KingdomSave>, rooms: Record<RoomId, RoomDef>): HeirEntry[] {
	const places = placesOf(rooms);
	const byGeneration = new Map<number, GenerationRecord[]>();
	for (const record of save.history) {
		const list = byGeneration.get(record.generation) ?? [];
		list.push(record);
		byGeneration.set(record.generation, list);
	}
	const living = !save.history.some((r) => r.generation === save.generation && r.cause !== 'quit');
	const generations = [...byGeneration.keys()];
	if (living) generations.push(save.heir.generation);
	const entries: HeirEntry[] = [];
	for (const generation of [...new Set(generations)].sort((a, b) => a - b)) {
		const records = byGeneration.get(generation) ?? [];
		const last = records.at(-1);
		const isLiving = living && generation === save.heir.generation;
		entries.push({
			generation,
			name: isLiving ? save.heir.name : (last?.heirName ?? ''),
			look: (isLiving ? save.heir.look : records.find((r) => r.look)?.look) ?? null,
			fate: isLiving ? 'living' : (last?.cause ?? 'quit'),
			roomId: isLiving ? null : (last?.roomId ?? null),
			coinsBanked: records.reduce((n, r) => n + r.coinsBanked, 0),
			coinsLost: records.reduce((n, r) => n + r.coinsLost, 0),
			thief:
				save.grudge?.generation === generation
					? { name: save.grudge.name, roomId: save.grudge.roomId, coins: save.relics.find((r) => r.id === save.grudge!.relicId)?.coins ?? 0 }
					: null,
			cape: records.find((r) => r.cape)?.cape ?? null,
			waiting: lyingRelics(save).filter((r) => r.generation === generation).map((r) => ({ roomId: r.roomId, coins: r.coins })),
			recovered: records.flatMap((r) => r.recovered ?? []).map((r) => ({ ...r })),
			changes: changesBy(save, generation, records),
			finds: findsBy(save, generation, records),
			guardians: guardiansFor(save, generation, places),
			seals: Object.entries(save.seals)
				.filter(([, s]) => s.broken && s.generation === generation)
				.map(([sealId]) => ({ sealId, area: places.seals.get(sealId)?.area ?? null }))
				.sort((a, b) => places.rank(a.sealId, 'seals') - places.rank(b.sealId, 'seals')),
			// A turn dated generation N + 1 came at this heir's handoff, like the changes above.
			turns: (save.regionEvents ?? []).filter((e) => e.generation === generation + 1).map((e) => ({ kind: e.kind, rooms: e.rooms.filter((id) => save.rooms[id]?.visited) })),
			gift: records.find((r) => r.gift)?.gift ?? null,
			stashed: save.stashes.find((s) => s.hiddenBy.generation === generation)?.itemId ?? null,
			// An older save has only the letter now in the chest, from the heir before this one.
			letter: isLiving ? null : (records.map((r) => r.letter).filter(Boolean).at(-1) ?? (generation === save.heir.generation - 1 ? save.inheritedChest.note?.text : null) ?? null),
		});
	}
	return entries;
}

function changesBy(save: Readonly<KingdomSave>, generation: number, records: GenerationRecord[]): HeirChange[] {
	const recorded = records.flatMap((r) => r.changes ?? []);
	if (records.some((r) => r.changes)) return recorded.map((c) => ({ ...c }));
	return Object.entries(save.rooms)
		.filter(([, room]) => room.changedInGeneration === generation + 1 && room.stateId !== 'base')
		.map(([roomId, room]) => ({ roomId, from: 'base', to: room.stateId, reason: null }));
}

function findsBy(save: Readonly<KingdomSave>, generation: number, records: GenerationRecord[]): HeirFind[] {
	const known = save.finds.filter((f) => f.generation === generation);
	if (!records.some((r) => r.finds)) return known.map(({ itemId, source, roomId }) => ({ itemId, source, roomId }));
	// Only fixtures write `GenerationRecord.finds` (ids only): how each was got comes from that generation's `kingdom.finds`, matched in order.
	const left = [...known];
	return records
		.flatMap((r) => r.finds ?? [])
		.map((itemId) => {
			const i = left.findIndex((f) => f.itemId === itemId);
			const find = i >= 0 ? left.splice(i, 1)[0] : undefined;
			return { itemId, source: find?.source ?? null, roomId: find?.roomId ?? null };
		});
}

interface Place {
	area: RoomArea;
	/** The room's position in the room list, so the forest sorts before the river. */
	order: number;
}

interface Places {
	guardians: Map<string, Place>;
	seals: Map<string, Place>;
	rank(id: string, kind: 'guardians' | 'seals'): number;
}

/** Where each guardian and seal stands, read from the room data: a `guardian` spawn's id and a `seal-stone` prop's id. */
function placesOf(rooms: Record<RoomId, RoomDef>): Places {
	const places: Places = {
		guardians: new Map(),
		seals: new Map(),
		rank: (id, kind) => places[kind].get(id)?.order ?? Number.MAX_SAFE_INTEGER,
	};
	Object.values(rooms).forEach((room, order) => {
		for (const state of Object.values(room.states)) {
			for (const spawn of state.spawns) if (spawn.kind === 'guardian' && !places.guardians.has(spawn.id)) places.guardians.set(spawn.id, { area: room.area, order });
			for (const prop of state.props) if (prop.kind === 'seal-stone' && !places.seals.has(prop.id)) places.seals.set(prop.id, { area: room.area, order });
		}
	});
	return places;
}

/**
 * What this heir did at each guardian. The guardian's own `deeds` say it when
 * the save has them. Older saves fall back to the seal the heir broke in the
 * guardian's region, then to the guardian's last outcome.
 */
function guardiansFor(save: Readonly<KingdomSave>, generation: number, places: Places): GuardianDeed[] {
	const found: GuardianDeed[] = [];
	for (const [guardianId, memory] of Object.entries(save.guardians)) {
		const area = places.guardians.get(guardianId)?.area ?? null;
		const deed = memory.deeds?.filter((d) => d.generation === generation).at(-1);
		// Without room data for either, any seal is taken as this guardian's, as it was with one region.
		const seal = Object.entries(save.seals).find(([sealId, s]) => s.generation === generation && s.outcome && (places.seals.get(sealId)?.area ?? null) === area)?.[1];
		const met = memory.met.includes(generation);
		// From its first deed on, a meeting with no deed ended with none (the heir fell or left).
		const recorded = memory.deeds?.[0] !== undefined && generation >= memory.deeds[0].generation;
		const last = !recorded && memory.met.at(-1) === generation ? memory.lastOutcome : null;
		const outcome = deed?.outcome ?? seal?.outcome ?? (met ? (last ?? 'met') : null);
		if (outcome) found.push({ guardianId, area, outcome });
	}
	return found.sort((a, b) => places.rank(a.guardianId, 'guardians') - places.rank(b.guardianId, 'guardians'));
}
