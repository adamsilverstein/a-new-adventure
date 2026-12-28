import { describe, expect, it } from 'vitest';
import { parseOptions } from './options';

describe('parseOptions', () => {
	it('reads seed, skipIntro and friends from the query string', () => {
		const o = parseOptions('?seed=123&skipIntro=1&kingdom=test&fresh&renderer=none&room=cellar', true);
		expect(o).toMatchObject({ seed: 123, skipIntro: true, kingdom: 'test', fresh: true, renderer: 'none', room: 'cellar' });
		expect(parseOptions('', true).skipIntro).toBe(false);
	});

	it('shows the title unless the intro is skipped or it is turned off, and always in a release build', () => {
		expect(parseOptions('', true).title).toBe(true);
		expect(parseOptions('?skipIntro=1', true).title).toBe(false);
		expect(parseOptions('?title=0', true)).toMatchObject({ title: false, skipIntro: false });
		expect(parseOptions('?skipIntro=1&title=0', false).title).toBe(true);
	});

	it('ignores every flag when test flags are disabled (release builds)', () => {
		const o = parseOptions('?seed=123&skipIntro=1&kingdom=test&fresh=1&room=cellar', false);
		expect(o).toMatchObject({ skipIntro: false, kingdom: 'default', fresh: false, room: null, renderer: 'webgl' });
	});

	it('steps quality automatically, holds full quality in the Playwright build unless asked, and pins a level on request (#460)', () => {
		expect(parseOptions('', true, false).quality).toBe('auto');
		expect(parseOptions('', true, true).quality).toBe(0);
		expect(parseOptions('?quality=auto', true, true).quality).toBe('auto');
		expect(parseOptions('?quality=3', true, false).quality).toBe(3);
		expect(parseOptions('?quality=9', true, false).quality).toBe('auto');
		expect(parseOptions('?quality=', true, false).quality).toBe('auto');
		expect(parseOptions('?air=1', true, true).air).toBe(true);
		expect(parseOptions('?air=1', false, false).air).toBe(false);
		// A release build ignores the flag and always steps.
		expect(parseOptions('?quality=0', false, false).quality).toBe('auto');
	});

	it('comes back to a closed tab\'s room for every player, and in the Playwright build only when asked (#830)', () => {
		expect(parseOptions('', true, false).resume).toBe(true);
		expect(parseOptions('?resume=0', false, false).resume).toBe(true);
		expect(parseOptions('', true, true).resume).toBe(false);
		expect(parseOptions('?resume=1', true, true).resume).toBe(true);
	});
});
