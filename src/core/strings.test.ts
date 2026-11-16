import { describe, expect, it } from 'vitest';
import { prepositionFor, registerPrepositions, registerStrings, t } from './strings';

describe('t', () => {
	registerStrings({
		'test.room.weir': 'Weir',
		'test.room.ruined-bridge': 'Ruined bridge',
		'test.room.well-yard': 'Well yard',
		'test.fell': '{heir} fell in the {place}.',
		'test.ours': 'They fell in our {place}.',
		'test.by': 'They fell right here by the {place}.',
		'test.start': 'In the {place}, the water runs loud.',
	});
	registerPrepositions({ 'test.room.weir': 'at', 'test.room.ruined-bridge': 'on' });

	it('fills placeholders', () => {
		expect(t('test.fell', { heir: 'Hild', place: 'well yard' })).toBe('Hild fell in the well yard.');
	});

	it('gives "in the {place}" the place\'s own preposition, in any case', () => {
		expect(t('test.fell', { heir: 'Hild', place: 'weir' })).toBe('Hild fell at the weir.');
		expect(t('test.fell', { heir: 'Hild', place: 'Ruined bridge' })).toBe('Hild fell on the Ruined bridge.');
		expect(t('test.ours', { place: 'weir' })).toBe('They fell at our weir.');
		expect(t('test.start', { place: 'weir' })).toBe('At the weir, the water runs loud.');
		expect(t('test.start', { place: 'well yard' })).toBe('In the well yard, the water runs loud.');
	});

	it('leaves other prepositions and unknown places alone', () => {
		expect(t('test.by', { place: 'weir' })).toBe('They fell right here by the weir.');
		expect(t('test.fell', { heir: 'Hild', place: 'somewhere new' })).toBe('Hild fell in the somewhere new.');
		expect(t('test.fell', { heir: 'Hild' })).toBe('Hild fell in the {place}.');
		expect(prepositionFor('well yard')).toBe('in');
	});
});
