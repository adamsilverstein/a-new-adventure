import { describe, expect, it } from 'vitest';
import { fight, type FightPlan } from './fight';

const BARE = {};
const BLADE = { 'ancestor-blade': 1 };
type Style = Pick<FightPlan, 'feet' | 'swingEvery' | 'dodgeAfter' | 'items' | 'room'>;

/** Hits taken from one rusher, with the first press at 24 points over a second, so it arrives at every point of the combo. */
function hitsTaken(style: Style): number[] {
	return Array.from({ length: 24 }, (_, n) => {
		const r = fight({ ...style, seed: n + 1, firstPress: n / 24, foes: [{ kind: 'rusher', x: 6, z: 0.1 }] });
		expect(r.kills).toBe(1);
		return r.hits;
	});
}
const meanHits = (style: Style) => hitsTaken(style).reduce((a, b) => a + b) / 24;

describe('mashing at a rusher', () => {
	const mash = { feet: 'stand', swingEvery: 0, dodgeAfter: null } as const;

	it.each([
		['the forest, no items', 'forest-edge', BARE],
		['the river, no items', 'willow-gate', BARE],
		['the river, the ancestor\'s blade', 'willow-gate', BLADE],
	])('costs a heir who stands still a hit: %s', (_name, room, items) => {
		const hits = meanHits({ ...mash, room, items });
		expect(hits).toBeGreaterThanOrEqual(0.7);
		// One lesson a fight, not a beating: a new heir has three hearts.
		expect(hits).toBeLessThanOrEqual(1);
	});

	it.each([
		['the forest', 'forest-edge'],
		['the river', 'willow-gate'],
	])('costs nothing to one who mashes but dodges the wind-up: %s', (_name, room) => {
		for (const feet of ['stand', 'chase'] as const) expect(meanHits({ feet, swingEvery: 0, dodgeAfter: 0.3, items: BARE, room }), feet).toBe(0);
	});

	it('leaves most slow new players who never dodge a heart to spare after the village\'s two rushers', () => {
		// Nothing heals between market-street and back-alley, so their hits add up. The one swing speed that ever
		// costs all three hearts (0.8 s, standing still, about one trip in seven) did so before enemies shrugged.
		for (const feet of ['stand', 'chase'] as const)
			for (const swingEvery of [0.6, 0.7, 0.8, 0.9, 1]) {
				const [first, second] = ['market-street', 'back-alley'].map((room) => hitsTaken({ feet, swingEvery, dodgeAfter: null, items: BARE, room }));
				const trips = first!.flatMap((a) => second!.map((b) => a + b));
				const lost = trips.filter((hits) => hits >= 3).length / trips.length;
				expect(lost, `${feet}, a swing every ${swingEvery} s`).toBeLessThanOrEqual(swingEvery === 0.8 && feet === 'stand' ? 0.2 : 0);
			}
	});
});
