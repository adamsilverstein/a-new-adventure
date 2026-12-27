import { describe, expect, it } from 'vitest';
import { ROOMS, arrival } from '../world/rooms';
import { floorSpots } from '../world/rooms/danger';
import { SURPRISE, mayAmbush } from './rules';
import { inSight, lengthOf, nearest, runawayRoute } from './route';

const places = Object.values(ROOMS).flatMap((room) => Object.keys(room.states).filter((s) => mayAmbush(room.id, s)).map((s) => ({ room, s })));

/** Where an heir may stand as it breaks out: floor well inside the room. */
function heirs({ room, s }: (typeof places)[number]) {
	const doors = room.doors.map((d) => arrival(room, d));
	const spots = floorSpots(room, room.states[s]!).filter((p) => doors.every((d) => Math.hypot(d.x - p.x, d.z - p.z) >= SURPRISE.startGap));
	return spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 6)) === 0);
}

describe('the way a runaway takes', () => {
	const all = places.flatMap((p) => heirs(p).map((heir, i) => ({ ...p, heir, route: runawayRoute(p.room, p.s, heir, i + 1) })));

	it('goes past the heir over open floor, from one hedge to another', () => {
		for (const { room, s, heir, route } of all) {
			if (!route) continue;
			const at = `${room.id}/${s} ${heir.x},${heir.z}`;
			const floor = floorSpots(room, room.states[s]!, heir);
			for (const p of route.path) expect(floor.some((q) => q.x === p.x && q.z === p.z), at).toBe(true);
			expect(nearest(route.path, heir), at).toBeGreaterThanOrEqual(1.8);
			expect(nearest(route.path, heir), at).toBeLessThanOrEqual(4.5);
			expect(route.to.z, at).toBeLessThan(room.size.depth / 2 - 3.9);
			expect(inSight(room.states[s]!, route.path.at(-1)!), at).toBe(true);
			expect(lengthOf(route.path), at).toBeGreaterThanOrEqual(9);
			for (const d of room.doors) expect(Math.hypot(arrival(room, d).x - route.to.x, arrival(room, d).z - route.to.z), at).toBeGreaterThan(1);
		}
	});

	it('exists from somewhere in nearly every room it may happen in', () => {
		for (const area of ['forest', 'river'] as const) {
			const rooms = new Set(places.filter((p) => p.room.area === area).map((p) => p.room.id));
			const good = new Set(all.filter((p) => p.route && p.room.area === area).map((p) => p.room.id));
			// The islands are too small for one.
			expect(rooms.size - good.size, area).toBeLessThanOrEqual(1);
		}
	});

	it('is the same for the same heir and seed', () => {
		const { room, s, heir } = all.find((p) => p.route)!;
		expect(runawayRoute(room, s, heir, 3)).toEqual(runawayRoute(room, s, heir, 3));
	});
});
