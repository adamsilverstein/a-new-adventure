import { type BufferGeometry, BufferAttribute, Color, CustomBlending, GreaterDepth, type Mesh, ShaderMaterial, type Vector3, Vector4 } from 'three';
import { ATMOSPHERE, SCREEN_GLSL } from './look/atmosphere';

/** After what may stand in front and all else solid, and before the heir, who draws at 1 (player/): a shape shows through a boat, never through them. */
export const THROUGH_ORDER = 0.5;

/**
 * Draws a shape only where something stands in front of it, all at one depth: `front` units nearer than
 * `centre`, so its own body never counts. It writes that depth, so each pixel is drawn once and the
 * outline, drawn second, is left with the rim the body didn't cover. `swell` grows a shape that has
 * `addSwell()`'s directions into its outline. Works on a skinned mesh too.
 * With `upright` that depth is of a wall across the view instead, for someone tall: their head is much nearer the
 * camera than their feet, and what stands at their feet has to count. Such a mesh needs `setScreen` before it renders.
 */
export function throughMaterial(colour: number, opacity: number, centre: Vector3, front: number, { swell = 0, upright = false } = {}): ShaderMaterial {
	return new ShaderMaterial({
		defines: upright ? { UPRIGHT: '' } : {},
		uniforms: { screen: { value: new Vector4() }, colour: { value: new Color(colour) }, opacity: { value: opacity }, centre: { value: centre }, front: { value: front }, swell: { value: swell }, atmPost: ATMOSPHERE.atmPost, atmScreen: ATMOSPHERE.atmScreen },
		vertexShader: `
			uniform vec3 centre;
			uniform float front;
			uniform float swell;
			attribute vec3 swellBy;
			#ifdef UPRIGHT
				// The wall as a point and the way it faces, in view space, and what turns a view depth into the buffer's.
				flat varying vec3 wall;
				flat varying vec3 facing;
				flat varying vec4 lens;
			#else
				flat varying float depth;
			#endif
			#include <skinning_pars_vertex>
			void main() {
				vec3 transformed = position + swellBy * swell;
				#include <skinbase_vertex>
				#include <skinning_vertex>
				gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
				vec4 middle = modelViewMatrix * vec4(centre, 1.0);
				float reach = front * length(modelViewMatrix[1].xyz);
				#ifdef UPRIGHT
					vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
					facing = normalize(vec3(0.0, 0.0, 1.0) - up * up.z);
					wall = middle.xyz + facing * reach;
					lens = vec4(projectionMatrix[0][0], projectionMatrix[1][1], projectionMatrix[2][2], projectionMatrix[3][2]);
				#else
					middle.z += reach;
					vec4 plane = projectionMatrix * middle;
					depth = plane.z / plane.w * 0.5 + 0.5;
				#endif
			}`,
		fragmentShader: `
			uniform vec3 colour;
			uniform float opacity;
			uniform float atmPost;
			uniform float atmScreen;
			${SCREEN_GLSL}
			#ifdef UPRIGHT
				uniform vec4 screen;
				flat varying vec3 wall;
				flat varying vec3 facing;
				flat varying vec4 lens;
			#else
				flat varying float depth;
			#endif
			void main() {
				// Drawn only to build its shader.
				if (opacity <= 0.0) discard;
				// Exact, or rounding would let some pixels draw twice: from the pixel alone, not from the face it is on.
				#ifdef UPRIGHT
					vec3 ray = vec3(((gl_FragCoord.xy - screen.xy) / screen.zw * 2.0 - 1.0) / lens.xy, -1.0);
					float away = dot(wall, facing) / dot(ray, facing);
					gl_FragDepth = (lens.w / away - lens.z) * 0.5 + 0.5;
				#else
					gl_FragDepth = depth;
				#endif
				// The painted light (#573) blends in linear colour, where the same share would let much more of a pale boat through.
				gl_FragColor = vec4(colour, mix(opacity, 1.0 - pow(1.0 - opacity, 2.2), atmPost));
				#include <colorspace_fragment>
				if (atmScreen > 0.5) gl_FragColor.rgb = atmSrgb(gl_FragColor.rgb);
			}`,
		// Blended, but sorted with the solid things: `transparent` would put it after the heir.
		blending: CustomBlending,
		depthFunc: GreaterDepth,
		toneMapped: false,
	});
}

/** Tells an `upright` shape's shader the size of the picture it is drawn into, each time it is. */
export function setScreen(mesh: Mesh): void {
	mesh.onBeforeRender = (renderer, _scene, _camera, _geometry, material) => {
		renderer.getCurrentViewport((material as ShaderMaterial).uniforms.screen!.value as Vector4);
	};
}

/** Gives a shape made of loose faces one direction to swell in at each corner, so that its outline has no cracks. */
export function addSwell(geometry: BufferGeometry): void {
	const { position, normal } = geometry.attributes;
	const sums = new Map<string, [number, number, number]>();
	const at = (i: number) => [position!.getX(i), position!.getY(i), position!.getZ(i)].map((v) => Math.round(v * 2000)).join();
	const corners = Array.from({ length: position!.count }, (_, i) => {
		const key = at(i);
		let sum = sums.get(key);
		if (!sum) sums.set(key, (sum = [0, 0, 0]));
		sum[0] += normal!.getX(i);
		sum[1] += normal!.getY(i);
		sum[2] += normal!.getZ(i);
		return sum;
	});
	const out = new Float32Array(corners.length * 3);
	corners.forEach((sum, i) => {
		const length = Math.hypot(...sum) || 1;
		for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[k]! / length;
	});
	geometry.setAttribute('swellBy', new BufferAttribute(out, 3));
}
