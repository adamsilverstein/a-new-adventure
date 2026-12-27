import { WARNING_ORDER } from '@art/strokes';
import { AdditiveBlending, type Group, Mesh, type Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';

/** How wide the strip is: where the charge can touch the heir's body. */
const STRIP_WIDE = 3.1;
const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
const quad = new PlaneGeometry(1, 1);

/** What the view is told of a charge out of the trees, each frame. */
export interface HuntPose {
	/** 0..1 through the warning, or null outside one. */
	tell: number | null;
	/** The aim is fixed. */
	locked: boolean;
	/** Metres the charge will run. */
	reach: number;
	/** In the trees: a dark shape with lit eyes. */
	hidden: boolean;
	/** How high it is in its bound. */
	lift: number;
}

export interface HuntMarks {
	animate(dt: number, pose: HuntPose | null, still: boolean): void;
	dispose(): void;
}

/**
 * The marks that carry the warning alone, whatever the light: two lit eyes, and the strip of ground the charge will cross.
 * Both unlit, in their own shaders, so they show without a GPU, on the last quality step and in the dark.
 */
export function createHuntMarks(group: Group, head: Object3D, scale: number): HuntMarks {
	const ground = new ShaderMaterial({
		uniforms: { uTell: { value: 0 }, uTime: { value: 0 }, uLong: { value: 1 }, uLocked: { value: 0 } },
		vertexShader: 'varying vec2 vAt; uniform float uLong; void main() { vAt = vec2(position.x * 2.0, position.z * uLong); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		// Along it: rails at the sides, arrows running the way it will come, and a front that reaches the end as it goes.
		fragmentShader: `varying vec2 vAt; uniform float uTell, uTime, uLong, uLocked;
void main() {
	float side = abs(vAt.x);
	float rail = smoothstep(0.86, 0.9, side);
	float along = vAt.y + side * 0.9 - uTime * 5.0;
	float arrow = smoothstep(0.52, 0.56, fract(along / 1.8)) * (1.0 - smoothstep(0.7, 0.8, side));
	float full = 1.0 - smoothstep(uTell * uLong - 0.15, uTell * uLong, vAt.y);
	float ends = smoothstep(0.0, 1.6, vAt.y) * (1.0 - smoothstep(uLong - 0.8, uLong, vAt.y));
	vec3 hot = mix(vec3(1.0, 0.24, 0.14), vec3(1.0, 0.36, 0.12), uLocked);
	vec3 color = mix(hot, vec3(1.0, 0.9, 0.7), arrow * 0.6);
	float a = max(rail * 0.95, max(arrow * (0.45 + 0.4 * uLocked), 0.12 + 0.2 * full + 0.22 * uLocked));
	gl_FragColor = vec4(color, a * ends);
	#include <colorspace_fragment>
}`,
		transparent: true,
		depthWrite: false,
	});
	const lane = new Mesh(strip, ground);
	lane.name = 'guardian:lane';
	lane.position.y = 0.05;
	lane.renderOrder = WARNING_ORDER;
	lane.visible = false;
	lane.frustumCulled = false;
	group.add(lane);

	const glow = new ShaderMaterial({
		uniforms: { uSize: { value: 0 } },
		// Turned to the camera, and drawn over the leaves in front.
		vertexShader: 'varying vec2 vAt; uniform float uSize; void main() { vAt = position.xy * 2.0; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); v.xy += position.xy * uSize; gl_Position = projectionMatrix * v; }',
		fragmentShader: `varying vec2 vAt;
void main() {
	float slit = length(vAt * vec2(1.0, 1.5));
	float core = 1.0 - smoothstep(0.2, 0.34, slit);
	float halo = pow(max(0.0, 1.0 - length(vAt)), 2.2);
	gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.97, 0.8), core) * max(core, halo * 0.9), 1.0);
	#include <colorspace_fragment>
}`,
		transparent: true,
		depthWrite: false,
		depthTest: false,
		blending: AdditiveBlending,
	});
	const eyes = [-1, 1].map((s) => {
		const eye = new Mesh(quad, glow);
		// Further apart than its own, so there are still two of them on a phone.
		eye.position.set(s * 0.26, 0.1, 0.2);
		eye.renderOrder = WARNING_ORDER + 1;
		eye.frustumCulled = false;
		eye.visible = false;
		head.add(eye);
		return eye;
	});
	let time = 0;
	let size = 0;
	return {
		animate(dt, pose, still) {
			const tell = pose?.tell ?? null;
			if (!still) time += dt;
			lane.visible = !!pose && tell !== null;
			if (pose && tell !== null) {
				lane.scale.set(STRIP_WIDE, 1, pose.reach);
				ground.uniforms.uTell!.value = tell;
				ground.uniforms.uTime!.value = time;
				ground.uniforms.uLong!.value = pose.reach;
				ground.uniforms.uLocked!.value = pose.locked ? 1 : 0;
			}
			const want = pose?.hidden && pose.lift === 0 ? (tell === null ? 0.8 : pose.locked ? 1.7 : 1.25) : 0;
			size += (want - size) * (1 - Math.exp(-9 * dt));
			glow.uniforms.uSize!.value = size * scale;
			for (const eye of eyes) eye.visible = size > 0.02;
		},
		dispose() {
			ground.dispose();
			glow.dispose();
		},
	};
}

const at = new Vector3();
/** Whether a point is well inside the picture. */
export function inPicture(camera: Parameters<Vector3['project']>[0], x: number, y: number, z: number): boolean {
	at.set(x, y, z).project(camera);
	return Math.abs(at.x) < 0.94 && at.y > -0.9 && at.y < 0.86 && at.z < 1;
}
