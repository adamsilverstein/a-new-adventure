import { describe, expect, it } from 'vitest';
import type { KingdomSave } from './kingdom';
import { gaveTheirs, gift, give, nextProject, projectStep } from './village';

const save = (bank: number, given?: number) => ({ bank, given, generation: 1 }) as KingdomSave;

describe('giving to the village (#700)', () => {
	it('shows something for the first 40 coins', () => {
		const s = save(40);
		expect(give(s)).toBe(40);
		expect(s).toMatchObject({ bank: 0, given: 40 });
		expect(projectStep(40, 'house')).toBe(1);
	});

	it('takes no more from an old, full bank than the project standing unfinished needs, so each is seen', () => {
		const s = save(3000);
		expect(give(s)).toBe(150);
		expect(nextProject(s.given!)).toEqual({ id: 'lamps', needs: 600 });
		s.generation = 2;
		expect(give(s)).toBe(600);
		expect(nextProject(s.given!)).toBeNull();
		expect(give(s)).toBe(0);
		expect(s.bank).toBe(2250);
	});

	it('leaves the next project to the next heir, but lets this one finish what they began (#749)', () => {
		const s = save(100);
		give(s);
		s.bank = 700;
		expect([gaveTheirs(s), gift(s), give(s)]).toEqual([false, 50, 50]);
		expect([gaveTheirs(s), gift(s), give(s), s.bank]).toEqual([true, 0, 0, 650]);
		s.generation = 2;
		expect([gaveTheirs(s), gift(s)]).toEqual([false, 600]);
	});

	it('is all built in the third life by a family that banks as the careful one did (#749)', () => {
		// Banked in all after lives 1 and 3, measured for #700. Between them it is taken as even.
		const s = save(0);
		const done: number[] = [];
		for (const [i, coins] of [367, 218, 219].entries()) {
			s.generation = i + 1;
			s.bank += coins;
			give(s);
			done.push(s.given!);
		}
		expect(done).toEqual([150, 585, 750]);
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
