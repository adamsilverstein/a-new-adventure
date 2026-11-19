import { describe, expect, it } from 'vitest';
import { prepositionFor, registerNoArticle, registerPrepositions, registerStrings, t } from './strings';

describe('t', () => {
	registerStrings({
		'test.room.weir': 'Weir',
		'test.room.ruined-bridge': 'Ruined bridge',
		'test.room.well-yard': 'Well yard',
		'test.fell': '{heir} fell in the {place}.',
		'test.ours': 'They fell in our {place}.',
		'test.by': 'They fell right here by the {place}.',
		'test.start': 'In the {place}, the water runs loud.',
		'test.room.heron-island': 'Heron island',
		'test.the': 'The {place} has changed, and the {place} is quiet.',
	});
	registerPrepositions({ 'test.room.weir': 'at', 'test.room.ruined-bridge': 'on', 'test.room.heron-island': 'on' });
	registerNoArticle(['test.room.heron-island']);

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

	it('drops "the" for a name that takes no article, and gives the name as registered (#380)', () => {
		expect(t('test.fell', { heir: 'Hild', place: 'heron island' })).toBe('Hild fell on Heron island.');
		expect(t('test.start', { place: 'heron island' })).toBe('On Heron island, the water runs loud.');
		expect(t('test.the', { place: 'heron island' })).toBe('Heron island has changed, and Heron island is quiet.');
		expect(t('test.by', { place: 'heron island' })).toBe('They fell right here by Heron island.');
	});

	it('keeps "the" for every other name, and "our" and "my" for all', () => {
		expect(t('test.the', { place: 'weir' })).toBe('The weir has changed, and the weir is quiet.');
		expect(t('test.ours', { place: 'heron island' })).toBe('They fell on our heron island.');
	});
});
