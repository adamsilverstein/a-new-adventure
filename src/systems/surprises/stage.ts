import type { GameContext } from '@core/context';
import { clearNow } from '@core/in-the-clear';
import { Rng } from '@core/rng';
import { CircleGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, RingGeometry, Shape, ShapeGeometry, Vector3 } from 'three';

type Point = { x: number; z: number };

/** What an ambush looks like (#588), apart from the doors, the grass and the enemies, which belong to world/ and enemies/. */
export interface Stage {
	/** Reduced motion is on: only the eyes and the dimming. */
	readonly still: boolean;
	/** Have everything ready in a room it may happen in, so nothing is first drawn as it springs. */
	ready(): void;
	dim(on: boolean): void;
	/** Eyes light up in the hedge at these places, looking at the heir. An empty list puts them out. */
	eyes(at: readonly Point[]): void;
	/** The picture as it is now. `eyes`: would a pair in the hedge here be well inside it, and not behind the HUD? `body`: would someone standing here, from feet to head? */
	view(): { eyes(at: Point): boolean; body(at: Point): boolean };
	/** Something breaks through the hedge `from` here towards `to`. */
	burst(from: Point, to: Point): void;
	/** A flock bursts out of the trees round the heir, low over the clearing and away, or comes back to them. */
	birds(way: 'away' | 'back', heir: Point, room: { width: number; depth: number }): void;
	/** Once a frame, `dt` in game time: it stops with the game. */
	frame(dt: number): void;
	/** Put it all away at once. */
	clear(): void;
	stats(): { eyes: number; birds: number; leaves: number; dim: boolean };
}

const BIRDS = 34;
/** Seconds a flock is in the air, and the most any bird sets off after the first. Out, that is over before the first enemy lands, so no wing hides a wind-up. */
const FLIGHT = { away: 1.45, back: 1.9 };
const STRAGGLE = 0.35;
const PERCH = 2.6;
/** How far to either side of the heir they set off from: what the camera shows. */
const SIGHT = 8;
const LEAVES = 72;
const LEAVES_EACH = 22;
const LEAF_LIFE = 1.1;
const LEAF_COLOURS = [0x4d7a3a, 0x6f9a45, 0x33592f, 0x9aa84a].map((c) => new Color(c));
const EYES = 8;
const EYE_HEIGHT = 1.05;
/** Pixels an eye's glow needs clear round it. */
const EYE_ROOM = 8;
/** Where on someone's body to look for the HUD, metres up, and the pixels each needs round it: about half their width on a phone. */
const BODY = [0.1, 0.9, 1.7];
const BODY_ROOM = 12;
/** The part of the screen eyes may open in, from -1 to 1: off its edges, and above the controls and the captions. */
const SHOWN = { x: 0.92, top: 0.88, bottom: -0.55 };
/** Clear space round the heir on screen, metres: no wing covers them. Half a bird's span more, since it is its middle that is steered. */
const CLEAR = 1.5 + 0.6;
/** An eye's glow, metres across from its middle, and the share of that which is the eye itself. */
const GLOW = 0.62;
const IRIS = 0.24;

interface Bird {
	perch: Vector3;
	to: Vector3;
	bend: Vector3;
	wait: number;
	beat: number;
}
interface Leaf {
	at: Vector3;
	velocity: Vector3;
	turn: Euler;
	spin: Vector3;
	age: number;
}

const instanced = (geometry: ConstructorParameters<typeof InstancedMesh>[0], material: MeshBasicMaterial, max: number, name: string) => {
	const mesh = new InstancedMesh(geometry, material, max);
	mesh.name = name;
	mesh.instanceMatrix.setUsage(DynamicDrawUsage);
	mesh.frustumCulled = false;
	mesh.count = 0;
	mesh.userData.noCutaway = true;
	return mesh;
};

