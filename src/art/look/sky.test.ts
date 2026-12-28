import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { moodFor } from './moods';
import { drawsInSoftware, toneOf, withPlainLight } from './sky';

describe('drawsInSoftware (#573)', () => {
	it('knows the browsers that draw on the processor', () => {
		for (const gpu of ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)']) expect(drawsInSoftware(gpu), gpu).toBe(true);
	});

	it('leaves every real GPU its light', () => {
		for (const gpu of ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'Apple GPU', 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', 'Adreno (TM) 740']) expect(drawsInSoftware(gpu), gpu).toBe(false);
	});

	it('gives a hidden or unknown name the light too', () => {
		// Safari, Firefox with fingerprinting resisted, a blocked extension, and nothing at all.
		for (const gpu of ['WebKit WebGL', 'Apple GPU', 'Mozilla', 'Generic Renderer', 'null', '']) expect(drawsInSoftware(gpu), gpu).toBe(false);
	});
});

describe('toneOf (#668)', () => {
	it('leaves the village as it is, and makes the river colder and dimmer', () => {
		const home = toneOf(moodFor('village', 0), 'village');
		for (const c of home.toArray()) expect(c).toBeCloseTo(1);
		const river = toneOf(moodFor('river', 0.8), 'village');
		expect(river.b).toBeGreaterThan(river.r * 1.3);
		expect(river.g).toBeLessThan(1);
	});

	it('never leaves a night room black', () => {
		const bridge = toneOf(moodFor('river', 1), 'village');
		expect(bridge.r * 0.3 + bridge.g * 0.59 + bridge.b * 0.11).toBeGreaterThan(0.5);
	});

	it('lays pale mist over the river, and none over the village or the forest', () => {
		// The stag's glade keeps the light it was cleared with.
		for (const mood of [moodFor('village', 0), moodFor('forest', 0.6), moodFor('indoors', 0.5)]) expect(mood.mistFlat).toBe(0);
		// Paler by day than under the moon at the far end.
		expect(moodFor('river', 0.8).mistFlat).toBeGreaterThan(moodFor('river', 1).mistFlat);
		expect(moodFor('river', 1).mistFlat).toBeGreaterThan(0);
	});
});

describe('withPlainLight', () => {
	it('draws a painted close-up without the rain, and gives it back as it was (#804)', () => {
		for (const falling of [true, false]) {
			const scene = new Scene();
			const rain = new Group();
			rain.name = 'rain';
			rain.visible = falling;
			scene.add(rain);
			let drawn = true;
			withPlainLight(scene, () => (drawn = rain.visible), ['beyond', 'rain']);
			expect(drawn).toBe(false);
			expect(rain.visible).toBe(falling);
		}
	});
});
