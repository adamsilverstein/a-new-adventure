import { Scene, Vector3 } from 'three';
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

export interface FightPlan {
	/** `stand` never walks; `chase` runs at the nearest enemy. Both face it and swing. */
	feet: 'stand' | 'chase';
	/** Seconds between presses; 0 mashes as fast as the sword goes. */
	swingEvery: number;
	/** Seconds into the fight of the first press. */
	firstPress: number;
	/** Seconds from a wind-up starting to a sideways dash away from it, or null to never dodge. */
	dodgeAfter: number | null;
	/**
	 * Dash strikes at a tank whose boat is on: `mash` goes in every 0.6 s come what may, `timed` waits
	 * until one would break it and then takes `strikeAfter` seconds to act. By default, none.
	 */
	strike?: 'mash' | 'timed';
	strikeAfter?: number;
	/** Dodge a tank's slam, then back off and stay out until the claw is down. By default they walk straight back in. */
	waits?: boolean;
	/** Each dodge and strike comes up to this many seconds early or late, and dodges go either way. */
	wobble?: number;
	/** Family items worn. */
	items: Record<string, number>;
	/** Any room of the area whose numbers the enemies get. */
	room: string;
	foes: { kind: 'rusher' | 'weak-rusher' | 'caster' | 'swarm' | 'tank'; x: number; z: number; count?: number; perch?: boolean }[];
	seed: number;
	/** Hold everything still for 5 steps on each blow that lands, as juice/ does. Presses keep their own time through it. */
	pauses?: boolean;
	/** The family has broken a seal, so rushers answer mashing (#645). */
	sealBroken?: boolean;
}

export interface FightResult {
	/** Hits the heir took, and the hearts they cost. */
	hits: number;
	hearts: number;
	/** Times a tank's boat came off. */
	breaks: number;
	/** Wind-ups that ended in an attack or a bolt. */
	attacks: number;
	tells: number;
	kills: number;
	/** Most rushers springing back from a masher at once (#645). */
	springing: number;
	seconds: number;
}

