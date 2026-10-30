import type { Rng } from '@core/rng';

/** One world-state fact. Missing facts are `undefined`. */
export type FactValue = string | number | boolean;
export type Facts = Readonly<Record<string, FactValue>>;

/** A test on one fact. A bare value means `{ eq: value }`. Every operator given must hold. */
export type Condition =
	| FactValue
	| {
			eq?: FactValue;
			ne?: FactValue;
			gt?: number;
			gte?: number;
			lt?: number;
			lte?: number;
			in?: readonly FactValue[];
			/** true: the fact is present. false: it is absent. */
			exists?: boolean;
	  };

export type StoryChannel = 'bark' | 'chronicle' | 'place';

export interface Storylet {
	id: string;
	/** Where the line goes: `chronicle` on the generation card, `place` on entering a room, `bark` from a speaker. */
	channel: StoryChannel;
	/** Fact name to condition. Salience is the number of conditions: the most specific match wins. */
	when: Readonly<Record<string, Condition>>;
	/** String key for the line. `{name}` placeholders are filled from the facts. */
	line: string;
	/** Relative chance among equally specific matches. Default 1. */
	weight?: number;
	/** Fire at most once per kingdom. */
	once?: boolean;
	/** Generations to wait before this storylet may fire again. 0 (default) lets it repeat at once. */
	cooldown?: number;
	/** Who says it, as a string key. Null or absent for the narrator. */
	speaker?: string;
}

/** What story/ remembers per storylet, persisted in its kingdom slice. */
export interface FiredRecord {
	count: number;
	lastGeneration: number;
}

export type FiredState = Readonly<Record<string, FiredRecord>>;

export function matches(cond: Condition, value: FactValue | undefined): boolean {
	if (typeof cond !== 'object') return value === cond;
	if (cond.exists !== undefined && cond.exists !== (value !== undefined)) return false;
	if (cond.eq !== undefined && value !== cond.eq) return false;
	if (cond.ne !== undefined && value === cond.ne) return false;
	if (cond.in !== undefined && (value === undefined || !cond.in.includes(value))) return false;
	const ordered = cond.gt !== undefined || cond.gte !== undefined || cond.lt !== undefined || cond.lte !== undefined;
	if (ordered) {
		if (typeof value !== 'number') return false;
		if (cond.gt !== undefined && !(value > cond.gt)) return false;
		if (cond.gte !== undefined && !(value >= cond.gte)) return false;
		if (cond.lt !== undefined && !(value < cond.lt)) return false;
		if (cond.lte !== undefined && !(value <= cond.lte)) return false;
	}
	return true;
}

export const salience = (s: Storylet): number => Object.keys(s.when).length;

/** False while `once` or the cooldown holds the storylet back in `generation`. */
export function ready(s: Storylet, fired: FiredState, generation: number): boolean {
	const rec = fired[s.id];
	if (!rec) return true;
	if (s.once) return false;
	return generation - rec.lastGeneration >= (s.cooldown ?? 0);
}

/**
 * The storylet to fire on `channel`, or null. Of the ready storylets whose
 * every condition holds, the most specific wins; ties are a weighted draw
 * from `rng`, so the same seed always picks the same line. `sayable` drops
 * storylets whose line can't be filled from these facts.
 */
export function pick(
	storylets: readonly Storylet[],
	channel: StoryChannel,
	facts: Facts,
	fired: FiredState,
	generation: number,
	rng: Rng,
	sayable: (s: Storylet) => boolean = () => true,
): Storylet | null {
	let best: Storylet[] = [];
	let bestSalience = -1;
	for (const s of storylets) {
		if (s.channel !== channel || !ready(s, fired, generation)) continue;
		if (!Object.entries(s.when).every(([fact, cond]) => matches(cond, facts[fact])) || !sayable(s)) continue;
		const score = salience(s);
		if (score > bestSalience) {
			best = [s];
			bestSalience = score;
		} else if (score === bestSalience) best.push(s);
	}
	if (best.length <= 1) return best[0] ?? null;
	const total = best.reduce((sum, s) => sum + (s.weight ?? 1), 0);
	let roll = rng.next() * total;
	for (const s of best) {
		roll -= s.weight ?? 1;
		if (roll < 0) return s;
	}
	return best[best.length - 1] ?? null;
}

/** Placeholder names a line template uses, e.g. `heir` for `{heir}`. */
export const placeholders = (template: string): string[] => [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1] as string);

/** Problems with a storylet set (duplicate ids, empty lines, bad weights). Empty means valid. */
export function validateStorylets(storylets: readonly Storylet[], strings: Readonly<Record<string, string>>): string[] {
	const problems: string[] = [];
	const ids = new Set<string>();
	for (const s of storylets) {
		if (ids.has(s.id)) problems.push(`${s.id}: duplicate id`);
		ids.add(s.id);
		if (!strings[s.line]) problems.push(`${s.id}: no text for line ${s.line}`);
		if (s.speaker && !strings[s.speaker]) problems.push(`${s.id}: no text for speaker ${s.speaker}`);
		if (s.weight !== undefined && !(s.weight > 0)) problems.push(`${s.id}: weight must be positive`);
		if (s.cooldown !== undefined && !(s.cooldown >= 0)) problems.push(`${s.id}: cooldown must not be negative`);
	}
	return problems;
}
