import type { AirLevel } from '@core/quality';
import { Rng } from '@core/rng';
import { AddEquation, Color, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { ATMOSPHERE, ATMOSPHERE_GLSL } from './atmosphere';
import type { Mood } from './moods';

/** The most of each kind a room can show, in the order the shader numbers them. */
const MOST = { pollen: 110, leaves: 34, fireflies: 44, embers: 30 } as const;
export type MoteKind = keyof typeof MOST;
const KINDS = Object.keys(MOST) as MoteKind[];

/** A room this big (m2) shows a mood's full number; smaller rooms show fewer, so none feels crowded. */
const FULL_AREA = 320;
/** Share kept at each quality level. */
const KEPT: Record<AirLevel, number> = { full: 1, glow: 0.7, plain: 0.4 };

/** The share (0 to 1) of each kind to draw. Reduced motion keeps only the fireflies, hanging still and steadily lit. */
export function moteShares(mood: Pick<Mood, 'pollen' | 'leaves' | 'fireflies'>, area: number, level: AirLevel, fire: boolean, still: boolean): Record<MoteKind, number> {
	const k = KEPT[level] * Math.min(1, area / FULL_AREA);
	return {
		pollen: still ? 0 : mood.pollen * k,
		leaves: still ? 0 : mood.leaves * k,
		fireflies: mood.fireflies * k,
		embers: still || !fire ? 0 : KEPT[level],
	};
}

const VERTEX = /* glsl */ `
attribute vec4 seed;
attribute vec2 mote;
uniform float atmTime;
uniform vec2 atmRoom;
uniform vec4 share;
uniform vec4 fire;
uniform float still;
uniform float pixel;
uniform vec3 dust;
varying vec3 vW;
varying vec2 vAt;
varying vec3 vLight;
varying float vSolid;
varying float vShow;

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
	vAt = position.xy * 2.0;
	vSolid = 0.0;
	float kind = mote.x;
	float t = atmTime;
	vec2 half_ = atmRoom - 0.4;
	vec2 spot = seed.xy * 2.0 - 1.0;
	vec3 at;
	vec3 lie = vec3(0.0);
	float size;
	float show = 1.0;
	if (kind < 0.5) {
		// Pollen: hangs in the light, going the way the clouds go.
		vec2 p = fract(seed.xy + vec2(0.24, 0.16) * (0.6 + seed.w * 0.8) * t / (half_ * 2.0));
		at = vec3((p.x * 2.0 - 1.0) * half_.x, 0.3 + seed.z * 3.0 + sin(t * 0.5 + seed.w * 40.0) * 0.25, (p.y * 2.0 - 1.0) * half_.y);
		vec2 e = 1.0 - abs(p * 2.0 - 1.0);
		show = smoothstep(0.0, 0.08, min(e.x, e.y)) * (0.55 + 0.45 * sin(t * (0.7 + seed.z) + seed.w * 60.0));
		vLight = dust * 0.75;
		size = 0.035 + 0.02 * seed.w;
	} else if (kind < 1.5) {
		// A leaf: comes down swinging, lands somewhere new each time.
		float turn = t / (7.0 + seed.w * 5.0) + seed.z;
		float n = floor(turn);
		float k = fract(turn);
		spot = vec2(hash(n * 1.7 + seed.x * 91.0), hash(n * 2.3 + seed.y * 57.0)) * 2.0 - 1.0;
		float swing = sin(k * 21.0 + seed.w * 6.0);
		at = vec3(spot.x * half_.x + swing * 0.35 + k * 1.2, 0.06 + 4.4 * (1.0 - min(k / 0.86, 1.0)), spot.y * half_.y + cos(k * 15.0) * 0.2 + k * 0.7);
		float down = smoothstep(0.8, 0.86, k);
		float a = seed.w * 6.28 + k * 9.0 * (1.0 - down * 0.2);
		vec3 across = normalize(vec3(cos(a), (1.0 - down) * swing * 0.7, sin(a)));
		vec3 along = normalize(vec3(-sin(a), (1.0 - down) * cos(k * 17.0) * 0.6, cos(a)));
		lie = across * position.x * 0.16 + along * position.y * 0.25;
		show = smoothstep(0.0, 0.06, k) * (1.0 - smoothstep(0.93, 1.0, k));
		// Rust and dull olive: anything nearer gold reads as a coin.
		vLight = mix(vec3(0.105, 0.05, 0.034), vec3(0.09, 0.105, 0.045), step(0.55, seed.x));
		vSolid = 1.0;
		size = 0.0;
	} else if (kind < 2.5) {
		// Fireflies keep to the edges of a room: the middle is for fighting.
		float far = max(abs(spot.x), abs(spot.y));
		spot *= pow(far, 0.4) / max(far, 0.01);
		vec2 roam = vec2(sin(t * 0.31 + seed.z * 50.0) + 0.5 * sin(t * 0.73 + seed.w * 30.0), cos(t * 0.27 + seed.w * 50.0) + 0.5 * cos(t * 0.61 + seed.z * 30.0));
		at = vec3(spot.x * half_.x + roam.x * 0.7, 0.5 + seed.z * 1.5 + 0.2 * sin(t * 0.9 + seed.w * 20.0), spot.y * half_.y + roam.y * 0.6);
		at.xz = clamp(at.xz, -half_, half_);
		float beat = sin(t * (0.9 + seed.w * 0.7) + seed.z * 80.0);
		show = mix(smoothstep(-0.2, 0.7, beat), 0.7, still);
		vLight = vec3(0.95, 1.75, 0.12);
		size = 0.15;
	} else {
		// Embers: up out of the fire, cooling as they go.
		float turn = t / (1.5 + seed.w * 1.6) + seed.z;
		float n = floor(turn);
		float k = fract(turn);
		float a = hash(n * 3.1 + seed.x * 37.0) * 6.28;
		float out_ = 0.1 + k * (0.2 + 0.6 * hash(n + seed.y * 71.0));
		at = fire.xyz + vec3(cos(a) * out_ + sin(k * 8.0 + a) * 0.1 + k * 0.35, k * (1.8 + seed.y * 1.3) - 0.3, sin(a) * out_);
		show = smoothstep(0.0, 0.05, k) * (1.0 - k) * (1.0 - k * 0.3);
		vLight = mix(vec3(3.2, 1.3, 0.3), vec3(1.4, 0.25, 0.08), k);
		size = 0.05 - k * 0.02;
	}
	float keep = kind < 0.5 ? share.x : kind < 1.5 ? share.y : kind < 2.5 ? share.z : share.w;
	// Fades in and out as a room's mood changes, instead of popping.
	vShow = show * clamp((keep - mote.y) * 12.0, 0.0, 1.0);
	if (vShow < 0.01) {
		gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
		return;
	}
	vW = at + lie;
	vec4 eye = viewMatrix * vec4(vW, 1.0);
	// Never under two pixels, or it would flicker as it moves.
	if (vSolid < 0.5) eye.xy += position.xy * max(size, -eye.z * pixel * 2.0) * 2.0;
	gl_Position = projectionMatrix * eye;
}
`;

const FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vW;
varying vec2 vAt;
varying vec3 vLight;
varying float vSolid;
varying float vShow;
uniform vec3 atmRamp[5];
${ATMOSPHERE_GLSL}
void main() {
	vec2 a = abs(vAt);
	vec3 c;
	float cover = 0.0;
	if (vSolid > 0.5) {
		// A pointed leaf, lit where the light comes through.
		if (a.x > (1.0 - a.y) * (1.0 + a.y * 0.6)) discard;
		c = vLight * mix(atmRamp[1], atmRamp[4], atmGate(vW)) * 1.7;
		cover = vShow;
		c *= cover;
	} else {
		// A small diamond with a faint halo.
		float d = a.x + a.y;
		if (d > 1.0) discard;
		c = vLight * vShow * (vLight.g > 1.5 ? (d < 0.36 ? 1.0 : 0.22 * (1.0 - d)) : d < 0.55 ? 1.0 : 0.3);
		// Dust shows only where the light falls.
		if (vLight.r < 1.0) c *= 0.12 + 0.88 * atmGate(vW);
	}
	gl_FragColor = vec4(c, cover);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/**
 * Pollen, falling leaves, fireflies and embers: one draw, moved wholly in the
 * shader from the air's own clock, so they cost the frame no script time and
 * hold still when the air does.
 */
export class Motes {
	readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
	private readonly own = { share: { value: new Vector4() }, fire: { value: new Vector4() }, still: { value: 0 }, pixel: { value: 0.001 }, dust: { value: new Color() } };

	constructor() {
		const plane = new PlaneGeometry(1, 1);
		const geo = new InstancedBufferGeometry();
		geo.setIndex(plane.getIndex());
		geo.setAttribute('position', plane.getAttribute('position'));
		const rng = new Rng(573);
		const seeds: number[] = [];
		const motes: number[] = [];
		KINDS.forEach((kind, i) => {
			for (let n = 0; n < MOST[kind]; n++) {
				seeds.push(rng.next(), rng.next(), rng.next(), rng.next());
				motes.push(i, n / MOST[kind]);
			}
		});
		geo.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(seeds), 4));
		geo.setAttribute('mote', new InstancedBufferAttribute(new Float32Array(motes), 2));
		geo.instanceCount = motes.length / 2;
		// Light is added and leaves cover, in one draw: colours come out already multiplied by their cover.
		const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...ATMOSPHERE, ...this.own }, side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
		this.mesh = new Mesh(geo, material);
		this.mesh.name = 'motes';
		this.mesh.frustumCulled = false;
		this.mesh.userData.noCutaway = true;
		this.mesh.raycast = () => {};
	}

	/** `pixel` is a screen pixel's width a metre from the eye; `fire` is where a campfire burns, if one does. */
	update(mood: Mood, area: number, level: AirLevel, still: boolean, pixel: number, fire: { x: number; y: number; z: number } | null): void {
		const s = moteShares(mood, area, level, fire !== null, still);
		this.own.share.value.set(s.pollen, s.leaves, s.fireflies, s.embers);
		if (fire) this.own.fire.value.set(fire.x, fire.y, fire.z, 1);
		this.own.still.value = still ? 1 : 0;
		this.own.pixel.value = pixel;
		this.own.dust.value.copy(mood.shaft);
		this.mesh.visible = s.pollen + s.leaves + s.fireflies + s.embers > 0;
	}
}
