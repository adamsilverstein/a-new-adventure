import { MeshStandardMaterial, ShaderChunk } from 'three';
import { describe, expect, it } from 'vitest';
import { installAtmosphere, withAir } from './atmosphere';

describe('program keys (#573)', () => {
	it('never shares a shader between a material with its own hook and one without, as on the title\'s grass', () => {
		installAtmosphere();
		const plain = new MeshStandardMaterial();
		const hooked = new MeshStandardMaterial();
		hooked.onBeforeCompile = (shader) => void (shader.vertexShader += '// lean');
		expect(hooked.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
		expect(new MeshStandardMaterial().customProgramCacheKey()).toBe(plain.customProgramCacheKey());
		expect(withAir(new MeshStandardMaterial(), 'figure').customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
	});

	it('has no shader look up a shadow that is switched off (the last quality step)', () => {
		installAtmosphere();
		// Every kind of shadow map three has, so an upgrade that rewrites them shows up here.
		const tests = ShaderChunk.shadowmap_pars_fragment.match(/bool frustumTest = .*/g) ?? [];
		expect(tests.length).toBeGreaterThan(0);
		for (const t of tests) expect(t).toContain('shadowIntensity > 0.0 && ');
	});
});
