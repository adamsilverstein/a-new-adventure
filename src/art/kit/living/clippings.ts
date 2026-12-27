import { atmosphereKey, joinAtmosphere } from '../../look/atmosphere';
import { BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Euler, Float32BufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import type { Rng } from '@core/rng';
import { litAsGround } from './grass';

/** Blades in the air at once. A burst past this takes the oldest ones back. */
const MAX = 200;
const GRAVITY = 7;
const LIFE = 1.25;
/** Frames a new room draws one blade at no size, so the first swing through grass builds no shader. Three draws shadows with the lights of the frame before, so one is too few. */
const WARM_FRAMES = 4;

interface Clipping {
	at: Vector3;
	velocity: Vector3;
	spin: Vector3;
	turn: Euler;
	size: number;
	age: number;
}

/**
 * Cut blades: thrown up where a sword or a dash goes through grass, they
 * tumble, drag in the air and settle. One instanced draw, none while empty.
 */
export class Clippings {
	readonly mesh: InstancedMesh;
	private readonly live: Clipping[] = [];
	private next = 0;
	private still = false;
	private warm = WARM_FRAMES;
	private readonly m = new Matrix4();
	private readonly q = new Quaternion();
	private readonly s = new Vector3();

	constructor(private readonly rng: Rng) {
		const g = new BufferGeometry();
		// A blade creased down its middle, about a hand long.
		g.setAttribute('position', new Float32BufferAttribute([-0.024, 0, 0, 0.024, 0, 0, 0.016, 0.012, 0.09, -0.024, 0, 0, 0.016, 0.012, 0.09, -0.016, 0.012, 0.09, -0.016, 0.012, 0.09, 0.016, 0.012, 0.09, 0, 0, 0.19], 3));
		const material = new MeshLambertMaterial({ side: DoubleSide });
		material.name = 'art:clippings';
		material.onBeforeCompile = (shader) => {
			joinAtmosphere(material, shader);
			litAsGround(shader);
		};
		material.customProgramCacheKey = () => `ana-clippings:${atmosphereKey(material)}`;
		this.mesh = new InstancedMesh(g, material, MAX);
		this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		this.mesh.setColorAt(0, new Color(0xffffff));
		this.mesh.name = 'living:clippings';
		this.mesh.frustumCulled = false;
		this.mesh.count = 0;
		this.mesh.visible = false;
		this.mesh.userData.noCutaway = true;
	}

	get count(): number {
		return this.live.length;
	}

	/** With reduced motion on, nothing flies: what is in the air goes, and no more is thrown. */
	setStill(still: boolean): void {
		this.still = still;
		if (still) this.clear();
	}

	/** Drop every blade, for a new room. */
	clear(): void {
		this.live.length = 0;
		this.warm = WARM_FRAMES;
		this.mesh.count = 0;
		this.mesh.visible = false;
	}

	/** Throw one blade up at a point, along `dx`, `dz`. */
	throw(x: number, z: number, dx: number, dz: number, colour: Color): void {
		if (this.still) return;
		const r = this.rng;
		const c: Clipping = {
			at: new Vector3(x + r.range(-0.12, 0.12), 0.12 + r.next() * 0.12, z + r.range(-0.12, 0.12)),
			velocity: new Vector3(dx * r.range(0.8, 2.6) + r.range(-0.9, 0.9), r.range(1.8, 3.8), dz * r.range(0.8, 2.6) + r.range(-0.9, 0.9)),
			spin: new Vector3(r.range(-9, 9), r.range(-6, 6), r.range(-9, 9)),
			turn: new Euler(r.next() * 6, r.next() * 6, r.next() * 6),
			size: r.range(1, 1.7),
			age: 0,
		};
		const i = this.live.length < MAX ? this.live.length : this.next++ % MAX;
		this.live[i] = c;
		this.mesh.setColorAt(i, colour);
		this.mesh.instanceColor!.needsUpdate = true;
	}

	update(dt: number): void {
		const warm = this.warm > 0;
		if (warm) this.warm--;
		if (!this.live.length) {
			if (warm) {
				this.mesh.setMatrixAt(0, this.m.makeScale(0, 0, 0));
				this.mesh.instanceMatrix.needsUpdate = true;
			}
			this.mesh.count = warm ? 1 : 0;
			this.mesh.visible = warm;
			return;
		}
		for (const c of this.live) {
			c.age += dt;
			if (c.at.y <= 0.02 && c.velocity.y < 0) {
				// Down: it lies where it fell.
				c.at.y = 0.02;
				c.velocity.set(0, 0, 0);
				c.spin.set(0, 0, 0);
				c.turn.x = c.turn.z = 0;
			} else {
				const drag = Math.exp(-2.6 * dt);
				c.velocity.multiplyScalar(drag);
				c.velocity.y -= GRAVITY * dt;
				c.at.addScaledVector(c.velocity, dt);
				c.turn.x += c.spin.x * dt;
				c.turn.y += c.spin.y * dt;
				c.turn.z += c.spin.z * dt;
			}
		}
		// Spent blades swap out with the last, colour and all.
		for (let i = this.live.length - 1; i >= 0; i--) {
			if (this.live[i]!.age < LIFE) continue;
			const last = this.live.length - 1;
			if (i !== last) {
				this.live[i] = this.live[last]!;
				const colours = this.mesh.instanceColor!.array;
				for (let k = 0; k < 3; k++) colours[i * 3 + k] = colours[last * 3 + k]!;
				this.mesh.instanceColor!.needsUpdate = true;
			}
			this.live.pop();
		}
		this.live.forEach((c, i) => {
			const k = c.size * Math.min(1, (LIFE - c.age) / 0.35);
			this.mesh.setMatrixAt(i, this.m.compose(c.at, this.q.setFromEuler(c.turn), this.s.setScalar(k)));
		});
		this.mesh.count = this.live.length;
		this.mesh.visible = this.live.length > 0;
		this.mesh.instanceMatrix.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		(this.mesh.material as MeshLambertMaterial).dispose();
		this.mesh.dispose();
	}
}
