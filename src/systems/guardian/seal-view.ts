import { BoxGeometry, type BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, OneFactor, PlaneGeometry, Quaternion, ShaderMaterial, TorusGeometry, Vector3, ZeroFactor } from 'three';
import { waveGrass } from '@art/kit/living/wave';
import { materials } from '@art/materials';
import { type Bloom, createBloom } from './bloom';
import { BEATS } from './cinematic';
import { createFlock } from './flock';
import { NOISE } from './scenery';
import { shatter } from './shards';

export interface SealView {
	group: Group;
	/**
	 * `breakMs`: ms since the seal-break cinematic started (see cinematic.ts
	 * BEATS), or null while the seal is whole. A seal broken before this room
	 * was entered shows its final, spent look. `still` keeps the pieces from
	 * shaking, bobbing and turning.
	 */
	animate(realDt: number, ready: boolean, breakMs: number | null, way?: { run: number; glow: number }, still?: boolean): void;
	dispose(): void;
}

/** The gate or door the light runs to once the seal breaks, relative to the seal: its face, width and height. */
export interface SealGate {
	dx: number;
	dz: number;
	w: number;
	h: number;
	/** An open way: its frame lights up, and no bars. `facing`: radians about y its face is turned from the straight line. */
	open?: { facing: number };
}

/** What the break has to work with: world/'s stone, the rune on it, and where flowers may stand (metres from the stone). */
export interface SealSite {
	stone: Mesh | null;
	rune: Object3D | null;
	allows(x: number, z: number): boolean;
}

/** Metres up the stone where it comes off its steps. */
const FOOT = 0.36;
/**
 * One piece each: the middle it is cut round, where it hangs once the stone has burst (metres from its place, and
 * radians), and where it comes to rest. The split runs up the middle, through the rune.
 */
const PIECES: readonly { seed: [number, number, number]; hang: [number, number, number]; turn: [number, number, number]; rest: [number, number, number]; lie: [number, number, number] }[] = [
	{ seed: [-0.36, 0.75, 0.05], hang: [-0.3, 0.02, 0], turn: [0, 0, 0.13], rest: [-0.12, -0.02, 0], lie: [0, 0.05, 0.12] },
	{ seed: [0.33, 0.92, -0.05], hang: [0.32, 0.05, 0], turn: [0, 0, -0.15], rest: [0.13, -0.03, 0.02], lie: [0.03, -0.05, -0.16] },
	{ seed: [-0.44, 1.62, -0.08], hang: [-0.78, 0.18, 0.12], turn: [0.2, 0.4, 0.42], rest: [-1.05, -1.42, 0.35], lie: [0.3, 0.5, 1.35] },
	{ seed: [0.42, 1.78, 0.08], hang: [0.82, 0.1, 0.22], turn: [-0.15, -0.45, -0.38], rest: [0.98, -1.55, 0.5], lie: [-0.2, -0.4, -1.5] },
	{ seed: [-0.2, 2.16, 0.12], hang: [-0.62, 0.3, 0.5], turn: [0.35, 0.5, 0.3], rest: [-0.55, -1.98, 0.98], lie: [1.35, 0.4, 0.3] },
	{ seed: [0.26, 2.32, -0.06], hang: [0.6, 0.34, 0.3], turn: [-0.3, -0.35, -0.45], rest: [0.62, -2.1, 0.86], lie: [1.3, -0.5, -0.4] },
	{ seed: [-0.3, 2.86, -0.08], hang: [-0.98, 0.3, -0.1], turn: [0.2, 0.6, 0.7], rest: [-1.12, -2.62, -0.45], lie: [0.4, 0.9, 2.2] },
	{ seed: [0.22, 3.02, 0.07], hang: [1.0, 0.22, -0.05], turn: [-0.25, -0.5, -0.75], rest: [1.18, -2.78, -0.3], lie: [-0.5, -0.8, -2.3] },
];
/** Where the rune sits: the cracks run out from it. */
const RUNE = new Vector3(0, 2.1, 0.3);
/** Metres the seams open as the light first shows through them. */
const SEAM = 0.035;
/** When the first piece drops, how long after it the last does, and how long one takes. */
const DROP = { from: BEATS.fade, spread: 420, ms: 480 } as const;
/** When the last piece is down. */
export const STONE_LANDS_MS = DROP.from + DROP.spread + DROP.ms;

/** Metres a second the light runs out over the ground, and how far flowers follow it. */
const WAVE = { speed: 5.2, reach: 11 } as const;
const FLOWERS = [0xfff6e6, 0xffd873, 0x9fd0ff, 0xf6b7c8] as const;

