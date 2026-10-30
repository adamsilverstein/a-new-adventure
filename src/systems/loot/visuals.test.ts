import type { PlayerHandle } from '@core/entities';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PouchSack, pouchScale } from './visuals';

const heir = { position: new Vector3(), facing: new Vector3(0, 0, 1) } as PlayerHandle;

describe('pouchScale', () => {
	it('grows with the pouch but caps at about half a metre across (QA P4)', () => {
		expect(pouchScale(1)).toBeLessThan(pouchScale(10));
		expect(pouchScale(10)).toBeLessThan(pouchScale(40));
		expect(pouchScale(96)).toBe(1.15);
		expect(pouchScale(10_000)).toBe(1.15);
		// The sack's sphere is 0.22 m in radius.
		expect(2 * 0.22 * pouchScale(96)).toBeLessThan(0.55);
	});
});

describe('PouchSack', () => {
	it('leaves the shot while hidden for a cinematic, then comes back', () => {
		const sack = new PouchSack();
		const run = (s: number) => {
			for (let t = 0; t < s; t += 1 / 60) sack.frame(1 / 60, heir, 96);
		};
		run(1);
		expect(sack.object.visible).toBe(true);
		sack.hidden = true;
		run(1);
		expect(sack.object.visible).toBe(false);
		sack.hidden = false;
		run(1);
		expect(sack.object.visible).toBe(true);
	});
});
