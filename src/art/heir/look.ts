import type { HeirAge, HeirLook } from '@core/types';
import { Rng } from '@core/rng';
import { LOOK_PARAMS, type LookParam } from './body';

/**
 * The look for one heir. Deterministic: the same family seed and generation
 * always give the same params, whatever the age, so a stored look rebuilt
 * with `age: 'old'` is the same face, older (the grandfather's flicker).
 */
export function lookFor(seed: number, generation: number, age: HeirAge): HeirLook {
	const rng = new Rng(seed >>> 0).fork(`heir:${generation}`);
	const params = {} as Record<LookParam, number>;
	for (const key of LOOK_PARAMS) params[key] = Math.round(rng.next() * 1000) / 1000;
	return { seed: rng.seed, age, params };
}

/** The same heir at another age. */
export function atAge(look: HeirLook, age: HeirAge): HeirLook {
	return { ...look, age, params: { ...look.params } };
}
