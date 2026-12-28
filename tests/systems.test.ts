import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('system order', () => {
	it('registers the systems in the order the M2 brief gives, with touch (#424) just before hud and title (#580) last, and surprises (#588) after combat', () => {
		// Read the list rather than call createSystems(): some systems build DOM on creation.
		const source = readFileSync(new URL('../src/systems/index.ts', import.meta.url), 'utf8');
		const order = [...source.matchAll(/^\t\tcreate(\w+)System\(\),$/gm)].map((m) => m[1]!.toLowerCase());
		expect(order).toEqual(['settings', 'telemetry', 'generation', 'magic', 'world', 'player', 'enemies', 'guardian', 'combat', 'surprises', 'ebb', 'deep', 'loot', 'story', 'juice', 'audio', 'camera', 'touch', 'hud', 'title']);
	});
});
