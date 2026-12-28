import { describe, expect, it } from 'vitest';
import { ROOMS, spawnsIn } from '../index';
import { arrival, CHEST_REACH, dashesFrom, grid } from './set-b-walk';

/** What batch B1's states (#276) are for, on top of the checks every set B state gets in set-b.test.ts. */

describe('river states B1: stepping-stones, heron-island, fishers-hut (#276)', () => {
	const stones = ROOMS['stepping-stones']!;
	const heron = ROOMS['heron-island']!;
	const hut = ROOMS['fishers-hut']!;

	it('stepping-stones: three dashes east in base and in the flood, two once it silts', () => {
		const east = arrival(stones, 'east');
		expect(dashesFrom(stones, 'base', 'west', east)).toBe(3);
		expect(dashesFrom(stones, 'flooded', 'west', east)).toBe(3);
		expect(dashesFrom(stones, 'silted', 'west', east)).toBe(2);
		// The flood takes the straight way: from the middle of the west stone there is nowhere to land east.
		expect(grid(stones, 'base').isOpen(-2.25, 0)).toBe(true);
		expect(grid(stones, 'flooded').isOpen(-2.25, 0)).toBe(false);
	});

	it('heron-island: the shrine is a dash from either bank in every state', () => {
		const shrine = heron.states.base.props.find((p) => p.kind === 'shrine')!;
		for (const stateId of Object.keys(heron.states)) {
			for (const door of ['west', 'north']) {
				expect(dashesFrom(heron, stateId, door, shrine, {}, 1.3), `${stateId}: ${door}`).toBeGreaterThan(0);
				expect(dashesFrom(heron, stateId, door, shrine, {}, 1.3), `${stateId}: ${door}`).toBeLessThan(Infinity);
			}
		}
	});

	it('heron-island: no single dash leads past the island, so the way north is over it in every state', () => {
		for (const stateId of Object.keys(heron.states)) expect(dashesFrom(heron, stateId, 'west', arrival(heron, 'north')), stateId).toBe(2);
	});

	it('heron-island: a caster danger puts on the north bank has reeds between it and the island at every level and in every state', () => {
		let casters = 0;
		for (const stateId of Object.keys(heron.states)) {
			const reeds = heron.states[stateId]!.blocks.find((b) => b.id === 'reeds-n')!;
			const [left, right, z] = [reeds.x - reeds.w / 2, reeds.x + reeds.w / 2, reeds.z];
			for (const level of [2, 3])
				for (let seed = 1; seed <= 8; seed++)
					for (const c of spawnsIn(heron, stateId, level, seed).filter((s) => s.kind === 'caster')) {
						casters++;
						for (const e of heron.states[stateId]!.spawns) {
							const x = c.x + ((e.x - c.x) * (z - c.z)) / (e.z - c.z);
							expect(x > left && x < right, `${stateId} level ${level} seed ${seed}: ${c.x},${c.z} to ${e.id}`).toBe(true);
						}
					}
		}
		expect(casters).toBeGreaterThan(0);
	});

	it('heron-island: high water follows the reeds, and drowns the reed bed', () => {
		expect(heron.states.flooded!.from).toEqual(['base', 'overgrown']);
		expect(heron.states.overgrown!.blocks.map((b) => b.id)).toContain('reeds-w');
		expect(heron.states.flooded!.blocks.map((b) => b.id)).not.toContain('reeds-w');
	});

	it('heron-island/flooded: the heron chest is one dash further off', () => {
		const chest = heron.states.base.props.find((p) => p.id === 'heron-chest')!;
		expect(dashesFrom(heron, 'flooded', 'west', chest, {}, CHEST_REACH)).toBe(dashesFrom(heron, 'base', 'west', chest, {}, CHEST_REACH) + 1);
	});

	it('fishers-hut: the kingfisher chest is a walk in base, a dash in the flood, and the way on goes 1, 2, 1 dashes', () => {
		const chest = hut.states.base.props.find((p) => p.id === 'kingfisher-chest')!;
		expect(dashesFrom(hut, 'base', 'south', chest, {}, CHEST_REACH)).toBe(0);
		expect(dashesFrom(hut, 'flooded', 'south', chest, {}, CHEST_REACH)).toBe(1);
		const north = arrival(hut, 'north');
		expect(['base', 'flooded', 'silted'].map((s) => dashesFrom(hut, s, 'south', north))).toEqual([1, 2, 1]);
	});

	it("fishers-hut: the fisher child's spot (W2-07) stays clear in every state", () => {
		for (const [stateId, state] of Object.entries(hut.states)) {
			for (const p of state.props) expect(Math.hypot(p.x + 2.5, p.z - 4.2), `${stateId}: ${p.id}`).toBeGreaterThan(2);
			expect(grid(hut, stateId).isOpen(-2.5, 4.2), stateId).toBe(true);
		}
	});
});
