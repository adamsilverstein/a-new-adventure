import { describe, expect, it } from 'vitest';
import { doorstepStage, isPlaceLine } from './doorstep';

const now = { generation: 2, home: true, chestOpened: false, letter: false, line: false };

describe('the doorstep of a later life (#726)', () => {
	it('is about the chest, then its letter, then the line about the place, then nothing', () => {
		expect(doorstepStage({ ...now, line: true })).toBe('chest');
		expect(doorstepStage({ ...now, chestOpened: true, letter: true, line: true })).toBe('letter');
		expect(doorstepStage({ ...now, chestOpened: true, line: true })).toBe('line');
		expect(doorstepStage({ ...now, chestOpened: true })).toBeNull();
	});

	it('ends as soon as the heir leaves the square, whatever still waits', () => {
		for (const chestOpened of [false, true]) expect(doorstepStage({ ...now, home: false, chestOpened, letter: true, line: true })).toBeNull();
	});

	it('leaves the founder to their own lesson', () => {
		expect(doorstepStage({ ...now, generation: 1, line: true })).toBeNull();
	});

	it('holds back lines about the place, never an answer to what the heir does', () => {
		expect(isPlaceLine('place.home')).toBe(true);
		for (const id of ['door-blocked', 'waystone-held', 'castle-gate', 'grudge.home', 'elder.fell-relic']) expect(isPlaceLine(id)).toBe(false);
	});
});
