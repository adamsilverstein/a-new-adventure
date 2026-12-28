import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { caught, crestAt, due, EBB, EBB_ROOMS, EbbClock, onBed, type Phase, reachOf, run, strandedAt, toll, washedTo } from './rules';

const places = Object.entries(EBB_ROOMS).flatMap(([id, room]) => Object.keys(room.bank).map((state) => [id, state] as const));
const RUN = 7;
/** Seconds for the wave to come this far from where it shows. */
const comesIn = (metres: number) => {
	let t = 0;
	while (run(t) < metres) t += 1 / 60;
	return t;
};

describe('the beats', () => {
	const reach = reachOf('willow-gate', 'base')!;

	it('goes through every phase once and ends', () => {
		const clock = new EbbClock(reach);
		const seen: Phase[] = [clock.phase];
		let steps = 0;
		for (let entered = clock.step(1 / 60); entered && steps < 6000; entered = clock.step(1 / 60), steps++) seen.push(...entered);
		expect(seen).toEqual(['hush', 'draw', 'open', 'roar', 'wave', 'settle']);
		expect(steps / 60).toBeLessThan(25);
	});

	it('brings the roar on when the chest opens, and never puts it off', () => {
		const clock = new EbbClock(reach);
		while (clock.phase !== 'open') clock.step(1 / 60);
		clock.hurry();
		expect(clock.step(EBB.spring + 0.01)).toEqual(['roar']);
		const late = new EbbClock(reach);
		while (late.phase !== 'open') late.step(1 / 60);
		late.step(EBB.open - 0.1);
		late.hurry();
		expect(late.step(0.11)).toEqual(['roar']);
	});

	it('steps over more than one phase in a long step', () => {
		expect(new EbbClock(reach).step(EBB.hush + EBB.draw + 0.1)).toEqual(['draw', 'open']);
	});
});

describe.each(places)('%s, %s', (roomId, stateId) => {
	const reach = reachOf(roomId, stateId)!;
	const room = ROOMS[roomId]!;
	const { chest, wreck } = EBB_ROOMS[roomId]!;

	it('lays the wreck and its chest on the bed, inside the room', () => {
		for (const p of [chest, wreck]) {
			expect(onBed(p, reach)).toBe(true);
			expect(Math.abs(p.x)).toBeLessThan(room.size.width / 2);
		}
		expect(reach.z0).toBeGreaterThanOrEqual(-room.size.depth / 2);
	});

	it('leaves time to walk out from anywhere on the bed after the roar begins, with a second to notice it', () => {
		for (let x = reach.x0; x <= reach.x1; x += 0.5) {
			for (let z = reach.z0 + 0.4; z < reach.z1; z += 0.25) {
				const out = (reach.z1 - z) / RUN;
				// Straight for the bank, or round whatever stands on it: 1.5 m along it at most.
				const needs = out + 1.5 / RUN;
				const front = reach.x1 + EBB.before;
				// The crest is latest at the bank, so the spot they start from is the one that counts.
				const comes = EBB.roar + comesIn(crestAt(front, z, reach) - x);
				expect(comes - needs, `${x}, ${z}`).toBeGreaterThan(x > chest.x + 1 ? 0.4 : 0.9);
			}
		}
	});

	it('sets a caught heir down on open ground above the bank, clear of doors, from anywhere on the bed', () => {
		const state = room.states[stateId]!;
		for (let x = reach.x0; x <= reach.x1; x += 0.5) {
			for (let z = reach.z0; z < reach.z1; z += 0.5) {
				const to = washedTo({ x, z }, roomId, stateId);
				expect(onBed(to, reach)).toBe(false);
				expect(to.z).toBeGreaterThan(reach.z1);
				for (const b of state.blocks) expect(Math.abs(to.x - b.x) < b.w / 2 + 0.4 && Math.abs(to.z - b.z) < b.d / 2 + 0.4, `${b.id} from ${x}, ${z}`).toBe(false);
				expect(Math.hypot(to.x - x, to.z - z)).toBeLessThan(9);
			}
		}
	});
});

describe('the wave', () => {
	it('gathers itself before it runs, and never slows or jumps', () => {
		expect(run(0)).toBe(0);
		let was = 0;
		for (let t = 1 / 60; t < 3; t += 1 / 60) {
			const step = run(t) - run(t - 1 / 60);
			expect(step).toBeGreaterThanOrEqual(was - 1e-9);
			expect(step).toBeLessThanOrEqual(EBB.speed / 60 + 1e-9);
			was = step;
		}
		expect(run(EBB.rear)).toBeLessThan(EBB.speed * EBB.rear * 0.6);
	});

	it.each(places)('leaves its planks on open ground, apart from each other: %s, %s', (roomId, stateId) => {
		const spots = strandedAt(roomId, stateId);
		expect(spots.length).toBe(3);
		for (const [i, a] of spots.entries()) {
			expect(onBed(a, reachOf(roomId, stateId)!)).toBe(false);
			for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.5);
		}
	});

	it('pays no more than a quarter of what it costs to open the way home, chest and all', () => {
		// chest 12 (CHEST_LOOT.normal), what lies about, what is thrown and what the wave flings.
		expect(12 + EBB.strewn + EBB.thrown + EBB.flung * EBB.bold).toBeLessThanOrEqual(50);
	});
});

describe('being caught', () => {
	const reach = reachOf('willow-gate', 'base')!;

	it('takes whoever is on the bed behind the crest, and nobody on the bank', () => {
		expect(caught({ x: 2, z: -6 }, 0, reach)).toBe(true);
		expect(caught({ x: -2, z: -6 }, 0, reach)).toBe(false);
		expect(caught({ x: 2, z: reach.z1 + 0.1 }, 0, reach)).toBe(false);
	});

	it('reaches the near bank last', () => {
		expect(crestAt(0, reach.z1, reach)).toBeGreaterThan(crestAt(0, reach.z0, reach) + 2);
	});

	it('costs a heart and never the last of them', () => {
		expect(toll(3, 1)).toBe(1);
		expect(toll(3, 0.5)).toBe(0.5);
		expect(toll(3, 0)).toBe(0);
		expect(toll(1, 1)).toBe(0.5);
		expect(toll(0.5, 1)).toBe(0);
		expect(toll(1, 2)).toBe(0.5);
	});
});

it('waits for a second visit, and comes every fourth life at most', () => {
	expect(due({ last: null, seen: {} }, 'willow-gate', 1)).toBe(false);
	expect(due({ last: null, seen: { 'willow-gate': 1 } }, 'willow-gate', 1)).toBe(true);
	expect(due({ last: 3, seen: { 'willow-gate': 4 } }, 'willow-gate', 3)).toBe(false);
	expect(due({ last: 3, seen: { 'willow-gate': 4 } }, 'willow-gate', 4)).toBe(false);
	expect(due({ last: 3, seen: { 'willow-gate': 4 } }, 'willow-gate', 6)).toBe(false);
	expect(due({ last: 3, seen: { 'willow-gate': 4 } }, 'willow-gate', 7)).toBe(true);
	// An ambush had this life; the next is free.
	expect(due({ last: null, other: 2, seen: { 'willow-gate': 1 } }, 'willow-gate', 2)).toBe(false);
	expect(due({ last: null, other: 2, seen: { 'willow-gate': 1 } }, 'willow-gate', 3)).toBe(true);
	expect(reachOf('willow-gate', 'flooded')).toBeNull();
	expect(reachOf('village', 'base')).toBeNull();
});
