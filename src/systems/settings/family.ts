import type { GenerationRecord, KingdomSave } from '@core/kingdom';
import type { ChangeReason, GuardianOutcome, HeirLook, RoomId, RoomStateId } from '@core/types';

export interface HeirChange {
	roomId: RoomId;
	from: RoomStateId;
	to: RoomStateId;
	reason: ChangeReason | null;
}

/** One heir on the family tree, oldest first. */
export interface HeirEntry {
	generation: number;
	name: string;
	look: HeirLook | null;
	/** `living` for the current heir, still on their run. */
	fate: GenerationRecord['cause'] | 'living';
	/** Where they fell (or banked). */
	roomId: RoomId | null;
	coinsBanked: number;
	coinsLost: number;
	/** This heir's relics still lying in the world. */
	waiting: { roomId: RoomId; coins: number }[];
	/** Coins from this heir's relics a later heir picked up, and who. */
	recovered: { coins: number; by: string }[];
	/** Rooms that changed because of this heir, seen by the next one. */
	changes: HeirChange[];
	/** Magic item ids found during this heir's run. */
	finds: string[];
	/** What happened at the forest seal guardian, if they met it. */
	guardian: GuardianOutcome | 'met' | null;
	/** This heir broke a seal (the forest seal stone in M2). */
	sealBroken: boolean;
	/** The heirloom this heir hid for a grandchild, if any. */
	stashed: string | null;
}

/**
 * The line of heirs from a save. Reads the M2 history fields when they are
 * there and falls back to what an M1 save has: rooms remember the generation
 * they changed in, so heir N changed whatever moved in generation N + 1.
 */
export function familyTree(save: Readonly<KingdomSave>): HeirEntry[] {
	const byGeneration = new Map<number, GenerationRecord[]>();
	for (const record of save.history) {
		const list = byGeneration.get(record.generation) ?? [];
		list.push(record);
		byGeneration.set(record.generation, list);
	}
	const living = !save.history.some((r) => r.generation === save.generation && r.cause === 'died');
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
			waiting: save.relics.filter((r) => r.generation === generation).map((r) => ({ roomId: r.roomId, coins: r.coins })),
			recovered: records.flatMap((r) => r.recovered ?? []).map((r) => ({ ...r })),
			changes: changesBy(save, generation, records),
			finds: findsBy(save, generation, records),
			guardian: guardianFor(save, generation),
			sealBroken: Object.values(save.seals).some((s) => s.broken && s.generation === generation),
			stashed: save.stashes.find((s) => s.hiddenBy.generation === generation)?.itemId ?? null,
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

function findsBy(save: Readonly<KingdomSave>, generation: number, records: GenerationRecord[]): string[] {
	if (records.some((r) => r.finds)) return records.flatMap((r) => r.finds ?? []);
	return save.finds.filter((f) => f.generation === generation).map((f) => f.itemId);
}

function guardianFor(save: Readonly<KingdomSave>, generation: number): HeirEntry['guardian'] {
	const seal = Object.values(save.seals).find((s) => s.generation === generation && s.outcome);
	if (seal?.outcome) return seal.outcome;
	for (const memory of Object.values(save.guardians)) {
		if (!memory.met.includes(generation)) continue;
		return memory.met.at(-1) === generation && memory.lastOutcome ? memory.lastOutcome : 'met';
	}
	return null;
}
