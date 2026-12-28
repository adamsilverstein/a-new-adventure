import { type Material, Mesh, type Object3D, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Cutaway } from '../src/systems/camera/cutaway';
import { RIG, rigOffset } from '../src/systems/camera/framing';
import type { BrainState } from '../src/systems/guardian/brain';
import { createTrollBody, loadTrollKit } from '../src/systems/guardian/troll-body';
import type { TrollState } from '../src/systems/guardian/troll';
import { createGuardianView } from '../src/systems/guardian/views';
import { FRONT } from '../src/systems/player/hidden';
import { HEIR_SCALE } from '../src/systems/player/visual';

// A guardian stays solid in front of the heir, and wherever it covers them their outline shows through it (#819).

const opaque = (m: Mesh) => !(m.material as Material).transparent;

/** 18 points on a heir at `x`, `-gap` from `guardian`: how many it covers, how many of those the outline shows at, and what camera/ makes of it. */
function covers(guardian: Object3D, gap: number, x = 0): { covered: number; shown: number; faded: number; over: boolean } {
	const scene = new Scene();
	scene.add(guardian);
	const o = rigOffset(RIG);
	const camera = new PerspectiveCamera(RIG.fovDeg, 16 / 9);
	camera.position.set(x + o.x, o.y, -gap + o.z);
	camera.lookAt(x, 0, -gap);
	scene.updateMatrixWorld(true);
	camera.updateMatrixWorld(true);
	const solid: Mesh[] = [];
	scene.traverseVisible((m) => m instanceof Mesh && opaque(m) && solid.push(m));
	const cut = new Cutaway();
	cut.update(scene, camera, [new Vector3(x, 0.6, -gap), new Vector3(x, 1.7, -gap)], null, 1 / 60);
	let [covered, shown] = [0, 0];
	for (const y of [0.3, 0.6, 0.9, 1.2, 1.5, 1.7]) {
		for (const side of [-0.2, 0, 0.2]) {
			const ray = new Vector3(x + side, y, -gap).sub(camera.position);
			const [hit] = new Raycaster(camera.position, ray.clone().normalize(), 0, ray.length() - 0.05).intersectObjects(solid, false);
			if (!hit) continue;
			covered++;
			if (hit.point.z > -gap + FRONT * HEIR_SCALE) shown++;
		}
	}
	return { covered, shown, faded: cut.count, over: cut.figureOver };
}

/** From behind it at sword's reach to well off. */
function check(guardian: Object3D): void {
	let covered = 0;
	for (const gap of [1.4, 1.8, 2.4, 3]) {
		for (const x of [-1.5, -0.8, 0, 0.8, 1.5]) {
			const seen = covers(guardian, gap, x);
			const at = `${x}, ${gap} m behind`;
			expect(seen.faded, at).toBe(0);
			if (seen.covered) expect(seen.over, at).toBe(true);
			// What is neither seen nor outlined: legs with the guardian's neck right against them, at most.
			expect(seen.covered - seen.shown, at).toBeLessThanOrEqual(4);
			covered += seen.covered;
		}
	}
	expect(covered).toBeGreaterThan(20);
	expect(covers(guardian, -3).over, 'with the heir in front').toBe(false);
}

describe('a guardian between the camera and the heir', () => {
	it.each<[TrollState, number]>([['guard', Math.PI], ['guard', 0], ['kneel', Math.PI], ['friendly', Math.PI]])('the troll, %s at yaw %f, stays solid with the heir showing through', async (state, yaw) => {
		await loadTrollKit();
		const body = createTrollBody();
		for (let i = 0; i < 180; i++) body.pose({ realDt: 1 / 60, clock: i / 60, state, tell: null, speed: 0, reach: 0 });
		body.outline(state === 'guard');
		body.root.rotation.y = yaw;
		check(body.root);
	});

	it.each<[BrainState, number]>([['circle', 0], ['circle', Math.PI / 2], ['circle', Math.PI], ['kneel', Math.PI], ['friendly', Math.PI]])('the stag, %s at yaw %f, stays solid with the heir showing through', (state, yaw) => {
		const view = createGuardianView('old-stag');
		for (let i = 0; i < 180; i++) view.animate(1 / 60, state, null, 0);
		view.group.rotation.y = yaw;
		check(view.group);
	});
});
