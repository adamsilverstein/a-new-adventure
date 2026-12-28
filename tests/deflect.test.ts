import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type Damageable, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { noMods } from '@core/types';
import { createEnemiesSystem } from '../src/systems/enemies';
import { createGuardianSystem } from '../src/systems/guardian';
import { KNEEL_GRACE } from '../src/systems/guardian/tuning';
import type { RoomDef } from '../src/systems/world/rooms';
import { createCombatSystem } from '../src/systems/combat';

// Systems can't import each other, so the enemies/, combat/ and guardian/ deflect path is tested here.
const DT = 1 / 60;
const glade: RoomDef = {
	id: 'glade',
	name: 'room.glade',
	area: 'forest',
	size: { width: 30, depth: 26 },
	spawn: { x: 0, z: 11 },
	doors: [],
	states: { base: { label: 'Glade', blocks: [], props: [], spawns: [{ id: 'old-stag', kind: 'guardian', x: 0, z: 0 }] } },
};

/** enemies/, combat/ and guardian/ on one bus, the heir at (0, 0) facing +x. */
function setup(roomId: string, deflect = true) {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	entities.currentRoomId = roomId;
	const log: { type: string; payload: unknown }[] = [];
	bus.onAny((type, payload) => log.push({ type, payload }));
	const position = new Vector3(0, 0, 0);
	entities.player = { position, facing: new Vector3(1, 0, 0), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	const heir: Damageable = { id: 'player', team: 'player', kind: 'player', subkind: 'heir', roomId, radius: 0.45, maxHealth: 3, health: 3, position: () => ({ x: position.x, y: 0.85, z: position.z }) };
	entities.damageables.add(heir);
	const debug = new Debug();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 1);
	const ctx = { bus, entities, kingdom, scene: new Scene(), run: newRunState(), debug, rng: new Rng(1), options: { skipIntro: true }, settings: { get: () => ({ damageTaken: 1 }) } } as unknown as GameContext;
	const systems = [createEnemiesSystem({ deflect }), createCombatSystem(), createGuardianSystem({ glade })];
	for (const s of systems) s.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { do(name: string, ...args: unknown[]): unknown; projectiles: { id: string; x: number; z: number; deflected: boolean }[] };
	const step = (n = 1) => {
		for (let i = 0; i < n; i++) for (const s of systems) s.update?.(DT);
	};
	/** The heir's first swing, as player/ sends it: 0.85 m ahead, radius 1. */
	const swing = (dx = 1, dz = 0) => bus.emit('player:attack', { origin: { x: position.x + dx * 0.85, y: 0.85, z: position.z + dz * 0.85 }, direction: { x: dx, y: 0, z: dz }, radius: 1, damage: 1, knockback: 6 });
	const types = () => log.map((e) => e.type);
	return { bus, entities, heir, game, step, swing, types, log, debug };
}

/** Step until a caster bolt is within `distance` of the heir, or fail. */
function waitForBolt(s: ReturnType<typeof setup>, distance: number): void {
	for (let i = 0; i < 600; i++) {
		const p = s.game.projectiles.find((q) => !q.deflected);
		if (p && Math.hypot(p.x, p.z) <= distance) return;
		s.step();
	}
	throw new Error('no bolt came');
}

