import { lifeOf } from '@core/life';
import type { GameContext, GameSystem } from '@core/context';
import { newRunState, type Damageable, type HitInfo } from '@core/entities';
import type { Team, Vec3 } from '@core/types';
import { ROOMS, START_ROOM } from '../world/rooms';
import { DASH_REACH, DASH_SMASH, HURT_IFRAMES, SHIELD_MIN, canHit, dashDamage, dashSmashes, directionXZ, heirInvulnerable, knockbackDirection, overlaps } from './rules';

/** The village and the rooms through its doors: a walk home from one of these is a door-hop, not a trip (#239). */
const NEAR_HOME = new Set([START_ROOM, ...(ROOMS[START_ROOM]?.doors.map((d) => d.to) ?? [])]);

/** Hearts every heir starts with, before items. */
const BASE_HEARTS = newRunState().maxHearts;

interface AttackRequest {
	attackerId: string;
	team: Team;
	origin: Vec3;
	direction: Vec3;
	radius: number;
	damage: number;
	knockback: number;
	/** Damageable ids this attack leaves alone. */
	spare?: readonly string[];
	dashStrike?: true;
}

/**
 * combat/ (#5): resolves attack requests against damageables - hearts,
 * knockback, invulnerability, deaths, smashing. Owners only react through
 * `onHit` / `onDeath`; every hit and death event comes from here.
 */
