import type { GameContext, GameSystem } from '@core/context';
import type { PlayerHandle } from '@core/entities';
import type { Vec3 } from '@core/types';
import { CapsuleGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three';

/**
 * player/ (#2): the heir controller - move, dash, attack, smash, interact.
 * STUB: kinematic capsule, no physics body, instant dash, radial attack.
 */
export function createPlayerSystem(): GameSystem {
	let ctx: GameContext;
	const SPEED = 6;
	const DASH_SPEED = 18;
	const DASH_TIME = 0.15;
	let dashLeft = 0;

	const mesh = new Mesh(new CapsuleGeometry(0.4, 0.9, 6, 12), new MeshStandardMaterial({ color: 0xc8503c }));
	mesh.name = 'heir';
	mesh.castShadow = true;
	mesh.position.set(0, 0.85, 0);

	const handle: PlayerHandle = {
		object: mesh,
		position: mesh.position,
		facing: new Vector3(0, 0, 1),
		velocity: new Vector3(),
		dashing: false,
		controllable: false,
		teleport(to: Vec3) {
			mesh.position.set(to.x, 0.85, to.z);
			handle.velocity.set(0, 0, 0);
		},
		applyImpulse(impulse: Vec3) {
			handle.velocity.add(new Vector3(impulse.x, 0, impulse.z));
		},
	};

	const pos = (): Vec3 => ({ x: mesh.position.x, y: mesh.position.y, z: mesh.position.z });

	return {
		id: 'player',
		init(c) {
			ctx = c;
			c.scene.add(mesh);
			c.entities.player = handle;
			c.entities.damageables.add({
				id: 'player',
				team: 'player',
				kind: 'player',
				subkind: 'heir',
				get roomId() {
					return c.entities.currentRoomId ?? '';
				},
				radius: 0.45,
				maxHealth: c.run.maxHearts,
				health: c.run.maxHearts,
				position: pos,
				onHit: (hit) => handle.applyImpulse({ x: hit.direction.x * hit.knockback, y: 0, z: hit.direction.z * hit.knockback }),
				onDeath: () => {
					handle.controllable = false;
				},
			});
			c.bus.on('run:started', () => {
				handle.controllable = true;
				mesh.visible = true;
			});
			c.bus.on('room:entered', ({ spawn, roomId }) => {
				handle.teleport(spawn);
				c.bus.emit('player:spawned', { position: pos(), roomId });
			});
		},
		update(dt) {
			if (!handle.controllable) return;
			const { input, bus } = ctx;
			const move = input.move();
			if (move.x !== 0 || move.y !== 0) handle.facing.set(move.x, 0, move.y).normalize();

			if (input.pressed('dash') && dashLeft <= 0) {
				dashLeft = DASH_TIME;
				bus.emit('player:dash', { from: pos(), direction: { x: handle.facing.x, y: 0, z: handle.facing.z } });
			}
			if (dashLeft > 0) {
				dashLeft -= dt;
				handle.dashing = true;
				mesh.position.addScaledVector(handle.facing, DASH_SPEED * dt);
				if (dashLeft <= 0) {
					handle.dashing = false;
					bus.emit('player:dash-ended', { position: pos() });
				}
			} else {
				mesh.position.x += move.x * SPEED * dt;
				mesh.position.z += move.y * SPEED * dt;
			}
			// Knockback decays quickly.
			mesh.position.addScaledVector(handle.velocity, dt);
			handle.velocity.multiplyScalar(Math.max(0, 1 - 10 * dt));

			if (input.pressed('attack')) {
				const f = handle.facing;
				bus.emit('player:attack', {
					origin: { x: mesh.position.x + f.x * 0.8, y: 0.5, z: mesh.position.z + f.z * 0.8 },
					direction: { x: f.x, y: 0, z: f.z },
					radius: 1,
					damage: 1,
					knockback: 6,
				});
			}

			if (input.pressed('interact')) {
				const here = mesh.position;
				const target = ctx.entities.interactables
					.all()
					.filter((i) => i.enabled())
					.map((i) => ({ i, d: Math.hypot(i.position().x - here.x, i.position().z - here.z) }))
					.filter(({ i, d }) => d <= i.radius)
					.sort((a, b) => a.d - b.d)[0]?.i;
				bus.emit('player:interact', { position: pos(), targetId: target?.id ?? null });
				target?.interact();
			}
		},
	};
}
