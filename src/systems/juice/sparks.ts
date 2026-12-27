import type { Rng } from '@core/rng';
import type { Vec3 } from '@core/types';
import { type BufferGeometry, Color, Float32BufferAttribute, IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, PointLight, Quaternion, Vector3 } from 'three';
import type { SparkKind } from './recipes';

/** One particle. The pool makes them all up front and reuses them. */
interface Spark {
	p: Vector3;
	v: Vector3;
	age: number;
	life: number;
	size: number;
	style: Style;
	colour: Color;
	turn: number;
	/** Pickup sparks home on a point (the heir) instead of falling. */
	home: Vector3 | null;
}

interface Style {
	/** `chip`: a faceted bead. `streak`: a splinter of light along its path. `puff`: a two-tone ball of dust that swells, then shrinks away. */
	shape: 'chip' | 'streak' | 'puff';
	colours: Color[];
	speed: [number, number];
	up: [number, number];
	size: [number, number];
	life: [number, number];
	gravity: number;
	drag: number;
}

const colours = (...hex: number[]) => hex.map((h) => new Color(h));

const STYLES: Record<SparkKind, Style> = {
	dust: { shape: 'puff', colours: colours(0xe6dac0, 0xd2c3a4, 0xbfae90), speed: [2.2, 5], up: [0.3, 1.4], size: [0.16, 0.3], life: [0.28, 0.46], gravity: 1, drag: 9 },
	earth: { shape: 'puff', colours: colours(0xc9ab7a, 0xae8f60, 0x927650), speed: [0.6, 1.8], up: [0.5, 1.3], size: [0.08, 0.17], life: [0.22, 0.4], gravity: -1, drag: 5 },
	hit: { shape: 'streak', colours: colours(0xffffff, 0xfff1c4, 0xffc24a), speed: [6, 13], up: [1, 5], size: [0.05, 0.08], life: [0.14, 0.28], gravity: -16, drag: 5 },
	gold: { shape: 'chip', colours: colours(0xffd54a, 0xffe98a, 0xfff6c8), speed: [1.5, 4], up: [3, 6], size: [0.05, 0.1], life: [0.4, 0.8], gravity: -12, drag: 1.5 },
	pickup: { shape: 'chip', colours: colours(0xffe36a, 0xffffff), speed: [1, 2.5], up: [1.5, 3], size: [0.05, 0.09], life: [0.25, 0.4], gravity: 0, drag: 5 },
	blood: { shape: 'streak', colours: colours(0xa82a2a, 0xffffff, 0x241a2c), speed: [5, 10], up: [1, 4], size: [0.05, 0.08], life: [0.18, 0.32], gravity: -14, drag: 4 },
};

/** Puffs change size this many times a second, like drawings shot on threes. */
const PUFF_RATE = 20;
/** Metres a streak stretches per metre a second. */
const STRETCH = 0.035;

/** A dust ball lit from above by its own colours: pale crown, dark skirt. */
function puffGeometry(): BufferGeometry {
	const g = new IcosahedronGeometry(1, 1);
	const pos = g.getAttribute('position');
	const col = new Float32Array(pos.count * 3);
	for (let i = 0; i < pos.count; i += 3) {
		const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
		const shade = y > 0.15 ? 1 : y > -0.35 ? 0.72 : 0.5;
		col.fill(shade, i * 3, i * 3 + 9);
	}
	g.setAttribute('color', new Float32BufferAttribute(col, 3));
	return g;
}

/**
 * Short-lived unlit particles, animated on real time in frame() so they keep flying through
 * hit-stop: the freeze-frame reads as "everything stopped except the burst". One InstancedMesh per
 * shape and a fixed pool, so a burst makes nothing. Plus one pooled point light for impact flashes.
 */
export class Sparks {
	/** Beads and streaks. */
	readonly mesh: InstancedMesh;
	readonly puffs: InstancedMesh;
	readonly light = new PointLight(0xffe8c0, 0, 6, 2);
	private readonly pool: Spark[];
	/** The first `live` of the pool are in the air. */
	private live = 0;
	private flash = 0;
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly s = new Vector3();
	private readonly tmp = new Vector3();

