import { describe, expect, it } from 'vitest';
import type { RegionEvent, RoomRecord } from '@core/kingdom';
import { Rng } from '@core/rng';
import type { RoomId } from '@core/types';
import { giftFrom, mayStay } from '../src/systems/generation/gift';
import { planHandoff } from '../src/systems/generation/region';
import { emptyDeeds, type RoomDeeds } from '../src/systems/generation/rules';
import { modsFor, shrineOffer } from '../src/systems/magic/rules';
import { ROOMS } from '../src/systems/world/rooms';

/**
 * Ten generations of one family under one habit (#589). The handoff, the shrine, the items' hearts and the
 * shield are the game's own rules; a life between them is a sketch: rooms walked one after another, each with a
 * chance of a blow and some coins. Rates are measured from the scripted playtests (#581): about 8 coins a room
 * in a first life and 5 in later ones, and a blow every ten rooms. That a blow is likelier further from home is
 * a guess. An heir who runs out of road falls on purpose, as the scripted ones did.
 */
type Habit = 'die trying' | 'fall at once' | 'stay when allowed' | 'stay with the best shield';

interface Family {
	/** Rooms walked, over all ten lives. */
	rooms: number;
	/** The same, for the last five lives alone: power that piled up would show here. */
	lateRooms: number;
	/** Rooms the kingdom changed for the family's deeds. */
	changes: number;
	/** Blows turned by shields. */
	turned: number;
	/** Most hearts and shield together any heir set out with. */
	toughest: number;
	stayed: number;
}

const GENERATIONS = 10;
const TRIP = 12;
const MOST_TRIPS = 7;
/** Rooms an heir walks who only wants the next one: enough to find something to fall to. */
const AT_ONCE = 3;

function family(seed: number, habit: Habit): Family {
	const rng = new Rng(seed).fork('homecoming');
	const records: Record<RoomId, RoomRecord | undefined> = {};
	const ids = Object.keys(ROOMS);
	const stacks: Record<string, number> = {};
	const regionEvents: RegionEvent[] = [];
	const out: Family = { rooms: 0, lateRooms: 0, changes: 0, turned: 0, toughest: 0, stayed: 0 };
	let shield = 0;
	for (let generation = 1; generation <= GENERATIONS; generation++) {
		const full = 3 + modsFor(stacks).maxHearts;
		out.toughest = Math.max(out.toughest, full + shield);
		const deeds: Record<RoomId, RoomDeeds> = {};
		let hearts = full;
		let coins = 0;
		// Lives differ in what they find. The logged ones spread wider still, from under 1 coin a room to 33.
		const luck = generation === 1 ? 1 : 0.6 + rng.next();
		let end: 'fell' | 'stayed' | null = null;
		for (let trip = 0; trip < MOST_TRIPS && !end; trip++) {
			let pouch = 0;
			hearts = full;
			for (let step = 0; step < TRIP && !end; step++) {
				const id = ids[Math.min(ids.length - 1, trip * 6 + step + rng.int(0, 3))]!;
				const deed = (deeds[id] ??= emptyDeeds());
				deed.visited = true;
				deed.fought++;
				pouch += generation === 1 ? rng.int(4, 12) : Math.round(rng.int(2, 8) * luck);
				out.rooms++;
				if (generation > GENERATIONS / 2) out.lateRooms++;
				if ((habit === 'fall at once' && step + 1 === AT_ONCE) || (step + 1 === TRIP && trip + 1 === MOST_TRIPS)) {
					deed.died = true;
					end = 'fell';
				}
				if (rng.next() >= 0.06 + trip * 0.02) continue;
				if (shield > 0) {
					shield--;
					out.turned++;
				} else if (--hearts <= 0) {
					deed.died = true;
					end = 'fell';
				}
			}
			if (end) break;
			// Home, with the pouch banked.
			coins += pouch;
			const best = giftFrom('', coins).tier === 3;
			if (habit.startsWith('stay') && mayStay({ coins, sealsBroken: 0 }) && (habit === 'stay when allowed' || best)) end = 'stayed';
		}
		const peaceful = end === 'stayed';
		if (peaceful) out.stayed++;
		const offer = shrineOffer(seed, generation, stacks);
		if (Object.keys(deeds).length > TRIP) stacks[offer] = (stacks[offer] ?? 0) + 1;
		const { changes, region } = planHandoff({ rooms: ROOMS, records, deeds, seed, generation: generation + 1, regionEvents, riverReachedIn: 1, peaceful });
		if (region) regionEvents.push(region.event);
		out.changes += changes.length;
		for (const { roomId, stateId } of [...changes, ...(region?.changes ?? [])]) records[roomId] = { stateId, changedInGeneration: generation + 1, visited: true, cleared: [], scuffs: [] };
		shield = peaceful ? giftFrom('', coins).left : 0;
	}
	return out;
}

const SEEDS = 300;
function average(habit: Habit): Family {
	const total: Family = { rooms: 0, lateRooms: 0, changes: 0, turned: 0, toughest: 0, stayed: 0 };
	for (let seed = 1; seed <= SEEDS; seed++) for (const [key, n] of Object.entries(family(seed, habit)) as [keyof Family, number][]) total[key] = key === 'toughest' ? Math.max(total[key], n) : total[key] + n / SEEDS;
	return total;
}

describe('ten generations of coming home against dying trying (#589)', () => {
	const dying = average('die trying');
	const atOnce = average('fall at once');
	const quick = average('stay when allowed');
	const best = average('stay with the best shield');
	if (process.env.SHOW_BALANCE) console.table({ dying, atOnce, quick, best });

	it('does not let shields pile up: no heir is more than three blows tougher than one whose family always falls', () => {
		expect(Math.max(quick.toughest, best.toughest) - dying.toughest).toBeLessThanOrEqual(3);
	});

	it('gives those who fall more of a changed kingdom', () => {
		expect(dying.changes).toBeGreaterThan(best.changes);
		expect(best.changes).toBeGreaterThan(quick.changes);
	});

	it('pays a full life more than a quick one', () => {
		// Per life that ended at home.
		expect(best.turned / best.stayed).toBeGreaterThan((1.5 * quick.turned) / quick.stayed);
		expect(best.rooms).toBeGreaterThan(quick.rooms);
	});

	it('never moves the kingdom on faster than falling on purpose already could', () => {
		expect(quick.changes / quick.rooms).toBeLessThan(atOnce.changes / atOnce.rooms / 2);
	});

	it('leaves neither ending plainly the only right choice', () => {
		// Someone who holds out for the best shield sees about as much of the kingdom as someone who never stops.
		expect(best.rooms / dying.rooms).toBeGreaterThan(0.75);
		expect(best.rooms / dying.rooms).toBeLessThan(1.25);
		expect(best.lateRooms / best.rooms).toBeLessThan(0.6);
	});
});