describe('deflect (W1-07)', () => {
	it('a timed swing sends a perched caster\'s bolt back to stagger it, credited to the bolt, not the heir', () => {
		const s = setup('reed-shallows');
		const casterId = s.game.do('spawnPerched', 7, 0) as string;
		waitForBolt(s, 1.4);
		s.swing();
		expect(s.types()).toContain('projectile:deflected');
		for (let i = 0; i < 120 && !s.types().includes('enemy:hit'); i++) s.step();

		const attack = s.log.find((e) => e.type === 'deflect:attack')?.payload as GameEvents['deflect:attack'];
		expect(attack).toMatchObject({ casterId, damage: 2 });
		expect(attack.id).toMatch(/^deflect:/);
		const hit = s.log.find((e) => e.type === 'combat:hit')?.payload as GameEvents['combat:hit'];
		expect(hit).toMatchObject({ attackerId: attack.id, targetId: casterId, amount: 2 });
		// River casters have 3 health: the bolt staggers rather than kills.
		const caster = (s.debug.snapshot().enemies as { id: string; state: string; health: number; perch: boolean }[]).find((e) => e.id === casterId);
		expect(caster).toMatchObject({ state: 'stagger', health: 1, perch: true });
		expect(s.heir.health).toBe(3);
	});

	it('with the river shut (as M2 shipped) a timely swing only swats', () => {
		const s = setup('reed-shallows', false);
		s.game.do('spawnPerched', 7, 0);
		waitForBolt(s, 1.4);
		s.swing();
		expect(s.types()).not.toContain('projectile:deflected');
		expect(s.game.projectiles).toEqual([]);
		expect(s.heir.health).toBe(3);
	});

	it('an early swing only swats the bolt', () => {
		const s = setup('reed-shallows');
		s.game.do('spawnPerched', 7, 0);
		// About 2.1 m out: at the edge of a swing's reach, but over 0.18 s from the heir.
		waitForBolt(s, 2.12);
		s.swing();
		expect(s.types()).not.toContain('projectile:deflected');
		expect(s.game.projectiles).toEqual([]);
	});

	it('a bolt landing just after a swing toward it still goes back', () => {
		const s = setup('reed-shallows');
		s.bus.emit('magic:changed', { items: [], stacks: {}, mods: { ...noMods(), deflectWindowMs: 120 } });
		s.game.do('spawnPerched', 7, 0);
		// Out of the swing's reach, then lands inside the (widened) window.
		waitForBolt(s, 2.6);
		s.swing();
		expect(s.types()).not.toContain('projectile:deflected');
		s.step(20);
		expect(s.types()).toContain('projectile:deflected');
		expect(s.heir.health).toBe(3);
	});

	it('the reed-whistle window (deflectWindowMs) catches a swing that would be early', () => {
		const s = setup('reed-shallows');
		s.bus.emit('magic:changed', { items: [], stacks: {}, mods: { ...noMods(), deflectWindowMs: 120 } });
		s.game.do('spawnPerched', 7, 0);
		waitForBolt(s, 2.12);
		s.swing();
		expect(s.types()).toContain('projectile:deflected');
	});

	it('a deflected bolt can\'t slay a kneeling guardian; the heir\'s own swing can', () => {
		const s = setup('glade');
		s.bus.emit('room:entered', { roomId: 'glade', stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: 0, y: 0, z: 0 } });
		const state = () => (s.debug.snapshot().guardian as { state: string } | null)?.state;
		const stag = () => s.entities.damageables.get('glade:old-stag');
		// Bring it to its kneel the way guardian/'s own tests do.
		while (state() !== 'kneel') {
			const d = stag();
			if (!d) {
				s.step();
				continue;
			}
			d.health = Math.max(0, d.health - 2);
			d.onHit?.({ attackerId: 'player', amount: 2, direction: { x: 0, y: 0, z: -1 }, knockback: 6, position: d.position() });
			// At half health it is out of reach for a while (#636).
			s.heir.health = 3;
			s.step();
		}
		s.step(Math.ceil((KNEEL_GRACE + 0.05) / DT));
		const at = stag()!.position();
		s.bus.emit('deflect:attack', { id: 'deflect:glade:c#1', casterId: 'glade:c', origin: at, direction: { x: 1, y: 0, z: 0 }, radius: 0.3, damage: 2, knockback: 8 });
		expect(s.log.some((e) => e.type === 'combat:hit' && (e.payload as GameEvents['combat:hit']).attackerId === 'deflect:glade:c#1')).toBe(true);
		expect(state()).toBe('kneel');
		expect(s.types()).not.toContain('guardian:resolved');
		s.bus.emit('player:attack', { origin: at, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 6 });
		expect(s.log.find((e) => e.type === 'guardian:resolved')?.payload).toMatchObject({ outcome: 'slain' });
	});
});
