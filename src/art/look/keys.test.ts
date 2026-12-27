import { BackSide, MeshBasicMaterial, MeshStandardMaterial, ShaderChunk, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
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

	it('widens outlines only: not bodies, warnings or the painted sky (#691)', () => {
		installAtmosphere();
		const vertex = (m: MeshBasicMaterial | MeshStandardMaterial) => {
			const shader = { uniforms: {}, vertexShader: ShaderLib.basic.vertexShader, fragmentShader: '' } as WebGLProgramParametersWithUniforms;
			m.onBeforeCompile(shader, null as unknown as WebGLRenderer);
			return shader.vertexShader;
		};
		// The step is only there if three still has the line it goes after.
		expect(vertex(new MeshBasicMaterial({ side: BackSide }))).toMatch(/project_vertex>[^#]*atmInkWide/);
		for (const m of [new MeshStandardMaterial(), new MeshBasicMaterial({ transparent: true }), new MeshBasicMaterial({ side: BackSide, vertexColors: true })]) expect(vertex(m)).not.toContain('atmInkWide');
	});
});
