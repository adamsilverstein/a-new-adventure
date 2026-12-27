import type { MeshStandardMaterial } from 'three';
import { atmosphereKey, joinAtmosphere } from './look/atmosphere';

/**
 * Give a bramble's red and pale parts (canes, thorns, berries) some light of their own, so they read as thorns in the
 * shade of a wood, where the sword's way through would else look like any bush (#665). The leaves stay as lit, and the
 * colour-safe setting's dark leaves keep pale thorns. Vertex-coloured materials only. Returns the same material.
 */
export function withThorns<M extends MeshStandardMaterial>(material: M, strength = 0.5): M {
	const glow = strength.toFixed(2);
	material.onBeforeCompile = (shader) => {
		joinAtmosphere(material, shader);
		shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight += vColor.rgb * ${glow} * smoothstep(0.04, 0.25, vColor.r - vColor.g);\n#include <opaque_fragment>`);
	};
	material.customProgramCacheKey = () => `${atmosphereKey(material)}:thorns:${glow}`;
	return material;
}
