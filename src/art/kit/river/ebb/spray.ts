import type { Rng } from '@core/rng';
import { type BufferGeometry, Color, DynamicDrawUsage, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, OctahedronGeometry, Quaternion, Vector3 } from 'three';
import { lumpy } from '../../parts';

/** Water thrown into the air: hard bright drops that fly and fall, and puffs of spume that swell and thin away. */
export interface Spray {
	group: Group;
	/** One drop from `at`, thrown at `v` metres a second, `size` metres across. */
	drop(at: Vector3, v: Vector3, size: number): void;
	/** A ball of spume from `at`, drifting at `v`. */
	puff(at: Vector3, v: Vector3, size: number, life: number): void;
	/** `floor`: where drops come down. */
	update(dt: number, floor: (x: number, z: number) => number): void;
	/** 1 for all of it, down to 0 for none. */
	setShare(share: number): void;
	clear(): void;
	readonly count: number;
	dispose(): void;
}

const DROPS = 420;
const PUFFS = 220;

interface Bit {
	at: Vector3;
	v: Vector3;
	size: number;
	age: number;
	life: number;
	spin: number;
}
const bits = (n: number): Bit[] => Array.from({ length: n }, () => ({ at: new Vector3(), v: new Vector3(), size: 0, age: 1, life: 0, spin: 0 }));

export function createSpray(rng: Rng): Spray {
	const group = new Group();
	group.name = 'ebb:spray';
	const dropMaterial = new MeshLambertMaterial({ color: 0xe4f6f4, emissive: 0x3c6a70, flatShading: true });
	const puffMaterial = new MeshLambertMaterial({ color: 0xd6f2f6, emissive: 0x3e6670, flatShading: true });
	const make = (g: BufferGeometry, m: MeshLambertMaterial, n: number, name: string) => {
		const mesh = new InstancedMesh(g, m, n);
		mesh.name = name;
		mesh.instanceMatrix.setUsage(DynamicDrawUsage);
		mesh.frustumCulled = false;
		mesh.userData.noCutaway = true;
		for (let i = 0; i < n; i++) mesh.setColorAt(i, new Color().setScalar(rng.range(0.82, 1)));
		mesh.count = 0;
		group.add(mesh);
		return mesh;
	};
	const drops = { mesh: make(new OctahedronGeometry(0.5, 0), dropMaterial, DROPS, 'ebb:drops'), all: bits(DROPS), next: 0, live: 0 };
	const puffs = { mesh: make(lumpy(new IcosahedronGeometry(0.5, 1), 0.28, 7), puffMaterial, PUFFS, 'ebb:puffs'), all: bits(PUFFS), next: 0, live: 0 };
	let share = 1;
	const m = new Matrix4();
	const q = new Quaternion();
	const scale = new Vector3();
	const axis = new Vector3(0.4, 0.8, 0.45).normalize();
	const up = new Vector3(0, 1, 0);
	const along = new Vector3();
	const take = (from: typeof drops, at: Vector3, v: Vector3, size: number, life: number) => {
		if (share < 1 && rng.next() > share) return;
		const b = from.all[from.next]!;
		from.next = (from.next + 1) % from.all.length;
		b.at.copy(at);
		b.v.copy(v);
		b.size = size;
		b.age = 0;
		b.life = life;
		b.spin = rng.range(-4, 4);
	};
	const spray: Spray = {
		group,
		drop: (at, v, size) => take(drops, at, v, size, 2.2),
		puff: (at, v, size, life) => take(puffs, at, v, size, life),
		update(dt, floor) {
			let n = 0;
			for (const b of drops.all) {
				if (b.age >= b.life) continue;
				b.age += dt;
				b.v.y -= 13 * dt;
				b.at.addScaledVector(b.v, dt);
				if (b.at.y < floor(b.at.x, b.at.z)) {
					b.age = b.life;
					continue;
				}
				// Drawn out along the way it flies.
				const speed = b.v.length();
				q.setFromUnitVectors(up, along.copy(b.v).divideScalar(speed || 1));
				const thin = b.size * Math.min(1, (b.life - b.age) * 5);
				drops.mesh.setMatrixAt(n++, m.compose(b.at, q, scale.set(thin, thin * (1 + Math.min(2.2, speed * 0.2)), thin)));
			}
			drops.mesh.count = n;
			drops.live = n;
			if (n) drops.mesh.instanceMatrix.needsUpdate = true;
			n = 0;
			for (const b of puffs.all) {
				if (b.age >= b.life) continue;
				b.age += dt;
				if (b.age >= b.life) continue;
				b.v.multiplyScalar(Math.max(0, 1 - 2.2 * dt));
				b.v.y -= 1.6 * dt;
				b.at.addScaledVector(b.v, dt);
				const k = b.age / b.life;
				// Up fast, then eaten away.
				const s = b.size * Math.min(1, k * 6) * (1 - k * k);
				puffs.mesh.setMatrixAt(n++, m.compose(b.at, q.setFromAxisAngle(axis, b.spin * b.age), scale.set(s * 1.25, s * 0.75, s)));
			}
			puffs.mesh.count = n;
			puffs.live = n;
			if (n) puffs.mesh.instanceMatrix.needsUpdate = true;
		},
		setShare: (to) => void (share = to),
		clear() {
			for (const set of [drops, puffs]) {
				for (const b of set.all) b.age = b.life;
				set.mesh.count = set.live = 0;
			}
		},
		get count() {
			return drops.live + puffs.live;
		},
		dispose() {
			for (const { mesh } of [drops, puffs]) {
				mesh.geometry.dispose();
				mesh.dispose();
			}
			dropMaterial.dispose();
			puffMaterial.dispose();
		},
	};
	return spray;
}
