import type { GameContext, GameSystem } from '@core/context';
import type { Damageable, HitInfo } from '@core/entities';
import type { Team, Vec3 } from '@core/types';

/**
 * combat/ (#5): hit resolution, health, hearts, knockback, deaths.
 * STUB: circle-vs-circle overlap on the XZ plane, no invulnerability frames.
 */
export function createCombatSystem(): GameSystem {
	let ctx: GameContext;

	/** Who each attacking team may hurt. Neutral breakables are hit by the heir only. */
	const canHit = (attacker: Team, target: Team): boolean =>
		attacker === 'player' ? target !== 'player' : attacker === 'enemy' ? target === 'player' : false;

	function resolve(attackerId: string, team: Team, origin: Vec3, direction: Vec3, radius: number, damage: number, knockback: number): void {
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (target.health <= 0 || !canHit(team, target.team) || (target.kind !== 'player' && target.roomId !== room)) continue;
			const p = target.position();
			if (Math.hypot(p.x - origin.x, p.z - origin.z) > radius + target.radius) continue;
			const amount = target.kind === 'player' ? damage * ctx.settings.get().damageTaken : damage;
			applyHit(target, { attackerId, amount, direction, knockback, position: p });
		}
	}

	function applyHit(target: Damageable, hit: HitInfo): void {
		const { bus } = ctx;
		target.health = Math.max(0, target.health - hit.amount);
		target.onHit?.(hit);
		bus.emit('combat:hit', { attackerId: hit.attackerId, targetId: target.id, team: target.team, amount: hit.amount, position: hit.position });
		const dead = target.health <= 0;
		if (target.kind === 'player') {
			ctx.run.hearts = target.health;
			bus.emit('player:damaged', { amount: hit.amount, hearts: target.health, maxHearts: target.maxHealth, sourceId: hit.attackerId, position: hit.position });
			if (dead) {
				target.onDeath?.(hit);
				bus.emit('player:died', { position: hit.position, roomId: ctx.entities.currentRoomId ?? '', sourceId: hit.attackerId });
			}
		} else if (target.kind === 'enemy') {
			bus.emit('enemy:hit', { id: target.id, kind: target.subkind, amount: hit.amount, remaining: target.health, position: hit.position, direction: hit.direction });
			if (dead) {
				target.onDeath?.(hit);
				bus.emit('enemy:died', { id: target.id, kind: target.subkind, roomId: target.roomId, position: hit.position });
			}
		} else if (dead) {
			target.onDeath?.(hit);
			bus.emit('breakable:smashed', { id: target.id, kind: target.subkind, roomId: target.roomId, position: hit.position, direction: hit.direction });
		}
	}

	return {
		id: 'combat',
		init(c) {
			ctx = c;
			c.bus.on('player:attack', (a) => resolve('player', 'player', a.origin, a.direction, a.radius, a.damage, a.knockback));
			c.bus.on('enemy:attack', (a) => resolve(a.id, 'enemy', a.origin, a.direction, a.radius, a.damage, a.knockback));
			c.bus.on('run:started', () => {
				const player = c.entities.damageables.get('player');
				if (player) player.health = player.maxHealth = c.run.maxHearts;
				c.run.hearts = c.run.maxHearts;
			});
			c.debug.action('damagePlayer', ((amount = 1) => {
				const player = c.entities.damageables.get('player');
				if (player) applyHit(player, { attackerId: 'debug', amount, direction: { x: 0, y: 0, z: 1 }, knockback: 0, position: player.position() });
			}) as never);
		},
	};
}
