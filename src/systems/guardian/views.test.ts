import { Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import type { BrainState } from './brain';
import { createGuardianView } from './views';

const FORMS = ['old-stag', 'fawn'] as const;
const meshes = (o: Object3D): Mesh[] => {
	const out: Mesh[] = [];
	o.traverse((c) => c instanceof Mesh && out.push(c));
	return out;
};
/** The lit parts of the body: everything but the outline, the rings and the stars. */
const lit = (o: Object3D) => meshes(o).filter((m) => (m.material as MeshStandardMaterial).isMeshStandardMaterial);

describe('the stag and fawn views', () => {
	it.each(FORMS)('%s never fades when it stands between the camera and the heir', (form) => {
		const solid = meshes(createGuardianView(form).group).filter((m) => !(m.material as MeshStandardMaterial).transparent && m.geometry.type !== 'SphereGeometry');
		expect(solid.length).toBeGreaterThan(20);
		expect(solid.every((m) => m.userData.noCutaway)).toBe(true);
	});

	it.each(FORMS)('%s glows red through a wind-up, white on a hit, and tints nobody else', (form) => {
		const view = createGuardianView(form);
		const other = createGuardianView(form);
		const hide = lit(view.group)[0]!.material as MeshStandardMaterial;
		view.animate(1 / 60, 'charge-tell', 0.5, 0);
		expect(hide.emissive.r).toBeGreaterThan(hide.emissive.b * 2);
		view.flash();
		view.animate(1 / 60, 'circle', null, 0);
		expect(hide.emissive.getHex()).toBe(0xffffff);
		expect((lit(other.group)[0]!.material as MeshStandardMaterial).emissive.getHex()).toBe(0);
		// The models are shared, so a view that goes leaves the geometry for the next.
		let disposed = 0;
		for (const m of lit(view.group)) m.geometry.addEventListener('dispose', () => disposed++);
		view.dispose();
		expect(disposed).toBe(0);
	});

	it.each(FORMS)('%s kneels with its outline off and stays above the ground', (form) => {
		const view = createGuardianView(form);
		const states: BrainState[] = ['circle', 'kneel'];
		const height = states.map((state) => {
			for (let i = 0; i < 240; i++) view.animate(1 / 60, state, null, 0);
			view.group.updateMatrixWorld(true);
			const [torso] = lit(view.group);
			return torso!.matrixWorld.elements[13]!;
		});
		expect(height[1]).toBeLessThan(height[0]! * 0.5);
		expect(height[1]).toBeGreaterThan(0);
		expect(meshes(view.group).some((m) => m.name === 'guardian:outline' && m.parent!.visible && m.visible)).toBe(false);
	});
});
