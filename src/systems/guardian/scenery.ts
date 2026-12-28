import { Color, CustomBlending, IcosahedronGeometry, MeshStandardMaterial, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, OneFactor, PlaneGeometry, RingGeometry, ShaderMaterial, DoubleSide, NormalBlending } from 'three';
import type { EntranceSet } from './entrance';
import type { GuardianForm } from './tuning';

/** Value noise in two octaves: enough to break a soft edge up. */
export const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float value(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float noise(vec2 p) { return value(p) * 0.65 + value(p * 2.3 + 7.1) * 0.35; }
`;

/** Soft banks of mist, each a card turned to the camera, blown outwards as they part. */
const MIST_VERTEX = /* glsl */ `
attribute vec4 puff;
attribute float seed;
uniform float uTime, uPart;
varying vec2 vAt;
varying float vSeed, vFade;
void main() {
	float a = puff.x + uTime * 0.05;
	float r = puff.y + uPart * (2.5 + 4.0 * seed);
	float size = puff.w * (1.0 + 0.5 * uPart);
	vec4 c = modelViewMatrix * vec4(sin(a) * r, puff.z + uPart * 0.5 * seed, cos(a) * r, 1.0);
	c.xy += position.xy * vec2(size * 1.5, size);
	// Nothing right in front of the lens.
	vFade = smoothstep(1.5, 4.5, -c.z);
	vAt = position.xy * 2.0;
	vSeed = seed;
	gl_Position = projectionMatrix * c;
}
`;
const MIST_FRAGMENT = /* glsl */ `
uniform vec3 uColor, uLit;
uniform float uTime, uPart, uAmount;
varying vec2 vAt;
varying float vSeed, vFade;
${NOISE}
void main() {
	float r = length(vAt);
	float n = noise(vAt * 1.6 + vec2(vSeed * 40.0 + uTime * 0.25, vSeed * 17.0));
	float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.7) * (0.35 + 0.65 * n);
	// The noise may not carry a bank out to the edge of its card.
	a *= smoothstep(1.0, 0.65, r);
	gl_FragColor = vec4(mix(uColor, uLit, clamp(vAt.y * 0.6 + n * 0.7, 0.0, 1.0)), a * uAmount * (1.0 - uPart) * vFade);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** The light behind it: a soft disc with shafts turning slowly out of it. */
const CARD = '1.8';
const HALO_VERTEX = /* glsl */ `
uniform float uBack;
varying vec2 vAt;
void main() {
	vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
	// Straight behind the guardian from wherever the camera is.
	c.xyz *= 1.0 + uBack / length(c.xyz);
	// The light ends at 1; the card goes on past it, to keep the shafts off the whole picture.
	vAt = position.xy * 2.0 * ${CARD};
	c.xy += vAt * 0.5 * length(modelMatrix[0].xyz);
	gl_Position = projectionMatrix * c;
}
`;
const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uTime, uAmount, uClear;
varying vec2 vAt;
${NOISE}
void main() {
	float r = length(vAt);
	float a = atan(vAt.y, vAt.x);
	// Round the circle twice, so the noise meets itself.
	float shaft = noise(vec2(cos(a), sin(a)) * 5.0 + uTime * 0.12) * noise(vec2(sin(a), cos(a)) * 9.0 - uTime * 0.08);
	// A low pale disc, as the sun is through mist, and shafts that only gather clear of it.
	float disc = smoothstep(0.17, 0.15, r) * 0.5 + smoothstep(0.4, 0.1, r) * 0.3;
	float glow = pow(max(0.0, 1.0 - r), 2.0);
	float light = disc + glow * (0.3 + 0.9 * smoothstep(0.15, 0.6, shaft) * smoothstep(0.12, 0.4, r));
	// Alpha is where art/look lets no sun shafts fall: they would whiten the trees behind it. It ends softly, or the card's edge shows as a line.
	gl_FragColor = vec4(uColor * light * uAmount, uClear * smoothstep(${CARD}, 1.2, r));
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

interface Tones {
	mist: number;
	lit: number;
	halo: number;
	/** Metres: how wide the banks spread, how high they stand, and how large they are. */
	spread: number;
	height: number;
	size: number;
	amount: number;
	/** Metres: how high it stands and how far behind the guardian. */
	haloY: number;
	haloBack: number;
	haloSize: number;
}
const TONES: Record<GuardianForm, Tones> = {
	'old-stag': { mist: 0x55705f, lit: 0xd8e6c0, halo: 0xffe3a0, spread: 5.5, height: 1.7, size: 3, amount: 0.95, haloY: 3.1, haloBack: 7, haloSize: 19 },
	fawn: { mist: 0x4c5f78, lit: 0xb8d2e8, halo: 0x9cc8ff, spread: 5, height: 1, size: 2.4, amount: 0.8, haloY: 2.1, haloBack: 7, haloSize: 18 },
	troll: { mist: 0x35586a, lit: 0xa9d6dc, halo: 0x8fd6e0, spread: 5, height: 0.2, size: 1.8, amount: 0.5, haloY: 2.8, haloBack: 9, haloSize: 19 },
};
const PUFFS = 26;
const DROPS = 170;
const FOAM = 34;

export interface Scenery {
	group: Group;
	animate(realDt: number, set: EntranceSet): void;
	dispose(): void;
}

/** The mist, the light and (for the troll) the water round a guardian's entrance, about the spot it stands on. */
export function createScenery(form: GuardianForm): Scenery {
	const t = TONES[form];
	const group = new Group();
	group.name = 'guardian:entrance';
	const time = { value: 0 };
	const card = new PlaneGeometry(1, 1);

	const mist = new ShaderMaterial({
		vertexShader: MIST_VERTEX,
		fragmentShader: MIST_FRAGMENT,
		uniforms: { uTime: time, uPart: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new Color(t.mist) }, uLit: { value: new Color(t.lit) } },
		transparent: true,
		depthWrite: false,
		blending: NormalBlending,
	});
	const puffs = new InstancedMesh(card.clone(), mist, PUFFS);
	const puff = new Float32Array(PUFFS * 4);
	const seed = new Float32Array(PUFFS);
	for (let i = 0; i < PUFFS; i++) {
		// A golden-angle spiral: even, with no pattern to see.
		const k = (i + 0.5) / PUFFS;
		seed[i] = (i * 0.618) % 1;
		puff.set([i * 2.4, t.spread * Math.sqrt(k), t.height * (0.35 + 0.65 * seed[i]!), t.size * (0.8 + 0.6 * ((i * 0.37) % 1))], i * 4);
	}
	puffs.geometry.setAttribute('puff', new InstancedBufferAttribute(puff, 4));
	puffs.geometry.setAttribute('seed', new InstancedBufferAttribute(seed, 1));
	puffs.frustumCulled = false;
	puffs.renderOrder = 3;

	const light = new ShaderMaterial({
		vertexShader: HALO_VERTEX,
		fragmentShader: HALO_FRAGMENT,
		uniforms: { uTime: time, uAmount: { value: 0 }, uClear: { value: 0 }, uColor: { value: new Color(t.halo) }, uBack: { value: t.haloBack } },
		transparent: true,
		depthWrite: false,
		blending: CustomBlending,
		blendSrc: OneFactor,
		blendDst: OneFactor,
	});
	const halo = new Mesh(card, light);
	halo.position.y = t.haloY;
	halo.scale.set(t.haloSize, t.haloSize, 1);
	halo.frustumCulled = false;
	group.add(halo, puffs);

	// The river thrown up where the troll breaks it, and the rings it leaves.
	const water = form === 'troll' ? new MeshBasicMaterial({ color: 0xc8f0f2, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide }) : null;
	const bead = new OctahedronGeometry(1, 0);
	const drops = water ? new InstancedMesh(bead, water, DROPS) : null;
	const hoop = new RingGeometry(0.86, 1, 36);
	const rings = water ? [0, 1, 2].map(() => new Mesh(hoop, water.clone())) : [];
	if (drops) {
		drops.frustumCulled = false;
		group.add(drops, ...rings);
		for (const r of rings) {
			r.rotation.x = -Math.PI / 2;
			r.position.set(4.3, 0.12, -0.6);
		}
	}
	const froth = drops ? new MeshStandardMaterial({ color: 0xe6fbfa, emissive: 0x5fb4bc, emissiveIntensity: 0.5, flatShading: true, roughness: 1 }) : null;
	const lump = new IcosahedronGeometry(1, 0);
	const foam = froth ? new InstancedMesh(lump, froth, FOAM) : null;
	if (foam) {
		foam.frustumCulled = false;
		group.add(foam);
	}
	const at = new Matrix4();
	/** A steady scatter, 0..1, by index. */
	const scatter = (i: number, k: number) => {
		const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
		return v - Math.floor(v);
	};

	return {
		group,
		animate(realDt, set) {
			time.value += realDt;
			mist.uniforms.uPart!.value = set.part;
			mist.uniforms.uAmount!.value = set.mist * t.amount;
			light.uniforms.uAmount!.value = set.halo;
			light.uniforms.uClear!.value = set.clear;
			if (!drops) return;
			const s = set.splash === null ? -1 : set.splash / 1000;
			for (let i = 0; i < DROPS; i++) {
				// Up out of the water in a crown and back; a third of them stream off the troll as it crosses.
				const f = scatter(i, 1);
				const g = scatter(i, 2);
				const life = s - g * 0.22;
				const y = (4 + 6.5 * f) * life - 12 * life * life;
				const a = scatter(i, 3) * Math.PI * 2;
				const out = 0.4 + (0.8 + 2.6 * scatter(i, 4)) * life;
				const size = life > 0 && y > -0.2 ? 0.025 + 0.06 * scatter(i, 5) : 0;
				at.makeScale(size, size * 1.5, size).setPosition(4.3 + Math.cos(a) * out - (i % 3 === 0 ? 5 * life : 0), y, -0.6 + Math.sin(a) * out);
				drops.setMatrixAt(i, at);
			}
			for (let i = 0; i < FOAM; i++) {
				// Heaped up round it and gone in half a second, faceted like every puff in the game.
				const life = Math.min(1, Math.max(0, (s - scatter(i, 6) * 0.12) / (0.45 + 0.3 * scatter(i, 7))));
				const a = (i / FOAM) * Math.PI * 2;
				const size = Math.sin(Math.PI * Math.sqrt(life)) * (0.1 + 0.22 * scatter(i, 8));
				const out = 0.5 + (0.6 + 1.2 * scatter(i, 10)) * life;
				at.makeScale(size, size, size).setPosition(4.3 + Math.cos(a) * out, 0.1 + Math.sin(Math.PI * life) * (0.4 + 2 * scatter(i, 9)), -0.6 + Math.sin(a) * out);
				foam!.setMatrixAt(i, at);
			}
			foam!.instanceMatrix.needsUpdate = true;
			drops.instanceMatrix.needsUpdate = true;
			rings.forEach((r, i) => {
				// Before it breaks the surface the water already rings with something under it.
				const k = s < 0 ? (time.value * 0.9 + i / 3) % 1 : Math.min(1, Math.max(0, s * 0.9 - i * 0.16));
				r.scale.setScalar(0.4 + k * (s < 0 ? 1.5 : 3.2));
				(r.material as MeshBasicMaterial).opacity = (s < 0 ? 0.4 : 0.7) * Math.sin(Math.PI * k) * set.mist;
			});
		},
		dispose() {
			card.dispose();
			puffs.geometry.dispose();
			puffs.dispose();
			mist.dispose();
			light.dispose();
			bead.dispose();
			hoop.dispose();
			water?.dispose();
			drops?.dispose();
			lump.dispose();
			froth?.dispose();
			foam?.dispose();
			for (const r of rings) (r.material as MeshBasicMaterial).dispose();
		},
	};
}
