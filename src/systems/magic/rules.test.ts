import { describe, expect, it } from 'vitest';
import type { ItemFind } from '@core/kingdom';
import { noMods } from '@core/types';
import { CATALOGUE, DECAY, SHRINE_POOL, STACK_LIMIT, addsCopy, backfillFinds, chestItem, modsFor, shrineOffer, stacked, stacksFrom } from './rules';

const find = (itemId: string, source: ItemFind['source'] = 'chest', generation = 1): ItemFind => ({ itemId, generation, heirName: 'Aldric', roomId: null, source });

describe('stacked', () => {
	it('gives nothing for no copies', () => {
		expect(stacked(1, 0)).toBe(0);
		expect(stacked(1, -1)).toBe(0);
	});

	it('adds base x 0.6^(k-1) for the k-th copy', () => {
		expect(stacked(1, 1)).toBeCloseTo(1);
		expect(stacked(1, 2)).toBeCloseTo(1.6);
		expect(stacked(1, 3)).toBeCloseTo(1.96);
		expect(stacked(1, 10)).toBeCloseTo(2.4849, 4);
		for (let k = 1; k <= 20; k++) expect(stacked(2, k) - stacked(2, k - 1)).toBeCloseTo(2 * DECAY ** (k - 1));
	});

	it('grows every copy but never passes 2.5x one copy', () => {
		expect(STACK_LIMIT).toBeCloseTo(2.5);
		let last = 0;
		for (const copies of [1, 2, 3, 5, 10, 50, 1000]) {
			const total = stacked(0.5, copies);
			expect(total).toBeGreaterThanOrEqual(last);
			// Strictly under for any count a family reaches; float rounding meets the limit only past ~70 copies.
			if (copies <= 50) expect(total).toBeLessThan(0.5 * 2.5);
			expect(total).toBeLessThanOrEqual(0.5 * 2.5);
			last = total;
		}
	});

	it('scales with the base', () => {
		expect(stacked(3, 4)).toBeCloseTo(3 * stacked(1, 4));
	});
});

describe('stacksFrom', () => {
	it('counts finds per item', () => {
		expect(stacksFrom([])).toEqual({});
		expect(stacksFrom([find('lodestone'), find('ember-charm'), find('lodestone', 'shrine', 2)])).toEqual({ lodestone: 2, 'ember-charm': 1 });
	});
});

describe('modsFor', () => {
	it('is neutral with no items', () => {
		expect(modsFor({})).toEqual(noMods());
		expect(modsFor({ lodestone: 0 })).toEqual(noMods());
	});

	it('ignores ids the catalogue does not know', () => {
		expect(modsFor({ 'lost-item': 3 })).toEqual(noMods());
	});

	it('gives the founder\'s gauntlets player/\'s heavy smash at one copy', () => {
		expect(modsFor({ 'founders-gauntlets': 1 })).toEqual({ ...noMods(), smashRadius: 1.5, smashDamage: 1 });
	});

	it.each([
		[1, 1.25],
		[2, 1.4],
		[3, 1.49],
		[10, 1 + 0.25 * stacked(1, 10)],
	])('fleet feather x%i multiplies dash distance by %f', (copies, expected) => {
		expect(modsFor({ 'fleet-feather': copies }).dashDistance).toBeCloseTo(expected);
	});

	it.each([1, 2, 3, 10, 100])('%i copies of each item stay under 2.5x one copy', (copies) => {
		const one = modsFor(Object.fromEntries(CATALOGUE.map((item) => [item.id, 1])));
		const many = modsFor(Object.fromEntries(CATALOGUE.map((item) => [item.id, copies])));
		const extra = (m: typeof one) => [m.attackDamage, m.smashRadius - 1, m.smashDamage, m.dashDistance - 1, m.magnetRadius - 1, m.maxHearts, m.spell!.damage, m.spell!.radius];
		const a = extra(one);
		extra(many).forEach((value, i) => {
			expect(value).toBeGreaterThanOrEqual(a[i]!);
			expect(value).toBeLessThanOrEqual(a[i]! * 2.5);
			if (copies <= 10) expect(value).toBeLessThan(a[i]! * 2.5);
		});
		expect(many.spell!.cooldownMs).toBe(one.spell!.cooldownMs);
	});

	it('gives the Ember spell at one copy, and more damage and radius for later copies', () => {
		expect(modsFor({}).spell).toBeNull();
		const one = modsFor({ 'ember-charm': 1 }).spell!;
		expect(one).toEqual({ id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 });
		const two = modsFor({ 'ember-charm': 2 }).spell!;
		expect(two.damage).toBeCloseTo(3.2);
		expect(two.radius).toBeCloseTo(0.96);
		expect(two.cooldownMs).toBe(1200);
	});

	it('adds half a heart for the first acorn, and less for each one after, in quarter hearts', () => {
		expect(modsFor({ 'heartwood-acorn': 1 }).maxHearts).toBe(0.5);
		// 0.8, 0.98 and 1.088 floor to quarters; 1.25 (2.5x) only once float rounding meets the limit.
		expect(modsFor({ 'heartwood-acorn': 2 }).maxHearts).toBe(0.75);
		expect(modsFor({ 'heartwood-acorn': 3 }).maxHearts).toBe(0.75);
		expect(modsFor({ 'heartwood-acorn': 4 }).maxHearts).toBe(1);
		expect(modsFor({ 'heartwood-acorn': 20 }).maxHearts).toBe(1);
		expect(modsFor({ 'heartwood-acorn': 100 }).maxHearts).toBeLessThanOrEqual(1.25);
		for (let n = 1; n < 30; n++) expect((modsFor({ 'heartwood-acorn': n }).maxHearts * 4) % 1).toBe(0);
	});

	it('lists the blade in glow and adds attack damage', () => {
		expect(modsFor({ 'ancestor-blade': 1 })).toMatchObject({ attackDamage: 1, glow: ['ancestor-blade'] });
		expect(modsFor({ 'founders-gauntlets': 1 }).glow).toEqual([]);
	});

	it('returns a fresh object each call', () => {
		const a = modsFor({ 'ancestor-blade': 1 });
		a.glow.push('x');
		expect(modsFor({ 'ancestor-blade': 1 }).glow).toEqual(['ancestor-blade']);
	});
});