/** One wing with its half of the body, in the ground plane, beak towards +z. */
function wing(side: 1 | -1) {
	const s = new Shape();
	s.moveTo(0, 0.2);
	s.lineTo(side * 0.07, 0.08);
	s.lineTo(side * 0.36, 0.0);
	s.lineTo(side * 0.52, -0.14);
	s.lineTo(side * 0.24, -0.09);
	s.lineTo(side * 0.06, -0.08);
	s.lineTo(side * 0.07, -0.26);
	s.lineTo(0, -0.2);
	return new ShapeGeometry(s).rotateX(Math.PI / 2);
}

/** An almond of light with a soft edge, in its vertex colours. */
function eye() {
	const g = new RingGeometry(0.001, GLOW, 18, 12);
	const at = g.attributes.position!;
	const colours: number[] = [];
	for (let i = 0; i < at.count; i++) {
		const r = Math.hypot(at.getX(i), at.getY(i)) / GLOW;
		colours.push(1, 0.62, 0.16, r <= IRIS ? 1 : 0.4 * ((1 - r) / (1 - IRIS)) ** 2);
	}
	return g.setAttribute('color', new Float32BufferAttribute(colours, 4)).scale(1.15, 0.7, 1);
}

export function createStage(ctx: GameContext): Stage {
	const rng = new Rng(588);
	const group = new Group();
	group.name = 'surprise';
	const feather = new MeshBasicMaterial({ color: 0x1d1a26, side: DoubleSide });
	const wings = [1, -1].map((side) => instanced(wing(side as 1 | -1), feather, BIRDS, 'surprise:birds'));
	const leaves = instanced(new CircleGeometry(0.1, 5).scale(0.6, 1.3, 1), new MeshBasicMaterial({ side: DoubleSide }), LEAVES, 'surprise:leaves');
	for (let i = 0; i < LEAVES; i++) leaves.setColorAt(i, LEAF_COLOURS[i % LEAF_COLOURS.length]!);
	// Drawn over the leaves they look out of, and never dimmed by the light: they have to be found in a second.
	const glow = instanced(eye(), new MeshBasicMaterial({ vertexColors: true, toneMapped: false, depthTest: false, transparent: true, fog: false }), EYES * 2, 'surprise:eyes');
	glow.renderOrder = 20;
	const meshes = [...wings, leaves, glow];
	group.add(...meshes);
	ctx.scene.add(group);

	const veil = document.createElement('div');
	veil.className = 'surprise-dim';
	veil.setAttribute('aria-hidden', 'true');
	Object.assign(veil.style, { position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0', transition: 'opacity 700ms ease', background: 'radial-gradient(ellipse at center, transparent 38%, rgb(10 6 26 / 62%) 100%)' });
	ctx.overlay.prepend(veil);

	const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
	const flock: Bird[] = [];
	let flight: { way: 'away' | 'back'; t: number } | null = null;
	const loose: Leaf[] = [];
	let watching: { at: Point; blink: number }[] = [];
	let watched = 0;
	/** Frames left to draw everything once, out of sight. */
	let warm = 0;

	const m = new Matrix4();
	const q = new Quaternion();
	const flap = new Quaternion();
	const at = new Vector3();
	const next = new Vector3();
	const size = new Vector3();
	const heading = new Euler();
	const forward = new Vector3(0, 0, 1);
	const along = new Vector3();
	const view = new Vector3();
	const off = new Vector3();

	/** On the way from its perch to the sky, `k` from 0 to 1. */
	const place = (b: Bird, k: number, out: Vector3) => {
		const u = 1 - k;
		return out.set(0, 0, 0).addScaledVector(b.perch, u * u).addScaledVector(b.bend, 2 * u * k).addScaledVector(b.to, k * k);
	};

	/** Steer a point out of the way of the heir as the camera sees them. */
	function keepOff(p: Vector3): void {
		const heir = ctx.entities.player?.position;
		if (!heir) return;
		ctx.camera.getWorldDirection(view);
		off.set(p.x - heir.x, p.y - 0.8, p.z - heir.z);
		off.addScaledVector(view, -off.dot(view));
		const far = off.length();
		if (far >= CLEAR) return;
		if (far < 1e-3) off.set(1, 0, 0);
		p.addScaledVector(off.normalize(), CLEAR - far);
	}

	function drawBirds(dt: number): void {
		if (!flight) return;
		flight.t += dt;
		if (flight.t > FLIGHT[flight.way] + STRAGGLE) {
			flight = null;
			for (const w of wings) w.count = 0;
			return;
		}
		flock.forEach((b, i) => {
			const run = Math.max(0, Math.min(1, (flight!.t - b.wait) / FLIGHT[flight!.way]));
			const back = flight!.way === 'back';
			// Off with a clatter, or gliding in to land.
			const k = back ? (1 - run) ** 1.6 : run ** 1.35;
			place(b, k, at);
			place(b, Math.min(1, k + 0.02), next);
			keepOff(at);
			keepOff(next);
			along.subVectors(next, at).multiplyScalar(back ? -1 : 1);
			heading.set(-Math.atan2(along.y, Math.hypot(along.x, along.z)) * 0.5, Math.atan2(along.x, along.z), 0, 'YXZ');
			const gone = run <= 0 || run >= 1;
			size.setScalar(gone ? 0 : 1.15);
			const beat = Math.sin(flight!.t * b.beat + i) * (back && run > 0.55 ? 0.35 : 0.95);
			wings.forEach((w, side) => {
				q.setFromEuler(heading);
				q.multiply(flap.setFromAxisAngle(forward, side ? -beat : beat));
				w.setMatrixAt(i, m.compose(at, q, size));
			});
		});
		for (const w of wings) {
			w.count = flock.length;
			w.instanceMatrix.needsUpdate = true;
		}
	}

	function drawLeaves(dt: number): void {
		if (!loose.length) return;
		for (let i = loose.length - 1; i >= 0; i--) if ((loose[i]!.age += dt) > LEAF_LIFE) loose.splice(i, 1);
		loose.forEach((l, i) => {
			l.velocity.y -= 9 * dt;
			l.velocity.multiplyScalar(Math.max(0, 1 - 1.6 * dt));
			l.at.addScaledVector(l.velocity, dt);
			if (l.at.y < 0.03) l.at.y = 0.03;
			l.turn.x += l.spin.x * dt;
			l.turn.y += l.spin.y * dt;
			l.turn.z += l.spin.z * dt;
			size.setScalar(Math.min(1, (LEAF_LIFE - l.age) * 4));
			leaves.setMatrixAt(i, m.compose(l.at, q.setFromEuler(l.turn), size));
		});
		leaves.count = loose.length;
		leaves.instanceMatrix.needsUpdate = true;
	}

	function drawEyes(dt: number): void {
		if (!watching.length) return;
		watched += dt;
		const side = along.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion);
		watching.forEach((w, i) => {
			// They open slowly, and blink once.
			const open = Math.min(1, watched / 0.22) * (!motion?.matches && Math.abs(watched - w.blink) < 0.07 ? 0.1 : 1);
			for (const s of [-1, 1]) {
				at.set(w.at.x, EYE_HEIGHT, w.at.z).addScaledVector(side, s * 0.24);
				q.copy(ctx.camera.quaternion).multiply(flap.setFromAxisAngle(forward, s * 0.38));
				glow.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m.compose(at, q, size.set(1, open, 1)));
			}
		});
		glow.count = watching.length * 2;
		glow.instanceMatrix.needsUpdate = true;
	}

	const stage: Stage = {
		get still() {
			return motion?.matches ?? false;
		},
		ready() {
			warm = 2;
		},
		dim: (on) => void (veil.style.opacity = on ? '1' : '0'),
		eyes(spots) {
			watching = spots.slice(0, EYES).map((p) => ({ at: p, blink: rng.range(0.45, 0.7) }));
			watched = 0;
			if (!watching.length) glow.count = 0;
		},
		view() {
			const clear = clearNow(ctx.camera, ctx.overlay);
			return {
				eyes(p) {
					const { x, y } = at.set(p.x, EYE_HEIGHT, p.z).project(ctx.camera);
					return Math.abs(x) <= SHOWN.x && y <= SHOWN.top && y >= SHOWN.bottom && clear(p.x, EYE_HEIGHT, p.z, EYE_ROOM);
				},
				body: (p) => BODY.every((y) => clear(p.x, y, p.z, BODY_ROOM)),
			};
		},
		burst(from, to) {
			if (stage.still) return;
			const len = Math.hypot(to.x - from.x, to.z - from.z) || 1;
			for (let i = 0; i < LEAVES_EACH; i++) {
				if (loose.length >= LEAVES) loose.shift();
				const push = rng.range(1.5, 6);
				loose.push({
					at: new Vector3(from.x + rng.range(-0.6, 0.6), rng.range(0.3, 1.7), from.z + rng.range(-0.6, 0.6)),
					velocity: new Vector3(((to.x - from.x) / len) * push + rng.range(-1.6, 1.6), rng.range(1, 4.5), ((to.z - from.z) / len) * push + rng.range(-1.6, 1.6)),
					turn: new Euler(rng.next() * 6, rng.next() * 6, rng.next() * 6),
					spin: new Vector3(rng.range(-9, 9), rng.range(-9, 9), rng.range(-9, 9)),
					age: rng.next() * 0.25,
				});
			}
		},
		birds(way, heir, { width, depth }) {
			if (stage.still) return;
			flight = { way, t: 0 };
			flock.length = 0;
			const inside = (v: number, half: number) => Math.max(-half, Math.min(half, v));
			for (let i = 0; i < BIRDS; i++) {
				// Out of the trees on the three tall sides, a few to a tree.
				const side = i % 3;
				const t = Math.round(rng.range(-3, 3)) / 3 + rng.range(-0.06, 0.06);
				const x = side === 0 ? inside(heir.x + t * SIGHT, width / 2) : inside(heir.x + (side === 1 ? SIGHT : -SIGHT) * 1.25, width / 2);
				const z = side === 0 ? inside(heir.z - SIGHT * 1.2, depth / 2) : inside(heir.z + t * 5 - 2, depth / 2);
				const perch = new Vector3(x, PERCH + rng.range(-0.8, 0.4), z);
				// Past the heir at about head height, then up and out the far side.
				const swing = Math.atan2(heir.z - z, heir.x - x) + rng.range(-0.7, 0.7);
				flock.push({
					perch,
					bend: new Vector3(heir.x + rng.range(-3.5, 3.5), rng.range(1.6, 3.2), heir.z + rng.range(-3.5, 1.5)),
					to: new Vector3(heir.x + Math.cos(swing) * 14, rng.range(5, 8), heir.z + Math.sin(swing) * 11),
					wait: rng.next() * STRAGGLE,
					beat: rng.range(24, 32),
				});
			}
		},
		frame(dt) {
			if (warm > 0) {
				warm--;
				for (const mesh of meshes) {
					mesh.setMatrixAt(0, m.makeScale(0, 0, 0));
					mesh.instanceMatrix.needsUpdate = true;
					mesh.count = warm > 0 ? 1 : 0;
				}
			}
			drawBirds(dt);
			drawLeaves(dt);
			if (!loose.length && warm === 0) leaves.count = 0;
			drawEyes(dt);
		},
		clear() {
			flight = null;
			loose.length = 0;
			watching = [];
			for (const mesh of meshes) mesh.count = 0;
			stage.dim(false);
		},
		stats: () => ({ eyes: watching.length, birds: flight ? flock.length : 0, leaves: loose.length, dim: veil.style.opacity === '1' }),
	};
	return stage;
}
