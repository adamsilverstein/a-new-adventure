import { describe, expect, it } from 'vitest';
import { moodFor } from './moods';
import { Motes, moteShares } from './motes';

const village = moodFor('village', 0);
const deep = moodFor('forest', 0.6);
const far = moodFor('river', 1);

describe('motes (#573)', () => {
	it('gives each part of the kingdom its own life', () => {
		expect(village.pollen).toBeGreaterThan(far.pollen);
		expect(village.fireflies).toBe(0);
		expect(deep.fireflies).toBeGreaterThan(0.5);
		expect(deep.leaves).toBeGreaterThan(village.leaves);
		// Nothing grows on the ruined bridge.
		expect(far.leaves).toBe(0);
		expect(moodFor('indoors', 0).leaves).toBe(0);
	});

	it('leaves only steady fireflies under reduced motion', () => {
		expect(moteShares(deep, 400, 'full', true, true)).toEqual({ pollen: 0, leaves: 0, fireflies: deep.fireflies, embers: 0 });
	});

	it('shows embers only over a lit fire, and fewer of everything in small rooms and on lower steps', () => {
		expect(moteShares(deep, 400, 'full', false, false).embers).toBe(0);
		expect(moteShares(deep, 400, 'full', true, false).embers).toBe(1);
		expect(moteShares(deep, 100, 'full', false, false).leaves).toBeLessThan(moteShares(deep, 400, 'full', false, false).leaves);
		expect(moteShares(deep, 400, 'plain', true, false).leaves).toBeLessThan(moteShares(deep, 400, 'glow', true, false).leaves);
	});

	it('is one draw that nothing can hit', () => {
		const { mesh } = new Motes();
		const hits: unknown[] = [];
		mesh.raycast({} as never, hits as never);
		expect(hits).toEqual([]);
		expect(mesh.userData.noCutaway).toBe(true);
		expect(mesh.geometry.instanceCount).toBeLessThan(250);
	});
});
