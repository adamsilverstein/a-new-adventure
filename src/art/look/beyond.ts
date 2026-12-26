import { type BufferGeometry, Color, ConeGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ATMOSPHERE, ATMOSPHERE_GLSL } from './atmosphere';

const WORLD = /* glsl */ `
varying vec3 vW;
varying float vTip;
attribute float tip;
void main() {
	vec4 p = vec4(position, 1.0);
	#ifdef USE_INSTANCING
		p = instanceMatrix * p;
	#endif
	p = modelMatrix * p;
	vW = p.xyz;
	vTip = tip;
	gl_Position = projectionMatrix * viewMatrix * p;
}
`;

const SEA = /* glsl */ `
precision highp float;
varying vec3 vW;
${ATMOSPHERE_GLSL}
uniform vec3 low;
uniform vec3 high;
void main() {
	vec2 at = vW.xz;
	vec2 drift = vec2(0.5, 0.16) * atmTime;
	float warp = texture2D(atmNoise, (at - drift * 0.5) / 90.0).r;
	float n = texture2D(atmNoise, (at + drift + warp * 14.0) / vec2(150.0, 70.0)).r * 0.6 + texture2D(atmNoise, (at + drift * 2.0) / vec2(52.0, 26.0)).r * 0.4;
	// Paler with distance, up the screen: the painted sky's gradient, laid on the mist below.
	float away = clamp((length(vW - cameraPosition) - 20.0) / 34.0, 0.0, 1.0);
	float v = clamp(away * 0.7 + (n - 0.45) * 0.95 + 0.12, 0.0, 1.0);
	vec2 p = at / atmCell;
	v = atmBand(v, 9.0, p, fwidth(p));
	gl_FragColor = vec4(mix(low, high, v), 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const TREES = /* glsl */ `
precision highp float;
varying vec3 vW;
varying float vTip;
${ATMOSPHERE_GLSL}
uniform vec3 low;
uniform vec3 high;
uniform vec3 tree;
void main() {
	vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
	vec2 p = atmPlane(vW, n);
	vec2 fw = fwidth(p);
	float drift = texture2D(atmNoise, (vW.xz + vec2(0.4, 0.1) * atmTime) / 40.0).r;
	float rise = smoothstep(-9.0, -1.5, vW.y + (drift - 0.5) * 5.0);
	float away = clamp((length(vW - cameraPosition) - 18.0) / 34.0, 0.0, 1.0);
	float lit = 0.5 + 0.5 * dot(n, atmSun);
	vec3 body = tree * (0.55 + 0.9 * lit * lit);
	float m = atmBand(clamp(1.0 - rise * (1.0 - away * 0.6), 0.0, 1.0), 8.0, p, fw);
	gl_FragColor = vec4(mix(body, mix(low, high, 0.25 + away * 0.6), m), 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

function conifer(): BufferGeometry {
	const tiers = [
		[1, 1.5, 0],
		[0.78, 1.4, 0.8],
		[0.52, 1.3, 1.6],
	].map(([r, h, y]) => new ConeGeometry(r, h, 7, 1, true).translate(0, y! + h! / 2, 0));
	const geo = mergeGeometries(tiers)!;
	const pos = geo.getAttribute('position');
	geo.setAttribute('tip', new Float32BufferAttribute(Float32Array.from({ length: pos.count }, (_, i) => pos.getY(i) / 2.9), 1));
	return geo;
}

/** What lies past a room's walls: a drifting sea of mist far below, with treetops standing out of it. */
export class Beyond {
	readonly group = new Group();
	private readonly colours = { low: { value: new Color() }, high: { value: new Color() }, tree: { value: new Color() } };
	private readonly trees: InstancedMesh;
	private readonly room = new Vector2();

	constructor() {
		this.group.name = 'beyond';
		const sea = new Mesh(
			new PlaneGeometry(220, 220).rotateX(-Math.PI / 2),
			new ShaderMaterial({ vertexShader: WORLD, fragmentShader: SEA, uniforms: { ...ATMOSPHERE, ...this.colours } }),
		);
		sea.position.y = -9;
		this.trees = new InstancedMesh(conifer(), new ShaderMaterial({ vertexShader: WORLD, fragmentShader: TREES, uniforms: { ...ATMOSPHERE, ...this.colours } }), 420);
		for (const m of [sea, this.trees]) {
			m.frustumCulled = false;
			m.userData.noCutaway = true;
			this.group.add(m);
		}
	}

	setColours(low: number, high: number, tree: number): void {
		this.colours.low.value.setHex(low);
		this.colours.high.value.setHex(high);
		this.colours.tree.value.setHex(tree);
	}

	/** Stand the treetops round a room of this half-size, thinning outwards. */
	setRoom(halfWidth: number, halfDepth: number): void {
		if (this.room.x === halfWidth && this.room.y === halfDepth) return;
		this.room.set(halfWidth, halfDepth);
		let seed = 11 + Math.round(halfWidth * 31 + halfDepth * 17);
		const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
		const m = new Matrix4();
		let count = 0;
		for (let tries = 0; tries < 4000 && count < 420; tries++) {
			const x = (rand() * 2 - 1) * (halfWidth + 34);
			const z = (rand() * 2 - 1) * (halfDepth + 34);
			const out = Math.hypot(Math.max(Math.abs(x) - halfWidth, 0), Math.max(Math.abs(z) - halfDepth, 0));
			if (out < 3.2 || rand() < out / 60) continue;
			const s = 1.5 + rand() * 1.5;
			const tall = s * (1.25 + rand() * 0.5);
			// Near ones stay below the floor, so they never read as part of the room.
			const top = -1.6 - Math.max(0, 6 - out) * 0.35 + rand() * 1.4;
			m.makeScale(s, tall, s).setPosition(x, top - tall * 2.9, z);
			this.trees.setMatrixAt(count++, m);
		}
		this.trees.count = count;
		this.trees.instanceMatrix.needsUpdate = true;
	}
}
