import { Group, PerspectiveCamera, Sprite, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { placeClearOfHeir } from './caption-clear';

const DT = 1 / 60;

/** The game's rig over `focus`: 52 degrees down, 16.5 m back, 40 degree fov, 16:9. */
function rigCamera(focus = new Vector3()): PerspectiveCamera {
	const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	const p = (52 * Math.PI) / 180;
	cam.position.set(focus.x, 16.5 * Math.sin(p), focus.z + 16.5 * Math.cos(p));
	cam.lookAt(focus);
	cam.updateMatrixWorld();
	return cam;
}

/** Screen rects of the caption and the heir (the box placeClearOfHeir uses). */
function rects(caption: Sprite, heir: { x: number; z: number }, cam: PerspectiveCamera) {
	const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
	const up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
	const c = caption.getWorldPosition(new Vector3());
	const corners = (pts: Vector3[]) => {
		const ps = pts.map((p) => p.project(cam));
		return { x0: Math.min(...ps.map((p) => p.x)), x1: Math.max(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), y1: Math.max(...ps.map((p) => p.y)) };
	};
	const cap = corners([-1, 1].flatMap((sx) => [-1, 1].map((sy) => c.clone().addScaledVector(right, (sx * caption.scale.x) / 2).addScaledVector(up, (sy * caption.scale.y) / 2))));
	// Upright on screen over the feet, as player/upright.ts draws it, with a little floor in front.
	const fx = new Vector3(heir.x, 0, heir.z).project(cam).x;
	const half = Math.abs(new Vector3(heir.x, 0, heir.z).addScaledVector(right, 0.55).project(cam).x - fx);
	const heirBox = { x0: fx - half, x1: fx + half, y0: new Vector3(heir.x, 0, heir.z + 0.4).project(cam).y, y1: new Vector3(heir.x, 2.3, heir.z).project(cam).y };
	return { cap, heirBox };
}
const overlap = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('placeClearOfHeir (#210)', () => {
	it('leaves a caption where it is when the heir is elsewhere', () => {
		const door = new Group();
		door.rotation.y = -Math.PI / 2;
		const caption = new Sprite();
		caption.scale.set(3, 0.6, 1);
		door.add(caption);
		const home = new Vector3(1.2, 2.1, 3.4);
		placeClearOfHeir(caption, home, { x: -8, z: 4 }, rigCamera(), DT);
		expect(caption.position.toArray()).toEqual(home.toArray());
		placeClearOfHeir(caption, home, null, rigCamera(), DT);
		expect(caption.position.toArray()).toEqual(home.toArray());
	});

	it('moves a caption off the heir standing under it, the short way, and back again', () => {
		const door = new Group();
		door.position.set(15, 0, 1);
		door.rotation.y = -Math.PI / 2;
		const caption = new Sprite();
		caption.scale.set(3, 0.6, 1);
		door.add(caption);
		const home = new Vector3(0, 2.1, 3);
		const cam = rigCamera(new Vector3(9, 0, 1));
		door.updateMatrixWorld();
		const world = caption.parent!.localToWorld(home.clone());
		let covered = 0;
		for (let dz = -1.5; dz <= 2.5; dz += 0.5) {
			const heir = { x: world.x + 0.4, z: world.z + dz };
			caption.position.copy(home);
			caption.updateMatrixWorld();
			if (overlap(rects(caption, heir, cam).cap, rects(caption, heir, cam).heirBox)) covered++;
			settle(caption, home, heir, cam);
			const r = rects(caption, heir, cam);
			expect(overlap(r.cap, r.heirBox)).toBe(false);
			// Moved only as far as it had to: within one heir's height of where it was.
			expect(caption.position.distanceTo(home)).toBeLessThan(3);
		}
		// The walk past put the heir under the caption more than once.
		expect(covered).toBeGreaterThan(2);
		settle(caption, home, { x: 0, z: -8 }, cam);
		expect(caption.position.toArray()).toEqual(home.toArray());
	});

	it('clears the heir on the first frame, eases home, and keeps to its side as the heir walks under it (#241, #249 reviews)', () => {
		const door = new Group();
		door.position.set(15, 0, 1);
		door.rotation.y = -Math.PI / 2;
		const caption = new Sprite();
		caption.scale.set(3, 0.6, 1);
		door.add(caption);
		const home = new Vector3(0, 2.1, 3);
		const cam = rigCamera(new Vector3(9, 0, 1));
		door.updateMatrixWorld();
		const world = caption.parent!.localToWorld(home.clone());
		const heir = { x: world.x + 0.4, z: world.z + 0.5 };
		// One frame, even a slow one: already clear.
		for (const dt of [1 / 60, 1 / 7]) {
			settle(caption, home, { x: 0, z: -8 }, cam);
			placeClearOfHeir(caption, home, heir, cam, dt);
			caption.updateMatrixWorld();
			const r = rects(caption, heir, cam);
			expect(overlap(r.cap, r.heirBox)).toBe(false);
		}
		// Going home once the heir has moved off glides rather than snapping, by time not frames.
		settle(caption, home, heir, cam);
		const away = caption.position.distanceTo(home);
		placeClearOfHeir(caption, home, { x: 0, z: -8 }, cam, 1 / 60);
		const fast = caption.position.distanceTo(home);
		expect(fast).toBeGreaterThan(0);
		expect(fast).toBeLessThan(away);
		settle(caption, home, heir, cam);
		placeClearOfHeir(caption, home, { x: 0, z: -8 }, cam, 1 / 20);
		expect(caption.position.distanceTo(home)).toBeLessThan(fast);
		// Walk the heir slowly through: the caption changes side at most once.
		const sides: number[] = [];
		for (let dz = -1.5; dz <= 2.5; dz += 0.05) {
			placeClearOfHeir(caption, home, { x: world.x + 0.4, z: world.z + dz }, cam, DT);
			const side = (caption.userData.clear as { side: number }).side;
			if (side !== 0 && side !== sides[sides.length - 1]) sides.push(side);
		}
		expect(sides.length).toBeLessThanOrEqual(2);
	});

	it('stays inside the frame', () => {
		const door = new Group();
		door.position.set(0, 0, -8);
		const caption = new Sprite();
		caption.scale.set(3, 0.6, 1);
		door.add(caption);
		// High on a north door, with the camera following the heir right under it.
		const home = new Vector3(0, 2.6, 0.6);
		const cam = rigCamera(new Vector3(0, 0, -4.5));
		door.updateMatrixWorld();
		const world = caption.parent!.localToWorld(home.clone());
		let moved = 0;
		for (let dz = -0.5; dz <= 3; dz += 0.5) {
			const heir = { x: world.x, z: world.z + dz };
			settle(caption, home, heir, cam);
			if (caption.position.distanceTo(home) > 0.01) moved++;
			const r = rects(caption, heir, cam);
			expect(r.cap.y1).toBeLessThanOrEqual(0.95 + 1e-6);
			expect(r.cap.y0).toBeGreaterThanOrEqual(-0.95 - 1e-6);
		}
		expect(moved).toBeGreaterThan(0);
	});
});

/** Run enough frames for the eased caption to settle. */
function settle(caption: Sprite, home: Vector3, heir: { x: number; z: number }, cam: PerspectiveCamera): void {
	for (let i = 0; i < 60; i++) placeClearOfHeir(caption, home, heir, cam, DT);
	caption.updateMatrixWorld();
}
