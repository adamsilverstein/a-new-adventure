import { GreaterDepth, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { buildGlint, createReveal, inReveal, REVEAL_MATERIALS, revealSpots } from './glint';
import { ROOMS } from './rooms';

describe('revealSpots', () => {
	it('points at hidden chests and prizes, not plain chests or other props', () => {
		const spots = revealSpots([
			{ id: 'hidden', kind: 'hidden-chest', x: 1, z: 2 },
			{ id: 'prize', kind: 'chest', x: 3, z: 4, prize: true },
			{ id: 'ember', kind: 'chest', x: 0, z: 0, glint: true },
			{ id: 'plain', kind: 'chest', x: 0, z: 0 },
			{ id: 'pot', kind: 'pot', x: 0, z: 0 },
		]);
		expect(spots).toEqual([
			{ id: 'hidden', x: 1, z: 2, glinting: false },
			{ id: 'prize', x: 3, z: 4, glinting: true },
			{ id: 'ember', x: 0, z: 0, glinting: true },
		]);
	});

	it('finds otter-holt\'s two hidden chests, the lantern moth\'s own room', () => {
		const ids = revealSpots(ROOMS['otter-holt']!.states.base!.props).map((s) => s.id);
		expect(ids).toEqual(expect.arrayContaining(['moth-chest', 'otter-chest']));
	});
});

describe('inReveal', () => {
	const spot = { id: 'c', x: 6, z: 0, glinting: false };
	it('glints an unopened spot within the radius only', () => {
		expect(inReveal(spot, { x: 0, z: 0 }, 6, false)).toBe(true);
		expect(inReveal(spot, { x: -0.1, z: 0 }, 6, false)).toBe(false);
		expect(inReveal(spot, { x: 0, z: 0 }, 6, true)).toBe(false);
		expect(inReveal(spot, { x: 6, z: 0 }, 0, false)).toBe(false);
		expect(inReveal(spot, null, 6, false)).toBe(false);
	});
});

describe('createReveal', () => {
	it('lights spots near the heir and drops them once opened or on a new room', () => {
		const opened = new Set<string>();
		const reveal = createReveal();
		reveal.setRoom(
			[
				{ id: 'near', x: 2, z: 0, glinting: false },
				{ id: 'prize', x: 0, z: 3, glinting: true },
				{ id: 'far', x: 20, z: 0, glinting: false },
			],
			(id) => opened.has(id),
		);
		// A hidden chest gets the plain glint and the through-walls one; a prize only the second.
		expect(reveal.group.children).toHaveLength(5);
		reveal.animate(0, { x: 0, z: 0 }, 6);
		expect(reveal.lit()).toEqual(['near', 'prize']);
		reveal.animate(0, { x: 0, z: 0 }, 0);
		expect(reveal.lit()).toEqual([]);
		opened.add('near');
		reveal.animate(0, { x: 0, z: 0 }, 6);
		expect(reveal.lit()).toEqual(['prize']);
		reveal.setRoom([], () => false);
		expect(reveal.group.children).toHaveLength(0);
	});

	it('draws the reveal glint only behind what hides it, after the walls', () => {
		for (const m of REVEAL_MATERIALS) expect(m.depthFunc).toBe(GreaterDepth);
		const g = buildGlint(true);
		g.group.traverse((o) => {
			if (o instanceof Mesh) {
				expect(REVEAL_MATERIALS).toContain(o.material);
				expect(o.renderOrder).toBeGreaterThan(0);
			}
		});
	});
});
