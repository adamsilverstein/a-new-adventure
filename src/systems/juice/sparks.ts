import type { Rng } from '@core/rng';
import type { Vec3 } from '@core/types';
import { Color, InstancedMesh, Matrix4, MeshBasicMaterial, OctahedronGeometry, PointLight, Quaternion, Vector3 } from 'three';
import type { SparkKind } from './recipes';

interface Spark {
	p: Vector3;
	v: Vector3;
	age: number;
	life: number;
	size: number;
	gravity: number;
	drag: number;
	colour: Color;
	/** Pickup sparks home on a point (the heir) instead of falling. */
	home: Vector3 | null;
}

interface Style {
	colours: number[];
	speed: [number, number];
	up: [number, number];
	size: [number, number];
	life: [number, number];
	gravity: number;
	drag: number;
}

const STYLES: Record<SparkKind, Style> = {
	dust: { colours: [0xd8cdb8, 0xb8ad98, 0x9a9080], speed: [1, 3], up: [0.5, 2], size: [0.12, 0.22], life: [0.35, 0.6], gravity: -2, drag: 4 },
	hit: { colours: [0xffffff, 0xfff1c4, 0xffd27a], speed: [5, 10], up: [1, 4], size: [0.06, 0.11], life: [0.12, 0.25], gravity: -10, drag: 6 },
	gold: { colours: [0xffd54a, 0xffe98a, 0xfff6c8], speed: [1.5, 4], up: [3, 6], size: [0.05, 0.1], life: [0.4, 0.8], gravity: -12, drag: 1.5 },
	pickup: { colours: [0xffe36a, 0xffffff], speed: [1, 2.5], up: [1.5, 3], size: [0.05, 0.09], life: [0.25, 0.4], gravity: 0, drag: 5 },
	blood: { colours: [0xff5a5a, 0xffffff, 0xc23a3a], speed: [3, 7], up: [1, 3], size: [0.05, 0.1], life: [0.2, 0.35], gravity: -12, drag: 4 },
};

/**
 * Short-lived unlit particles in one InstancedMesh, animated on real time in
 * frame() so they keep flying through hit-stop: the freeze-frame reads as
 * "everything stopped except the burst". Plus one pooled point light for
 * impact flashes.
 */
export class Sparks {
	readonly mesh: InstancedMesh;
	readonly light = new PointLight(0xffe8c0, 0, 6, 2);
	private sparks: Spark[] = [];
	private flash = 0;
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly s = new Vector3();
	private readonly tmp = new Vector3();

	constructor(
		private readonly rng: Rng,
		private readonly max = 400,
	) {
		this.mesh = new InstancedMesh(new OctahedronGeometry(1, 0), new MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), max);
		this.mesh.name = 'juice:sparks';
		this.mesh.count = 0;
		this.mesh.frustumCulled = false;
		this.light.name = 'juice:flash';
		// Prime instanceColor so setColorAt has a buffer from the first frame.
		this.mesh.setColorAt(0, new Color(0xffffff));
	}

	get count(): number {
		return this.sparks.length;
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
			if (this.sparks.length >= this.max) this.sparks.shift();
			const a = rng.range(0, Math.PI * 2);
			const sp = rng.range(st.speed[0], st.speed[1]);
			const v = new Vector3(Math.cos(a) * sp, rng.range(st.up[0], st.up[1]), Math.sin(a) * sp);
			if (direction) v.add(this.tmp.set((direction.x / dl) * sp, 0, (direction.z / dl) * sp));
			this.sparks.push({
				p: new Vector3(at.x, Math.max(at.y, 0.2) + rng.range(0, 0.4), at.z),
				v,
				age: 0,
				life: rng.range(st.life[0], st.life[1]),
				size: rng.range(st.size[0], st.size[1]),
				gravity: st.gravity,
				drag: st.drag,
				colour: new Color(rng.pick(st.colours)),
				home,
			});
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

		let n = 0;
		for (let i = this.sparks.length - 1; i >= 0; i--) {
			const s = this.sparks[i]!;
			s.age += dt;
			if (s.age >= s.life) {
				this.sparks.splice(i, 1);
				continue;
			}
			if (s.home) {
				// Ease towards the heir's chest height: the coin's value "goes in".
				this.tmp.set(s.home.x, s.home.y + 0.9, s.home.z).sub(s.p).multiplyScalar(18 * dt);
				s.v.add(this.tmp);
			}
			s.v.y += s.gravity * dt;
			s.v.multiplyScalar(Math.exp(-s.drag * dt));
			s.p.addScaledVector(s.v, dt);
			if (s.p.y < 0.03) {
				s.p.y = 0.03;
				s.v.y *= -0.3;
			}
			const k = 1 - s.age / s.life;
			this.s.setScalar(s.size * (0.4 + 0.6 * k));
			this.m.compose(s.p, this.q, this.s);
			this.mesh.setMatrixAt(n, this.m);
			this.mesh.setColorAt(n, s.colour);
			n++;
		}
		this.mesh.count = n;
		this.mesh.instanceMatrix.needsUpdate = true;
		if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
	}

	clear(): void {
		this.sparks = [];
		this.mesh.count = 0;
		this.flash = 0;
		this.light.intensity = 0;
	}

	dispose(): void {
		this.clear();
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshBasicMaterial).dispose();
		this.mesh.dispose();
	}
}