export function fight(plan: FightPlan, limit = 30): FightResult {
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
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', 1);
	if (plan.sealBroken) kingdom.update((s) => void (s.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
	const ctx = {
		bus, entities, debug, kingdom, scene: new Scene(), run: newRunState(), rng: new Rng(plan.seed),
		settings: { get: () => ({ damageTaken: 1 }) },
	} as unknown as GameContext;
	const enemies = createEnemiesSystem();
	const combat = createCombatSystem();
	enemies.init(ctx);
	combat.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { do(name: string, ...args: unknown[]): unknown; enemies: { id: string; kind: string; state: string; x: number; z: number; braced?: boolean }[] };

	const out: FightResult = { hits: 0, hearts: 0, breaks: 0, attacks: 0, tells: 0, kills: 0, springing: 0, seconds: limit };
	const nerves = new Rng(plan.seed + 1000);
	const late = () => (plan.wobble ? (nerves.next() * 2 - 1) * plan.wobble : 0);
	let time = 0;
	let dodgeAt = Infinity;
	let side = 1;
	let strikeLate = late();
	let dodgeFrom = { x: 0, z: 0 };
	bus.on('player:damaged', ({ amount }) => {
		out.hits++;
		out.hearts += amount;
	});
	bus.on('enemy:armour-broken', () => out.breaks++);
	bus.on('enemy:attack', () => out.attacks++);
	bus.on('enemy:died', () => out.kills++);
	bus.on('enemy:telegraph', ({ position: p }) => {
		out.tells++;
		if (plan.dodgeAfter === null || Math.hypot(p.x - position.x, p.z - position.z) > 4) return;
		dodgeAt = time + Math.max(0, plan.dodgeAfter + late());
		if (plan.wobble) side = nerves.next() < 0.5 ? 1 : -1;
		dodgeFrom = { x: p.x, z: p.z };
	});
	for (const f of plan.foes) {
		if (f.perch) game.do('spawnPerched', f.x, f.z);
		else game.do('spawnEnemy', f.kind, f.x, f.z, f.count);
	}

	let nextPress = plan.firstPress;
	let lastPress = -Infinity;
	let pressGap = Infinity;
	let held = 0;
	if (plan.pauses) bus.on('combat:hit', () => (held = 5));
	/** When the attack that turns a dash into a strike is pressed, a human moment after it. */
	let strikeAt = Infinity;
	let lastStrike = -Infinity;
	let shutSince = 0;
	for (; time < limit; time += DT) {
		const alive = game.enemies;
		if (!alive.length) {
			out.seconds = time;
			break;
		}
		out.springing = Math.max(out.springing, alive.filter((e) => e.state === 'spring').length);
		if (held > 0) {
			held--;
			continue;
		}
		let near = alive[0]!;
		const away = (e: { x: number; z: number }) => Math.hypot(e.x - position.x, e.z - position.z);
		for (const e of alive) if (away(e) < away(near)) near = e;
		const d = away(near) || 1;
		const to = { x: (near.x - position.x) / d, z: (near.z - position.z) / d };
		let move = { x: 0, z: 0 };
		const tank = near.kind === 'tank';
		const winding = tank && (near.state === 'telegraph' || near.state === 'lunge');
		if (plan.feet === 'chase' && d > (tank ? 1.6 : 1.3) && !(plan.waits && winding)) move = to;
		// Dodged already: out of the slam's reach, and stay there.
		else if (plan.waits && winding && dodgeAt === Infinity && d < 3.6) move = { x: -to.x, z: -to.z };
		// One who waits doesn't lose the dodge to a dash already under way.
		let dash = time >= dodgeAt && !(plan.waits && motor.dashing);
		if (dash) {
			dodgeAt = Infinity;
			const l = Math.hypot(position.x - dodgeFrom.x, position.z - dodgeFrom.z) || 1;
			// Square to the lunge, which goes where the wind-up pointed.
			move = { x: (-side * (position.z - dodgeFrom.z)) / l, z: (side * (position.x - dodgeFrom.x)) / l };
		}
		const boatOn = tank && near.state !== 'open';
		if (!boatOn || near.braced || near.state === 'spawning') shutSince = time;
		const strike = time >= strikeAt;
		if (strike) strikeAt = Infinity;
		else if (plan.strike && !dash && !motor.dashing && boatOn && d < 4 && strikeAt === Infinity && time - lastStrike >= 0.6) {
			if (plan.strike === 'mash' || (time - shutSince >= (plan.strikeAfter ?? 0) + strikeLate && dodgeAt === Infinity && !(plan.waits && winding))) {
				dash = true;
				move = to;
				lastStrike = time;
				strikeLate = late();
				strikeAt = time + 0.07;
			}
		}
		// An heir who times their strikes doesn't waste swings on the boat.
		const swings = !(plan.strike === 'timed' && boatOn);
		const attack = strike || (swings && !dash && !motor.dashing && d < 6 && time >= nextPress);
		if (attack) {
			pressGap = time - lastPress;
			lastPress = time;
			nextPress = time + plan.swingEvery;
		}
		const step = motor.step(DT, { move, dash, attack, aim: dash ? null : to });
		if (step.dashStarted) bus.emit('player:dash', { from: heir.position(), direction: { x: step.dashStarted.x, y: 0, z: step.dashStarted.z } });
		if (step.swing) {
			const s = step.swing;
			bus.emit('player:attack', { origin: { x: position.x + s.direction.x * s.reach, y: 0.5, z: position.z + s.direction.z * s.reach }, direction: { x: s.direction.x, y: 0, z: s.direction.z }, radius: s.radius, damage: s.damage, knockback: s.knockback, pressGap, ...(s.combo === -1 && { dashStrike: true as const }) });
		}
		position.x += step.delta.x;
		position.z += step.delta.z;
		handle.dashing = motor.dashing || (step.dashEnded && !step.swing);
		combat.update?.(DT);
		enemies.update?.(DT);
	}
	return out;
}

/** What a tank asleep 9 m off says when two spells land on it, on the real combat/ and enemies/. */
export function wokenBySpell(): string[] {
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	entities.currentRoomId = 'bridge-foot';
	entities.player = { position: new Vector3(), facing: new Vector3(0, 0, 1), velocity: new Vector3(), dashing: false, controllable: true } as unknown as PlayerHandle;
	const debug = new Debug();
	const ctx = {
		bus, entities, debug, kingdom: new KingdomStore(new MemoryStorage(), bus, 'k', 1), scene: new Scene(), run: newRunState(), rng: new Rng(1),
		settings: { get: () => ({ damageTaken: 1 }) },
	} as unknown as GameContext;
	const enemies = createEnemiesSystem();
	const combat = createCombatSystem();
	enemies.init(ctx);
	combat.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	(hook.__game as { do(name: string, ...args: unknown[]): unknown }).do('spawnEnemy', 'tank', 9, 0);
	const said: string[] = [];
	bus.on('enemy:woke', () => said.push('enemy:woke'));
	const step = (seconds: number) => {
		for (let t = 0; t < seconds; t += DT) enemies.update?.(DT);
	};
	step(1);
	for (const id of ['a', 'b']) {
		bus.emit('spell:attack', { id, spellId: 'ember', origin: { x: 9, y: 0.5, z: 0 }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 1, knockback: 1, burns: false });
		step(0.2);
	}
	return said;
}
