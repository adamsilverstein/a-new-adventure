import { describe, expect, it } from 'vitest';
import { parseOptions } from './options';

describe('parseOptions', () => {
	it('reads seed, skipIntro and friends from the query string', () => {
		const o = parseOptions('?seed=123&skipIntro=1&kingdom=test&fresh&renderer=none&room=cellar');
		expect(o).toMatchObject({ seed: 123, skipIntro: true, kingdom: 'test', fresh: true, renderer: 'none', room: 'cellar' });
		expect(parseOptions('').skipIntro).toBe(false);
	});
});
