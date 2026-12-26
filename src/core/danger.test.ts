import { describe, expect, it } from 'vitest';
import { DANGER, dangerLevel } from './danger';
import { newKingdom, type KingdomSave } from './kingdom';

function family(seals: string[], items: string[], patch: Partial<KingdomSave> = {}): KingdomSave {
	const save = { ...newKingdom('k', 1), ...patch, items };
	for (const id of seals) save.seals[id] = { broken: true, generation: 2, heirName: 'A', outcome: 'spared' };
	return save;
}

describe('dangerLevel', () => {
	it('is 0 for a fresh kingdom', () => {
		expect(dangerLevel(newKingdom('k', 1))).toBe(0);
	});

	it('never rises with generations, deaths, or what the family hands down', () => {
		const history = Array.from({ length: 30 }, (_, i) => ({ generation: i + 1, heirName: 'A', cause: 'died' as const, roomId: 'forest-edge', coinsBanked: 0, coinsLost: 5 }));
		expect(dangerLevel(family([], ['founders-gauntlets'], { generation: 31, history }))).toBe(0);
	});

	it('rises with a broken seal, not one still whole', () => {
		expect(dangerLevel(family(['seal-stone'], []))).toBe(1);
		const save = family([], []);
		save.seals['seal-stone'] = { broken: false, generation: null, heirName: null, outcome: null };
		expect(dangerLevel(save)).toBe(0);
	});

	it('needs two major items without a seal, so the first find leaves the forest as it was', () => {
		expect(dangerLevel(family([], ['ember-charm']))).toBe(0);
		expect(dangerLevel(family([], ['ember-charm', 'ancestor-blade']))).toBe(1);
	});

	it('ignores the small finds', () => {
		expect(dangerLevel(family([], ['lodestone', 'heartwood-acorn', 'willow-band', 'lantern-moth']))).toBe(0);
	});

	it('stops at the cap', () => {
		expect(dangerLevel(family(['seal-stone', 'river-seal'], [...DANGER.majorItems]))).toBe(DANGER.max);
		expect(dangerLevel(family(['a', 'b', 'c', 'd', 'e', 'f'], [...DANGER.majorItems]))).toBe(DANGER.max);
	});
});
