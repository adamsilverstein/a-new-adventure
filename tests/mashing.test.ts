import { describe, expect, it } from 'vitest';
import { fight, type FightPlan } from './fight';

const BARE = {};
const BLADE = { 'ancestor-blade': 1 };
type Style = Pick<FightPlan, 'feet' | 'swingEvery' | 'dodgeAfter' | 'items' | 'room' | 'sealBroken' | 'pauses'>;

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

describe('a rusher answers mashing once a seal is broken (#645)', () => {
	const runIn = { feet: 'chase', swingEvery: 0, dodgeAfter: null } as const;
	const RUSHERS = [
		['the forest, no items', 'forest-edge', BARE],
		['the forest, the ancestor\'s blade', 'forest-edge', BLADE],
		['the river, no items', 'willow-gate', BARE],
		['the river, the ancestor\'s blade', 'willow-gate', BLADE],
	] as const;

	it.each(RUSHERS)('costs one who runs in mashing at least a hit in two fights of three, and only one: %s', (_name, room, items) => {
		const hits = [false, true].flatMap((pauses) => hitsTaken({ ...runIn, room, items, pauses, sealBroken: true }));
		expect(hits.filter((h) => h > 0).length / hits.length).toBeGreaterThanOrEqual(0.66);
		expect(Math.max(...hits)).toBeLessThanOrEqual(1);
	});

	it.each(RUSHERS)('costs nothing to one who mashes but dodges the counter: %s', (_name, room, items) => {
		expect(meanHits({ ...runIn, dodgeAfter: 0.3, room, items, sealBroken: true })).toBe(0);
	});

	it.each(RUSHERS)('changes nothing for one who paces their blows: %s', (_name, room, items) => {
		// With the pause on each hit, a blow every 0.25 s leaves the sword as soon as a masher's does: only the presses differ.
		for (const [swingEvery, pauses] of [[0.25, false], [0.25, true], [0.4, true], [0.6, true], [0.8, true]] as const) {
			const style = { feet: 'chase', swingEvery, dodgeAfter: null, room, items, pauses } as const;
			expect(hitsTaken({ ...style, sealBroken: true }), `a swing every ${swingEvery} s`).toEqual(hitsTaken(style));
		}
	});

	it('leaves mashing the slower and dearer way with two rushers as well (#695)', () => {
		const foes = [{ kind: 'rusher' as const, x: 5, z: 0 }, { kind: 'rusher' as const, x: 0, z: 5 }];
		const mean = (swingEvery: number) => {
			const fights = Array.from({ length: 24 }, (_, n) => fight({ feet: 'chase', swingEvery, dodgeAfter: null, items: BARE, room: 'forest-edge', pauses: true, sealBroken: true, seed: n + 1, firstPress: n / 24, foes }));
			return { hits: fights.reduce((a, r) => a + r.hits, 0) / 24, seconds: fights.reduce((a, r) => a + r.seconds, 0) / 24 };
		};
		const [mashed, timed] = [mean(0), mean(0.3)];
		expect(mashed.hits).toBeGreaterThan(timed.hits + 0.5);
		expect(mashed.seconds).toBeGreaterThan(timed.seconds);
		// A hit from each at the most: a lesson, not a beating.
		expect(mashed.hits).toBeLessThanOrEqual(2);
	});

	it('has one of a group spring back at a time', () => {
		const foes = [-1, 0, 1].map((z) => ({ kind: 'rusher' as const, x: 5, z }));
		const most = Array.from({ length: 24 }, (_, n) => fight({ ...runIn, room: 'forest-edge', items: BLADE, seed: n + 1, firstPress: n / 24, foes, sealBroken: true }).springing);
		expect(Math.max(...most)).toBe(1);
	});

	it('never happens in the village, seal or no seal', () => {
		for (const room of ['market-street', 'back-alley']) {
			const style = { ...runIn, room, items: BARE };
			expect(hitsTaken({ ...style, sealBroken: true }), room).toEqual(hitsTaken(style));
		}
	});

	it('leaves a family with no seal alone', () => {
		expect(meanHits({ ...runIn, room: 'forest-edge', items: BARE })).toBeLessThanOrEqual(0.1);
	});
});
