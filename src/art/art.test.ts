import type { Fog} from 'three';
import { DirectionalLight, HemisphereLight, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { applyLighting, createLights, LIGHT_NAMES, LIGHTING } from './lighting';
import { material, materials } from './materials';
import { PALETTE, paletteColour } from './palette';
import { RIM } from './rim';

describe('lighting', () => {
	it('adds the named lights once and applies the village', () => {
		const scene = new Scene();
		createLights(scene);
		createLights(scene);
		const sun = scene.getObjectByName(LIGHT_NAMES.sun);
		expect(sun).toBeInstanceOf(DirectionalLight);
		expect((sun as DirectionalLight).castShadow).toBe(true);
		expect(scene.getObjectByName(LIGHT_NAMES.sky)).toBeInstanceOf(HemisphereLight);
		expect(scene.children.filter((c) => c.name === LIGHT_NAMES.sun)).toHaveLength(1);
		expect(scene.userData.lighting).toBe('village');
		// There, so the shaders are the forest's, but further off than anything drawn.
		expect((scene.fog as Fog).near).toBeGreaterThan(500);
	});

	it('keeps the sun low and warm', () => {
		for (const preset of Object.values(LIGHTING)) {
			expect(preset.sun.elevation).toBeLessThan(Math.PI / 4);
		}
		const scene = new Scene();
		createLights(scene);
		const sun = scene.getObjectByName(LIGHT_NAMES.sun) as DirectionalLight;
		expect(sun.color.r).toBeGreaterThan(sun.color.b);
	});

	it('switches area: fog, sky and the heir rim follow', () => {
		const scene = new Scene();
		createLights(scene);
		applyLighting(scene, 'forest');
		expect((scene.fog as Fog).near).toBeLessThan(100);
		expect(RIM.rimStrength.value).toBe(LIGHTING.forest.rim.strength);
		applyLighting(scene, 'village');
		expect((scene.fog as Fog).near).toBeGreaterThan(500);
		expect(RIM.rimStrength.value).toBe(LIGHTING.village.rim.strength);
	});
});

describe('materials and palette', () => {
	it('caches shared materials', () => {
		expect(material('grass')).toBe(materials.grass);
		expect(material('grass', { roughness: 0.2 })).not.toBe(materials.grass);
		expect(materials.grass.color.getHex()).toBe(PALETTE.grass);
		expect(materials.heir.vertexColors).toBe(true);
	});

	it('swaps only information-carrying colours under colour-safe', () => {
		expect(paletteColour('water', true)).not.toBe(PALETTE.water);
		expect(paletteColour('grass', true)).toBe(PALETTE.grass);
		expect(paletteColour('water')).toBe(PALETTE.water);
	});
});
