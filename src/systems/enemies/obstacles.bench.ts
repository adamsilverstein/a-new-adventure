import { bench, describe } from 'vitest';
import { ROOMS } from '../world/rooms';
import { buildObstacles, stepAround } from './obstacles';

/**
 * Chaser path planning cost (#234). Run with `npx vitest bench --run src/systems/enemies/obstacles.bench.ts`.
 * A null detour makes every call plan afresh, as a blocked chaser does every half second.
 */
describe('stepAround planning', () => {
	const glade = ROOMS['guardian-glade'];
	const big = buildObstacles(glade, glade.states.base!);
	const gap = buildObstacles(ROOMS['dash-gap'], ROOMS['dash-gap'].states.base!);
	// Warm the grids so the benches time planning, not the one-off grid build.
	stepAround(big, { x: -14, z: -12 }, { x: -13.9, z: -12 }, { x: 14, z: 12 }, 0.5, null);
	stepAround(gap, { x: -5, z: 0 }, { x: -4.9, z: 0 }, { x: 5, z: 0 }, 0.5, null);

	bench('reachable heir, corner to corner of the largest room (30 x 26 m)', () => {
		stepAround(big, { x: -14, z: -12 }, { x: -13.9, z: -12 }, { x: 14, z: 12 }, 0.5, null);
	});

	bench('unreachable heir, across dash-gap\'s full-depth gap', () => {
		stepAround(gap, { x: -5, z: 0 }, { x: -4.9, z: 0 }, { x: 5, z: 0 }, 0.5, null);
	});

	bench('grid build for a fresh room entry (largest room)', () => {
		const fresh = buildObstacles(glade, glade.states.base!);
		stepAround(fresh, { x: -14, z: -12 }, { x: -13.9, z: -12 }, { x: 14, z: 12 }, 0.5, null);
	});
});
