import { describe, expect, it } from 'vitest';
import type { KingdomSave } from './kingdom';
import { give, nextProject, projectStep } from './village';

const save = (bank: number, given?: number) => ({ bank, given }) as KingdomSave;

describe('giving to the village (#700)', () => {
	it('shows something for the first 40 coins', () => {
		const s = save(40);
		expect(give(s)).toBe(40);
		expect(s).toEqual({ bank: 0, given: 40 });
		expect(projectStep(40, 'house')).toBe(1);
	});

	it('takes no more from an old, full bank than the project standing unfinished needs, so each is seen', () => {
		const s = save(3000);
		expect(give(s)).toBe(150);
		expect(nextProject(s.given!)).toEqual({ id: 'lamps', needs: 600 });
		expect(give(s)).toBe(600);
		expect(nextProject(s.given!)).toBeNull();
		expect(give(s)).toBe(0);
		expect(s.bank).toBe(2250);
	});

	it('takes nothing from an empty bank', () => {
		const s = save(0);
		expect(give(s)).toBe(0);
		expect(s.given).toBeUndefined();
	});

	it('counts steps from what each project was given', () => {
		expect([0, 39, 40, 95, 149, 150, 9999].map((n) => projectStep(n, 'house'))).toEqual([0, 0, 1, 2, 2, 3, 3]);
		expect([0, 150, 349, 350, 550, 750].map((n) => projectStep(n, 'lamps'))).toEqual([0, 0, 0, 1, 2, 3]);
	});
});
