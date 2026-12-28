import { describe, expect, it } from 'vitest';
import { registerPrepositions, registerStrings, t } from '@core/strings';
import { NAME_PREPOSITIONS } from '../world/rooms';
import { heartsInWords, RESUMED_STRINGS } from './resumed';

describe('the line as a closed tab comes back (#830)', () => {
	it('counts hearts as they are said', () => {
		expect([0.1, 0.25, 0.5, 0.75, 1, 1.5, 2.25, 3, 3.75].map(heartsInWords)).toEqual([
			'a quarter of a heart',
			'a quarter of a heart',
			'half a heart',
			'three quarters of a heart',
			'one heart',
			'one heart and a half',
			'two hearts and a quarter',
			'three hearts',
			'three hearts and three quarters',
		]);
	});

	it('says where in the place\'s own words', () => {
		registerStrings({ ...RESUMED_STRINGS, 'room.weir': 'weir' });
		registerPrepositions(NAME_PREPOSITIONS);
		expect(t('story.resumed', { room: t('room.weir'), hearts: heartsInWords(1.5) })).toBe('Back at the weir, with one heart and a half.');
	});
});
