import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { RoomStateId, Vec2 } from '../src/core/types';
import { clampToRoom, groundHalfExtents, RIG, rigOffset } from '../src/systems/camera/framing';
import { leanFor } from '../src/systems/camera/lean';
import { mayAmbush } from '../src/systems/surprises/rules';
import { AMBUSH_WAVES, ambushWave, fitsAmbush, landInSight, ROOMS } from '../src/systems/world/rooms';
import { floorSpots } from '../src/systems/world/rooms/danger';
import type { RoomDef } from '../src/systems/world/rooms/types';

type Box = readonly [left: number, top: number, right: number, bottom: number];
/** The HUD as measured on two phones: the stick, the buttons, the menu, the hearts, the purse and the name. */
const corners = (w: number): Box[] => [[12, 12, 59, 59], [68, 12, 115, 59], [12, 66, 114, 98], [131, 32, 240, 57], [w - 93, 12, w - 12, 54]];
const wide = { w: 844, h: 390, hud: [...corners(844), [18, 271, 119, 372], [674, 304, 736, 367], [747, 293, 830, 377]] as Box[] };
const small = { w: 568, h: 320, hud: [...corners(568), [14, 222, 98, 306], [426, 244, 480, 300], [484, 236, 554, 306]] as Box[] };

/** Whether someone standing at a spot is in the picture and clear of the HUD, with the camera at rest on the heir, or moved `lean` metres aside. */
function viewOf({ w, h, hud }: typeof wide, room: RoomDef, heir: Vec2, lean: Vec2 = { x: 0, z: 0 }) {
	const rest = clampToRoom(heir, room.size, groundHalfExtents(RIG, w / h));
	const focus = { x: rest.x + lean.x, z: rest.z + lean.z };
	const o = rigOffset(RIG);
	const camera = new PerspectiveCamera(RIG.fovDeg, w / h, 0.1, 100);
	camera.position.set(focus.x + o.x, o.y, focus.z + o.z);
	camera.lookAt(focus.x, 0, focus.z);
	camera.updateMatrixWorld();
	const v = new Vector3();
	const px = (p: Vec2, y: number) => {
		v.set(p.x, y, p.z).project(camera);
		return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h] as const;
	};
	const clear = (p: Vec2, y: number, by: number) => {
		const [x, q] = px(p, y);
		return x > by && x < w - by && q > by && q < h - by && !hud.some(([l, t, r, b]) => x > l - by && x < r + by && q > t - by && q < b + by);
	};
	return { eyes: (p: Vec2) => clear(p, 1.05, 8), body: (p: Vec2) => [0.1, 0.9, 1.7].every((y) => clear(p, y, 12)) };
}

/** Spots half a metre apart that hold one wave at most. */
const CROWDED = 12;
const places = Object.values(ROOMS).flatMap((room) => (Object.keys(room.states) as RoomStateId[]).filter((s) => mayAmbush(room.id, s)).map((s) => ({ room, s })));

describe('an ambush on a phone (#710)', () => {
	it.each([['844x390', wide], ['568x320', small]])('lands nobody under a button, the hearts or the purse at %s, also when the heir has run on', (_name, size) => {
		const covered: string[] = [];
		let landed = 0;
		let springs = 0;
		let tried = 0;
		let hemmed = 0;
		let hidden = 0;
		let turn = 0;
		for (const { room, s } of places) {
			const floor = floorSpots(room, room.states[s]!);
			const stands = floor.filter((_, i) => i % 90 === 0);
			const heirs = stands.filter((p) => fitsAmbush(room, s, p, viewOf(size, room, p).body));
			springs += heirs.length;
			tried += stands.length;
			for (const heir of heirs)
				AMBUSH_WAVES.forEach((waves, level) =>
					waves.forEach((_, wave) => {
						const view = viewOf(size, room, heir);
						const next = ambushWave(room, s, level, wave, heir, 5, view.eyes, null, view.body);
						// They set off for where the picture is as they leap, not where it was as the eyes opened.
						const paces = floor.filter((p) => Math.abs(Math.hypot(p.x - heir.x, p.z - heir.z) - 4) < 1);
						const near = paces[(level * 7 + wave * 3 + turn++) % paces.length] ?? heir;
						const later = viewOf(size, room, near).body;
						const free = floorSpots(room, room.states[s]!, near).filter((p) => Math.hypot(p.x - near.x, p.z - near.z) >= 4.5 && later(p)).length;
						const landing = landInSight(room, s, next, near, later);
						landed += landing.length;
						const out = landing.filter((e) => !later(e));
						// An heir who ran on to a last corner by the water may leave them no clear floor at all.
						if (free < CROWDED) {
							hemmed += out.length;
							// Then the picture moves aside for them (#842).
							const lean = leanFor([near, ...landing], (p, by) => (later({ x: p.x - by.x, z: p.z - by.z }) ? 2 : 0));
							const aside = viewOf(size, room, near, lean).body;
							hidden += landing.filter((e) => !aside(e)).length;
						}
						else for (const e of out) covered.push(`${room.id}/${s} level ${level} wave ${wave + 1}: ${e.kind} at ${e.x},${e.z}, heir ${near.x},${near.z}, ${free} free`);
					}),
				);
		}
		expect(landed).toBeGreaterThan(5000);
		expect(hemmed / landed).toBeLessThan(0.01);
		expect(hidden).toBe(0);
		// It still springs nearly anywhere.
		expect(springs / tried).toBeGreaterThan(0.9);
		expect(covered).toEqual([]);
	}, 120_000);
});
