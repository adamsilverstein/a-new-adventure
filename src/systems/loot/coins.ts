import type RAPIER from '@dimforge/rapier3d-compat';
import { coinGeometry } from '@art/loot';
import type { GameContext } from '@core/context';
import type { PlayerHandle } from '@core/entities';
import { groups, Layer } from '@core/physics';
import type { Rng } from '@core/rng';
import type { Vec3 } from '@core/types';
import { type BufferGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { inMagnetRange, pullStep, sprayVelocity, throwVelocity, type Pull } from './rules';
import { LOST_BELOW_Y, MAGNET, SPRAY } from './tuning';

interface Coin {
	dropId: string;
	/** The river's own, lying on its bed only until it comes back (#717). */
	river: boolean;
	value: number;
	mesh: Mesh;
	/** Loose coins bounce as Rapier balls; pulled coins fly on rails and have no body. */
	body: RAPIER.RigidBody | null;
	pull: Pull | null;
	age: number;
	settle: number;
	spin: number;
}

export interface SpawnOptions {
	direction?: Vec3 | null;
	/** Seconds before the magnet may take these coins. */
	settle?: number;
	speedScale?: number;
	/** Throw them to land about here, instead of the usual spray. */
	to?: { x: number; z: number };
	/** They are the river's: it takes back what the heir leaves on its bed. */
	river?: boolean;
}

/** A stretch of ground, room-local metres. */
export interface Stretch {
	x0: number;
	x1: number;
	z0: number;
	z1: number;
}

const inside = (p: { x: number; z: number }, { x0, x1, z0, z1 }: Stretch) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;

/** Coin radius by denomination: bigger coins read as worth more without relying on hue. */
const coinRadius = (value: number) => (value >= 50 ? 0.26 : value >= 10 ? 0.21 : value >= 5 ? 0.17 : 0.13);

/**
 * The coins lying in the current room: sprayed as physics balls on
 * `Layer.pickup` (they hit static geometry only), then magnet-pulled into the
 * heir and collected.
 */
export class CoinField {
	readonly group = new Group();
	private coins: Coin[] = [];
	private readonly geometries = new Map<number, BufferGeometry>();
	private readonly material = new MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a4a00, emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.35, flatShading: true });
	private readonly heirCentre = { x: 0, y: 0, z: 0 };
	/** Magnet radius multiplier from `HeirMods` (magic:changed). */
	magnetScale = 1;

	constructor(
		private readonly ctx: GameContext,
		private readonly rng: Rng,
		private readonly onPicked: (dropId: string, value: number, position: Vec3) => void,
	) {
		this.group.name = 'loot:coins';
	}

	get count(): number {
		return this.coins.length;
	}

	/** Value lying loose or in flight. */
	get value(): number {
		return this.coins.reduce((sum, c) => sum + c.value, 0);
	}

	/** Value of the river's own coins on this stretch, which nobody has until they pick them up. */
	riverValue(bed: Stretch): number {
		return this.coins.reduce((sum, c) => (c.river && c.body && inside(c.body.translation(), bed) ? sum + c.value : sum), 0);
	}

	spawn(dropId: string, origin: Vec3, values: number[], opts: SpawnOptions = {}): Vec3[] {
		const { rapier, world } = this.ctx.physics;
		const out: Vec3[] = [];
		for (const value of values) {
			const p = { x: origin.x, y: Math.max(origin.y, SPRAY.spawnHeight), z: origin.z };
			const v = opts.to ? throwVelocity(this.rng, p, opts.to) : sprayVelocity(this.rng, opts.direction ?? null, opts.speedScale);
			const body = world.createRigidBody(
				rapier.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setLinvel(v.x, v.y, v.z).lockRotations().setLinearDamping(0.6).setCcdEnabled(true),
			);
			world.createCollider(
				rapier.ColliderDesc.ball(SPRAY.radius).setRestitution(SPRAY.restitution).setFriction(SPRAY.friction).setCollisionGroups(groups(Layer.pickup, Layer.static)),
				body,
			);
			const mesh = new Mesh(this.geometry(value), this.material);
			mesh.name = 'loot:coin';
			mesh.position.set(p.x, p.y, p.z);
			// Upright disc spinning about world Y.
			mesh.rotation.order = 'YXZ';
			mesh.rotation.set(Math.PI / 2, this.rng.range(0, Math.PI), 0);
			this.group.add(mesh);
			this.coins.push({ dropId, river: opts.river ?? false, value, mesh, body, pull: null, age: 0, settle: opts.settle ?? MAGNET.settle, spin: this.rng.range(5, 9) });
			out.push(p);
		}
		return out;
	}

	update(dt: number, heir: PlayerHandle | null): void {
		const canCollect = !!heir && heir.controllable;
		if (heir) {
			this.heirCentre.x = heir.position.x;
			this.heirCentre.y = heir.position.y + MAGNET.bodyHeight;
			this.heirCentre.z = heir.position.z;
		}
		for (let i = this.coins.length - 1; i >= 0; i--) {
			const coin = this.coins[i];
			coin.age += dt;
			if (coin.body) {
				const t = coin.body.translation();
				const fell = t.y < LOST_BELOW_Y;
				if (canCollect && (fell || inMagnetRange(t, heir!.position, coin.age, coin.settle, this.magnetScale))) {
					coin.pull = { position: { x: t.x, y: t.y, z: t.z }, speed: MAGNET.startSpeed };
					this.removeBody(coin);
				} else if (fell) {
					// Nobody to fly to: park it on the lip so it isn't lost.
					coin.body.setTranslation({ x: t.x, y: SPRAY.spawnHeight, z: t.z }, true);
					coin.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
				}
			}
			if (coin.pull && canCollect) {
				const at = { ...coin.pull.position };
				if (pullStep(coin.pull, this.heirCentre, dt)) {
					this.remove(i);
					this.onPicked(coin.dropId, coin.value, at);
				}
			}
		}
	}

	/** Copy simulated positions to meshes and spin them, on real time so coins glint through hit-stop. */
	frame(realDt: number): void {
		for (const coin of this.coins) {
			const p = coin.body ? coin.body.translation() : coin.pull!.position;
			// Stand big coins on the floor: the ball is smaller than their rim.
			coin.mesh.position.set(p.x, p.y + (coin.body ? coinRadius(coin.value) - SPRAY.radius : 0) + (this.ctx.entities.ground?.(p.x, p.z) ?? 0), p.z);
			coin.mesh.rotation.y += coin.spin * realDt * (coin.pull ? 2.5 : 1);
		}
	}

	/**
	 * The river takes this stretch back: its own coins there are lost, and everyone else's drop out of the spray on the
	 * bank, where `washed` says. Those already flying to the heir are theirs.
	 */
	wash(stretch: Stretch, washed: ((at: { x: number; z: number }) => { x: number; z: number }) | null): void {
		for (let i = this.coins.length - 1; i >= 0; i--) {
			const coin = this.coins[i]!;
			const p = coin.body?.translation();
			if (!coin.body || !p || !inside(p, stretch)) continue;
			if (coin.river) this.remove(i);
			else if (washed) {
				const to = washed(p);
				coin.body.setTranslation({ x: to.x, y: SPRAY.spawnHeight * this.rng.range(1, 2.5), z: to.z }, true);
				// Never back towards the water.
				coin.body.setLinvel({ x: this.rng.range(-0.8, 0.8), y: 0, z: this.rng.range(0, 0.6) }, true);
			}
		}
	}

	/** Remove every coin and return their total value, so unbanked loot is never lost silently. */
	drain(): number {
		const value = this.value;
		this.clear();
		return value;
	}

	/** Remove every coin, e.g. when the room they lie in is unloaded. */
	clear(): void {
		for (let i = this.coins.length - 1; i >= 0; i--) this.remove(i);
	}

	dispose(): void {
		this.clear();
		for (const g of this.geometries.values()) g.dispose();
		this.material.dispose();
		this.group.removeFromParent();
	}

	private remove(index: number): void {
		const [coin] = this.coins.splice(index, 1);
		this.removeBody(coin);
		coin.mesh.removeFromParent();
	}

	private removeBody(coin: Coin): void {
		if (!coin.body) return;
		this.ctx.physics.world.removeRigidBody(coin.body);
		coin.body = null;
	}

	private geometry(value: number): BufferGeometry {
		const r = coinRadius(value);
		let g = this.geometries.get(r);
		if (!g) {
			g = coinGeometry(r);
			this.geometries.set(r, g);
		}
		return g;
	}
}
