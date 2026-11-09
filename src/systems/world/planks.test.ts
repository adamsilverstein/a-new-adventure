import { describe, expect, it } from 'vitest';
import { plankBreakCue } from './planks';

describe('plank break sound', () => {
	it("stays quiet for the troll's slam, which plays its own cue", () => {
		expect(plankBreakCue('troll-slam')).toBeNull();
	});

	it('plays the wooden smash for any other cause', () => {
		expect(plankBreakCue('dash')).toBe('smash-log');
		expect(plankBreakCue('test')).toBe('smash-log');
	});
});