export function createCombatSystem(): GameSystem {
	let ctx: GameContext;
	/** Seconds of post-hit invulnerability left on the heir. */
	let iframes = 0;
	/** Breakables already smashed by the current dash, so one dash hits each once. */
	let dashHits = new Set<string>();
	let dashDirection: Vec3 = { x: 0, y: 0, z: 1 };
	/** The heir has been past the rooms next to the village since they were last home, so walking home heals (#239). */
	let tripOut = false;
	/** The run whose hearts this system has filled; a new runId means run:started hasn't reached combat yet. */
	let filledRunId: string | null = null;

	/** A closed tab comes back with these hearts (#830): saved at every hit and heal, not as the tab closes. A fall is generation/'s to save. */
	function keepHearts(): void {
		if (ctx.run.hearts <= 0) return;
		lifeOf(ctx.kingdom).hearts = ctx.run.hearts;
		ctx.kingdom.save();
	}

	function heirIsInvulnerable(target: Damageable): boolean {
		const p = ctx.entities.player;
		return heirInvulnerable({ dashing: p?.dashing ?? false, controllable: p?.controllable ?? false, iframes, health: target.health });
	}

	function resolve(a: AttackRequest): void {
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (target.health <= 0 || !canHit(a.team, target.team) || (target.kind !== 'player' && target.roomId !== room) || a.spare?.includes(target.id)) continue;
			const p = target.position();
			if (!overlaps(a.origin, a.radius, p, target.radius)) continue;
			if (target.kind === 'player' && heirIsInvulnerable(target)) continue;
			// Breakables burst along the swing; bodies get shoved away from the hit.
			const direction = target.kind === 'breakable' ? directionXZ({ x: 0, y: 0, z: 0 }, a.direction, a.direction) : knockbackDirection(a.origin, p, a.direction);
			const amount = target.kind === 'player' ? a.damage * ctx.settings.get().damageTaken : a.damage;
			// Damage-taken assist at 0: no hurt, no i-frames, no hurt fx.
			if (amount <= 0) continue;
			applyHit(target, { attackerId: a.attackerId, amount, direction, knockback: a.knockback, position: p, ...(a.dashStrike && { dashStrike: true as const }) }, a.damage);
		}
	}

	/** The shield an heir was given (#589) turns the whole blow. False when there is none, it has split, or the hit is too small for it. */
	function shieldTurns(target: Damageable, hit: HitInfo, force: number): boolean {
		const { bus, kingdom } = ctx;
		if (target.kind !== 'player' || force < SHIELD_MIN || !((kingdom.get().gift?.left ?? 0) > 0)) return false;
		let left = 0;
		kingdom.update((s) => void (left = --s.gift!.left));
		// Saved now, so a reload doesn't mend it.
		kingdom.save();
		iframes = HURT_IFRAMES;
		target.onHit?.({ ...hit, amount: 0 });
		// The blow still landed on something: a bolt is spent on it.
		bus.emit('combat:hit', { attackerId: hit.attackerId, targetId: target.id, team: target.team, amount: 0, position: hit.position });
		bus.emit('gift:blocked', { left, position: hit.position, direction: hit.direction });
		// A thud on boards, as on a hit an enemy shrugs off; breaking wood when it splits.
		bus.emit('fx:impact', { position: hit.position, strength: 1.2, kind: 'land' });
		bus.emit('fx:hitstop', { frames: 3 });
		if (left === 0) bus.emit('fx:sound', { cue: 'smash-crate', position: hit.position });
		return true;
	}

	/** `force`: the attack's own damage, before the damage-taken assist. */
	function applyHit(target: Damageable, swung: HitInfo, force = swung.amount): void {
		const { bus } = ctx;
		if (shieldTurns(target, swung, force) || target.evades?.(swung)) return;
		const hit = target.soak ? { ...swung, amount: target.soak(swung) } : swung;
		target.health = Math.max(0, target.health - hit.amount);
		const shrugged = target.onHit?.(hit) === 'shrugged';
		bus.emit('combat:hit', { attackerId: hit.attackerId, targetId: target.id, team: target.team, amount: hit.amount, position: hit.position });
		const dead = target.health <= 0;
		if (target.kind === 'player') {
			iframes = HURT_IFRAMES;
			ctx.run.hearts = target.health;
			bus.emit('player:damaged', { amount: hit.amount, hearts: target.health, maxHearts: target.maxHealth, sourceId: hit.attackerId, position: hit.position });
			// After loot/ has knocked the coins out of the pouch, so the two are saved together.
			keepHearts();
			if (dead) {
				target.onDeath?.(hit);
				bus.emit('player:died', { position: hit.position, roomId: ctx.entities.currentRoomId ?? '', sourceId: hit.attackerId });
			}
		} else if (target.kind === 'enemy') {
			bus.emit('enemy:hit', { id: target.id, kind: target.subkind, amount: hit.amount, remaining: target.health, position: hit.position, direction: hit.direction, ...(shrugged ? { shrugged } : {}) });
			if (dead) {
				target.onDeath?.(hit);
				bus.emit('enemy:died', { id: target.id, kind: target.subkind, roomId: target.roomId, position: hit.position });
			}
		} else if (dead) {
			target.onDeath?.(hit);
			bus.emit('breakable:smashed', { id: target.id, kind: target.subkind, roomId: target.roomId, position: hit.position, direction: hit.direction });
		}
	}

	/** Dash-smash: the heir's body is the weapon while dashing, against breakables and swarm critters. */
	function resolveDashContact(at?: Vec3): void {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		if (!player?.controllable || (!at && !player.dashing)) return;
		const here: Vec3 = at ?? { x: player.position.x, y: player.position.y, z: player.position.z };
		const reach = (body?.radius ?? 0.45) + DASH_REACH;
		const room = ctx.entities.currentRoomId;
		for (const target of ctx.entities.damageables.all()) {
			if (!dashSmashes(target) || target.health <= 0 || target.roomId !== room || dashHits.has(target.id)) continue;
			const p = target.position();
			if (!overlaps(here, reach, p, target.radius)) continue;
			dashHits.add(target.id);
			applyHit(target, { attackerId: 'player', amount: dashDamage(target), direction: dashDirection, knockback: DASH_SMASH.knockback, position: p });
		}
	}

	function heal(amount: number): void {
		const body = ctx.entities.damageables.get('player');
		if (!body || body.health <= 0) return;
		const before = body.health;
		body.health = Math.min(body.maxHealth, body.health + amount);
		ctx.run.hearts = body.health;
		if (body.health <= before) return;
		ctx.bus.emit('player:healed', { amount: body.health - before, hearts: body.health, maxHearts: body.maxHealth });
		keepHearts();
	}

	/** Hearts given away: no wound, so none of what `player:damaged` sets off, and a whole heart is always left. */
	function give(hearts: number, to: string): void {
		const body = ctx.entities.damageables.get('player');
		if (!body || hearts <= 0 || body.health < hearts + 1) return;
		ctx.run.hearts = body.health -= hearts;
		ctx.bus.emit('hearts:given', { hearts: body.health, maxHearts: body.maxHealth, to });
		keepHearts();
	}

	/** The acorn (`HeirMods.maxHearts`, quarter hearts) on top of core's base hearts. Mid-run, the new part of a heart comes straight away. */
	function applyBonusHearts(bonus: number): void {
		const before = ctx.run.maxHearts;
		ctx.run.maxHearts = BASE_HEARTS + bonus;
		const delta = ctx.run.maxHearts - before;
		const body = ctx.entities.damageables.get('player');
		// At a run's start the refill in run:started sets health; only a grant mid-run heals here.
		if (!body || delta === 0 || ctx.run.runId !== filledRunId) return;
		body.maxHealth = ctx.run.maxHearts;
		if (delta > 0) heal(delta);
		else if (body.health > body.maxHealth) {
			ctx.run.hearts = body.health = body.maxHealth;
			keepHearts();
		}
	}

	return {
		id: 'combat',
		init(c) {
			ctx = c;
			c.bus.on('player:attack', (a) => resolve({ attackerId: 'player', team: 'player', ...a }));
			c.bus.on('enemy:attack', (a) => resolve({ attackerId: a.id, team: 'enemy', ...a }));
			// magic/'s bolts burst like a heir swing: enemies and breakables (brambles included), never the heir.
			c.bus.on('spell:attack', ({ id, origin, direction, radius, damage, knockback, spare }) => resolve({ attackerId: id, team: 'player', origin, direction, radius, damage, knockback, spare }));
			// A bolt the heir deflected (enemies/): team player, credited to `deflect:<projectile id>`, so it never slays a kneeling guardian.
			c.bus.on('deflect:attack', ({ id, origin, direction, radius, damage, knockback }) => resolve({ attackerId: id, team: 'player', origin, direction, radius, damage, knockback }));
			c.bus.on('player:dash', ({ direction }) => {
				dashHits = new Set();
				dashDirection = directionXZ({ x: 0, y: 0, z: 0 }, direction, dashDirection);
			});
			// player/ clears `dashing` in the step that applies the last dash move, so check that final spot too.
			c.bus.on('player:dash-ended', ({ position }) => resolveDashContact(position));
			// magic/ announces mods before this system's run:started handler, after core resets the run to 3 hearts.
			c.bus.on('magic:changed', ({ mods }) => applyBonusHearts(mods.maxHearts));
			c.bus.on('heal:request', ({ amount }) => heal(amount));
			c.bus.on('hearts:give', ({ hearts, to }) => give(hearts, to));
			// Home is the rest between pushes (02-challenge, #213): walking back into the village refills the hearts,
			// once per trip past the rooms next to it, so stepping out and back mid-fight doesn't (#239).
			c.bus.on('room:entered', ({ roomId, fromRoomId }) => {
				if (roomId !== START_ROOM) {
					if (!NEAR_HOME.has(roomId)) lifeOf(c.kingdom).out = tripOut = true;
					return;
				}
				const body = c.entities.damageables.get('player');
				if (tripOut && fromRoomId !== null && fromRoomId !== roomId && body) heal(body.maxHealth);
				lifeOf(c.kingdom).out = tripOut = false;
			});
			c.bus.on('run:started', ({ runId, resumed }) => {
				filledRunId = runId;
				iframes = 0;
				const life = lifeOf(c.kingdom);
				tripOut = !!resumed && life.out;
				const player = c.entities.damageables.get('player');
				life.hearts = c.run.hearts = Math.min(c.run.maxHearts, resumed?.hearts ?? c.run.maxHearts);
				if (player) {
					player.maxHealth = c.run.maxHearts;
					player.health = c.run.hearts;
				}
			});

			c.debug.expose('invulnerable', () => {
				const body = c.entities.damageables.get('player');
				return body ? heirIsInvulnerable(body) : true;
			});
			c.debug.action('damagePlayer', ((amount = 1) => {
				const player = c.entities.damageables.get('player');
				if (player && player.health > 0) applyHit(player, { attackerId: 'debug', amount, direction: { x: 0, y: 0, z: 1 }, knockback: 0, position: player.position() });
			}) as never);
			c.debug.action('healPlayer', ((amount = 1) => heal(amount)) as never);
		},
		update(dt) {
			if (iframes > 0) iframes = Math.max(0, iframes - dt);
			resolveDashContact();
		},
	};
}
