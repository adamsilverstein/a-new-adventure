import type { GameContext, GameSystem } from '@core/context';
import type { Rng } from '@core/rng';
import type { RoomId } from '@core/types';
import { ROOMS } from '../world/rooms';
import { createBrain, staggerBrain, stepBrain, type Brain } from './ai';
import { blocksShot, buildObstacles, resolveCircle, type Obstacles } from './obstacles';
import { stepProjectiles, type Projectile } from './projectiles';
import { SPAWN_GRACE, TUNING, type EnemyKind } from './tuning';
import { createEnemyView, createShotView, type EnemyView, type ShotView } from './views';

/** Enemy body centre height, for event positions. */
const BODY_Y = 0.6;
const SHOT_Y = 1;

interface Enemy {
	id: string;
	/** `roomId:spawnId`, remembered for the run once killed. */
	spawnKey: string;
	roomId: RoomId;
	brain: Brain;
	view: EnemyView;
	unregister: () => void;
}

/**
 * enemies/ (#5): melee rusher and ranged caster AI, spawning from room data,
 * and enemy projectiles. Attacks are requests: `enemy:attack` for melee and
 * for a projectile touching the heir; combat/ decides whether they land.
 */
export function createEnemiesSystem(): GameSystem {
	let ctx: GameContext;
	let rng: Rng;
	let obstacles: Obstacles | null = null;
	const enemies = new Map<string, Enemy>();
	/** Death pops still animating after the enemy left the simulation. */
	const dying: EnemyView[] = [];
	const shots = new Map<string, { p: Projectile; view: ShotView }>();
	/** Spawn points killed this run, so walking back into a room doesn't refill it. */
	const killed = new Set<string>();
	let killedRunId = '';
	let shotSeq = 0;
	let debugSeq = 0;

	function spawn(kind: EnemyKind, roomId: RoomId, x: number, z: number, spawnId: string): Enemy {
		const tuning = TUNING[kind];
		const id = `${roomId}:${spawnId}`;
		const brain = createBrain(kind, x, z, rng.next() < 0.5 ? 1 : -1);
		const view = createEnemyView(kind, tuning.radius, tuning.radius + 0.2);
		view.group.position.set(x, 0, z);
		ctx.scene.add(view.group);
		const enemy: Enemy = {
			id,
			spawnKey: id,
			roomId,
			brain,
			view,
			unregister: ctx.entities.damageables.add({
				id,
				team: 'enemy',
				kind: 'enemy',
				subkind: kind,
				roomId,
				radius: tuning.radius,
				maxHealth: tuning.health,
				health: tuning.health,
				position: () => ({ x: brain.x, y: BODY_Y, z: brain.z }),
				onHit: (hit) => {
					staggerBrain(brain, { x: hit.direction.x, z: hit.direction.z }, hit.knockback);
					view.setTelegraph(null);
					view.flash();
				},
				onDeath: () => {
					brain.state = 'dead';
					killed.add(enemy.spawnKey);
					remove(enemy, true);
				},
			}),
		};
		enemies.set(id, enemy);
		ctx.bus.emit('enemy:spawned', { id, kind, roomId, position: { x, y: BODY_Y, z } });
		return enemy;
	}

	function remove(enemy: Enemy, pop: boolean): void {
		enemy.unregister();
		enemies.delete(enemy.id);
		if (pop) {
			enemy.view.die();
			dying.push(enemy.view);
		} else {
			enemy.view.group.removeFromParent();
			enemy.view.dispose();
		}
	}

	function removeShot(id: string): void {
		const s = shots.get(id);
		if (!s) return;
		s.view.group.removeFromParent();
		shots.delete(id);
	}

	function clear(): void {
		for (const e of [...enemies.values()]) remove(e, false);
		for (const id of [...shots.keys()]) removeShot(id);
	}

	function fire(owner: Enemy, origin: { x: number; z: number }, velocity: { x: number; z: number }): void {
		const r = owner.brain.tuning.ranged!;
		const p: Projectile = {
			id: `${owner.id}#${++shotSeq}`,
			ownerId: owner.id,
			x: origin.x,
			z: origin.z,
			vx: velocity.x,
			vz: velocity.z,
			radius: r.projectileRadius,
			life: r.projectileLife,
			tried: false,
		};
		const view = createShotView(p.radius);
		view.group.position.set(p.x, 0, p.z);
		ctx.scene.add(view.group);
		shots.set(p.id, { p, view });
		ctx.bus.emit('enemy:projectile', {
			id: p.id,
			ownerId: owner.id,
			origin: { x: p.x, y: SHOT_Y, z: p.z },
			velocity: { x: p.vx, y: 0, z: p.vz },
			damage: owner.brain.tuning.damage,
		});
	}

	/** The heir as a target, or null when enemies should stand down. */
	function target(): { x: number; z: number; r: number } | null {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		if (!player || !player.controllable || (body && body.health <= 0)) return null;
		return { x: player.position.x, z: player.position.z, r: body?.radius ?? 0.45 };
	}

	return {
		id: 'enemies',
		init(c) {
			ctx = c;
			rng = c.rng.fork('enemies');

			c.bus.on('room:entered', ({ roomId, stateId }) => {
				clear();
				if (c.run.runId !== killedRunId) {
					killed.clear();
					killedRunId = c.run.runId;
				}
				const room = ROOMS[roomId];
				const state = room?.states[stateId] ?? room?.states.base;
				obstacles = room && state ? buildObstacles(room, state) : null;
				for (const s of state?.spawns ?? []) {
					if (s.kind === 'swarm' || s.kind === 'guardian') continue;
					if (!killed.has(`${roomId}:${s.id}`)) spawn(s.kind, roomId, s.x, s.z, s.id);
				}
			});
			c.bus.on('room:exited', clear);

			// A shot that landed is spent; a dodged one keeps flying.
			c.bus.on('combat:hit', (h) => removeShot(h.attackerId));

			// A swing swats enemy shots out of the air.
			c.bus.on('player:attack', (a) => {
				for (const { p } of [...shots.values()]) {
					if (Math.hypot(p.x - a.origin.x, p.z - a.origin.z) <= a.radius + p.radius) {
						removeShot(p.id);
						c.bus.emit('fx:impact', { position: { x: p.x, y: SHOT_Y, z: p.z }, strength: 0.4, kind: 'hit' });
					}
				}
			});

			c.debug.expose('enemies', () =>
				[...enemies.values()].map((e) => ({
					id: e.id,
					kind: e.brain.kind,
					state: e.brain.state,
					health: c.entities.damageables.get(e.id)?.health ?? 0,
					x: e.brain.x,
					z: e.brain.z,
				})),
			);
			c.debug.expose('projectiles', () => [...shots.values()].map(({ p }) => ({ id: p.id, x: p.x, z: p.z, vx: p.vx, vz: p.vz })));
			c.debug.action('spawnEnemy', ((kind: EnemyKind, x: number, z: number) => {
				const room = c.entities.currentRoomId;
				if (!room || !TUNING[kind]) throw new Error(`spawnEnemy: no room or unknown kind ${kind}`);
				return spawn(kind, room, x, z, `debug-${++debugSeq}`).id;
			}) as never);
			c.debug.action('clearEnemies', (() => clear()) as never);
		},
		update(dt) {
			const heir = target();
			for (const e of [...enemies.values()]) {
				const b = e.brain;
				for (const action of stepBrain(b, dt, heir)) {
					if (action.type === 'telegraph') {
						ctx.bus.emit('enemy:telegraph', { id: e.id, position: { x: b.x, y: BODY_Y, z: b.z }, durationMs: action.durationMs });
					} else if (action.type === 'attack') {
						ctx.bus.emit('enemy:attack', {
							id: e.id,
							origin: { x: action.origin.x, y: BODY_Y, z: action.origin.z },
							direction: { x: action.direction.x, y: 0, z: action.direction.z },
							radius: action.radius,
							damage: b.tuning.damage,
							knockback: b.tuning.knockback,
						});
					} else fire(e, action.origin, action.velocity);
				}
				// Bodies stop at the heir rather than walking through; a lunge may pass through.
				if (heir && b.state !== 'lunge') {
					const dx = b.x - heir.x;
					const dz = b.z - heir.z;
					const d = Math.hypot(dx, dz);
					const min = heir.r + b.tuning.radius;
					if (d < min && d > 1e-6) {
						b.x = heir.x + (dx / d) * min;
						b.z = heir.z + (dz / d) * min;
					}
				}
				if (obstacles) {
					const p = resolveCircle(obstacles, b.x, b.z, b.tuning.radius);
					b.x = p.x;
					b.z = p.z;
				}
			}

			// Keep bodies from stacking so a pack reads as separate threats.
			const list = [...enemies.values()];
			for (let i = 0; i < list.length; i++) {
				for (let j = i + 1; j < list.length; j++) {
					const a = list[i]!.brain;
					const b = list[j]!.brain;
					const dx = b.x - a.x;
					const dz = b.z - a.z;
					const d = Math.hypot(dx, dz);
					const min = a.tuning.radius + b.tuning.radius;
					if (d >= min || d < 1e-6) continue;
					const push = (min - d) / 2;
					a.x -= (dx / d) * push;
					a.z -= (dz / d) * push;
					b.x += (dx / d) * push;
					b.z += (dz / d) * push;
				}
			}

			const step = stepProjectiles(
				[...shots.values()].map((s) => s.p),
				dt,
				(x, z) => (obstacles ? blocksShot(obstacles, x, z) : false),
				heir,
			);
			for (const p of step.expired) removeShot(p.id);
			for (const p of step.touching) {
				const owner = enemies.get(p.ownerId);
				const tuning = owner?.brain.tuning ?? TUNING.caster;
				const speed = Math.hypot(p.vx, p.vz) || 1;
				ctx.bus.emit('enemy:attack', {
					id: p.id,
					origin: { x: p.x, y: SHOT_Y, z: p.z },
					direction: { x: p.vx / speed, y: 0, z: p.vz / speed },
					radius: p.radius,
					damage: tuning.damage,
					knockback: tuning.knockback,
				});
			}
		},
		frame(_alpha, realDt) {
			for (const e of enemies.values()) {
				const b = e.brain;
				e.view.group.position.set(b.x, 0, b.z);
				e.view.group.rotation.y = Math.atan2(b.fx, b.fz);
				e.view.setTelegraph(b.state === 'telegraph' ? 1 - b.timer / b.tuning.telegraph : null);
				e.view.animate(realDt, b.state === 'spawning' ? 1 - b.timer / SPAWN_GRACE : 1);
			}
			for (let i = dying.length - 1; i >= 0; i--) {
				const view = dying[i]!;
				if (!view.animate(realDt, 1)) {
					view.group.removeFromParent();
					view.dispose();
					dying.splice(i, 1);
				}
			}
			for (const { p, view } of shots.values()) view.group.position.set(p.x, 0, p.z);
		},
		dispose() {
			clear();
		},
	};
}