describe('shrineOffer', () => {
	it('only offers shrine items', () => {
		expect(SHRINE_POOL).toEqual(['ember-charm', 'fleet-feather', 'lodestone', 'heartwood-acorn']);
		for (let seed = 1; seed < 50; seed++) expect(SHRINE_POOL).toContain(shrineOffer(seed, 2, {}));
	});

	it('is the same for the same seed, generation and stacks', () => {
		for (let seed = 1; seed < 20; seed++) {
			for (let generation = 1; generation < 5; generation++) {
				expect(shrineOffer(seed, generation, { lodestone: 1 })).toBe(shrineOffer(seed, generation, { lodestone: 1 }));
			}
		}
	});

	it('varies across seeds and generations', () => {
		const offers = new Set<string>();
		for (let seed = 1; seed < 30; seed++) offers.add(shrineOffer(seed, 2, {}));
		expect(offers.size).toBeGreaterThan(1);
		const byGeneration = new Set<string>();
		for (let generation = 1; generation < 30; generation++) byGeneration.add(shrineOffer(7, generation, {}));
		expect(byGeneration.size).toBeGreaterThan(1);
	});

	it('favours what the family has fewest of', () => {
		const stacks = { 'ember-charm': 2, 'fleet-feather': 1, lodestone: 1, 'heartwood-acorn': 1 };
		for (let seed = 1; seed < 30; seed++) expect(shrineOffer(seed, 3, stacks)).not.toBe('ember-charm');
		for (let seed = 1; seed < 30; seed++) expect(shrineOffer(seed, 3, { 'ember-charm': 1, 'fleet-feather': 1, lodestone: 1 })).toBe('heartwood-acorn');
	});

	it('ignores stacks of items the shrine never offers', () => {
		expect(shrineOffer(9, 2, { 'founders-gauntlets': 4 })).toBe(shrineOffer(9, 2, {}));
	});
});

describe('backfillFinds', () => {
	const heir = { name: 'Bren', generation: 3 };
	const history = [{ generation: 1, heirName: 'Aldric', cause: 'died' as const, roomId: 'dash-gap', coinsBanked: 0, coinsLost: 30 }];

	it('adds one inherited-chest find from generation 1 for each owned item without one', () => {
		expect(backfillFinds({ items: ['founders-gauntlets'], finds: [], history, heir })).toEqual([
			{ itemId: 'founders-gauntlets', generation: 1, heirName: 'Aldric', roomId: null, source: 'inherited-chest' },
		]);
	});

	it('leaves items that already have finds', () => {
		expect(backfillFinds({ items: ['founders-gauntlets', 'lodestone'], finds: [find('lodestone')], history, heir }).map((f) => f.itemId)).toEqual(['founders-gauntlets']);
		expect(backfillFinds({ items: ['lodestone'], finds: [find('lodestone')], history, heir })).toEqual([]);
	});

	it('names the founder from the heir when generation 1 is still playing', () => {
		expect(backfillFinds({ items: ['founders-gauntlets'], finds: [], history: [], heir: { name: 'Aldric', generation: 1 } })[0]!.heirName).toBe('Aldric');
	});
});

describe('addsCopy', () => {
	it('counts every chest, shrine and stash grant', () => {
		expect(addsCopy('lodestone', 'shrine', [find('lodestone', 'shrine')])).toBe(true);
		expect(addsCopy('ember-charm', 'chest', [find('ember-charm')])).toBe(true);
	});

	it('counts the inherited heirloom once per family', () => {
		expect(addsCopy('founders-gauntlets', 'inherited-chest', [])).toBe(true);
		expect(addsCopy('founders-gauntlets', 'inherited-chest', [find('founders-gauntlets', 'inherited-chest')])).toBe(false);
	});
});

describe('chestItem', () => {
	it('gives the Ember charm from the ember-hollow chest until the family has one', () => {
		expect(chestItem('ember-hollow', 'ember-chest', {})).toBe('ember-charm');
		expect(chestItem('ember-hollow', 'ember-chest', { 'ember-charm': 1 })).toBeNull();
		// Only that chest: a coin chest in the same room, or the same id elsewhere, holds no charm.
		expect(chestItem('ember-hollow', 'cache-chest', {})).toBeNull();
		expect(chestItem('village', 'ember-chest', {})).toBeNull();
	});
});
