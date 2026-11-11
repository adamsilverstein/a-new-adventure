import { describe, expect, it } from 'vitest';
import { CUES } from '../src/systems/audio/cues';
import { TOLLS } from '../src/systems/guardian/tuning';
import { FIGHT_CUES } from '../src/systems/story';
import { TROLL_TOLL } from '../src/systems/story/content/troll';

// story/ hears the troll through other systems' names and numbers it may not import (#282).
describe("the troll's lines and the systems they listen to", () => {
	it('listens only for sounds audio/ knows, so renaming a troll cue fails here', () => {
		for (const cue of Object.keys(FIGHT_CUES)) expect(Object.keys(CUES), cue).toContain(cue);
	});

	it("matches a light pouch on guardian/'s toll", () => {
		expect(TROLL_TOLL).toBe(TOLLS.troll);
	});
});
