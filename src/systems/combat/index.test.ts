import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { KingdomStore } from '@core/kingdom';
import { lifeOf } from '@core/life';
import { MemoryStorage } from '@core/storage';
import { Entities, newRunState, type Damageable, type PlayerHandle } from '@core/entities';
import { noMods } from '@core/types';
import type { GameEvents } from '@core/events';
import { Vector3 } from 'three';
import { createCombatSystem } from '.';
import { HURT_IFRAMES } from './rules';

function setup(damageTaken = 1) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	entities.currentRoomId = 'r';
	const events: string[] = [];
	bus.onAny((type) => events.push(type));
	const position = new Vector3(0, 0.85, 0);
	const player = { position, facing: new Vector3(1, 0, 0), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	entities.player = player;
	const shoves: number[] = [];
	const heir: Damageable = {
		id: 'player',
		team: 'player',
		kind: 'player',
		subkind: 'heir',
		roomId: 'r',
		radius: 0.45,
		maxHealth: 3,
		health: 3,
		position: () => ({ x: position.x, y: position.y, z: position.z }),
		onHit: (h) => void shoves.push(h.knockback),
	};
	entities.damageables.add(heir);
	const debug = new Debug();
	const storage = new MemoryStorage();
	const kingdom = new KingdomStore(storage, bus, 'test', 1);
	const ctx = { bus, kingdom, entities, run: newRunState(), debug, settings: { get: () => ({ damageTaken }) } } as unknown as GameContext;
	const combat = createCombatSystem();
	combat.init(ctx);
	const pot = (id: string, x: number, health = 1): Damageable => {
		const d: Damageable = { id, team: 'neutral', kind: 'breakable', subkind: 'pot', roomId: 'r', radius: 0.45, maxHealth: health, health, position: () => ({ x, y: 0.4, z: 0 }) };
		entities.damageables.add(d);
		return d;
	};
	const enemy = (id: string, x: number, health = 2, subkind = 'rusher'): Damageable => {
		const d: Damageable = {
			id,
			team: 'enemy',
			kind: 'enemy',
			subkind,
			roomId: 'r',
			radius: 0.5,
			maxHealth: health,
			health,
			position: () => ({ x, y: 0.6, z: 0 }),
			onDeath: () => entities.damageables.remove(id),
		};
		entities.damageables.add(d);
		return d;
	};
	const enemyAttack = (id = 'e1', damage = 1) => bus.emit('enemy:attack', { id, origin: { x: 0.5, y: 0.6, z: 0 }, direction: { x: -1, y: 0, z: 0 }, radius: 0.9, damage, knockback: 9 });
	return { bus, kingdom, storage, entities, ctx, combat, heir, player, pot, enemy, events, shoves, enemyAttack };
}

describe('the shield an heir was given (#589)', () => {
	it('turns whole blows, one for each it has left, then lets the next through', () => {
		const s = setup();
		s.kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 2, left: 2, from: 'Bryn' }));
		const blow = () => {
			s.enemyAttack();
			s.combat.update!(HURT_IFRAMES + 0.01);
		};
		blow();
		blow();
		expect(s.heir.health).toBe(3);
		expect(s.events.filter((e) => e === 'gift:blocked')).toHaveLength(2);
		expect(s.events).not.toContain('player:damaged');
		// Pushed back all the same, and a bolt that landed is spent.
		expect(s.shoves).toEqual([9, 9]);
		expect(s.events.filter((e) => e === 'combat:hit')).toHaveLength(2);
		expect(JSON.parse(s.storage.getItem('ana:kingdom:test')!).gift.left).toBe(0);
		blow();
		expect(s.heir.health).toBe(2);
		expect(s.events.filter((e) => e === 'gift:blocked')).toHaveLength(2);
	});

	it('gives the usual moment of safety after a blow, so one crowd costs one', () => {
		const s = setup();
		s.kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 3, left: 3, from: 'Bryn' }));
		s.enemyAttack('a');
		s.enemyAttack('b');
		expect(s.kingdom.get().gift?.left).toBe(2);
	});

	const shielded = (damageTaken?: number) => {
		const s = setup(damageTaken);
		s.kingdom.update((k) => void (k.gift = { kind: 'shield', tier: 3, left: 3, from: 'Bryn' }));
		return s;
	};

	it('turns a blow of half a heart, even when the assist makes it cost less', () => {
		for (const damageTaken of [1, 0.5, 0.25]) {
			const s = shielded(damageTaken);
			s.enemyAttack('e1', 0.5);
			expect([s.heir.health, s.kingdom.get().gift?.left]).toEqual([3, 2]);
			expect(s.events).not.toContain('player:damaged');
		}
	});

	it('lets a hit under half a heart past as an ordinary hurt, whatever the assist makes it cost', () => {
		for (const damageTaken of [1, 0.5, 2]) {
			const s = shielded(damageTaken);
			s.enemyAttack('e1', 0.25);
			expect([s.heir.health, s.kingdom.get().gift?.left]).toEqual([3 - 0.25 * damageTaken, 3]);
			expect(s.events).toContain('player:damaged');
			for (const own of ['gift:blocked', 'fx:impact', 'fx:sound']) expect(s.events).not.toContain(own);
		}
	});
});

