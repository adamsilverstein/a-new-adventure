import type RAPIER from '@dimforge/rapier3d-compat';
import { shardGeometries } from '@art/loot';
import type { Rapier } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { Rng } from '@core/rng';
import type { Vec3 } from '@core/types';
import { Group, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import type { DebrisMaterial } from './recipes';

interface Piece {
	mesh: Mesh;
	body: RAPIER.RigidBody;
	age: number;
	life: number;
	size: number;
}

const PALETTE: Record<DebrisMaterial, number[]> = {
	pot: [0xc0794a, 0xa8613a, 0xd89060],
	crate: [0x9c7a4c, 0x7d5f38, 0xb89462],
	stone: [0x6a6378, 0x57516a, 0x837c90],
	bone: [0xe8e0cc, 0xb8ae98, 0x5a5050],
};

/**
 * Physical shards: Rapier dynamic bodies on Layer.debris that collide with
 * static geometry only (never the heir, enemies or each other), so they bounce
 * off floors and walls without getting in the way. Pooled and capped; each
 * shard shrinks out at the end of its life.
 */
export class Debris {
	readonly group = new Group();
	private pieces: Piece[] = [];
	private readonly geometries: Record<DebrisMaterial, BufferGeometry[]> = { pot: shardGeometries('pot'), crate: shardGeometries('crate'), stone: shardGeometries('stone'), bone: shardGeometries('bone') };
	private readonly materials = new Map<number, MeshStandardMaterial>();

	constructor(
		private readonly rapier: Rapier,
		private readonly world: RAPIER.World,
		private readonly rng: Rng,
		private readonly max = 90,
	) {
		this.group.name = 'juice:debris';
		for (const colours of Object.values(PALETTE)) for (const c of colours) this.material(c);
	}

	/** One mesh per material, for shader warm-up so the first smash doesn't hitch on a compile. */
	warmupMeshes(): Mesh[] {
		return [...this.materials.values()].map((m) => new Mesh(this.geometries.pot[0], m));
	}

	get count(): number {
		return this.pieces.length;
	}

	/** Burst `count` shards from `at`, biased along `direction` (XZ) and upwards. */
	burst(at: Vec3, direction: Vec3, count: number, speed: number, material: DebrisMaterial): void {
		const { rng } = this;
		const dirLen = Math.hypot(direction.x, direction.z) || 1;
		const dx = direction.x / dirLen;
		const dz = direction.z / dirLen;
		const colours = PALETTE[material];
		for (let i = 0; i < count; i++) {
			while (this.pieces.length >= this.max) this.remove(this.pieces[0]!);
			const size = rng.range(0.14, 0.3) * (material === 'stone' ? 1.4 : 1);
			// Half fly along the hit, the rest scatter, so a smash reads as "knocked that way".
			const a = rng.range(0, Math.PI * 2);
			const along = rng.next() < 0.6 ? rng.range(0.6, 1.1) : 0;
			const vx = (Math.cos(a) * rng.range(0.3, 1) + dx * along * 1.4) * speed;
			const vz = (Math.sin(a) * rng.range(0.3, 1) + dz * along * 1.4) * speed;
			const vy = rng.range(0.5, 1.1) * speed;
			const y = Math.max(at.y, 0.3) + rng.range(0, 0.3);
			const desc = this.rapier.RigidBodyDesc.dynamic()
				.setTranslation(at.x + rng.range(-0.15, 0.15), y, at.z + rng.range(-0.15, 0.15))
				.setLinvel(vx, vy, vz)
				.setAngvel({ x: rng.range(-14, 14), y: rng.range(-14, 14), z: rng.range(-14, 14) })
				.setLinearDamping(0.3)
				.setAngularDamping(0.8)
				.setCanSleep(true);
			const body = this.world.createRigidBody(desc);
			const collider = this.rapier.ColliderDesc.cuboid(size / 2, size / 3, size / 2)
				.setRestitution(0.35)
				.setFriction(0.9)
				.setDensity(0.6)
				.setCollisionGroups(groups(Layer.debris, Layer.static));
			this.world.createCollider(collider, body);
			const mesh = new Mesh(rng.pick(this.geometries[material]), this.material(rng.pick(colours)));
			mesh.castShadow = true;
			mesh.scale.setScalar(size);
			this.group.add(mesh);
			this.pieces.push({ mesh, body, age: 0, life: rng.range(1.8, 2.8), size });
		}
		this.sync(0);
	}

	/** Age shards by `dt` and copy body transforms onto meshes. dt = 0 just syncs (e.g. during hit-stop). */
	sync(dt: number): void {
		for (let i = this.pieces.length - 1; i >= 0; i--) {
			const p = this.pieces[i]!;
			p.age += dt;
			if (p.age >= p.life || p.body.translation().y < -10) {
				this.remove(p);
				continue;
			}
			const t = p.body.translation();
			const r = p.body.rotation();
			p.mesh.position.set(t.x, t.y, t.z);
			p.mesh.quaternion.set(r.x, r.y, r.z, r.w);
			const fade = Math.min(1, (p.life - p.age) / 0.35);
			p.mesh.scale.setScalar(p.size * fade);
		}
	}

	clear(): void {
		while (this.pieces.length > 0) this.remove(this.pieces[0]!);
	}

	dispose(): void {
		this.clear();
		for (const g of Object.values(this.geometries).flat()) g.dispose();
		for (const m of this.materials.values()) m.dispose();
	}

	private remove(p: Piece): void {
		this.world.removeRigidBody(p.body);
		this.group.remove(p.mesh);
		const i = this.pieces.indexOf(p);
		if (i >= 0) this.pieces.splice(i, 1);
	}

	private material(colour: number): MeshStandardMaterial {
		let m = this.materials.get(colour);
		if (!m) {
			m = new MeshStandardMaterial({ color: colour, roughness: 0.85, flatShading: true });
			this.materials.set(colour, m);
		}
		return m;
	}
}
