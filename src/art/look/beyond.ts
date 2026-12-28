import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector2 } from 'three';
import { Rng } from '@core/rng';
import { ATMOSPHERE, ATMOSPHERE_GLSL } from './atmosphere';
import type { Mood } from './moods';

/** How far below the floor the sea of mist lies. */
const SEA_Y = -13;

const WORLD = /* glsl */ `
varying vec3 vW;
void main() {
	vec4 p = vec4(position, 1.0);
	#ifdef USE_INSTANCING
		p = instanceMatrix * p;
	#endif
	p = modelMatrix * p;
	vW = p.xyz;
	gl_Position = projectionMatrix * viewMatrix * p;
}
`;

const SEA = /* glsl */ `
precision highp float;
uniform float atmPost;
varying vec3 vW;
${ATMOSPHERE_GLSL}
uniform vec3 low;
uniform vec3 high;
uniform vec3 atmMistHigh;
void main() {
	vec3 way = vW - cameraPosition;
	float far = length(way);
	// Where the sea meets the sky, both are the colour of the mist the last trees stand in.
	vec3 horizon = mix(high, atmMistHigh, 0.45);
	if (vW.y > ${(SEA_Y + 0.5).toFixed(1)}) {
		float up = clamp(way.y / far * 2.4, 0.0, 1.0);
		gl_FragColor = vec4(mix(horizon, low * 0.45, 1.0 - (1.0 - up) * (1.0 - up)), 1.0 - atmPost);
		#include <tonemapping_fragment>
		#include <colorspace_fragment>
		return;
	}
	vec2 at = vW.xz;
	vec2 drift = vec2(0.5, 0.16) * atmTime;
	float warp = texture2D(atmNoise, (at - drift * 0.5) / 90.0).r;
	float n = texture2D(atmNoise, (at + drift + warp * 14.0) / vec2(150.0, 70.0)).r * 0.6 + texture2D(atmNoise, (at + drift * 2.0) / vec2(52.0, 26.0)).r * 0.4;
	// Paler with distance, up the screen: the painted sky's gradient, laid on the mist below.
	float away = clamp((far - 20.0) / 34.0, 0.0, 1.0);
	float v = clamp(away * 0.7 + (n - 0.45) * 0.95 + 0.12, 0.0, 1.0);
	vec2 p = at / atmCell;
	v = atmBand(v, 9.0, p, fwidth(p));
	gl_FragColor = vec4(mix(mix(low, high, v), horizon, smoothstep(60.0, 130.0, far)) + atmBeam(vW), 1.0 - atmPost);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

const TREES = /* glsl */ `
precision highp float;
uniform float atmPost;
varying vec3 vW;
${ATMOSPHERE_GLSL}
uniform vec3 low;
uniform vec3 high;
uniform vec3 tree;
void main() {
	vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
	n *= sign(n.y + 1e-4);
	vec2 p = vW.xz / atmCell;
	vec2 fw = fwidth(p);
	float drift = texture2D(atmNoise, (vW.xz + vec2(0.4, 0.27) * atmTime) / 40.0).r;
	// Each row stands deeper in the mist than the one before it.
	float rise = smoothstep(-12.0, -2.0, vW.y + (drift - 0.5) * 3.0);
	float away = clamp((length(vW - cameraPosition) - 18.0) / 34.0, 0.0, 1.0);
	float lit = clamp(dot(n, atmSun), 0.0, 1.0);
	vec3 body = tree * (0.7 + 0.8 * lit);
	float m = atmBand(clamp(1.02 - rise * (1.0 - away * 0.5), 0.0, 1.0), 9.0, p, fw);
	gl_FragColor = vec4(mix(body, mix(low, high, 0.1 + away * 0.7), m) + atmBeam(vW), 1.0 - atmPost);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** A tree seen from above: ragged skirts, each a narrower star than the one below. */
function conifer(): BufferGeometry {
	const out: number[] = [];
	const tiers = 5;
	const points = 9;
	for (let t = 0; t < tiers; t++) {
		const k = t / tiers;
		const r = 1 - k * 0.82;
		const y = k * 2.6;
		const top = y + 1.05 - k * 0.3;
		const at = (i: number, reach: number, drop: number) => {
			const a = ((i + (t % 2) * 0.5) / points) * Math.PI * 2;
			return [Math.sin(a) * r * reach, y - drop, Math.cos(a) * r * reach] as const;
		};
		for (let i = 0; i < points; i++) {
			// Each bough: a tip between two hollows, folded down the middle.
			const tip = at(i, 1, 0.12);
			const left = at(i - 0.5, 0.62, 0);
			const right = at(i + 0.5, 0.62, 0);
			out.push(0, top, 0, ...left, ...tip, 0, top, 0, ...tip, ...right);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(out, 3));
	return geo;
}

/** The sea of mist and the sky over it, as one shape: from play the camera sees no sky, and a low one in a scene gets it for no extra draw call. */
function seaAndSky(): BufferGeometry {
	const sea = new PlaneGeometry(300, 300).rotateX(-Math.PI / 2).toNonIndexed();
	// Inside the camera's 200 m from anywhere in a room.
	const sky = new SphereGeometry(150, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute([...sea.getAttribute('position').array, ...sky.getAttribute('position').array], 3));
	sea.dispose();
	sky.dispose();
	return geo;
}

const MOST = 900;
/** Rows of treetops from the room outwards: how far out they start, how high they stand and how much mist lies over them. */
const ROWS = [
	{ from: 7, to: 13, top: -3.2 },
	{ from: 11, to: 21, top: -5.2 },
	{ from: 17, to: 34, top: -7 },
] as const;

/** What lies past a room's walls: a drifting sea of mist far below, with rows of treetops fading into it. */
export class Beyond {
	readonly group = new Group();
	private readonly colours = { low: { value: new Color() }, high: { value: new Color() }, tree: { value: new Color() } };
	private readonly trees: InstancedMesh;
	private readonly room = new Vector2();
	private count = 0;

	constructor() {
		this.group.name = 'beyond';
		const material = (fragmentShader: string) => new ShaderMaterial({ vertexShader: WORLD, fragmentShader, side: DoubleSide, uniforms: { ...ATMOSPHERE, ...this.colours } });
		const sea = new Mesh(seaAndSky(), material(SEA));
		sea.position.y = SEA_Y;
		this.trees = new InstancedMesh(conifer(), material(TREES), MOST);
		for (const m of [sea, this.trees]) {
			m.frustumCulled = false;
			m.userData.noCutaway = true;
			m.raycast = () => {};
			this.group.add(m);
		}
	}

	setMood(m: Mood): void {
		this.colours.low.value.copy(m.deepLow);
		this.colours.high.value.copy(m.deepHigh);
		this.colours.tree.value.copy(m.deepTree);
	}

	/** Stand the treetops round a room of this half-size. */
	setRoom(halfWidth: number, halfDepth: number): void {
		if (this.room.x === halfWidth && this.room.y === halfDepth) return;
		this.room.set(halfWidth, halfDepth);
		const rng = new Rng(Math.round(halfWidth * 310 + halfDepth * 17));
		const m = new Matrix4();
		const turn = new Matrix4();
		this.count = 0;
		ROWS.forEach((row, i) => {
			const share = Math.round((MOST * (i + 2)) / 9);
			for (let placed = 0, tries = 0; tries < share * 6 && placed < share; tries++) {
				const x = (rng.next() * 2 - 1) * (halfWidth + row.to);
				const z = (rng.next() * 2 - 1) * (halfDepth + row.to);
				const out = Math.hypot(Math.max(Math.abs(x) - halfWidth, 0), Math.max(Math.abs(z) - halfDepth, 0));
				if (out < row.from || out > row.to) continue;
				const s = 0.95 + rng.next() * 0.75 + i * 0.15;
				const tall = s * (1.3 + rng.next() * 0.4);
				m.makeScale(s, tall, s)
					.premultiply(turn.makeRotationY(rng.next() * Math.PI))
					.setPosition(x, row.top - rng.next() * 1.8 - tall * 3.1, z);
				this.trees.setMatrixAt(this.count++, m);
				placed++;
			}
		});
		this.trees.count = this.count;
		this.trees.instanceMatrix.needsUpdate = true;
	}

	dispose(): void {
		this.trees.dispose();
		for (const o of this.group.children) {
			const mesh = o as Mesh;
			mesh.geometry.dispose();
			(mesh.material as ShaderMaterial).dispose();
		}
	}
}
