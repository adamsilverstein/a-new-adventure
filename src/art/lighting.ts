import { Color, DirectionalLight, Fog, HemisphereLight, type Scene } from 'three';
import { PALETTE } from './palette';
import { RIM } from './rim';

export type LightingArea = 'village' | 'forest';

/** One area's light. Directions are azimuth (radians, 0 = from +Z, the camera side) and elevation above the horizon. */
export interface LightingPreset {
	sun: { color: number; intensity: number; azimuth: number; elevation: number };
	sky: { color: number; ground: number; intensity: number };
	/** Fill from behind the scene, low and warm: puts an edge on everything the sun misses. */
	back: { color: number; intensity: number; azimuth: number; elevation: number };
	background: number;
	fog: { color: number; near: number; far: number } | null;
	rim: { color: number; strength: number; power: number };
}

/**
 * Presets for the warm storybook look: a warm low sun from the front left so
 * shadows fall long towards the back right, cool sky fill so shade reads
 * blue-ish against the warm light, and a warm bounce off the ground.
 */
export const LIGHTING: Record<LightingArea, LightingPreset> = {
	village: {
		sun: { color: PALETTE.sun, intensity: 2.9, azimuth: -1.0, elevation: 0.66 },
		sky: { color: PALETTE.sky, ground: PALETTE.bounce, intensity: 1.35 },
		back: { color: PALETTE.rim, intensity: 0.55, azimuth: 2.6, elevation: 0.35 },
		background: PALETTE.dusk,
		fog: null,
		rim: { color: PALETTE.rim, strength: 1.3, power: 2.8 },
	},
	forest: {
		sun: { color: 0xffd99a, intensity: 2.1, azimuth: -0.8, elevation: 0.75 },
		sky: { color: PALETTE.forestSky, ground: PALETTE.forestBounce, intensity: 1.15 },
		back: { color: 0xffd08a, intensity: 0.5, azimuth: 2.4, elevation: 0.3 },
		background: PALETTE.forestDusk,
		fog: { color: PALETTE.forestDusk, near: 30, far: 70 },
		rim: { color: 0xffd08a, strength: 1.5, power: 2.6 },
	},
};

/** Distance of the directional lights from their target; only the direction matters. */
const LIGHT_DISTANCE = 30;

/** Names of the lights `createLights` adds, so other code can find (never remove) them. */
export const LIGHT_NAMES = { sun: 'sun', sky: 'sky', back: 'back-light' } as const;

function place(light: DirectionalLight, azimuth: number, elevation: number): void {
	const flat = Math.cos(elevation) * LIGHT_DISTANCE;
	light.position.set(Math.sin(azimuth) * flat, Math.sin(elevation) * LIGHT_DISTANCE, Math.cos(azimuth) * flat);
}

/** Add the area lights to a scene (once) and apply the village preset. */
export function createLights(scene: Scene): void {
	if (!scene.getObjectByName(LIGHT_NAMES.sun)) {
		const sun = new DirectionalLight();
		sun.name = LIGHT_NAMES.sun;
		sun.castShadow = true;
		sun.shadow.mapSize.set(2048, 2048);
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
	if (!scene.getObjectByName(LIGHT_NAMES.back)) {
		const back = new DirectionalLight();
		back.name = LIGHT_NAMES.back;
		scene.add(back);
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
		place(sun, p.sun.azimuth, p.sun.elevation);
	}
	const sky = scene.getObjectByName(LIGHT_NAMES.sky);
	if (sky instanceof HemisphereLight) {
		sky.color.setHex(p.sky.color);
		sky.groundColor.setHex(p.sky.ground);
		sky.intensity = p.sky.intensity;
	}
	const back = scene.getObjectByName(LIGHT_NAMES.back);
	if (back instanceof DirectionalLight) {
		back.color.setHex(p.back.color);
		back.intensity = p.back.intensity;
		place(back, p.back.azimuth, p.back.elevation);
	}
	if (scene.background instanceof Color) scene.background.setHex(p.background);
	else scene.background = new Color(p.background);
	scene.fog = p.fog ? new Fog(p.fog.color, p.fog.near, p.fog.far) : null;
	RIM.rimColor.value.setHex(p.rim.color);
	RIM.rimStrength.value = p.rim.strength;
	RIM.rimPower.value = p.rim.power;
	scene.userData.lighting = area;
}
