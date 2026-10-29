import { describe, expect, it } from 'vitest';
import { JingleLadder, Sfx } from './sfx';

describe('Sfx', () => {
	it('counts plays and stays silent without WebAudio', () => {
		const sfx = new Sfx(null);
		expect(sfx.state).toBe('unavailable');
		sfx.play('crunch');
		sfx.play('crunch', 1.1);
		sfx.play('jingle');
		expect(sfx.counts).toEqual({ crunch: 2, jingle: 1 });
		sfx.dispose();
	});
});

describe('JingleLadder', () => {
	it('climbs a semitone per quick pickup and resets after a pause', () => {
		const ladder = new JingleLadder(0.6, 12);
		expect(ladder.next(0)).toBe(1);
		expect(ladder.next(0.1)).toBeCloseTo(Math.pow(2, 1 / 12));
		expect(ladder.next(0.2)).toBeCloseTo(Math.pow(2, 2 / 12));
		expect(ladder.next(2)).toBe(1);
	});

	it('tops out at an octave', () => {
		const ladder = new JingleLadder(0.6, 12);
		let p = 1;
		for (let i = 0; i < 30; i++) p = ladder.next(i * 0.1);
		expect(p).toBeCloseTo(2);
	});
});
