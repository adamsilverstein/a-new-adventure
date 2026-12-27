import { Color, type MeshStandardMaterial } from 'three';
import { atmosphereKey, joinAtmosphere, withAir } from './look/atmosphere';
import { PALETTE } from './palette';

/**
 * The warm rim on the heir (P8-09): a view-facing fresnel term added in the
 * fragment shader, so the family silhouette reads on dark floors without an
 * extra light or draw call. One shared set of uniforms, so `applyLighting()`
 * retunes every rimmed material at once.
 */
export const RIM = {
	rimColor: { value: new Color(PALETTE.rim) },
	rimStrength: { value: 1.3 },
	rimPower: { value: 2.8 },
};

/** Add the shared rim to a standard material. Returns the same material. */
export function withRim<M extends MeshStandardMaterial>(material: M): M {
	withAir(material, 'heir');
	material.onBeforeCompile = (shader) => {
		joinAtmosphere(material, shader);
		Object.assign(shader.uniforms, RIM);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform vec3 rimColor;\nuniform float rimStrength;\nuniform float rimPower;')
			.replace(
				'#include <opaque_fragment>',
				[
					'{',
					'	float facing = 1.0 - saturate(dot(normal, normalize(vViewPosition)));',
					// Strongest on upright faces (the silhouette from a high camera), so a
					// sloped cape back does not light up as one big rim.
					'	float lift = 1.0 - 0.7 * abs(inverseTransformDirection(normal, viewMatrix).y);',
					// Back faces (inside the cape) sit in shade and get no rim.
					'	outgoingLight *= gl_FrontFacing ? 1.0 : 0.45;',
					'	outgoingLight += gl_FrontFacing ? rimColor * rimStrength * lift * pow(facing, rimPower) : vec3(0.0);',
					'}',
					'#include <opaque_fragment>',
				].join('\n'),
			);
	};
	material.customProgramCacheKey = () => `ana-rim:${atmosphereKey(material)}`;
	return material;
}
