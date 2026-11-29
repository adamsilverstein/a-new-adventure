import { describe, expect, it } from 'vitest';
import type { MapRoom } from './mapgrid';
import { MINIMAP_MIN_SCALE, MINIMAP_NEIGHBOUR_MIN_SCALE, MINIMAP_REACH, minimapCells, minimapFloor, minimapRoom, minimapScale, missedFresh } from './minimap';

const room = (roomId: string, x: number, y: number, extra: Partial<MapRoom> = {}): MapRoom => ({
	roomId,
	area: 'forest',
	cell: { x, y },
	stateId: 'base',
	stateLabel: null,
	tell: null,
	changedInGeneration: 0,
	turn: null,
	current: false,
	relics: [],
	stash: false,
	links: [],
	ways: [],
	goal: false,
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

describe('fitting the minimap (#245)', () => {
	it('shows fewer rows when asked', () => {
		const rooms = [room('village', 0, 2, { current: true }), room('market-street', 0, 1), room('back-alley', 0, 0)];
		expect(minimapCells(rooms, 1, 1).map((c) => c.roomId)).toEqual(['village', 'market-street']);
		expect(minimapCells(rooms, 1, 0).map((c) => c.roomId)).toEqual(['village']);
	});

	it('never grows past natural size', () => {
		expect(minimapScale({ width: 100, height: 100 }, { width: 400, height: 400 })).toEqual({ scale: 1, fits: true });
	});

	it('shrinks to the tighter of width and height', () => {
		expect(minimapScale({ width: 100, height: 200 }, { width: 90, height: 150 })).toEqual({ scale: 0.75, fits: true });
	});

	it('says it does not fit once the scale would drop below the floor', () => {
		const tight = minimapScale({ width: 100, height: 300 }, { width: 100, height: 300 * (MINIMAP_MIN_SCALE - 0.1) });
		expect(tight.fits).toBe(false);
	});

	it('lets the neighbouring rows shrink further before dropping them (#247)', () => {
		expect(minimapFloor(1)).toBe(MINIMAP_NEIGHBOUR_MIN_SCALE);
		expect(minimapFloor(2)).toBe(MINIMAP_MIN_SCALE);
		expect(minimapFloor(0)).toBe(MINIMAP_MIN_SCALE);
		const room = { width: 100, height: 45 };
		expect(minimapScale({ width: 100, height: 100 }, room).fits).toBe(false);
		expect(minimapScale({ width: 100, height: 100 }, room, minimapFloor(1))).toEqual({ scale: 0.45, fits: true });
	});

	it('keeps the rows out to a fresh room when the reach drops (#250)', () => {
		const rooms = [
			room('village', 0, 2, { current: true }),
			room('market-street', 0, 1, { stateId: 'opened-wall', stateLabel: 'Opened', changedInGeneration: 2 }),
			room('back-alley', 0, 0),
			room('pot-corridor', 1, 3),
		];
		expect(minimapCells(rooms, 2, 0).map((c) => c.roomId)).toEqual(['village', 'market-street']);
		// Only the side with the fresh room stretches.
		expect(minimapCells(rooms, 2, 0).some((c) => c.roomId === 'pot-corridor')).toBe(false);
		// A fresh room two rows off keeps the row between, so distances stay true.
		const far = rooms.map((r) => (r.roomId === 'back-alley' ? { ...r, stateId: 'x', stateLabel: 'X', changedInGeneration: 2 } : r.roomId === 'market-street' ? { ...r, stateLabel: null, changedInGeneration: 0 } : r));
		expect(minimapCells(far, 2, 0).map((c) => c.roomId)).toEqual(['village', 'market-street', 'back-alley']);
		// Only out to the nearest fresh room on a side, not every one.
		const both = far.map((r) => (r.roomId === 'market-street' ? { ...r, stateLabel: 'Opened', changedInGeneration: 2 } : r));
		expect(minimapCells(both, 2, 0).map((c) => c.roomId)).toEqual(['village', 'market-street']);
		// An old change doesn't stretch it.
		expect(minimapCells(rooms, 3, 0).map((c) => c.roomId)).toEqual(['village']);
	});

	it('stretches both ways, the nearer way, or not at all, and marks what it left out (#251)', () => {
		const fresh = { stateId: 'x', stateLabel: 'X', changedInGeneration: 2 };
		const rooms = [
			room('woodcutter-camp', 1, -2, { current: true }),
			room('old-shrine', 0, -5, fresh),
			room('sunken-path', 0, -4),
			room('hunter-blind', 0, -3),
			room('bramble-path', 1, -1),
			room('forest-edge', 0, -1),
			room('back-alley', 0, 0),
			room('market-street', 0, 1, fresh),
		];
		const ids = (stretch: 'both' | 'near' | 'none') => minimapCells(rooms, 2, 0, stretch).map((c) => c.roomId);
		expect(ids('both')).toEqual(rooms.map((r) => r.roomId));
		// A tie (3 up, 3 down) keeps north.
		expect(ids('near')).toEqual(['woodcutter-camp', 'old-shrine', 'sunken-path', 'hunter-blind']);
		expect(ids('none')).toEqual(['woodcutter-camp']);
		expect(missedFresh(rooms, 2, minimapCells(rooms, 2, 0, 'both'))).toEqual({ north: false, south: false });
		expect(missedFresh(rooms, 2, minimapCells(rooms, 2, 0, 'near'))).toEqual({ north: false, south: true });
		expect(missedFresh(rooms, 2, minimapCells(rooms, 2, 0, 'none'))).toEqual({ north: true, south: true });
		// The nearer side wins when they differ.
		const closerSouth = rooms.map((r) => (r.roomId === 'market-street' ? { ...r, stateLabel: null } : r.roomId === 'bramble-path' ? { ...r, ...fresh } : r));
		expect(minimapCells(closerSouth, 2, 0, 'near').map((c) => c.roomId)).toEqual(['woodcutter-camp', 'bramble-path', 'forest-edge']);
	});
});

describe('minimapRoom', () => {
	it('caps the rooms at a corner of a big screen once the river is known (#339)', () => {
		// 1280x720 at 100%: the band alone allowed 368 by 244 px, about 210 by 190 at generation 4.
		const r = minimapRoom({ width: 1280, height: 720 }, 16);
		expect(r.width).toBeCloseTo(1280 * 0.14);
		expect(r.height).toBeCloseTo(720 * 0.19);
		// A 5 by 7 room grid (12.2 by 12.75 em) fits by shrinking, well above its floor.
		expect(minimapScale({ width: 195, height: 204 }, r)).toMatchObject({ fits: true });
	});

	it('keeps the band where it is the tighter limit: a short screen with big text (#245)', () => {
		const r = minimapRoom({ width: 640, height: 360 }, 24);
		expect(r.height).toBeCloseTo(360 * 0.45 - 5 * 24);
		expect(r.width).toBeCloseTo(640 * 0.14);
	});
});
