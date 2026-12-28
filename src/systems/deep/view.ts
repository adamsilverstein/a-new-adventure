import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { EYES } from './rules';

/** Just over the shallows, foam and all, which are the highest water: the banks, the stones and the jetty stand over it and hide the rest. */
const LEVEL = -0.05;

const FRAGMENT = `
varying vec2 at;
uniform float shown;
uniform float eyes;
uniform float time;
uniform float glow;
float deepHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float deepNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(deepHash(i), deepHash(i + vec2(1, 0)), f.x), mix(deepHash(i + vec2(0, 1)), deepHash(i + vec2(1, 1)), f.x), f.y);
}
float limb(vec2 p, vec2 middle, vec2 size, float turn) {
	p -= middle;
	float s = sin(turn), c = cos(turn);
	return length(mat2(c, -s, s, c) * p / size);
}
void main() {
	vec2 p = at;
	// Seen through moving water, and rolling a little from side to side.
	p += (vec2(deepNoise(at * 7.0 + time * 0.6), deepNoise(at * 7.0 + 9.0 - time * 0.5)) - 0.5) * 0.08;
	p.x += sin(p.y * 2.4 + time * 1.9) * 0.035;
	float stroke = sin(time * 1.9);
	float d = limb(p, vec2(0.0, 0.02), vec2(0.34, 0.5), 0.0);
	d = min(d, limb(p, vec2(0.0, 0.5), vec2(0.22, 0.2), 0.0));
	d = min(d, limb(p, vec2(-0.27, 0.5), vec2(0.12, 0.06), -0.5));
	d = min(d, limb(p, vec2(0.27, 0.5), vec2(0.12, 0.06), 0.5));
	d = min(d, limb(p, vec2(-0.42, 0.12 + 0.12 * stroke), vec2(0.13, 0.38), 0.35 - 0.2 * stroke));
	d = min(d, limb(p, vec2(0.42, 0.12 - 0.12 * stroke), vec2(0.13, 0.38), -0.35 - 0.2 * stroke));
	d = min(d, limb(p, vec2(-0.17, -0.62), vec2(0.13, 0.3), 0.12 + 0.12 * stroke));
	d = min(d, limb(p, vec2(0.17, -0.62), vec2(0.13, 0.3), -0.12 + 0.12 * stroke));
	float body = smoothstep(1.14, 0.8, d) * 0.86;
	vec3 colour = vec3(0.004, 0.018, 0.045);
	// Two eyes that open and shut from the lids in.
	vec2 e = vec2(abs(at.x) - ${EYES.out}, at.y - ${EYES.ahead});
	float ball = length(e * vec2(1.0, 1.25 / max(eyes, 0.05)));
	float away = length(e * vec2(1.0, 1.25));
	float lit = smoothstep(${EYES.r}, ${EYES.r * 0.73}, ball) * step(0.05, eyes);
	float halo = pow(max(0.0, 1.0 - away / glow), 2.0) * eyes;
	colour += vec3(2.6, 1.7, 0.25) * lit + vec3(0.7, 0.42, 0.05) * halo;
	gl_FragColor = vec4(colour, max(body, max(lit, halo * 0.8)) * shown);
	#include <colorspace_fragment>
}`;

export interface DeepView {
	mesh: Mesh;
	pose(x: number, z: number, shown: number, eyes: number, time: number): void;
	dispose(): void;
}

/** A dark shape under the water with two yellow eyes, swimming north: one card, so one draw. `size` across, its eyes glowing `glow` metres round. */
export function createDeepView(size: number, glow: number): DeepView {
	const uniforms = { shown: { value: 0 }, eyes: { value: 0 }, time: { value: 0 }, glow: { value: (glow * 2) / size } };
	const material = new ShaderMaterial({
		transparent: true,
		depthWrite: false,
		uniforms,
		vertexShader: 'varying vec2 at;\nvoid main() {\n\tat = uv * 2.0 - 1.0;\n\tgl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}',
		fragmentShader: FRAGMENT,
	});
	const mesh = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
	mesh.name = 'deep';
	// After the water, which is see-through too and would be drawn over it.
	mesh.renderOrder = 5;
	mesh.userData.noCutaway = true;
	return {
		mesh,
		pose(x, z, shown, eyes, time) {
			mesh.position.set(x, LEVEL, z);
			mesh.scale.set(size, 1, size);
			uniforms.shown.value = shown;
			uniforms.eyes.value = eyes;
			uniforms.time.value = time;
		},
		dispose() {
			mesh.removeFromParent();
			mesh.geometry.dispose();
			material.dispose();
		},
	};
}
