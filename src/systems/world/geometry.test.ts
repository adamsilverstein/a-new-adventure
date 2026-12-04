import { describe, expect, it } from 'vitest';
import { arrivalPoint, clearOfArrival, doorPosition, inDoorway, inRect, nearDoorway, nearestOnSegment, spanRect, subtractRects, WALL_CORNER_INSET, wallPieceRect, wallSpans, WALL_THICKNESS } from './geometry';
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

	it('trigger anywhere on the lit threshold, out to the edges of the opening (#208)', () => {
		expect(inDoorway(room, west, { x: -9.1, z: 0.9 })).toBe(true);
		expect(inDoorway(room, west, { x: -9.1, z: -0.9 })).toBe(true);
		// Pressed against the jamb, half on the light.
		expect(inDoorway(room, west, { x: -9.6, z: 1.15 })).toBe(true);
		expect(inDoorway(room, west, { x: -9.6, z: 1.3 })).toBe(false);
	});

	it('reach a door from a swing or a press in front of it (#209)', () => {
		expect(nearDoorway(room, west, { x: -8.8, z: 0.5 }, 1.5)).toBe(true);
		expect(nearDoorway(room, west, { x: -8.8, z: 0.9 }, 1.5)).toBe(true);
		// In front of the wall beside the opening: that's the wall, not the door.
		expect(nearDoorway(room, west, { x: -8.8, z: 1.4 }, 1.5)).toBe(false);
		expect(nearDoorway(room, west, { x: -8.2, z: 0 }, 1.5)).toBe(false);
		expect(nearDoorway(room, west, { x: -8.8, z: 3 }, 1.5)).toBe(false);
	});

	it('re-arm the arrival door only once the heir is well clear of it (#231 review)', () => {
		// At the arrival point, or knocked back towards the door from it: still disarmed.
		expect(clearOfArrival(room, west, arrivalPoint(room, west))).toBe(false);
		expect(clearOfArrival(room, west, { x: -9.2, z: 0.3 })).toBe(false);
		// Walked on in, or off to the side.
		expect(clearOfArrival(room, west, { x: -7.6, z: 0 })).toBe(true);
		expect(clearOfArrival(room, west, { x: -8.5, z: 1.8 })).toBe(true);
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

	it('stop east and west wall pieces short of the south wall\'s outer face, colliders unchanged (#442)', () => {
		// The south wall's outer face looks at the camera; an east or west wall's end on that plane flickers.
		const southFace = room.size.depth / 2 + WALL_THICKNESS;
		for (const side of ['east', 'west'] as const) {
			for (const span of wallSpans(room, side)) {
				const collider = spanRect(room, side, span);
				const piece = wallPieceRect(room, side, span);
				const northEnd = (r: typeof piece) => r.z - r.d / 2;
				expect(northEnd(piece)).toBeCloseTo(northEnd(collider), 9);
				if (span[1] < southFace) expect(piece).toEqual(collider);
				else expect(piece.z + piece.d / 2).toBeCloseTo(southFace - WALL_CORNER_INSET, 9);
			}
		}
		expect(WALL_CORNER_INSET).toBeGreaterThanOrEqual(0.01);
		// North and south walls run the full width.
		for (const side of ['north', 'south'] as const) for (const span of wallSpans(room, side)) expect(wallPieceRect(room, side, span)).toEqual(spanRect(room, side, span));
	});
});

describe('nearestOnSegment', () => {
	it('clamps to the ends and projects onto the length', () => {
		expect(nearestOnSegment({ x: 0.7, z: 2 }, { x: 0, z: 0 }, 1.5, 0)).toEqual({ x: 0.7, z: 0 });
		expect(nearestOnSegment({ x: 5, z: 0 }, { x: 0, z: 0 }, 1.5, 0)).toEqual({ x: 1.5, z: 0 });
	});

	it('follows the prop rotation', () => {
		const q = nearestOnSegment({ x: 0, z: -4 }, { x: 0, z: 0 }, 1.5, Math.PI / 2);
		expect(q.x).toBeCloseTo(0);
		expect(q.z).toBeCloseTo(-1.5);
	});
});
