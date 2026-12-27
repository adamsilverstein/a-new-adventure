import type RAPIER from '@dimforge/rapier3d-compat';
import { shardGeometries } from '@art/loot';
import type { Rapier } from '@core/context';
import { groups, Layer } from '@core/physics';
import type { Rng } from '@core/rng';
import type { Vec3 } from '@core/types';
import { Color, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { DebrisMaterial } from './recipes';

interface Piece {
	body: RAPIER.RigidBody;
	collider: RAPIER.Collider;
	mesh: InstancedMesh;
	colour: Color;
	age: number;
	life: number;
	size: number;
}

const colours = (...hex: number[]) => hex.map((h) => new Color(h));

const PALETTE: Record<DebrisMaterial, Color[]> = {
	pot: colours(0xc0794a, 0xa8613a, 0xd89060),
	crate: colours(0x9c7a4c, 0x7d5f38, 0xb89462),
	stone: colours(0x6a6378, 0x57516a, 0x837c90),
	bone: colours(0xe8e0cc, 0xb8ae98, 0x5a5050),
};

/**
 * Physical shards: Rapier dynamic bodies on Layer.debris that collide with
 * static geometry only (never the heir, enemies or each other), so they bounce
 * off floors and walls without getting in the way. Each shard shrinks out at
 * the end of its life. The bodies are all made at the start and switched on
 * and off, and each shard shape is one instanced mesh, so a burst makes
 * nothing and a big fight's shards stay a few draw calls.
 */
export class Debris {
	readonly group = new Group();
	private readonly live: Piece[] = [];
	private readonly free: Piece[] = [];
	private readonly material = new MeshStandardMaterial({ roughness: 0.85, flatShading: true });
	private readonly meshes: Record<DebrisMaterial, InstancedMesh[]>;
	private readonly all: InstancedMesh[];
	private readonly m = new Matrix4();
	private readonly p = new Vector3();
	private readonly q = new Quaternion();
	private readonly s = new Vector3();
	private readonly spin = { x: 0, y: 0, z: 0 };

	constructor(
		rapier: Rapier,
		private readonly world: RAPIER.World,
		private readonly rng: Rng,
		private readonly max = 90,
	) {
		this.group.name = 'juice:debris';
		const shapes = (kind: DebrisMaterial) =>
			shardGeometries(kind).map((geometry) => {
				const mesh = new InstancedMesh(geometry, this.material, max);
				mesh.name = `juice:shard-${kind}`;
				mesh.castShadow = true;
				mesh.frustumCulled = false;
				mesh.setColorAt(0, PALETTE[kind][0]!);
				mesh.count = 0;
				mesh.visible = false;
				this.group.add(mesh);
				return mesh;
			});
		this.meshes = { pot: shapes('pot'), crate: shapes('crate'), stone: shapes('stone'), bone: shapes('bone') };
		this.all = Object.values(this.meshes).flat();
		for (let i = 0; i < max; i++) {
			const body = world.createRigidBody(rapier.RigidBodyDesc.dynamic().setLinearDamping(0.3).setAngularDamping(0.8).setCanSleep(true).setEnabled(false));
			const collider = world.createCollider(
				rapier.ColliderDesc.cuboid(0.1, 0.07, 0.1).setRestitution(0.35).setFriction(0.9).setDensity(0.6).setCollisionGroups(groups(Layer.debris, Layer.static)),
				body,
			);
			this.free.push({ body, collider, mesh: this.all[0]!, colour: PALETTE.pot[0]!, age: 0, life: 0, size: 0 });
		}
	}

	get count(): number {
		return this.live.length;
	}

	/** Burst `count` shards from `at`, biased along `direction` (XZ) and upwards. */
	burst(at: Vec3, direction: Vec3, count: number, speed: number, material: DebrisMaterial): void {
		const { rng } = this;
		const dirLen = Math.hypot(direction.x, direction.z) || 1;
		const dx = direction.x / dirLen;
		const dz = direction.z / dirLen;
		for (let i = 0; i < Math.min(count, this.max); i++) {
			if (this.free.length === 0) this.remove(0);
			const piece = this.free.pop()!;
			const { body } = piece;
			piece.size = rng.range(0.14, 0.3) * (material === 'stone' ? 1.4 : 1);
			// Half fly along the hit, the rest scatter, so a smash reads as "knocked that way".
			const a = rng.range(0, Math.PI * 2);
			const along = rng.next() < 0.6 ? rng.range(0.6, 1.1) : 0;
			body.setEnabled(true);
			body.setTranslation(this.p.set(at.x + rng.range(-0.15, 0.15), Math.max(at.y, 0.3) + rng.range(0, 0.3), at.z + rng.range(-0.15, 0.15)), true);
			body.setRotation(this.q.identity(), true);
			body.setLinvel(this.p.set((Math.cos(a) * rng.range(0.3, 1) + dx * along * 1.4) * speed, rng.range(0.5, 1.1) * speed, (Math.sin(a) * rng.range(0.3, 1) + dz * along * 1.4) * speed), true);
			this.spin.x = rng.range(-14, 14);
			this.spin.y = rng.range(-14, 14);
			this.spin.z = rng.range(-14, 14);
			body.setAngvel(this.spin, true);
			piece.collider.setHalfExtents(this.p.set(piece.size / 2, piece.size / 3, piece.size / 2));
			piece.mesh = rng.pick(this.meshes[material]);
			piece.colour = rng.pick(PALETTE[material]);
			piece.age = 0;
			piece.life = rng.range(1.8, 2.8);
			this.live.push(piece);
		}
		this.sync(0);
	}

	/** Age shards by `dt` and copy body transforms onto the instances. dt = 0 just syncs (e.g. during hit-stop). */
	sync(dt: number): void {
		for (const mesh of this.all) mesh.count = 0;
		for (let i = this.live.length - 1; i >= 0; i--) {
			const p = this.live[i]!;
			p.age += dt;
			const t = p.body.translation();
			if (p.age >= p.life || t.y < -10) {
				this.remove(i);
				continue;
			}
			const r = p.body.rotation();
			this.s.setScalar(p.size * Math.min(1, (p.life - p.age) / 0.35));
			this.m.compose(this.p.set(t.x, t.y, t.z), this.q.set(r.x, r.y, r.z, r.w), this.s);
			p.mesh.setMatrixAt(p.mesh.count, this.m);
			p.mesh.setColorAt(p.mesh.count++, p.colour);
		}
		for (const mesh of this.all) {
			mesh.visible = mesh.count > 0;
			if (!mesh.visible) continue;
			mesh.instanceMatrix.needsUpdate = true;
			mesh.instanceColor!.needsUpdate = true;
		}
	}

	/** Draw one shard of every shape too small to see: that builds the shader and its shadow's, and sends the models to the graphics card, before a fight. */
	warm(on: boolean): void {
		if (this.live.length > 0) return;
		for (const mesh of this.all) {
			mesh.setMatrixAt(0, this.m.makeScale(0, 0, 0));
			mesh.instanceMatrix.needsUpdate = true;
			mesh.count = on ? 1 : 0;
			mesh.visible = on;
		}
	}

	clear(): void {
		while (this.live.length > 0) this.remove(this.live.length - 1);
		for (const mesh of this.all) mesh.visible = false;
	}

	dispose(): void {
		this.clear();
		for (const p of this.free) this.world.removeRigidBody(p.body);
		this.free.length = 0;
		for (const mesh of this.all) {
			mesh.geometry.dispose();
			mesh.dispose();
		}
		this.material.dispose();
	}

	private remove(i: number): void {
		const [p] = this.live.splice(i, 1);
		p!.body.setEnabled(false);
		this.free.push(p!);
	}
}
