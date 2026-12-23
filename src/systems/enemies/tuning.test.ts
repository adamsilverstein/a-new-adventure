import { describe, expect, it } from 'vitest';
import { swarmSize } from './swarm';
import { AREA_TUNING, TUNING, perchedFirstShot, swarmCountFor, tuningFor } from './tuning';

describe('region tuning (D19)', () => {
	it('leaves the forest at the base numbers, and the village too but for the shrug', () => {
		for (const kind of ['rusher', 'weak-rusher', 'caster'] as const) {
			expect(tuningFor(kind, 'forest')).toEqual(TUNING[kind]);
			expect(tuningFor(kind, 'village')).toEqual({ ...TUNING[kind], steady: 0 });
		}
		for (const area of ['village', 'forest'] as const) expect(swarmSize(swarmCountFor(undefined, area))).toBe(6);
		expect(tuningFor('rusher', undefined)).toBe(TUNING.rusher);
	});

	it('gives river rushers one more hit and a 10% shorter recovery', () => {
		const r = tuningFor('rusher', 'river');
		expect(r.health).toBe(TUNING.rusher.health + 1);
		expect(r.recover).toBeCloseTo(TUNING.rusher.recover * 0.9);
		expect(r.telegraph).toBe(TUNING.rusher.telegraph);
		expect(tuningFor('weak-rusher', 'river')).toEqual(TUNING['weak-rusher']);
	});

	it('lets a river caster survive one deflected bolt', () => {
		expect(tuningFor('caster', 'river').health).toBe(3);
	});

	it('makes river swarms seven midges unless the room says otherwise', () => {
		expect(AREA_TUNING.river.swarmCount).toBe(7);
		expect(swarmSize(swarmCountFor(undefined, 'river'))).toBe(7);
		expect(swarmSize(swarmCountFor(4, 'river'))).toBe(4);
	});

	it('never mutates the base table', () => {
		tuningFor('rusher', 'river');
		expect(TUNING.rusher.health).toBe(3);
	});

	it('staggers a crossfire pair so they fire in turn', () => {
		const cd = TUNING.caster.ranged!.cooldown;
		expect(perchedFirstShot(0)).toBe(cd / 2);
		expect(perchedFirstShot(1)).toBe(cd);
		expect(perchedFirstShot(2)).toBe(cd / 2);
	});
});