describe('combat', () => {
	it('adds the acorn\'s max hearts at a run\'s start, and heals the new part mid-run', () => {
		const s = setup();
		const mods = (maxHearts: number) => ({ items: ['heartwood-acorn'], stacks: { 'heartwood-acorn': 1 }, mods: { ...noMods(), maxHearts } });
		// What core and magic/ do on run:started, in system order: reset the run, announce mods, then combat refills.
		const startRun = (runId: string, maxHearts: number) => {
			Object.assign(s.ctx.run, newRunState(), { runId });
			s.bus.emit('magic:changed', mods(maxHearts));
			s.bus.emit('run:started', { runId, generation: 1, heirName: 'Aldric' });
		};
		startRun('run-1', 0.5);
		expect(s.ctx.run.maxHearts).toBe(3.5);
		expect(s.heir).toMatchObject({ health: 3.5, maxHealth: 3.5 });
		expect(s.events).not.toContain('player:healed');

		// The shrine gives a second acorn mid-run: +0.25 max, and that quarter heart straight away.
		s.bus.emit('magic:changed', mods(0.75));
		expect(s.heir).toMatchObject({ health: 3.75, maxHealth: 3.75 });
		expect(s.ctx.run.hearts).toBe(3.75);
		expect(s.events.filter((t) => t === 'player:healed')).toHaveLength(1);

		// The next heir keeps it.
		startRun('run-2', 0.75);
		expect(s.ctx.run.maxHearts).toBe(3.75);
		expect(s.heir.health).toBe(3.75);
	});

	it('resolves an Ember burst against enemies and breakables but never the heir', () => {
		const s = setup();
		const near = s.pot('r:pot', 3);
		const bramble = s.pot('r:bramble', 3.6);
		bramble.subkind = 'bramble';
		const far = s.pot('r:far', 8);
		const e = s.enemy('r:e1', 2.6, 3);
		s.bus.emit('spell:attack', { id: 'ember#1', spellId: 'ember', origin: { x: 3, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 2, knockback: 6, burns: true });
		expect(near.health).toBe(0);
		expect(bramble.health).toBe(0);
		expect(far.health).toBe(1);
		expect(e.health).toBe(1);
		s.bus.emit('spell:attack', { id: 'ember#2', spellId: 'ember', origin: { x: 0, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 2, knockback: 6, burns: true });
		expect(s.heir.health).toBe(3);
		expect(s.events.filter((t) => t === 'breakable:smashed')).toHaveLength(2);
		expect(s.events).toContain('enemy:hit');
	});

	it('says when an enemy shrugged a hit off, which still costs it health', () => {
		const s = setup();
		const e = s.enemy('r:e1', 1, 3);
		const hits: GameEvents['enemy:hit'][] = [];
		s.bus.on('enemy:hit', (h) => hits.push(h));
		const swing = () => s.bus.emit('player:attack', { origin: { x: 0.85, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 6 });
		swing();
		e.onHit = () => 'shrugged';
		swing();
		expect(hits.map((h) => h.shrugged ?? false)).toEqual([false, true]);
		expect(e.health).toBe(1);
	});

	it('lets armour take part of a hit, and tells it a dash strike from a swing', () => {
		const s = setup();
		const e = s.enemy('r:e1', 1, 10);
		const hits: GameEvents['enemy:hit'][] = [];
		s.bus.on('enemy:hit', (h) => hits.push(h));
		e.soak = (h) => (h.dashStrike ? h.amount : h.amount / 4);
		const swing = (dashStrike?: true) => s.bus.emit('player:attack', { origin: { x: 0.85, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 2, knockback: 6, ...(dashStrike && { dashStrike }) });
		swing();
		expect(e.health).toBe(9.5);
		swing(true);
		expect(e.health).toBe(7.5);
		// Everyone who listens hears what the hit cost, not what was swung.
		expect(hits.map((h) => h.amount)).toEqual([0.5, 2]);
		s.bus.emit('spell:attack', { id: 'ember#1', spellId: 'ember', origin: { x: 1, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 2, knockback: 6, burns: true });
		expect(e.health).toBe(7);
	});

	it('leaves the ids a skipping bolt spares out of its burst', () => {
		const s = setup();
		const a = s.enemy('a', 3);
		const b = s.enemy('b', 3.5);
		s.bus.emit('spell:attack', { id: 'ember#4', spellId: 'ember', origin: { x: 3.2, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 1, knockback: 6, burns: true, spare: ['a'] });
		expect(a.health).toBe(a.maxHealth);
		expect(b.health).toBe(b.maxHealth - 1);
	});

	it('credits a spell hit to the spell id, never to \'player\' (guardian/ reads player as a deliberate strike)', () => {
		const s = setup();
		s.enemy('r:e1', 3, 3);
		const hits: GameEvents['combat:hit'][] = [];
		s.bus.on('combat:hit', (h) => hits.push(h));
		s.bus.emit('spell:attack', { id: 'ember#3', spellId: 'ember', origin: { x: 3, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 0.6, damage: 2, knockback: 6, burns: true });
		expect(hits.map((h) => h.attackerId)).toEqual(['ember#3']);
	});

	it('an enemy hit costs a heart, shoves the heir and grants i-frames', () => {
		const s = setup();
		s.enemyAttack();
		expect(s.heir.health).toBe(2);
		expect(s.ctx.run.hearts).toBe(2);
		expect(s.shoves).toEqual([9]);
		expect(s.events).toContain('player:damaged');
		s.enemyAttack();
		expect(s.heir.health).toBe(2);
		for (let t = 0; t < HURT_IFRAMES + 0.05; t += 1 / 60) s.combat.update!(1 / 60);
		s.enemyAttack();
		expect(s.heir.health).toBe(1);
	});

	it('dashing dodges enemy attacks', () => {
		const s = setup();
		s.player.dashing = true;
		s.enemyAttack();
		expect(s.heir.health).toBe(3);
		expect(s.events).not.toContain('player:damaged');
	});

	it('scales damage on the heir by the damage-taken assist', () => {
		const s = setup(0.5);
		s.enemyAttack();
		expect(s.heir.health).toBe(2.5);
	});

	it('with the damage-taken assist at 0 a hit is ignored entirely', () => {
		const s = setup(0);
		s.enemyAttack();
		expect(s.heir.health).toBe(3);
		expect(s.events).not.toContain('player:damaged');
		expect(s.events).not.toContain('combat:hit');
	});

	it('checks contact at the final dash spot, after dashing has cleared', () => {
		const s = setup();
		const pot = s.pot('end', 3);
		s.bus.emit('player:dash', { from: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.bus.emit('player:dash-ended', { position: { x: 2.8, y: 0.85, z: 0 } });
		expect(pot.health).toBe(0);
		s.player.dashing = false;
		const later = s.pot('later', 0.5);
		s.combat.update!(1 / 60);
		expect(later.health).toBe(1);
	});

	it('the last heart kills the heir', () => {
		const s = setup();
		s.heir.health = 1;
		s.enemyAttack('caster#3');
		expect(s.events).toContain('player:died');
		expect(s.events.indexOf('player:damaged')).toBeLessThan(s.events.indexOf('player:died'));
	});

	it('a swing hits enemies and pots in reach, never the heir', () => {
		const s = setup();
		const e = s.enemy('e1', 1.5);
		const pot = s.pot('pot', 1.2);
		const far = s.pot('far', 5);
		s.bus.emit('player:attack', { origin: { x: 0.8, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 6 });
		expect(e.health).toBe(1);
		expect(pot.health).toBe(0);
		expect(far.health).toBe(1);
		expect(s.heir.health).toBe(3);
		expect(s.events).toEqual(expect.arrayContaining(['enemy:hit', 'breakable:smashed']));
		expect(s.events).not.toContain('enemy:died');
	});

	it('kills an enemy at zero health', () => {
		const s = setup();
		s.enemy('e1', 1.5, 1);
		s.bus.emit('player:attack', { origin: { x: 0.8, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 6 });
		expect(s.events).toContain('enemy:died');
		expect(s.entities.damageables.get('e1')).toBeUndefined();
	});

	it('dash-smash: dashing through a pot smashes it once per dash, along the dash', () => {
		const s = setup();
		const wall = s.pot('wall', 0.6, 3);
		const smashed: GameEvents['breakable:smashed'][] = [];
		s.bus.on('breakable:smashed', (e) => smashed.push(e));
		s.bus.emit('player:dash', { from: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.player.dashing = true;
		s.combat.update!(1 / 60);
		s.combat.update!(1 / 60);
		expect(wall.health).toBe(2);
		s.bus.emit('player:dash', { from: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.combat.update!(1 / 60);
		expect(wall.health).toBe(1);
		const pot = s.pot('pot', 0.9);
		s.combat.update!(1 / 60);
		expect(pot.health).toBe(0);
		expect(smashed[0]?.direction).toEqual({ x: 1, y: 0, z: 0 });
	});

	it('dash contact pops swarm critters along the dash', () => {
		const s = setup();
		const a = s.enemy('a', 0.5, 2, 'swarm');
		const b = s.enemy('b', 0.7, 2, 'swarm');
		const rusher = s.enemy('r1', 0.6);
		const died: GameEvents['enemy:died'][] = [];
		s.bus.on('enemy:died', (e) => died.push(e));
		s.bus.emit('player:dash', { from: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.player.dashing = true;
		s.combat.update!(1 / 60);
		expect([a.health, b.health]).toEqual([0, 0]);
		expect(died.map((e) => e.kind)).toEqual(['swarm', 'swarm']);
		expect(rusher.health).toBe(2);
	});

	it('dash contact does not hurt enemies', () => {
		const s = setup();
		const e = s.enemy('e1', 0.5);
		s.bus.emit('player:dash', { from: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } });
		s.player.dashing = true;
		s.combat.update!(1 / 60);
		expect(e.health).toBe(2);
	});

	it('heals up to max and refills on a new run', () => {
		const s = setup();
		s.enemyAttack();
		const g: Record<string, unknown> = {};
		s.ctx.debug.install(g, {});
		const game = g.__game as { do(a: string, ...args: unknown[]): unknown };
		game.do('healPlayer', 5);
		expect(s.heir.health).toBe(3);
		expect(s.events).toContain('player:healed');
		s.heir.health = 1;
		s.bus.emit('run:started', { runId: 'r2', generation: 2, heirName: 'Bryn' });
		expect(s.heir.health).toBe(3);
		expect(s.ctx.run.hearts).toBe(3);
	});

	it('answers a heal request (the willow band) up to the max', () => {
		const s = setup();
		s.enemyAttack();
		const healed: number[] = [];
		s.bus.on('player:healed', ({ amount }) => healed.push(amount));
		s.bus.emit('heal:request', { amount: 0.25, sourceId: 'willow-band' });
		expect(s.heir.health).toBe(2.25);
		s.bus.emit('heal:request', { amount: 5, sourceId: 'willow-band' });
		expect(s.heir.health).toBe(3);
		s.bus.emit('heal:request', { amount: 0.25, sourceId: 'willow-band' });
		expect(healed).toEqual([0.25, 0.75]);
	});

	it('lets an heir give a heart only if a whole one is left', () => {
		const s = setup();
		const given: number[] = [];
		s.bus.on('hearts:given', ({ hearts }) => given.push(hearts));
		for (const health of [1, 1.25, 1.75, 2, 3]) {
			s.heir.health = health;
			s.bus.emit('hearts:give', { hearts: 1, to: 'traveller' });
		}
		expect(given).toEqual([1, 2]);
		expect(s.heir.health).toBe(2);
	});

	it('refills the hearts when the heir walks home from a trip past the rooms next to the village, and only then', () => {
		const s = setup();
		const healed: number[] = [];
		s.bus.on('player:healed', ({ amount }) => healed.push(amount));
		const spawn = { x: 0, y: 0, z: 0 };
		const walk = (from: string | null, to: string) => s.bus.emit('room:entered', { roomId: to, stateId: 'base', fromRoomId: from, doorId: from ? 'd' : null, spawn });
		s.heir.health = 1;
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'dash-gap');
		expect(s.heir.health).toBe(1);
		// A fresh start in the village (new run, reload) isn't a walk home; run:started fills those.
		walk(null, 'village');
		expect(s.heir.health).toBe(1);
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'dash-gap');
		walk('dash-gap', 'pot-corridor');
		walk('pot-corridor', 'village');
		expect(s.heir.health).toBe(3);
		expect(s.ctx.run.hearts).toBe(3);
		expect(healed).toEqual([2]);
	});

	it('does not refill for a hop out of the village and back (#239)', () => {
		const s = setup();
		const spawn = { x: 0, y: 0, z: 0 };
		const walk = (from: string | null, to: string) => s.bus.emit('room:entered', { roomId: to, stateId: 'base', fromRoomId: from, doorId: from ? 'd' : null, spawn });
		s.heir.health = 1;
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'village');
		expect(s.heir.health).toBe(1);
		// Home once already: the next trip has to go deep again before it heals.
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'dash-gap');
		walk('dash-gap', 'pot-corridor');
		walk('pot-corridor', 'village');
		expect(s.heir.health).toBe(3);
		s.heir.health = 1;
		walk('village', 'market-street');
		walk('market-street', 'village');
		expect(s.heir.health).toBe(1);
		// The village re-entered from itself (a debug re-entry) never heals, even after a trip.
		walk('village', 'well-yard');
		walk('well-yard', 'chapel');
		walk('chapel', 'village');
		expect(s.heir.health).toBe(3);
		s.heir.health = 1;
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'dash-gap');
		walk('village', 'village');
		expect(s.heir.health).toBe(1);
	});

	it('starts each run with no trip out', () => {
		const s = setup();
		const spawn = { x: 0, y: 0, z: 0 };
		const walk = (from: string | null, to: string) => s.bus.emit('room:entered', { roomId: to, stateId: 'base', fromRoomId: from, doorId: from ? 'd' : null, spawn });
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'dash-gap');
		s.bus.emit('run:started', { runId: 'r2', generation: 2, heirName: 'Bryn' });
		s.heir.health = 1;
		walk('village', 'pot-corridor');
		walk('pot-corridor', 'village');
		expect(s.heir.health).toBe(1);
	});

	it('does not refill again while the heir stays in the village', () => {
		const s = setup();
		const spawn = { x: 0, y: 0, z: 0 };
		s.heir.health = 1;
		s.bus.emit('room:entered', { roomId: 'back-alley', stateId: 'base', fromRoomId: 'market-street', doorId: 'south', spawn });
		s.bus.emit('room:entered', { roomId: 'market-street', stateId: 'base', fromRoomId: 'back-alley', doorId: 'north', spawn });
		s.bus.emit('room:entered', { roomId: 'village', stateId: 'base', fromRoomId: 'market-street', doorId: 'north', spawn });
		expect(s.heir.health).toBe(3);
		s.combat.update?.(HURT_IFRAMES + 0.1);
		s.enemyAttack();
		expect(s.heir.health).toBe(2);
		for (let i = 0; i < 120; i++) s.combat.update?.(1 / 60);
		expect(s.heir.health).toBe(2);
		expect(s.ctx.run.hearts).toBe(2);
	});
});

describe('a closed tab (#830)', () => {
	const run = (hearts?: number) => ({ runId: 'g1-r1', generation: 1, heirName: 'Bryn', ...(hearts !== undefined && { resumed: { roomId: 'weir', doorId: null, at: { x: 0, z: 0 }, hearts } }) });

	it('comes back with the hearts they had, never more than they can hold', () => {
		const s = setup();
		s.bus.emit('run:started', run(1.5));
		expect([s.heir.health, s.heir.maxHealth, s.ctx.run.hearts]).toEqual([1.5, 3, 1.5]);
		s.bus.emit('run:started', run(9));
		expect(s.heir.health).toBe(3);
		s.bus.emit('run:started', run());
		expect(s.heir.health).toBe(3);
	});

	it('saves the hearts at every hit and heal', () => {
		const s = setup();
		s.bus.emit('run:started', run());
		const saved = () => lifeOf(new KingdomStore(s.storage, new EventBus(), 'test', 1)).hearts;
		s.enemyAttack();
		expect(s.heir.health).toBe(2);
		expect(saved()).toBe(2);
		s.bus.emit('heal:request', { amount: 0.5, sourceId: 'x' });
		expect(saved()).toBe(2.5);
	});
});