/** Soft light with no edge to it: shafts out of the split, turned to the camera. */
const GLOW_VERTEX = /* glsl */ `
varying vec2 vAt;
varying float vHigh;
void main() {
	vAt = position.xy * 2.0;
	vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
	c.xy += position.xy * vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
	vHigh = (inverse(viewMatrix) * c).y;
	gl_Position = projectionMatrix * c;
}
`;
const GLOW_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uTime, uAmount;
varying vec2 vAt;
varying float vHigh;
${NOISE}
void main() {
	float r = length(vAt);
	float a = atan(vAt.y, vAt.x);
	float shaft = noise(vec2(cos(a), sin(a)) * 4.0 + uTime * 0.1) * noise(vec2(sin(a), cos(a)) * 8.0 - uTime * 0.07);
	float fall = max(0.0, 1.0 - r);
	// A bright heart as tall as the stone, and shafts that gather clear of it.
	float heart = exp(-pow(length(vAt * vec2(6.5, 3.2)), 2.0));
	float light = heart * 0.9 + fall * fall * (0.22 + 1.5 * smoothstep(0.16, 0.55, shaft));
	// Gone by the ground, which would cut it off in a line.
	gl_FragColor = vec4(uColor * light * uAmount * smoothstep(0.05, 1.3, vHigh), 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;
/** The wave over the ground: a bright front, and the light it leaves behind it. */
const WAVE_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
	vAt = position.xy;
	gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const WAVE_FRAGMENT = /* glsl */ `
uniform vec3 uFront, uWake;
uniform float uReach, uAmount;
varying vec2 vAt;
${NOISE}
void main() {
	float behind = uReach - length(vAt) + (noise(vAt * 0.9) - 0.5) * 0.9;
	float front = smoothstep(-0.25, 0.1, behind) * exp(-max(0.0, behind) * 2.4);
	float wake = smoothstep(0.0, 0.8, behind) * exp(-max(0.0, behind) * 0.45) * (0.5 + 0.5 * noise(vAt * 2.0));
	gl_FragColor = vec4((uFront * front + uWake * wake * 0.4) * uAmount, 1.0);
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}
`;

/** Light laid over the picture. Its alpha is left alone: art/look reads it as where no sun shafts fall, so a card of light would cut them off along its edges. */
const ADDED = { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor } as const;

/** The rails of light start this far from the seal's centre, clear of its ring. */
const WAY_FROM = 1.2;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));

/** The stone's own colour, for the faces a break opens: its skin's, all told, a little paler. */
function insideOf(stone: BufferGeometry): [number, number, number] {
	const c = stone.getAttribute('color');
	const mean = [0, 0, 0];
	for (let i = 0; i < c.count; i++) for (let k = 0; k < 3; k++) mean[k]! += c.getComponent(i, k) / c.count;
	return mean.map((v) => v * 1.25) as [number, number, number];
}

interface Piece {
	group: Group;
	at: Vector3;
	/** Metres from the rune: the light reaches it that much later. */
	far: number;
	hang: Vector3;
	turn: Quaternion;
	rest: Vector3;
	lie: Quaternion;
	/** The way it turns over as it hangs. */
	spin: Vector3;
	hot: Mesh;
}

/**
 * The seal's living part, over world/'s stone: a ring of light round it that brightens once its guardian is
 * resolved. When it breaks (#637) light shows through the seams, the stone bursts and its pieces hang in the air
 * round the light that was in it, a wave of it crosses the ground with flowers opening behind, and the pieces
 * drop. The stone stays broken, and the flowers stay.
 */
