import { WARNING_ORDER } from '@art/strokes';
import { AdditiveBlending, type Camera, Color, type Group, Mesh, type Object3D, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';

/** How wide the strip is: where the charge can touch the heir's body. */
const STRIP_WIDE = 3.1;
const RED = new Color().setRGB(1, 0.22, 0.13);
/** Under the colour-safe palette, which avoids red and green. */
const BLUE = new Color().setRGB(0.3, 0.55, 1);
/** Frames the marks are drawn at no size as the body first shows, so their shaders are ready before the fight needs them. */
const WARM_FRAMES = 4;
const strip = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
const quad = new PlaneGeometry(1, 1);

/** What the view is told of a charge out of the trees, each frame. */
export interface HuntPose {
	/** Seconds of game time since the last frame, so nothing grows behind the menu. */
	dt: number;
	/** 0..1 through the warning, or null outside one. */
	tell: number | null;
	/** 0..1 through the end of it, once the aim is fixed. */
	fixed: number;
	/** Metres the charge will run. */
	reach: number;
	/** In the trees: a dark shape with lit eyes. */
	hidden: boolean;
	/** How high it is in its bound. */
	lift: number;
	/** The colour-safe palette: a strip that isn't red. */
	safe: boolean;
}

export interface HuntMarks {
	/** The strip on the ground: a unit long and wide before its scale, from the stag along +z. */
	lane: Object3D;
	animate(dt: number, pose: HuntPose | null): void;
	dispose(): void;
}

/**
 * The marks that carry the warning alone, whatever the light: two lit eyes, and the strip of ground the charge will cross.
 * Both unlit, in their own shaders, so they show without a GPU, on the last quality step and in the dark.
 */
export function createHuntMarks(group: Group, head: Object3D, scale: number): HuntMarks {
	const ground = new ShaderMaterial({
		uniforms: { uTell: { value: 0 }, uLong: { value: 1 }, uFixed: { value: 0 }, uRed: { value: new Color() } },
		vertexShader: 'varying vec2 vAt; uniform float uLong; void main() { vAt = vec2(position.x * 2.0, position.z * uLong); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		// It tells the time: red ground between two edges, filling, with faint arrows. Once the aim is fixed the arrows light one after another, from the stag to the heir.
		fragmentShader: `varying vec2 vAt; uniform float uTell, uLong, uFixed; uniform vec3 uRed;
void main() {
	float side = abs(vAt.x);
	float rail = smoothstep(0.86, 0.9, side);
	float along = (vAt.y + side * 0.9) / 1.8;
	float arrow = smoothstep(0.52, 0.56, fract(along)) * (1.0 - smoothstep(0.7, 0.8, side));
	float lit = uFixed > 0.0 ? step(floor(along) * 1.8, uFixed * 1.25 * uLong) : 0.0;
	float full = 1.0 - smoothstep(uTell * uLong - 0.15, uTell * uLong, vAt.y);
	float ends = smoothstep(0.0, 1.6, vAt.y) * (1.0 - smoothstep(uLong - 0.8, uLong, vAt.y));
	vec3 color = mix(uRed, vec3(1.0, 0.94, 0.78), arrow * (0.25 + 0.75 * lit));
	float a = max(rail * (0.7 + 0.25 * step(0.001, uFixed)), max(arrow * mix(0.24, 0.95, lit), 0.12 + 0.16 * full + 0.12 * lit));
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
	let size = 0;
	let warm = WARM_FRAMES;
	return {
		lane,
		animate(dt, pose) {
			const tell = pose?.tell ?? null;
			const warming = !pose && warm > 0;
			if (warming) {
				warm--;
				lane.scale.setScalar(1e-4);
			}
			lane.visible = warming || (!!pose && tell !== null);
			if (pose && tell !== null) {
				lane.scale.set(STRIP_WIDE, 1, pose.reach);
				ground.uniforms.uTell!.value = tell;
				ground.uniforms.uLong!.value = pose.reach;
				ground.uniforms.uFixed!.value = pose.fixed;
				(ground.uniforms.uRed!.value as Color).copy(pose.safe ? BLUE : RED);
			}
			const want = pose?.hidden && pose.lift === 0 ? (tell === null ? 0.8 : pose.fixed > 0 ? 1.7 : 1.25) : 0;
			size += (want - size) * (1 - Math.exp(-9 * dt));
			glow.uniforms.uSize!.value = size * scale;
			for (const eye of eyes) eye.visible = warming || size > 0.02;
		},
		dispose() {
			ground.dispose();
			glow.dispose();
		},
	};
}

const at = new Vector3();
/** What of the HUD may hide it: the corners, the bars and the touch buttons. */
const HUD = '.hud-hearts, .hud-coins, .hud-tr, .hud-guardian, .hud-teach, .minimap, .touch-menu-button, .touch-rest, .touch-button';
/** The two points that have to show, by metres ahead of its middle and up, and the pixels each needs round it: its lit eyes and its chest. */
export const SHOWS = [
	{ ahead: 1.4, y: 2.4, room: 18 },
	{ ahead: 0, y: 1.6, room: 12 },
] as const;

/** Whether a point is in the picture and clear of the HUD, with `room` pixels round it. */
export function inTheClear(camera: Camera, overlay: HTMLElement, x: number, y: number, z: number, room: number): boolean {
	const frame = overlay.getBoundingClientRect();
	if (!frame.width || !frame.height) return true;
	camera.updateMatrixWorld();
	at.set(x, y, z).project(camera);
	const px = frame.left + ((at.x + 1) / 2) * frame.width;
	const py = frame.top + ((1 - at.y) / 2) * frame.height;
	const within = (b: { left: number; right: number; top: number; bottom: number }, by: number) => px > b.left - by && px < b.right + by && py > b.top - by && py < b.bottom + by;
	if (at.z > 1 || !within(frame, -room)) return false;
	return ![...overlay.querySelectorAll(HUD)].some((el) => {
		const b = el.getBoundingClientRect();
		return b.width > 0 && b.height > 0 && within(b, room);
	});
}
