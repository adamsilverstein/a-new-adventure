import { describe, expect, it } from 'vitest';
import type { MapRoom } from './mapgrid';
import { MINIMAP_REACH, minimapCells } from './minimap';

const room = (roomId: string, x: number, y: number, extra: Partial<MapRoom> = {}): MapRoom => ({
	roomId,
	cell: { x, y },
	stateId: 'base',
	stateLabel: null,
	tell: null,
	changedInGeneration: 0,
	current: false,
	relics: [],
	stash: false,
	links: [],
	...extra,
});

describe('minimapCells', () => {
	it('places known rooms on a 1-based grid and marks the heir', () => {
		const cells = minimapCells([room('village', 0, 2, { current: true }), room('well-yard', -1, 2), room('market-street', 0, 1)], 1);
		expect(cells).toEqual([
			expect.objectContaining({ roomId: 'village', col: 2, row: 2, current: true }),
			expect.objectContaining({ roomId: 'well-yard', col: 1, row: 2, current: false }),
			expect.objectContaining({ roomId: 'market-street', col: 2, row: 1 }),
		]);
	});

	it('flags only rooms changed at the last life, not older changes', () => {
		const cells = minimapCells(
			[
				room('village', 0, 2, { current: true }),
				room('well-yard', -1, 2, { stateId: 'flooded', stateLabel: 'Flooded', changedInGeneration: 3 }),
				room('market-street', 0, 1, { stateId: 'opened', stateLabel: 'Opened', changedInGeneration: 2 }),
			],
			3,
		);
		expect(cells.filter((c) => c.fresh).map((c) => c.roomId)).toEqual(['well-yard']);
	});

	it('shows only the kingdom near the heir', () => {
		const far = room('seal-stone', 1, 2 - MINIMAP_REACH.y - 1);
		const cells = minimapCells([room('village', 0, 2, { current: true }), far, room('forest-edge', 0, 2 - MINIMAP_REACH.y)], 1);
		expect(cells.map((c) => c.roomId)).toEqual(['village', 'forest-edge']);
	});

	it('draws nothing without a current room', () => {
		expect(minimapCells([room('village', 0, 2)], 1)).toEqual([]);
	});
});