export function createSealView(gate?: SealGate, site?: SealSite): SealView {
	const group = new Group();
	group.name = 'guardian:seal';
	const glow = new MeshStandardMaterial({ color: 0xcfe9ff, emissive: 0x7fc8ff, emissiveIntensity: 0.6, roughness: 0.4, transparent: true, opacity: 0.9 });
	const torus = new TorusGeometry(1, 0.05, 6, 40);
	const ring = new Mesh(torus, glow);
	ring.rotation.x = Math.PI / 2;
	ring.position.y = 0.9;
	group.add(ring);

	const time = { value: 0 };
	const card = new PlaneGeometry(1, 1);
	const light = new ShaderMaterial({
		vertexShader: GLOW_VERTEX,
		fragmentShader: GLOW_FRAGMENT,
		uniforms: { uTime: time, uAmount: { value: 0 }, uColor: { value: new Color(0xffd890) } },
		transparent: true,
		depthWrite: false,
		...ADDED,
	});
	const burst = new Mesh(card, light);
	burst.position.set(0, 1.9, -0.1);
	burst.scale.set(9, 9, 1);
	const front = new ShaderMaterial({
		vertexShader: WAVE_VERTEX,
		fragmentShader: WAVE_FRAGMENT,
		uniforms: { uReach: { value: 0 }, uAmount: { value: 0 }, uFront: { value: new Color(0xffd9a0) }, uWake: { value: new Color(0x6fc08a) } },
		transparent: true,
		depthWrite: false,
		...ADDED,
	});
	const ground = new PlaneGeometry(WAVE.reach * 2, WAVE.reach * 2);
	const wave = new Mesh(ground, front);
	wave.rotation.x = -Math.PI / 2;
	// Over the grass, which would hide it.
	wave.position.y = 0.32;
	for (const m of [burst, wave]) {
		m.userData.noCutaway = true;
		m.frustumCulled = false;
		group.add(m);
	}

	// The stone in pieces, cut from the very one world/ stands there. Its own is kept to put back.
	/** The light on the raw faces, over plain broken stone. */
	const core = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
	const pieces: Piece[] = [];
	const owned: BufferGeometry[] = [];
	const whole = site?.stone?.geometry ?? null;
	let stump: BufferGeometry | null = null;
	let bloom: Bloom | null = null;
	if (whole && site) {
		const broken = shatter(whole, FOOT, PIECES.map((p) => new Vector3(...p.seed)));
		stump = broken.stump;
		const inside = insideOf(whole);
		owned.push(stump);
		const euler = (v: readonly [number, number, number]) => {
			const o = new Group();
			o.rotation.set(...v);
			return o.quaternion.clone();
		};
		broken.shards.forEach((s, i) => {
			const p = PIECES[i]!;
			owned.push(s.skin, s.core);
			const g = new Group();
			g.name = 'guardian:seal:piece';
			const skin = new Mesh(s.skin, materials.vertex);
			skin.castShadow = skin.receiveShadow = true;
			skin.userData.cutaway = { side: 'interior' };
			const raw = s.core.clone();
			const count = raw.getAttribute('position').count;
			raw.setAttribute('color', new Float32BufferAttribute(Array.from({ length: count }, () => inside).flat(), 3));
			owned.push(raw);
			const faces = new Mesh(raw, materials.vertex);
			faces.castShadow = faces.receiveShadow = true;
			const hot = new Mesh(s.core, core);
			hot.name = 'guardian:seal:hot';
			g.add(skin, faces, hot);
			g.visible = false;
			group.add(g);
			pieces.push({ group: g, at: s.at, far: s.at.distanceTo(RUNE), hang: new Vector3(...p.hang), turn: euler(p.turn), rest: new Vector3(...p.rest), lie: euler(p.lie), spin: new Vector3(Math.sin(i * 2.6) * 0.6, 1, Math.cos(i * 1.7) * 0.5).normalize(), hot });
		});
		bloom = createBloom({ radius: 8, count: 260, clear: 1.45, colours: FLOWERS, allows: site.allows });
		group.add(bloom.group);
	}

	const flock = createFlock(WAVE.speed);
	group.add(flock.mesh);

	// The way on (#215): two rails of light from the seal to the gate, and the gate's bars lit.
	const wayMat = new MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0, depthWrite: false });
	const wayGeometry = new BoxGeometry(1, 1, 1);
	const way = new Group();
	way.name = 'guardian:seal-way';
	way.visible = false;
	const rails: Mesh[] = [];
	let face: Group | null = null;
	const barMat = new MeshBasicMaterial({ color: 0x0c0a10, transparent: true, opacity: 0, depthWrite: false });
	const behind = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
	if (gate) {
		const length = Math.hypot(gate.dx, gate.dz);
		way.rotation.y = Math.atan2(gate.dx, gate.dz);
		// Either side of the stone, so the kneel shot sees them past it.
		for (const side of [-1, 1]) {
			const rail = new Mesh(wayGeometry, wayMat);
			rail.position.set(side * Math.min(1.1, gate.w / 2 - 0.3), 0.05, WAY_FROM);
			rail.userData.length = length - WAY_FROM;
			rails.push(rail);
			way.add(rail);
		}
		const end = new Group();
		face = end;
		face.name = 'guardian:seal-way:face';
		face.position.z = length - 0.04;
		face.rotation.y = gate.open?.facing ?? 0;
		way.add(face);
		const bar = (w: number, h: number, x: number, y: number, mat = barMat) => {
			const m = new Mesh(wayGeometry, mat);
			m.name = 'guardian:seal-way:bar';
			m.scale.set(w, h, 0.05);
			m.position.set(x, y, 0);
			end.add(m);
		};
		if (gate.open) {
			for (const side of [-1, 1]) bar(0.12, gate.h, (side * gate.w) / 2, gate.h / 2, wayMat);
			bar(gate.w + 0.12, 0.12, 0, gate.h, wayMat);
		} else {
			// Shut (#835): the light is behind the bars, brightest at the sill, and they stay dark in front of it.
			const tall = gate.h - 0.3;
			const shine = new PlaneGeometry(gate.w - 0.4, tall, 6, 4);
			const at = shine.getAttribute('position');
			shine.setAttribute('color', new Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => {
				const up = at.getY(i) / tall + 0.5;
				const side = Math.abs(at.getX(i)) / (gate.w / 2);
				const k = (1 - 0.72 * up) * (1 - 0.55 * side * side);
				return [1.25 * k, 0.78 * k, 0.34 * k];
			}).flat(), 3));
			owned.push(shine);
			const glowing = new Mesh(shine, behind);
			glowing.name = 'guardian:seal-way:shine';
			glowing.position.set(0, tall / 2, 0.03);
			glowing.renderOrder = -1;
			behind.side = DoubleSide;
			end.add(glowing);
			const bars = Math.max(3, Math.round(gate.w / 0.46));
			for (let i = 0; i < bars; i++) bar(0.15, tall, -gate.w / 2 + ((i + 0.5) * gate.w) / bars, tall / 2);
			for (let y = 0.45; y < tall; y += 0.62) bar(gate.w - 0.3, 0.13, 0, y);
		}
		group.add(way);
	}

	let clock = 0;
	/** Frames left to draw the break unlit and under the ground, so its shaders are built as the room opens and not at the blow. */
	let unseen = 4;
	/** The grass is leaning from its light. */
	let blowing = false;
	const centre = new Vector3();
	const off = new Vector3();
	const drift = new Quaternion();
	const IDENTITY = new Quaternion();

	/** The pieces `ms` into the break. */
	function pose(ms: number, still: boolean): void {
		const crack = clamp01((ms - BEATS.crack) / (BEATS.light - BEATS.crack));
		const s = (ms - BEATS.light) / 1000;
		// Still: they part gently and hang without moving.
		const out = s <= 0 ? 0 : still ? smooth(s / 1.4) : 1 - Math.exp(-s * 4.5);
		pieces.forEach((p, i) => {
			const open = smooth(crack * 2 - p.far * 0.55);
			const shake = still || s > 0 ? 0 : crack * 0.012;
			const seam = off.set(p.at.x * 1.6, (p.at.y - RUNE.y) * 0.5, 0.25).normalize().multiplyScalar(SEAM * open);
			p.group.position.copy(p.at).add(seam);
			p.group.position.x += Math.sin(clock * 47 + i * 2.1) * shake;
			p.group.position.y += Math.sin(clock * 53 + i * 1.3) * shake;
			p.group.quaternion.identity();
			if (out <= 0) return;
			p.group.position.addScaledVector(p.hang, out);
			if (!still) {
				// Each on its own slow way: rising a little, sidling out and back, and turning over.
				p.group.position.x += Math.sin(s * 0.9 + i * 2.3) * 0.13 * out;
				p.group.position.y += (Math.sin(s * 1.2 + i * 1.7) * 0.12 + Math.min(1, s / 5) * 0.16) * out;
				p.group.position.z += Math.cos(s * 0.8 + i * 1.9) * 0.1 * out;
			}
			drift.setFromAxisAngle(p.spin, still ? 0 : (i % 2 ? -1 : 1) * (0.2 + (i % 3) * 0.05) * s);
			p.group.quaternion.slerpQuaternions(IDENTITY, p.turn, out).multiply(drift);
			// Last out, first down.
			const fall = clamp01((ms - DROP.from - ((pieces.length - 1 - i) / (pieces.length - 1)) * DROP.spread) / DROP.ms);
			if (fall <= 0) return;
			const rest = off.copy(p.at).add(p.rest);
			const from = p.group.position;
			from.set(from.x + (rest.x - from.x) * fall, from.y + (rest.y - from.y) * fall * fall, from.z + (rest.z - from.z) * fall);
			p.group.quaternion.slerp(p.lie, fall);
		});
		// White-hot as it opens, cooling to the stone's own colour once it is down.
		const heat = clamp01(crack * 1.5) * (1 - 0.35 * clamp01(s / 3)) * (1 - smooth((ms - DROP.from) / 1400));
		core.color.setScalar(0.6 + heat);
		core.opacity = Math.min(1, heat * 1.6);
		for (const { hot } of pieces) hot.visible = heat > 0;
	}

	return {
		group,
		animate(realDt, ready, breakMs, lit, still = false) {
			clock += realDt;
			if (!still) time.value += realDt;
			way.visible = !!lit && lit.glow > 0.01;
			if (way.visible && lit) {
				// A slow pulse, well under the flash limit.
				wayMat.opacity = lit.glow * (0.6 + Math.sin(clock * 2.4) * 0.15);
				behind.opacity = lit.glow * (0.85 + Math.sin(clock * 2.4) * 0.1);
				barMat.opacity = Math.min(1, lit.glow * 1.6);
				for (const rail of rails) {
					const len = Math.max(0.001, (rail.userData.length as number) * lit.run);
					rail.scale.set(0.12, 0.03, len);
					rail.position.z = WAY_FROM + len / 2;
				}
				if (face) face.visible = lit.run >= 1;
			}
			const warming = unseen > 0;
			if (warming) unseen--;
			const broken = breakMs !== null && breakMs >= BEATS.crack;
			if (site?.stone && whole && stump) site.stone.geometry = broken ? stump : whole;
			if (site?.rune) site.rune.visible = breakMs === null || breakMs < BEATS.light;
			for (const p of pieces) {
				p.group.visible = broken || warming;
				if (!broken) p.group.position.set(0, -5, 0);
			}
			if (broken) pose(breakMs, still);
			const s = breakMs === null ? -1 : (breakMs - BEATS.light) / 1000;
			const spent = breakMs !== null && breakMs >= BEATS.end;
			bloom?.animate(s <= 0 ? 0 : spent ? 99 : still ? 99 * smooth(s / 3) : s * WAVE.speed, still ? 0 : clock);
			flock.mesh.visible = warming || (s > 0 && !spent && !still);
			if (flock.mesh.visible) flock.animate(s > 0 ? s : null);
			wave.visible = warming || (s > 0 && s < 3.4 && !still);
			front.uniforms.uReach!.value = s * WAVE.speed;
			const power = s > 0 && !spent ? 1 - smooth((s - 1) / 2.2) : 0;
			front.uniforms.uAmount!.value = 0.75 * power;
			const blows = power > 0 && !still;
			if (blows || blowing) waveGrass(group.getWorldPosition(centre), s * WAVE.speed, blows ? power : 0);
			blowing = blows;
			const seams = breakMs === null ? 0 : clamp01((breakMs - BEATS.crack) / 800);
			const swell = s <= 0 ? seams * 0.18 : (still ? smooth(s / 1.4) : 1 - Math.exp(-s * 7)) * (1 - 0.45 * smooth((s - 0.4) / 1.6));
			burst.visible = warming || (swell > 0 && !spent);
			light.uniforms.uAmount!.value = breakMs === null ? 0 : swell * (1 - smooth((breakMs - DROP.from) / 900));

			if (breakMs === null) {
				ring.visible = true;
				ring.scale.setScalar(1);
				glow.opacity = 0.9;
				ring.position.y = 0.9 + Math.sin(clock * 1.5) * 0.08;
				ring.rotation.z = clock * 0.4;
				glow.emissiveIntensity = ready ? 1.2 + Math.sin(clock * 4) * 0.4 : 0.35;
				return;
			}
			// The ring trembles and tightens, then flies apart with the stone.
			if (s < 0) {
				ring.visible = true;
				ring.position.y = 0.9 + (still ? 0 : Math.sin(clock * 40) * 0.03 * seams);
				ring.scale.setScalar(1 - 0.25 * seams);
				glow.emissiveIntensity = 1.4 + seams * 1.5;
			} else {
				ring.visible = s < 0.6;
				ring.scale.setScalar(0.75 + s * 4);
				glow.opacity = Math.max(0, 0.9 - s * 1.5);
			}
		},
		dispose() {
			if (site?.stone && whole) site.stone.geometry = whole;
			for (const g of owned) g.dispose();
			bloom?.dispose();
			flock.dispose();
			glow.dispose();
			light.dispose();
			front.dispose();
			core.dispose();
			card.dispose();
			ground.dispose();
			wayMat.dispose();
			barMat.dispose();
			behind.dispose();
			wayGeometry.dispose();
			torus.dispose();
		},
	};
}
