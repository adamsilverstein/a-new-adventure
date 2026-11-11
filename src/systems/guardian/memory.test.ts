import { describe, expect, it } from 'vitest';
import { dispositionFor, formFor, giftFor, judgeHit, newMemory, normaliseMemory, recordMeeting, recordOutcome, shouldYield, tollFor } from './memory';
import { KNEEL_GRACE } from './tuning';

describe('guardian memory', () => {
	it('starts wary, with the stag', () => {
		const m = newMemory();
		expect(dispositionFor(m)).toBe('wary');
		expect(formFor(m)).toBe('old-stag');
	});

	it('remembers a spare as friendly and keeps the stag', () => {
		const m = newMemory();
		recordOutcome(m, 'spared');
		expect(m).toMatchObject({ spared: 1, slain: 0, lastOutcome: 'spared', disposition: 'friendly' });
		expect(formFor(m)).toBe('old-stag');
		// A later heir walking past keeps it friendly.
		recordOutcome(m, 'passed');
		expect(m.disposition).toBe('friendly');
		expect(m.spared).toBe(1);
	});

	it('remembers a slay as hostile, and the fawn keeps the glade for good', () => {
		const m = newMemory();
		recordOutcome(m, 'slain');
		expect(m.disposition).toBe('hostile');
		expect(formFor(m)).toBe('fawn');
		// Sparing the fawn later makes it friendly, but the stag never comes back.
		recordOutcome(m, 'spared');
		expect(m.disposition).toBe('friendly');
		expect(formFor(m)).toBe('fawn');
	});

	it('keeps a form per guardian: the troll, until one heir slays it for good', () => {
		const m = newMemory();
		expect(formFor(m, 'troll')).toBe('troll');
		recordOutcome(m, 'spared');
		expect(formFor(m, 'troll')).toBe('troll');
		recordOutcome(m, 'slain');
		expect(formFor(m, 'troll')).toBeNull();
	});

	it('records each generation that met it once', () => {
		const m = newMemory();
		recordMeeting(m, 1);
		recordMeeting(m, 1);
		recordMeeting(m, 3);
		expect(m.met).toEqual([1, 3]);
	});

	it('fills a partial save', () => {
		expect(normaliseMemory(undefined)).toEqual(newMemory());
		expect(normaliseMemory({ slain: 1, lastOutcome: 'slain' })).toMatchObject({ met: [], fought: 0, spared: 0, slain: 1, disposition: 'hostile' });
	});
});

/** One test per row of the brief's troll memory table (W2-04). */
describe('the troll remembers', () => {
	const by = (generation: number, heirName: string) => ({ generation, heirName });

	it('none, or the heir fled or died: a wary troll, and the toll is 30', () => {
		const m = newMemory();
		expect(dispositionFor(m)).toBe('wary');
		expect(formFor(m, 'troll')).toBe('troll');
		expect(tollFor(m, 'troll')).toBe(30);
		expect(giftFor(m, 'troll')).toBeNull();
		// Fleeing or dying records nothing but the meeting, so the next heir is asked again.
		recordMeeting(m, 1);
		expect(m).toMatchObject({ lastOutcome: null, paid: 0, disposition: 'wary' });
		expect(tollFor(m, 'troll')).toBe(30);
	});

	it('paid: still wary and still asking, and it remembers who paid', () => {
		const m = newMemory();
		recordOutcome(m, 'paid', by(2, 'Maud'));
		expect(m).toMatchObject({ paid: 1, spared: 0, lastOutcome: 'paid', disposition: 'wary' });
		expect(m.deeds).toEqual([{ generation: 2, heirName: 'Maud', outcome: 'paid' }]);
		expect(tollFor(m, 'troll')).toBe(30);
		expect(giftFor(m, 'troll')).toBeNull();
		recordOutcome(m, 'paid', by(3, 'Osric'));
		expect(m.paid).toBe(2);
	});

	it('spared: a friendly troll who asks no toll', () => {
		const m = newMemory();
		recordOutcome(m, 'spared', by(1, 'Aldric'));
		expect(m).toMatchObject({ spared: 1, disposition: 'friendly' });
		expect(formFor(m, 'troll')).toBe('troll');
		expect(tollFor(m, 'troll')).toBe(0);
		// One generation of friendship is not yet two.
		expect(giftFor(m, 'troll')).toBeNull();
	});

	it('spared, then a later heir let past: the gift, once, and it stays friendly', () => {
		const m = newMemory();
		recordOutcome(m, 'spared', by(1, 'Aldric'));
		recordOutcome(m, 'passed', by(2, 'Jory'));
		expect(m.disposition).toBe('friendly');
		expect(giftFor(m, 'troll')).toBe('bridge-iron');
		m.gifted = true;
		expect(giftFor(m, 'troll')).toBeNull();
		recordOutcome(m, 'passed', by(3, 'Wren'));
		expect(giftFor(m, 'troll')).toBeNull();
		expect(m.disposition).toBe('friendly');
		// The stag has no gift to give.
		const stag = newMemory();
		recordOutcome(stag, 'spared');
		recordOutcome(stag, 'passed');
		expect(giftFor(stag, 'old-stag')).toBeNull();
	});

	it('slain: no troll ever again, so no toll and no gift', () => {
		const m = newMemory();
		recordOutcome(m, 'spared', by(1, 'Aldric'));
		recordOutcome(m, 'passed', by(2, 'Jory'));
		recordOutcome(m, 'slain', by(3, 'Osric'));
		expect(formFor(m, 'troll')).toBeNull();
		expect(tollFor(m, 'troll')).toBe(0);
		expect(giftFor(m, 'troll')).toBeNull();
	});

	it('an older save without deeds fills them empty; the stag asks no toll', () => {
		expect(normaliseMemory({ spared: 1, lastOutcome: 'spared' }).deeds).toEqual([]);
		expect(tollFor(newMemory(), 'old-stag')).toBe(0);
	});
});

describe('yield and strike', () => {
	it('yields at 20% health, never at full', () => {
		expect(shouldYield(24, 24)).toBe(false);
		expect(shouldYield(5, 24)).toBe(false);
		expect(shouldYield(4.8, 24)).toBe(true);
		expect(shouldYield(1, 24)).toBe(true);
		expect(shouldYield(1, 1)).toBe(false);
	});

	it('turns the hit that brings it low into a kneel, even an overkill', () => {
		const fighting = { kneeling: false, kneelTime: 0 };
		expect(judgeHit(fighting, 10, 24, 'player')).toBe('hurt');
		expect(judgeHit(fighting, 4, 24, 'player')).toBe('yield');
		expect(judgeHit(fighting, 0, 24, 'player')).toBe('yield');
	});

	it('slays only on a deliberate swing after the grace', () => {
		expect(judgeHit({ kneeling: true, kneelTime: 0.1 }, 3, 24, 'player')).toBe('absorb');
		expect(judgeHit({ kneeling: true, kneelTime: KNEEL_GRACE }, 3, 24, 'player')).toBe('slay');
		// A stray spell is not a deliberate strike: spell hits carry the spell:attack id, never 'player'.
		expect(judgeHit({ kneeling: true, kneelTime: 5 }, 3, 24, 'ember#3')).toBe('absorb');
		expect(judgeHit({ kneeling: true, kneelTime: 5 }, 3, 24, 'spell:ember')).toBe('absorb');
		expect(judgeHit({ kneeling: true, kneelTime: 5 }, 3, 24, 'guardian-glade:old-stag')).toBe('absorb');
	});
});
