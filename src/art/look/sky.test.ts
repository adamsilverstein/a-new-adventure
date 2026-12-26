import { describe, expect, it } from 'vitest';
import { drawsInSoftware } from './sky';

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