	constructor(
		private readonly rng: Rng,
		private readonly max = 400,
	) {
		this.mesh = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), max);
		this.mesh.name = 'juice:sparks';
		this.puffs = new InstancedMesh(puffGeometry(), new MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false, fog: false }), max);
		this.puffs.name = 'juice:puffs';
		for (const mesh of [this.mesh, this.puffs]) {
			mesh.count = 0;
			mesh.frustumCulled = false;
			// Prime instanceColor so setColorAt has a buffer from the first frame.
			mesh.setColorAt(0, new Color(0xffffff));
		}
		this.light.name = 'juice:flash';
		this.pool = Array.from({ length: max }, () => ({ p: new Vector3(), v: new Vector3(), age: 0, life: 1, size: 0, style: STYLES.hit, colour: STYLES.hit.colours[0]!, turn: 0, home: null }));
	}

	get count(): number {
		return this.live;
	}

	get flashIntensity(): number {
		return this.light.intensity;
	}

	/** Burst `count` sparks of `kind` at `at`, biased along `direction` if given. `home` makes them converge there. */
	burst(kind: SparkKind, at: Vec3, count: number, direction: Vec3 | null = null, home: Vector3 | null = null): void {
		const st = STYLES[kind];
		const { rng } = this;
		const dl = direction ? Math.hypot(direction.x, direction.z) || 1 : 1;
		for (let i = 0; i < count; i++) {
			// Full: the first in the pool gives way.
			const s = this.live < this.max ? this.pool[this.live++]! : this.pool[rng.int(0, this.max - 1)]!;
			const a = rng.range(0, Math.PI * 2);
			const sp = rng.range(st.speed[0], st.speed[1]);
			s.v.set(Math.cos(a) * sp, rng.range(st.up[0], st.up[1]), Math.sin(a) * sp);
			if (direction) {
				// A narrow spray along the blow for streaks; dust still billows all round.
				if (st.shape === 'streak') s.v.multiply(this.tmp.set(0.45, 1, 0.45));
				s.v.add(this.tmp.set((direction.x / dl) * sp, 0, (direction.z / dl) * sp));
			}
			s.p.set(at.x, Math.max(at.y, 0.2) + rng.range(0, 0.4), at.z);
			// Dust hugs the ground.
			if (st.shape === 'puff') s.p.y = rng.range(0.1, 0.35);
			s.age = 0;
			s.life = rng.range(st.life[0], st.life[1]);
			s.size = rng.range(st.size[0], st.size[1]);
			s.style = st;
			s.colour = rng.pick(st.colours);
			s.turn = a;
			s.home = home;
		}
	}

	/** Pop the flash light at `at`. Overlapping flashes keep the brightest. */
	pop(at: Vec3, intensity: number): void {
		if (intensity <= this.flash) return;
		this.flash = intensity;
		this.light.position.set(at.x, Math.max(at.y, 0) + 1.2, at.z);
	}

	update(dt: number): void {
		this.flash = Math.max(0, this.flash - dt * 14);
		this.light.intensity = this.flash * 8;

		let beads = 0;
		let puffs = 0;
		for (let i = this.live - 1; i >= 0; i--) {
			const s = this.pool[i]!;
			const st = s.style;
			s.age += dt;
			if (s.age >= s.life) {
				// Swap with the last one in the air.
				this.live--;
				this.pool[i] = this.pool[this.live]!;
				this.pool[this.live] = s;
				continue;
			}
			if (s.home) {
				// Ease towards the heir's chest height: the coin's value "goes in".
				this.tmp.set(s.home.x, s.home.y + 0.9, s.home.z).sub(s.p).multiplyScalar(18 * dt);
				s.v.add(this.tmp);
			}
			s.v.y += st.gravity * dt;
			s.v.multiplyScalar(Math.exp(-st.drag * dt));
			s.p.addScaledVector(s.v, dt);
			if (s.p.y < 0.03) {
				s.p.y = 0.03;
				s.v.y *= -0.3;
			}
			if (st.shape === 'puff') {
				const k = Math.floor(s.age * PUFF_RATE) / PUFF_RATE / s.life;
				// Full size by a quarter of its life, then eaten away.
				const size = k < 0.25 ? 0.55 + 1.8 * k : Math.sqrt(1 - (k - 0.25) / 0.75);
				this.s.set(s.size * size, s.size * size * 0.85, s.size * size);
				this.q.setFromAxisAngle(UP, s.turn);
				this.puffs.setMatrixAt(puffs, this.m.compose(s.p, this.q, this.s));
				this.puffs.setColorAt(puffs++, s.colour);
				continue;
			}
			const k = 1 - s.age / s.life;
			const r = s.size * (0.4 + 0.6 * k);
			if (st.shape === 'streak') {
				const speed = s.v.length();
				this.s.set(r * 0.55, r * 0.55, r + speed * STRETCH);
				this.q.setFromUnitVectors(AHEAD, this.tmp.copy(s.v).divideScalar(speed || 1));
			} else {
				this.s.setScalar(r);
				this.q.identity();
			}
			this.mesh.setMatrixAt(beads, this.m.compose(s.p, this.q, this.s));
			this.mesh.setColorAt(beads++, s.colour);
		}
		upload(this.mesh, beads);
		upload(this.puffs, puffs);
	}

	/** Draw one of each too small to see, so their shaders are built before a fight. */
	warm(on: boolean): void {
		if (this.live > 0) return;
		for (const mesh of [this.mesh, this.puffs]) {
			mesh.setMatrixAt(0, this.m.makeScale(0, 0, 0));
			mesh.instanceMatrix.needsUpdate = true;
			mesh.count = on ? 1 : 0;
		}
	}

	clear(): void {
		this.live = 0;
		this.mesh.count = this.puffs.count = 0;
		this.flash = 0;
		this.light.intensity = 0;
	}

	dispose(): void {
		this.clear();
		for (const mesh of [this.mesh, this.puffs]) {
			mesh.geometry.dispose();
			(mesh.material as MeshBasicMaterial).dispose();
			mesh.dispose();
		}
	}
}

const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(0, 0, 1);

/** Send only what is drawn, and nothing at all when a mesh is and was empty. */
function upload(mesh: InstancedMesh, count: number): void {
	if (count === 0 && mesh.count === 0) return;
	mesh.count = count;
	for (const [attribute, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) {
		attribute.clearUpdateRanges();
		attribute.addUpdateRange(0, count * size);
		attribute.needsUpdate = true;
	}
}
