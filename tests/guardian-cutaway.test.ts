import { type Material, Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Cutaway } from '../src/systems/camera/cutaway';
import { RIG, rigOffset } from '../src/systems/camera/framing';
import type { BrainState } from '../src/systems/guardian/brain';
import { createTrollBody, loadTrollKit } from '../src/systems/guardian/troll-body';
import type { TrollState } from '../src/systems/guardian/troll';
import { createGuardianView } from '../src/systems/guardian/views';

// A guardian must never hide the heir: camera/ fades it, all of it, when it stands in front of them.

const opaque = (m: Mesh) => !(m.material as Material).transparent;

/** How many of 18 points on a heir `gap` metres north of `guardian` are behind something solid, before and after the cutaway. */
function hidden(guardian: Object3D, gap: number): { before: number; after: number; solid: number } {
	const scene = new Scene();
	scene.add(guardian);
	const heir = new Vector3(0, 0, -gap);
	const o = rigOffset(RIG);
	const camera = new PerspectiveCamera(RIG.fovDeg, 16 / 9);
	camera.position.set(heir.x + o.x, o.y, heir.z + o.z);
	scene.updateMatrixWorld(true);
	const points = [0.3, 0.6, 0.9, 1.2, 1.5, 1.7].flatMap((y) => [-0.2, 0, 0.2].map((x) => new Vector3(heir.x + x, y, heir.z)));
	const count = () => {
		const solid: Mesh[] = [];
		scene.traverseVisible((m) => m instanceof Mesh && opaque(m) && solid.push(m));
		return points.filter((p) => {
			const ray = p.clone().sub(camera.position);
			return new Raycaster(camera.position, ray.clone().normalize(), 0, ray.length() - 0.05).intersectObjects(solid, false).length > 0;
		}).length;
	};
	const before = count();
	new Cutaway().update(scene, camera, [heir.clone().setY(0.6), heir.clone().setY(1.7)], null, 1 / 60);
	let solid = 0;
	scene.traverseVisible((m) => m instanceof Mesh && opaque(m) && solid++);
	return { before, after: count(), solid };
}

describe('a guardian between the camera and the heir', () => {
	// `most`: points main left hidden before the detailed models (#540).
	it.each<[TrollState, number, number]>([
		['guard', Math.PI, 3],
		['kneel', Math.PI, 0],
		['friendly', Math.PI, 3],
	])('the troll, %s with its back to the camera, fades whole', async (state, yaw, most) => {
		await loadTrollKit();
		const body = createTrollBody();
		for (let i = 0; i < 180; i++) body.pose({ realDt: 1 / 60, clock: i / 60, state, tell: null, speed: 0, reach: 0 });
		body.outline(state === 'guard');
		body.root.rotation.y = yaw;
		const seen = hidden(body.root, 1.8);
		expect(seen.before).toBeGreaterThan(9);
		expect(seen.after).toBeLessThanOrEqual(most);
		expect(seen.solid).toBe(0);
	});

	it.each<[BrainState, number, number]>([
		['circle', 0, 1],
		['circle', Math.PI, 15],
		['friendly', Math.PI, 12],
	])('the stag, %s at yaw %f, fades whole', (state, yaw, most) => {
		const view = createGuardianView('old-stag');
		for (let i = 0; i < 180; i++) view.animate(1 / 60, state, null, 0);
		view.group.rotation.y = yaw;
		const seen = hidden(view.group, 1.6);
		expect(seen.before).toBeGreaterThan(9);
		expect(seen.after).toBeLessThanOrEqual(most);
		expect(seen.solid).toBe(0);
	});
});
