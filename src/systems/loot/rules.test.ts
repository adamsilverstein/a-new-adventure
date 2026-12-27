import type { Relic } from '@core/kingdom';
import { Rng } from '@core/rng';
import { describe, expect, it } from 'vitest';
import { addRelic, canSpend, clampToRoom, inMagnetRange, overThrown, pullStep, relicFromCarried, relicPayout, spillAmount, splitValue, sprayVelocity, throwVelocity, uniqueRelicId } from './rules';
import { MAGNET, MAX_COINS_PER_DROP } from './tuning';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe('splitValue', () => {
	it('keeps small drops as single coins', () => {
		expect(splitValue(3)).toEqual([1, 1, 1]);
		expect(splitValue(0)).toEqual([]);
	});

	it('always sums to the value and uses big coins only to stay under the cap', () => {
		for (const value of [1, 7, 14, 15, 25, 99, 200, 1234]) {
			const coins = splitValue(value);
			expect(sum(coins)).toBe(value);
			if (value <= 400) expect(coins.length).toBeLessThanOrEqual(MAX_COINS_PER_DROP);
		}
		expect(splitValue(14)).toEqual(Array(14).fill(1));
	});
});

describe('throwVelocity', () => {
	it('goes up, and carries further the further away it is meant to land', () => {
		const rng = new Rng(3);
		const from = { x: 4, y: 0.9, z: -5 };
		const reach = (dx: number) => {
			const v = throwVelocity(rng, from, { x: from.x + dx, z: from.z });
			expect(v.y).toBeGreaterThan(4);
			return (v.x * (v.y + Math.sqrt(v.y ** 2 + 40 * from.y))) / 20;
		};
		for (const dx of [-2, -6, -11, 4]) {
			// Aimed a fifth long, give or take 0.3 m: the air takes that back.
			expect(Math.abs(reach(dx) - dx * 1.2)).toBeLessThan(0.4);
		}
	});
});

describe('sprayVelocity', () => {
	it('throws coins upwards and biases them along the hit', () => {
		const rng = new Rng(3);
		let along = 0;
		for (let i = 0; i < 200; i++) {
			const v = sprayVelocity(rng, { x: 1, y: 0, z: 0 });
			expect(v.y).toBeGreaterThan(0);
			along += v.x;
		}
		expect(along / 200).toBeGreaterThan(0.8);
	});
});

describe('magnet', () => {
	it('waits for the spray to settle, then pulls within the radius', () => {
		const heir = { x: 0, y: 0, z: 0 };
		expect(inMagnetRange({ x: 1, y: 0, z: 0 }, heir, 0.1)).toBe(false);
		expect(inMagnetRange({ x: 1, y: 0, z: 0 }, heir, 1)).toBe(true);
		expect(inMagnetRange({ x: MAGNET.radius + 0.5, y: 0, z: 0 }, heir, 1)).toBe(false);
	});

	it('accelerates a coin into the heir and reports the pickup', () => {
		const coin = { position: { x: 3, y: 0.1, z: 0 }, speed: MAGNET.startSpeed };
		const target = { x: 0, y: 0.85, z: 0 };
		let steps = 0;
		let lastSpeed = coin.speed;
		while (!pullStep(coin, target, 1 / 60)) {
			expect(coin.speed).toBeGreaterThanOrEqual(lastSpeed);
			lastSpeed = coin.speed;
			if (++steps > 120) throw new Error('never arrived');
		}
		// Snappy: a 3 m pull lands well under half a second.
		expect(steps).toBeLessThan(30);
	});
});

describe('spillAmount', () => {
	it('costs more from a fatter pouch, within limits', () => {
		expect(spillAmount(0)).toBe(0);
		expect(spillAmount(2)).toBe(1);
		expect(spillAmount(40)).toBe(6);
		expect(spillAmount(1000)).toBe(12);
	});
});

describe('addRelic', () => {
	const relic = (id: string): Relic => ({ id, roomId: 'r', position: { x: 0, y: 0, z: 0 }, coins: 5, generation: 1, heirName: 'A' });

	it('caps the relics, losing the oldest', () => {
		const relics: Relic[] = [];
		expect(addRelic(relics, relic('a'), 2)).toEqual([]);
		addRelic(relics, relic('b'), 2);
		const lost = addRelic(relics, relic('c'), 2);
		expect(lost.map((r) => r.id)).toEqual(['a']);
		expect(relics.map((r) => r.id)).toEqual(['b', 'c']);
	});
});

describe('clampToRoom', () => {
	it('keeps a relic inside the walls and on the floor', () => {
		expect(clampToRoom({ x: 20, y: 0.85, z: -20 }, { width: 10, depth: 8 })).toEqual({ x: 4, y: 0, z: -3 });
	});
});

describe('relicFromCarried', () => {
	const carried = { coins: 36, roomId: 'village', position: { x: 40, y: 1, z: -2 }, generation: 2, heirName: 'Bren' };
	it('makes nothing from an empty or missing pouch', () => {
		expect(relicFromCarried(null, [])).toBeNull();
		expect(relicFromCarried({ ...carried, coins: 0 }, [])).toBeNull();
	});
	it('places it inside the room under an unused id', () => {
		const taken = [{ id: 'relic-2-left', roomId: 'village', position: { x: 0, y: 0, z: 0 }, coins: 1, generation: 2, heirName: 'Bren' }];
		expect(relicFromCarried(carried, taken, { width: 20, depth: 20 })).toEqual({
			id: 'relic-2-left-2',
			roomId: 'village',
			position: { x: 9, y: 0, z: -2 },
			coins: 36,
			generation: 2,
			heirName: 'Bren',
		});
		expect(uniqueRelicId([], 'relic-1')).toBe('relic-1');
	});
});


describe('canSpend', () => {
	it('takes a whole number of coins the pouch covers', () => {
		expect(canSpend(30, 30)).toBe(true);
		expect(canSpend(31, 30)).toBe(true);
		expect(canSpend(1, 1)).toBe(true);
	});

	it('refuses a short pouch rather than taking part of it', () => {
		expect(canSpend(29, 30)).toBe(false);
		expect(canSpend(0, 30)).toBe(false);
	});

	it('refuses an amount that is not a whole number of at least one coin', () => {
		for (const coins of [0, -5, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) expect(canSpend(100, coins)).toBe(false);
	});
});

describe('relicPayout', () => {
	it('pays the relic as it was with no bonus', () => {
		expect(relicPayout(23, 1)).toBe(23);
		expect(relicPayout(0, 1.25)).toBe(0);
	});

	it('scales by the bonus and rounds to whole coins', () => {
		expect(relicPayout(40, 1.25)).toBe(50);
		// To the nearest coin: 8.75 is 9.
		expect(relicPayout(7, 1.25)).toBe(9);
		expect(relicPayout(10, 1.4)).toBe(14);
	});

	it('never pays less than the relic held', () => {
		expect(relicPayout(10, 0.5)).toBe(10);
		expect(relicPayout(3, Number.NaN)).toBe(3);
	});
});

describe('overThrown', () => {
	it('is over the further up the screen of where the body stood and where the blow throws it (#638)', () => {
		// Struck from below: it flies up the screen, and the line has to clear it there.
		expect(overThrown({ x: 0, z: 0 }, { x: 0, z: 2 }).z).toBeCloseTo(-2.1);
		// From above it flies down, and the line stays over where it stood.
		expect(overThrown({ x: 0, z: 0 }, { x: 0, z: -2 }).z).toBe(0);
		expect(overThrown({ x: 1, z: 1 }, { x: 1, z: 1 })).toMatchObject({ x: 1, z: 1 });
	});
});
