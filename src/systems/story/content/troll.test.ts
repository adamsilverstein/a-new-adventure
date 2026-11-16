import { describe, expect, it } from 'vitest';
import { newRunState } from '@core/entities';
import { newKingdom, type GuardianMemory, type KingdomSave } from '@core/kingdom';
import { Rng } from '@core/rng';
import { ROOMS } from '../../world/rooms';
import { buildFacts } from '../facts';
import { pick, placeholders, type FactValue, type Storylet } from '../storylets';
import { STORYLETS, STORY_STRINGS } from '.';

const troll = (m: Partial<GuardianMemory>): GuardianMemory => ({ met: [], fought: 0, spared: 0, slain: 0, paid: 0, gifted: false, lastOutcome: null, disposition: 'wary', deeds: [], ...m });

/** Generation 3: Aldric and Brenna came before Cedric. */
function kingdom(m: Partial<GuardianMemory>, edit: (s: KingdomSave) => void = () => {}): KingdomSave {
	const save = newKingdom('k', 1);
	save.generation = 3;
	save.heir = { name: 'Cedric', generation: 3 };
	save.history = [
		{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'pot-corridor', coinsBanked: 0, coinsLost: 0 },
		{ generation: 2, heirName: 'Brenna', cause: 'died', roomId: 'reed-shallows', coinsBanked: 0, coinsLost: 0 },
	];
	save.guardians.troll = troll(m);
	edit(save);
	return save;
}

/** Every line the troll can say for this save, pouch and moment, over many rolls (story/'s pick, as on `npc:talked`). */
function says(save: KingdomSave, pouch: number, extra: Record<string, FactValue> = {}): string[] {
	const facts = { ...buildFacts(save, ROOMS, { ...newRunState(), pouch }), npc: 'troll', npcId: 'troll', here: 'ruined-bridge', ...extra };
	const only = (s: Storylet) => ('moment' in extra ? s.when.moment !== undefined : true) && placeholders(STORY_STRINGS[s.line] ?? '').every((p) => p in facts);
	const ids = new Set<string>();
	for (let seed = 1; seed <= 300; seed++) {
		const s = pick(STORYLETS, 'bark', facts, {}, save.generation, new Rng(seed), only);
		if (s) ids.add(s.id.replace(/^troll\./, ''));
	}
	return [...ids].sort();
}

const deed = (generation: number, heirName: string, outcome: 'paid' | 'spared' | 'passed' | 'slain') => ({ generation, heirName, outcome });

describe("the troll's lines", () => {
	it('greets a first heir with the toll, and remembers the founder', () => {
		expect(says(kingdom({ met: [3] }), 40)).toEqual(['first', 'first-2', 'first-3', 'founder', 'pouch']);
	});

	it('always answers a light pouch, so a toll the heir cannot pay gets a reply', () => {
		expect(says(kingdom({ met: [3] }), 10)).toEqual(['short']);
		expect(says(kingdom({ met: [2, 3] }), 10)).toEqual(['short-2']);
		const paidBefore = kingdom({ met: [2, 3], paid: 1, lastOutcome: 'paid', deeds: [deed(2, 'Brenna', 'paid')] });
		expect(says(paidBefore, 10)).toEqual(['short-2', 'short-payer']);
	});

	it('names who paid last, and fills the name in', () => {
		const save = kingdom({ met: [2, 3], paid: 1, lastOutcome: 'paid', deeds: [deed(2, 'Brenna', 'paid')] });
		expect(says(save, 40)).toEqual(['founder', 'payer', 'payer-2', 'pouch']);
		expect(STORY_STRINGS['story.troll.payer']!.replace('{trollPayer}', 'Brenna')).toBe("You've Brenna's chin. They paid. Will you?");
	});

	it('remembers an heir who fell on its bridge, and heirs who turned back', () => {
		const fell = kingdom({ met: [2, 3] }, (s) => (s.history[1]!.roomId = 'ruined-bridge'));
		expect(says(fell, 40)).toContain('fell-here');
		expect(says(kingdom({ met: [2, 3] }), 40)).toEqual(['again', 'again-2', 'founder', 'pouch']);
	});

	it('thanks the heir who pays, and an heir from a family that keeps paying', () => {
		expect(says(kingdom({ met: [3], paid: 1, lastOutcome: 'paid', deeds: [deed(3, 'Cedric', 'paid')] }), 10)).toEqual(['paid', 'paid-2', 'paid-3']);
		expect(says(kingdom({ met: [2, 3], paid: 2, lastOutcome: 'paid', deeds: [deed(2, 'Brenna', 'paid'), deed(3, 'Cedric', 'paid')] }), 10)).toEqual(['paid-again']);
	});

	it('says the spare at once, on the step off the deck (#34 F9)', () => {
		const spared = kingdom({ met: [3], spared: 1, lastOutcome: 'spared', disposition: 'friendly', deeds: [deed(3, 'Cedric', 'spared')] });
		expect(says(spared, 0)).toEqual(['spared', 'spared-2', 'spared-3']);
	});

	it('is friendly to the family that spared it, hints at the gift, then gives it once', () => {
		const after = kingdom({ met: [2, 3], spared: 1, lastOutcome: 'spared', disposition: 'friendly', deeds: [deed(2, 'Brenna', 'spared')] });
		expect(says(after, 0)).toEqual(['lost', 'put-by', 'sparer', 'sparer-2']);
		const gift = kingdom({ met: [1, 2, 3], spared: 1, gifted: true, lastOutcome: 'passed', disposition: 'friendly', deeds: [deed(1, 'Aldric', 'spared'), deed(2, 'Brenna', 'passed')] });
		expect(says(gift, 0)).toEqual(['gift']);
	});

	it('speaks in its fight only from its fight lines', () => {
		const save = kingdom({ met: [3] });
		// "You swing at me?" only answers a swing (#334); a step on to the deck gets a line that fits one.
		expect(says(save, 0, { moment: 'fight', fightBy: 'swing' })).toEqual(['fight-first']);
		expect(says(save, 0, { moment: 'fight', fightBy: 'step' })).toEqual(['fight', 'fight-2', 'fight-3']);
		expect(says(kingdom({ met: [2, 3] }), 0, { moment: 'fight' })).toEqual(['fight', 'fight-2', 'fight-3']);
		expect(says(save, 0, { moment: 'stuck' })).toEqual(['stuck', 'stuck-2', 'stuck-3']);
		expect(says(save, 0, { moment: 'yield' })).toEqual(['yield', 'yield-2', 'yield-3']);
	});

	it('never says a fight or toll line while talking as a friend', () => {
		const friend = kingdom({ met: [2, 3], spared: 1, lastOutcome: 'passed', disposition: 'friendly', deeds: [deed(1, 'Aldric', 'spared'), deed(2, 'Brenna', 'passed')] });
		for (const id of says(friend, 100)) expect(id).not.toMatch(/^(fight|stuck|yield|short|paid|first|payer|pouch)/);
	});
});
