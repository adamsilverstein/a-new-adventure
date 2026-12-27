import type { SurpriseKind } from '../src/core/events';
import { describe, expect, it } from 'vitest';
import { due, type EbbSlice } from '../src/systems/ebb/rules';
import { pickSurprise } from '../src/systems/surprises/rules';

const GATE = 'willow-gate';

/** What each of a family's lives holds. Every heir takes the waystone, so the river is the first room that can hold anything. */
function lives(seed: number, count: number): SurpriseKind[] {
	const out: SurpriseKind[] = [];
	const met: Partial<Record<SurpriseKind, number>> = {};
	const ebb: EbbSlice = { last: null, seen: {} };
	for (let g = 1; g <= count; g++) {
		const wave = due(ebb, GATE, g);
		ebb.seen[GATE] = g;
		const kind = wave ? 'ebb' : pickSurprise(seed, g, out.at(-1) ?? null, met);
		if (wave) ebb.last = g;
		else ebb.other = g;
		met[kind] = g;
		out.push(kind);
	}
	return out;
}

describe('the four surprises between them (#588)', () => {
	const families = Array.from({ length: 300 }, (_, i) => lives(i + 1, 40));

	it('never bring the same one twice running', () => {
		for (const [i, kinds] of families.entries()) for (const [g, kind] of kinds.entries()) expect(kind, `family ${i} life ${g + 1}`).not.toBe(kinds[g - 1]);
	});

	it('bring each kind within six lives, even where the river could draw back for every heir', () => {
		for (const [i, kinds] of families.entries())
			for (let g = 0; g + 6 <= kinds.length; g++) expect(new Set(kinds.slice(g, g + 6)).size, `family ${i} from life ${g + 1}: ${kinds.slice(g, g + 6)}`).toBe(4);
	});

	it('leave the river no more than its quarter', () => {
		const all = families.flat();
		const share = (kind: SurpriseKind) => all.filter((k) => k === kind).length / all.length;
		expect(share('ebb')).toBeLessThanOrEqual(0.26);
	});
});
