import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { t } from '../src/core/strings';
import { clampToRoom, groundHalfExtents, RIG, rigOffset } from '../src/systems/camera/framing';
import { arrivalPoint, doorPosition, inward } from '../src/systems/world/geometry';
import { ROOMS, type DoorDef, type RoomDef } from '../src/systems/world/rooms';
import { tellAnchors } from '../src/systems/world/tells';

/**
 * M1 QA H2/P9: door tells at the room's edges were cut off by the camera clamp. Every door
 * into a room that can change must show its whole tell (icon and caption) at 1280x720 while
 * the heir stands at that door's arrival point, through the same rig and clamp camera/ uses.
 */

const ASPECT = 1280 / 720;
/** Keep a little clear of the frame edge. */
const EDGE = 0.97;
/** Icon plus the fresh-change halo, as a radius in metres. */
const ICON_RADIUS = 0.8;

function cameraAt(room: RoomDef, heir: { x: number; z: number }): PerspectiveCamera {
	const cam = new PerspectiveCamera(RIG.fovDeg, ASPECT, 0.1, 200);
	const focus = clampToRoom(heir, room.size, groundHalfExtents(RIG, ASPECT));
	const o = rigOffset(RIG);
	cam.position.set(focus.x + o.x, o.y, focus.z + o.z);
	cam.lookAt(focus.x, 0, focus.z);
	cam.updateMatrixWorld();
	return cam;
}

/** World point for a door-local anchor: `x` along the door (as its group rotates), `y` up, `z` into the room. */
function anchor(room: RoomDef, door: DoorDef, x: number, y: number, z: number): Vector3 {
	const p = doorPosition(room, door);
	const n = inward(door.side);
	return new Vector3(p.x + n.x * z + n.z * x, y, p.z + n.z * z - n.x * x);
}

/** Whether a camera-facing box of half-size (hw, hh) round `centre` projects fully inside the frame. */
function onScreen(cam: PerspectiveCamera, centre: Vector3, hw: number, hh: number): boolean {
	const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
	const up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
	return [-1, 1].every((sx) =>
		[-1, 1].every((sy) => {
			const v = centre.clone().addScaledVector(right, sx * hw).addScaledVector(up, sy * hh).project(cam);
			return Math.abs(v.x) <= EDGE && Math.abs(v.y) <= EDGE;
		}),
	);
}

/**
 * Caption sprite width in metres: tells.ts sizes the canvas to the text at about 22 px a
 * character, 96 px to 0.6 m. world/ registers the caption strings at init, so this counts
 * at least 20 characters, the longest caption ("Water under the door").
 */
const captionWidth = (text: string) => ((Math.max(text.length, 20) * 24 + 48) / 96) * 0.6;

const cases = Object.values(ROOMS).flatMap((room) =>
	room.doors.flatMap((door) => {
		const target = ROOMS[door.to];
		const labels = Object.entries(target?.states ?? {}).flatMap(([id, s]) => (id !== 'base' && s.tell ? [t(s.tell.label)] : []));
		if (!labels.length) return [];
		const longest = labels.reduce((a, b) => (b.length > a.length ? b : a));
		return [[`${room.id}.${door.id} -> ${door.to}`, room, door, longest] as const];
	}),
);

describe('door tells stay on screen', () => {
	it('covers every door into a room that can change', () => {
		const into = Object.values(ROOMS).flatMap((room) =>
			room.doors.filter((d) => Object.keys(ROOMS[d.to]?.states ?? {}).some((s) => s !== 'base')).map((d) => `${room.id}.${d.id} -> ${d.to}`),
		);
		expect(into.length).toBeGreaterThan(0);
		expect(cases.map(([name]) => name).sort()).toEqual(into.sort());
	});

	it.each(cases)('%s', (_, room, door, label) => {
		const at = arrivalPoint(room, door);
		const cam = cameraAt(room, at);
		const a = tellAnchors(door.side);
		expect(onScreen(cam, anchor(room, door, a.icon.x, a.icon.y, a.icon.z), ICON_RADIUS, ICON_RADIUS), 'icon').toBe(true);
		expect(onScreen(cam, anchor(room, door, a.caption.x, a.caption.y, a.caption.z), captionWidth(label) / 2, 0.3), `caption "${label}"`).toBe(true);
	});

	it('shows each branch door of thorn-maze from the other branch door (#62)', () => {
		const room = ROOMS['thorn-maze']!;
		const [west, east] = ['south-west', 'south-east'].map((id) => room.doors.find((d) => d.id === id)!);
		for (const [from, to] of [
			[west!, east!],
			[east!, west!],
		] as const) {
			const cam = cameraAt(room, arrivalPoint(room, from));
			// The doorway itself, where its tell's rubble, water or thorns sit.
			expect(onScreen(cam, anchor(room, to, 0, 1.2, 0.3), 0.3, 1), `${to.id} from ${from.id}`).toBe(true);
		}
	});
});
