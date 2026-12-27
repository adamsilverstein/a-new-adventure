import type { DirectionalLight} from 'three';
import { Scene } from 'three';
import { expect, it } from 'vitest';
import { applyLighting, createLights, LIGHT_NAMES, withPresetLight } from './lighting';
import { enterAir, stepAir } from './look/air';
import { RIM } from './rim';

it("draws the last quality step with the area's own sun and heir's edge, not the mood's (#573)", () => {
	const scene = new Scene();
	createLights(scene);
	applyLighting(scene, 'forest');
	const sun = scene.getObjectByName(LIGHT_NAMES.sun) as DirectionalLight;
	const look = () => ({ strength: RIM.rimStrength.value, power: RIM.rimPower.value, sun: sun.position.toArray() });
	const own = look();
	enterAir({ place: 'river', distance: 0.8, halfWidth: 8, halfDepth: 6, glows: [] }, true);
	stepAir(scene, 5);
	const painted = look();
	expect(painted.strength).not.toBeCloseTo(own.strength);
	expect(painted.sun).not.toEqual(own.sun);

	let drawn: ReturnType<typeof look> | null = null;
	withPresetLight(scene, () => (drawn = look()));
	expect(drawn).toEqual(own);
	expect(look()).toEqual(painted);
});
