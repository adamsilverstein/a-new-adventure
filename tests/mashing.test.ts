import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { Debug } from '@core/debug';
import { Entities, newRunState, type Damageable, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { createCombatSystem } from '../src/systems/combat';
import { createEnemiesSystem } from '../src/systems/enemies';
import { modsFor } from '../src/systems/magic/rules';
import { HeirMotor } from '../src/systems/player/motor';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';

/**
 * A scripted heir against enemies spawned in the open, on the real motor, combat/ and enemies/.
 * Systems can't import each other, so this lives outside src/systems.
 */
const DT = 1 / 60;

interface FightPlan {
	/** `stand` never walks; `chase` runs at the nearest enemy. Both face it and swing. */
	feet: 'stand' | 'chase';
	/** Seconds between presses; 0 mashes as fast as the sword goes. */
	swingEvery: number;
	/** Seconds into the fight of the first press. */
	firstPress: number;
	/** Seconds from a wind-up starting to a sideways dash away from it, or null to never dodge. */
	dodgeAfter: number | null;
	/** Family items worn. */
	items: Record<string, number>;
	/** Any room of the area whose numbers the enemies get. */
	room: string;
	foes: { kind: 'rusher' | 'weak-rusher' | 'caster' | 'swarm'; x: number; z: number; count?: number }[];
	seed: number;
}

interface FightResult {
	/** Hits the heir took. */
	hits: number;
	/** Wind-ups that ended in an attack or a bolt. */
	attacks: number;
	tells: number;
	kills: number;
	seconds: number;
}

function fight(plan: FightPlan, limit = 30): FightResult {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	entities.currentRoomId = plan.room;
	const position = new Vector3();
	const handle = { position, facing: new Vector3(0, 0, 1), velocity: new Vector3(), dashing: false, controllable: true };
	entities.player = handle as unknown as PlayerHandle;
	const motor = new HeirMotor({ ...DEFAULT_TUNING });
	motor.mods = modsFor(plan.items);
	// Hearts enough that no fight ends early: the count of hits is the measure.
	const heir: Damageable = {
		id: 'player', team: 'player', kind: 'player', subkind: 'heir', roomId: plan.room, radius: 0.45, maxHealth: 1000, health: 1000,
		position: () => ({ x: position.x, y: 0.85, z: position.z }),
		onHit: (h) => motor.push({ x: h.direction.x * h.knockback, z: h.direction.z * h.knockback }),
	};
	entities.damageables.add(heir);
	const debug = new Debug();
	const ctx = {
		bus, entities, debug, kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(plan.seed),
		settings: { get: () => ({ damageTaken: 1 }) },
	} as unknown as GameContext;
	const enemies = createEnemiesSystem();
	const combat = createCombatSystem();
	enemies.init(ctx);
	combat.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { do(name: string, ...args: unknown[]): unknown; enemies: { id: string; x: number; z: number }[] };

	const out: FightResult = { hits: 0, attacks: 0, tells: 0, kills: 0, seconds: limit };
	let time = 0;
	let dodgeAt = Infinity;
	let dodgeFrom = { x: 0, z: 0 };
	bus.on('player:damaged', () => out.hits++);
	bus.on('enemy:attack', () => out.attacks++);
	bus.on('enemy:died', () => out.kills++);
	bus.on('enemy:telegraph', ({ position: p }) => {
		out.tells++;
		if (plan.dodgeAfter === null || Math.hypot(p.x - position.x, p.z - position.z) > 4) return;
		dodgeAt = time + plan.dodgeAfter;
		dodgeFrom = { x: p.x, z: p.z };
	});
	for (const f of plan.foes) game.do('spawnEnemy', f.kind, f.x, f.z, f.count);

	let nextPress = plan.firstPress;
	for (; time < limit; time += DT) {
		const alive = game.enemies;
		if (!alive.length) {
			out.seconds = time;
			break;
		}
		let near = alive[0]!;
		const away = (e: { x: number; z: number }) => Math.hypot(e.x - position.x, e.z - position.z);
		for (const e of alive) if (away(e) < away(near)) near = e;
		const d = away(near) || 1;
		const to = { x: (near.x - position.x) / d, z: (near.z - position.z) / d };
		let move = { x: 0, z: 0 };
		if (plan.feet === 'chase' && d > 1.3) move = to;
		const dash = time >= dodgeAt;
		if (dash) {
			dodgeAt = Infinity;
			const l = Math.hypot(position.x - dodgeFrom.x, position.z - dodgeFrom.z) || 1;
			// Square to the lunge, which goes where the wind-up pointed.
			move = { x: -(position.z - dodgeFrom.z) / l, z: (position.x - dodgeFrom.x) / l };
		}
		const attack = !dash && !motor.dashing && d < 6 && time >= nextPress;
		if (attack) nextPress = time + plan.swingEvery;
		const step = motor.step(DT, { move, dash, attack, aim: dash ? null : to });
		if (step.dashStarted) bus.emit('player:dash', { from: heir.position(), direction: { x: step.dashStarted.x, y: 0, z: step.dashStarted.z } });
		if (step.swing) {
			const s = step.swing;
			bus.emit('player:attack', { origin: { x: position.x + s.direction.x * s.reach, y: 0.5, z: position.z + s.direction.z * s.reach }, direction: { x: s.direction.x, y: 0, z: s.direction.z }, radius: s.radius, damage: s.damage, knockback: s.knockback });
		}
		position.x += step.delta.x;
		position.z += step.delta.z;
		handle.dashing = motor.dashing || (step.dashEnded && !step.swing);
		combat.update?.(DT);
		enemies.update?.(DT);
	}
	return out;
}

const BARE = {};
const BLADE = { 'ancestor-blade': 1 };
type Style = Pick<FightPlan, 'feet' | 'swingEvery' | 'dodgeAfter' | 'items' | 'room'>;

/** Hits taken from one rusher, with the first press at 24 points over a second, so it arrives at every point of the combo. */
function hitsTaken(style: Style): number[] {
	return Array.from({ length: 24 }, (_, n) => {
		const r = fight({ ...style, seed: n + 1, firstPress: n / 24, foes: [{ kind: 'rusher', x: 6, z: 0.1 }] });
		expect(r.kills).toBe(1);
		return r.hits;
	});
}
const meanHits = (style: Style) => hitsTaken(style).reduce((a, b) => a + b) / 24;

describe('mashing at a rusher', () => {
	const mash = { feet: 'stand', swingEvery: 0, dodgeAfter: null } as const;

	it.each([
		['the forest, no items', 'forest-edge', BARE],
		['the river, no items', 'willow-gate', BARE],
		['the river, the ancestor\'s blade', 'willow-gate', BLADE],
	])('costs a heir who stands still a hit: %s', (_name, room, items) => {
		const hits = meanHits({ ...mash, room, items });
		expect(hits).toBeGreaterThanOrEqual(0.7);
		// One lesson a fight, not a beating: a new heir has three hearts.
		expect(hits).toBeLessThanOrEqual(1);
	});

	it.each([
		['the forest', 'forest-edge'],
		['the river', 'willow-gate'],
	])('costs nothing to one who mashes but dodges the wind-up: %s', (_name, room) => {
		for (const feet of ['stand', 'chase'] as const) expect(meanHits({ feet, swingEvery: 0, dodgeAfter: 0.3, items: BARE, room }), feet).toBe(0);
	});

	it('leaves most slow new players who never dodge a heart to spare after the village\'s two rushers', () => {
		// Nothing heals between market-street and back-alley, so their hits add up. The one swing speed that ever
		// costs all three hearts (0.8 s, standing still, about one trip in seven) did so before enemies shrugged.
		for (const feet of ['stand', 'chase'] as const)
			for (const swingEvery of [0.6, 0.7, 0.8, 0.9, 1]) {
				const [first, second] = ['market-street', 'back-alley'].map((room) => hitsTaken({ feet, swingEvery, dodgeAfter: null, items: BARE, room }));
				const trips = first!.flatMap((a) => second!.map((b) => a + b));
				const lost = trips.filter((hits) => hits >= 3).length / trips.length;
				expect(lost, `${feet}, a swing every ${swingEvery} s`).toBeLessThanOrEqual(swingEvery === 0.8 && feet === 'stand' ? 0.2 : 0);
			}
	});
});
