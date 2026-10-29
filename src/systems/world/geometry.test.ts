import { describe, expect, it } from 'vitest';
import { arrivalPoint, doorPosition, inDoorway, inRect, subtractRects, wallSpans, WALL_THICKNESS } from './geometry';
import { ROOMS, type RoomDef } from './rooms';

const area = (rects: { w: number; d: number }[]) => rects.reduce((sum, r) => sum + r.w * r.d, 0);

describe('subtractRects', () => {
	it('returns the whole area when there are no holes', () => {
		expect(subtractRects({ x: 0, z: 0, w: 10, d: 4 }, [])).toEqual([{ x: 0, z: 0, w: 10, d: 4 }]);
	});

	it('leaves a real hole for a gap across the room', () => {
		const rects = subtractRects({ x: 0, z: 0, w: 20, d: 12 }, [{ x: 0, z: 0, w: 2, d: 12 }]);
		expect(area(rects)).toBeCloseTo(18 * 12);
		expect(rects.some((r) => inRect({ x: 0, z: 0 }, r))).toBe(false);
		expect(rects.some((r) => inRect({ x: -5, z: 3 }, r))).toBe(true);
	});

	it('handles holes inside the area and clipped at its edge', () => {
		const holes = [
			{ x: 0, z: 0, w: 2, d: 2 },
			{ x: 5, z: 0, w: 4, d: 2 },
		];
		const rects = subtractRects({ x: 0, z: 0, w: 10, d: 10 }, holes);
		expect(area(rects)).toBeCloseTo(100 - 4 - 2 * 2);
		for (const h of holes) expect(rects.some((r) => inRect({ x: h.x - 0.1, z: h.z }, r))).toBe(false);
	});
});

describe('doors', () => {
	const room = ROOMS['dash-gap']!;
	const west = room.doors.find((d) => d.id === 'west')!;

	it('arrive just inside the door', () => {
		expect(doorPosition(room, west)).toEqual({ x: -10, y: 0, z: 0 });
		expect(arrivalPoint(room, west)).toEqual({ x: -8.5, y: 0, z: 0 });
	});

	it('trigger only inside the opening near the wall line', () => {
		expect(inDoorway(room, west, { x: -9.6, z: 0.5 })).toBe(true);
		expect(inDoorway(room, west, arrivalPoint(room, west))).toBe(false);
		expect(inDoorway(room, west, { x: -9.6, z: 1.5 })).toBe(false);
	});

	it('cut openings out of the boundary wall', () => {
		const spans = wallSpans(room, 'north');
		const half = room.size.width / 2 + WALL_THICKNESS;
		expect(spans).toEqual([
			[-half, 5],
			[7, half],
		]);
		const solid: RoomDef = { ...room, doors: [] };
		expect(wallSpans(solid, 'north')).toEqual([[-half, half]]);
	});
});
