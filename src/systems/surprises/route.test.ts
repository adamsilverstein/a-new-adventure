import { DANGER } from '@core/danger';
import { describe, expect, it } from 'vitest';
import { ROOMS, arrival, spawnsIn } from '../world/rooms';
import { floorSpots } from '../world/rooms/danger';
import { SURPRISE, isTight, mayAmbush } from './rules';
import { RUNAWAY } from './runaway';
import { chestSpots, inSight, lengthOf, lieDry, nearest, runawayRoute } from './route';

const places = Object.values(ROOMS).flatMap((room) => Object.keys(room.states).filter((s) => mayAmbush(room.id, s)).map((s) => ({ room, s })));

/** Where an heir may stand as it breaks out: floor well inside the room. */
function heirs({ room, s }: (typeof places)[number]) {
	const doors = room.doors.map((d) => arrival(room, d));
	const spots = floorSpots(room, room.states[s]!).filter((p) => doors.every((d) => Math.hypot(d.x - p.x, d.z - p.z) >= SURPRISE.startGap));
	return spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 12)) === 0);
}

/** As world/ answers for `ctx.entities.dry`. */
const dryIn = ({ room, s }: (typeof places)[number]) => (x: number, z: number) => !room.states[s]!.blocks.some((b) => (b.kind === 'water' || b.kind === 'gap') && Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2);

describe('the way a runaway takes', () => {
	const all = places.flatMap((p) => heirs(p).map((heir, i) => ({ ...p, heir, route: runawayRoute(p.room, p.s, heir, i + 1, undefined, dryIn(p)) })));

	it('goes past the heir over open floor, from one hedge to another', () => {
		for (const { room, s, heir, route } of all) {
			if (!route) continue;
			const at = `${room.id}/${s} ${heir.x},${heir.z}`;
			const floor = floorSpots(room, room.states[s]!, heir);
			for (const p of route.path) expect(floor.some((q) => q.x === p.x && q.z === p.z), at).toBe(true);
			expect(nearest(route.path, heir), at).toBeGreaterThanOrEqual(1.8);
			expect(nearest(route.path, heir), at).toBeLessThanOrEqual(4.5);
			expect(route.to.z, at).toBeLessThan(room.size.depth / 2 - 3.9);
			for (const p of [route.path[0]!, route.path.at(-1)!]) expect(lieDry(dryIn({ room, s }), p), at).toBe(true);
			expect(inSight(room.states[s]!, route.path.at(-1)!), at).toBe(true);
			expect(lengthOf(route.path), at).toBeGreaterThanOrEqual(9);
			for (const d of room.doors) expect(Math.hypot(arrival(room, d).x - route.to.x, arrival(room, d).z - route.to.z), at).toBeGreaterThan(1);
		}
	});

	it('is long enough to be seen for 2.5 seconds', () => {
		for (const { room, s, route } of all) if (route) expect(lengthOf(route.path) / RUNAWAY.speed, `${room.id}/${s}`).toBeGreaterThanOrEqual(2.5);
	});

	it('exists from somewhere in every room, as it stands, but where it can hardly run', () => {
		for (const { room, s } of places) if (!isTight(room.id, s)) expect(all.some((p) => p.room === room && p.s === s && p.route), `${room.id}/${s}`).toBe(true);
	});

	it('is the same for the same heir and seed', () => {
		const { room, s, heir } = all.find((p) => p.route)!;
		expect(runawayRoute(room, s, heir, 3)).toEqual(runawayRoute(room, s, heir, 3));
	});
});

describe('where a chest that got away lies', () => {
	it('is dry, in sight and 3 m from every enemy at any danger, in every state of every room', () => {
		const wrong: string[] = [];
		for (const { room, s } of places) {
			const dry = dryIn({ room, s });
			for (const seed of [1, 2, 3, 4]) {
				const foes = Array.from({ length: DANGER.max + 1 }, (_, level) => spawnsIn(room, s, level, seed)).flat();
				const spots = chestSpots(room, s, seed, dry);
				if (!spots.length) wrong.push(`${room.id}/${s}: nowhere`);
				for (const p of spots) {
					if (!lieDry(dry, p) || !inSight(room.states[s]!, p)) wrong.push(`${room.id}/${s}: wet or hidden at ${p.x},${p.z}`);
					for (const e of foes) if (Math.hypot(e.x - p.x, e.z - p.z) < 3) wrong.push(`${room.id}/${s} seed ${seed}: ${e.id} near ${p.x},${p.z}`);
				}
			}
		}
		expect(wrong).toEqual([]);
	});
});

describe('a way that has to stay in the picture', () => {
	it('is judged by where the picture is once the runaway gets there', () => {
		const { room, s, heir } = places.flatMap((p) => heirs(p).map((h) => ({ ...p, heir: h }))).find((p) => runawayRoute(p.room, p.s, p.heir, 3))!;
		const asked: number[] = [];
		const way = runawayRoute(room, s, heir, 3, undefined, undefined, (_, far) => (asked.push(far), true))!;
		expect(Math.max(...asked)).toBeGreaterThan(lengthOf(way.path) - 1);
		// Out of sight after 10 m: too short a look at any of them.
		expect(runawayRoute(room, s, heir, 3, undefined, undefined, (_, far) => far < 10)).toBeNull();
	});
});
