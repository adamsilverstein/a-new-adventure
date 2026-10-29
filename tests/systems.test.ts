import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('system order', () => {
	it('registers the M2 systems in the order the brief gives', () => {
		// Read the list rather than call createSystems(): some systems build DOM on creation.
		const source = readFileSync(new URL('../src/systems/index.ts', import.meta.url), 'utf8');
		const order = [...source.matchAll(/^\t\tcreate(\w+)System\(\),$/gm)].map((m) => m[1]!.toLowerCase());
		expect(order).toEqual(['settings', 'telemetry', 'generation', 'magic', 'world', 'player', 'enemies', 'guardian', 'combat', 'loot', 'story', 'juice', 'audio', 'camera', 'hud']);
	});
});
