import type { MeshStandardMaterial} from 'three';
import { type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { createMaterials } from '../systems/world/materials';
import { vertexColourMaterial } from './materials';

const compiled = (m: MeshStandardMaterial) => {
	const shader = { uniforms: {}, defines: {}, vertexShader: '', fragmentShader: '#include <opaque_fragment>' } as unknown as WebGLProgramParametersWithUniforms;
	m.onBeforeCompile(shader, undefined as never);
	return shader.fragmentShader;
};

describe("a bramble's thorns", () => {
	it('have light of their own in the shade, on whole and singed brambles alike (#665)', () => {
		const mats = createMaterials();
		for (const m of [mats.brambleKit, mats.brambleSinged]) {
			expect(compiled(m)).toMatch(/outgoingLight \+= vColor.*\n#include <opaque_fragment>/);
			// Never shares a program with the plain material it was copied from.
			expect(m.customProgramCacheKey()).not.toBe(vertexColourMaterial().customProgramCacheKey());
		}
		expect(compiled(vertexColourMaterial())).not.toContain('vColor');
	});
});
