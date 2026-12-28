import { Color, DirectionalLight, Fog, HemisphereLight, type Scene, Vector3 } from 'three';
import { PALETTE } from './palette';
import { RIM } from './rim';

export type LightingArea = 'village' | 'forest';

/** One area's light. Directions are azimuth (radians, 0 = from +Z, the camera side) and elevation above the horizon. */
export interface LightingPreset {
	sun: { color: number; intensity: number; azimuth: number; elevation: number };
	sky: { color: number; ground: number; intensity: number };
	background: number;
	fog: { color: number; near: number; far: number } | null;
	rim: { color: number; strength: number; power: number };
}

/**
 * Presets for the warm storybook look: a warm low sun from the front left so
 * shadows fall long towards the back right, cool sky fill so shade reads
 * blue-ish against the warm light, and a warm bounce off the ground. No more
 * lights than the greybox had, so frame time stays where it was; the
 * heir's edge comes from the rim shader instead of a back light.
 */
export const LIGHTING: Record<LightingArea, LightingPreset> = {
	village: {
		sun: { color: PALETTE.sun, intensity: 2.9, azimuth: -1.0, elevation: 0.66 },
		sky: { color: PALETTE.sky, ground: PALETTE.bounce, intensity: 1.35 },
		background: PALETTE.dusk,
		fog: null,
		rim: { color: PALETTE.rim, strength: 1.3, power: 2.8 },
	},
	forest: {
		sun: { color: 0xffd99a, intensity: 2.1, azimuth: -0.8, elevation: 0.75 },
		sky: { color: PALETTE.forestSky, ground: PALETTE.forestBounce, intensity: 1.15 },
		background: PALETTE.forestDusk,
		fog: { color: PALETTE.forestDusk, near: 30, far: 70 },
		rim: { color: 0xffd08a, strength: 1.5, power: 2.6 },
	},
};

/** Distance of the sun from its target; only the direction matters. */
const LIGHT_DISTANCE = 30;

/** Names of the lights `createLights` adds, so other code can find (never remove) them. */
export const LIGHT_NAMES = { sun: 'sun', sky: 'sky' } as const;

/** Point the sun: azimuth from the camera's side, and elevation, radians. */
export function placeSun(light: DirectionalLight, azimuth: number, elevation: number): void {
	const flat = Math.cos(elevation) * LIGHT_DISTANCE;
	light.position.set(Math.sin(azimuth) * flat, Math.sin(elevation) * LIGHT_DISTANCE, Math.cos(azimuth) * flat);
}

/** Add the area lights to a scene (once) and apply the village preset. */
export function createLights(scene: Scene): void {
	if (!scene.getObjectByName(LIGHT_NAMES.sun)) {
		const sun = new DirectionalLight();
		sun.name = LIGHT_NAMES.sun;
		sun.castShadow = true;
		sun.shadow.mapSize.set(1024, 1024);
		// Covers the largest room (36 x 26) seen along a low sun.
		Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 80 });
		sun.shadow.bias = -0.0006;
		sun.shadow.normalBias = 0.02;
		sun.shadow.radius = 3;
		scene.add(sun);
	}
	if (!scene.getObjectByName(LIGHT_NAMES.sky)) {
		const sky = new HemisphereLight();
		sky.name = LIGHT_NAMES.sky;
		scene.add(sky);
	}
	applyLighting(scene, 'village');
}

/** Retune the scene's lights, background, fog and the heir rim to an area. Idempotent. */
export function applyLighting(scene: Scene, area: LightingArea): void {
	const p = LIGHTING[area];
	const sun = scene.getObjectByName(LIGHT_NAMES.sun);
	if (sun instanceof DirectionalLight) {
		sun.color.setHex(p.sun.color);
		sun.intensity = p.sun.intensity;
		placeSun(sun, p.sun.azimuth, p.sun.elevation);
	}
	const sky = scene.getObjectByName(LIGHT_NAMES.sky);
	if (sky instanceof HemisphereLight) {
		sky.color.setHex(p.sky.color);
		sky.groundColor.setHex(p.sky.ground);
		sky.intensity = p.sky.intensity;
	}
	if (scene.background instanceof Color) scene.background.setHex(p.background);
	else scene.background = new Color(p.background);
	// Never null: a scene that gains fog rebuilds every shader in it. Where there is none, it starts past anything drawn.
	scene.fog = p.fog ? new Fog(p.fog.color, p.fog.near, p.fog.far) : new Fog(0x000000, 1000, 2000);
	RIM.rimColor.value.setHex(p.rim.color);
	RIM.rimStrength.value = p.rim.strength;
	RIM.rimPower.value = p.rim.power;
	scene.userData.lighting = area;
}

const painted = new Vector3();

/** Run `draw` with the area's own sun and heir rim, which the mood of a room moves and strengthens (#573). */
export function withPresetLight(scene: Scene, draw: () => void): void {
	const { sun: at, rim } = LIGHTING[(scene.userData.lighting as LightingArea | undefined) ?? 'village'];
	const sun = scene.getObjectByName(LIGHT_NAMES.sun);
	const [strength, power] = [RIM.rimStrength.value, RIM.rimPower.value];
	if (sun instanceof DirectionalLight) {
		painted.copy(sun.position);
		placeSun(sun, at.azimuth, at.elevation);
	}
	RIM.rimStrength.value = rim.strength;
	RIM.rimPower.value = rim.power;
	draw();
	if (sun instanceof DirectionalLight) sun.position.copy(painted);
	RIM.rimStrength.value = strength;
	RIM.rimPower.value = power;
}
