import type { HeirAge, HeirLook } from '@core/types';
import { Rng } from '@core/rng';
import { LOOK_PARAMS, type LookParam } from './body';

/** Features that run in the family. Hair colour and nose come first: every heir has at least one of the two from their parent. */
const KIN: readonly LookParam[] = ['hairTone', 'nose', 'droop', 'broad', 'jaw', 'oval', 'brow', 'gaze', 'eyes', 'height', 'build'];
/** How much of the family's features an heir takes over, and by how much such a feature may differ. */
const TAKES = 0.4;
const DRIFT = 0.08;
/** The cut and the tunic move on by this each time, so that no young or grown heir has the hair of the last two of their age, nor any heir the tunic of the last. */
const NEXT = 0.46;

/**
 * The look for one heir. Deterministic: the same family seed and generation
 * always give the same params, whatever the age, so a stored look rebuilt
 * with `age: 'old'` is the same face, older (the grandfather's flicker).
 * Each heir after the first has some features from the one before (#800), so it is worked out down the line.
 */
export function lookFor(seed: number, generation: number, age: HeirAge): HeirLook {
	const family = new Rng(seed >>> 0);
	let params = {} as Record<LookParam, number>;
	let own = family;
	// Every hundredth heir starts from nobody, so a broken save's huge generation can't hang the game.
	const first = generation - ((((generation - 1) % 100) + 100) % 100);
	const firstCut = family.fork('cut').next();
	const firstTunic = family.fork('tunic').next();
	for (let g = first; g <= generation; g++) {
		own = family.fork(`heir:${g}`);
		const parent = params;
		params = {} as Record<LookParam, number>;
		for (const key of LOOK_PARAMS) params[key] = own.next();
		params.cut = (firstCut + g * NEXT) % 1;
		params.tunicShade = (firstTunic + g * NEXT) % 1;
		if (g > first) {
			const kin = family.fork(`kin:${g}`);
			const takes = KIN.map(() => kin.next() < TAKES);
			if (!takes[0] && !takes[1]) takes[kin.next() < 0.5 ? 0 : 1] = true;
			// Skin changes slowly down the line.
			for (const key of [...KIN.filter((_, i) => takes[i]), 'skinTone' as const]) params[key] = Math.min(1, Math.max(0, parent[key] + (kin.next() * 2 - 1) * (key === 'skinTone' ? 2 * DRIFT : DRIFT)));
		}
	}
	for (const key of LOOK_PARAMS) params[key] = Math.round(params[key] * 1000) / 1000;
	return { seed: own.seed, age, params };
}

/** The same heir at another age. */
export function atAge(look: HeirLook, age: HeirAge): HeirLook {
	return { ...look, age, params: { ...look.params } };
}
