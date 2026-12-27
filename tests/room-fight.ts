import { Scene, Vector3 } from 'three';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { dangerLevel } from '@core/danger';
import { Debug } from '@core/debug';
import { Entities, newRunState, type Damageable, type PlayerHandle } from '@core/entities';
import type { GameEvents } from '@core/events';
import { KingdomStore } from '@core/kingdom';
import { Rng } from '@core/rng';
import { MemoryStorage } from '@core/storage';
import { createCombatSystem } from '../src/systems/combat';
import { createEnemiesSystem } from '../src/systems/enemies';
import { buildObstacles, resolveCircle, stepAround, type Detour } from '../src/systems/enemies/obstacles';
import { modsFor } from '../src/systems/magic/rules';
import { HeirMotor } from '../src/systems/player/motor';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';
import { ROOMS, arrival } from '../src/systems/world/rooms';

/**
 * A scripted heir clears a real room: its own enemies, the ones danger adds, and its blocks. Nothing is drawn, so
 * hundreds of fights take seconds. What it leaves out: gaps can't be dashed, water, pots and coins.
 * e2e/danger-hits.spec.ts plays the same rooms in the whole game.
 */
const DT = 1 / 60;
const HEIR_RADIUS = 0.45;

export interface Style {
	id: string;
	/** Seconds between presses; 0 mashes as fast as the sword goes. */
	swingEvery: number;
	/** Seconds from an enemy coming within reach to the first swing. */
	reaction: number;
	/** No input for this long after a hit. */
	daze: number;
	/** Share of full speed. */
	pace: number;
	/** Seconds from a wind-up nearby to a dash square to it, or null to never dodge. */
	dodgeAfter: number | null;
	/** Dashes at enemies and swings out of the dash, over and over. */
	rushes?: boolean;
	/** Dodges to the open side, not just the one with more floor. */
	picksSide?: boolean;
}

/** The first three as e2e/river-bot.ts has them. */
export const STYLES = {
	new: { id: 'new', swingEvery: 0.4, reaction: 0.6, daze: 0.5, pace: 0.6, dodgeAfter: null },
	steady: { id: 'steady', swingEvery: 0.25, reaction: 0.25, daze: 0, pace: 1, dodgeAfter: null },
	slow: { id: 'slow', swingEvery: 0.8, reaction: 0.8, daze: 0.5, pace: 0.6, dodgeAfter: null },
	masher: { id: 'masher', swingEvery: 0, reaction: 0, daze: 0, pace: 1, dodgeAfter: null },
	rusher: { id: 'rusher', swingEvery: 0, reaction: 0, daze: 0, pace: 1, dodgeAfter: null, rushes: true },
	/** As fast as a thumb goes: about six presses a second. */
	thumb: { id: 'thumb', swingEvery: 0.17, reaction: 0.15, daze: 0, pace: 1, dodgeAfter: null },
	dodger: { id: 'dodger', swingEvery: 0.25, reaction: 0.25, daze: 0, pace: 1, dodgeAfter: 0.3 },
	/** The dodger, picking the side with nobody on it. */
	mover: { id: 'mover', swingEvery: 0.25, reaction: 0.25, daze: 0, pace: 1, dodgeAfter: 0.3, picksSide: true },
} satisfies Record<string, Style>;

export interface FamilyKit {
	seals: string[];
	items: Record<string, number>;
}

/** As `FAMILIES` in e2e/river-bot.ts: danger 0, 1, 2 and 3. */
export const KITS = {
	fresh: { seals: [], items: {} },
	first: { seals: ['seal-stone'], items: { 'founders-gauntlets': 1, 'ember-charm': 1 } },
	middle: { seals: ['seal-stone'], items: { 'founders-gauntlets': 1, 'ember-charm': 1, 'ancestor-blade': 1, 'heartwood-acorn': 1, 'fleet-feather': 1 } },
	strong: { seals: ['seal-stone', 'river-seal'], items: { 'founders-gauntlets': 1, 'ember-charm': 2, 'ancestor-blade': 2, 'heartwood-acorn': 1, 'fleet-feather': 1, 'kingfisher-feather': 1, 'bridge-iron': 1, 'willow-band': 1, 'reed-whistle': 1 } },
} satisfies Record<string, FamilyKit>;

export interface RoomFight {
	level: number;
	foes: number;
	hits: number;
	hearts: number;
	died: boolean;
	kills: number;
	seconds: number;
	/** Most enemies awake at once, and seconds with at least two and three awake. */
	mostAwake: number;
	secondsWithTwo: number;
	secondsWithThree: number;
	/** Shortest time between two enemies starting a wind-up near the heir once the alarm is up, and how often it was under 0.3 s at any time. */
	closestTells: number;
	crowdedTells: number;
	tells: number;
	/** Wind-ups near the heir that came within 3 s of another enemy's, and how many of those were at least 60 degrees round from it. */
	followUps: number;
	fromAnotherSide: number;
	/** Seconds from walking in until each `enemy:alarmed`. */
	alarms: number[];
}

export function roomFight(roomId: string, kit: FamilyKit, style: Style, seed: number, limit = 60): RoomFight {
	const room = ROOMS[roomId]!;
	const bus = new EventBus<GameEvents>();
	const entities = new Entities();
	const kingdom = new KingdomStore(new MemoryStorage(), bus, 'k', seed);
	kingdom.update((s) => {
		for (const id of kit.seals) s.seals[id] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' };
		s.items.push(...Object.keys(kit.items));
	});
	const mods = modsFor(kit.items);
	const at = arrival(room, room.doors[0]!);
	const position = new Vector3(at.x, 0, at.z);
	const handle = { position, facing: new Vector3(0, 0, 1), velocity: new Vector3(), dashing: false, controllable: true };
	entities.player = handle as unknown as PlayerHandle;
	entities.currentRoomId = roomId;
	const motor = new HeirMotor({ ...DEFAULT_TUNING });
	motor.mods = mods;
	const hearts = 3 + mods.maxHearts;
	const heir: Damageable = {
		id: 'player', team: 'player', kind: 'player', subkind: 'heir', roomId, radius: HEIR_RADIUS, maxHealth: hearts, health: hearts,
		position: () => ({ x: position.x, y: 0.85, z: position.z }),
		onHit: (h) => motor.push({ x: h.direction.x * h.knockback, z: h.direction.z * h.knockback }),
	};
	entities.damageables.add(heir);
	const debug = new Debug();
	const ctx = { bus, entities, debug, kingdom, scene: new Scene(), run: newRunState(), rng: new Rng(seed), settings: { get: () => ({ damageTaken: 1 }) } } as unknown as GameContext;
	const enemies = createEnemiesSystem();
	const combat = createCombatSystem();
	enemies.init(ctx);
	combat.init(ctx);
	const hook: Record<string, unknown> = {};
	debug.install(hook, {});
	const game = hook.__game as { enemies: { id: string; kind: string; state: string; x: number; z: number }[] };
	const obstacles = buildObstacles(room, room.states.base);

	const out: RoomFight = { level: dangerLevel(kingdom.get()), foes: 0, hits: 0, hearts: 0, died: false, kills: 0, seconds: limit, mostAwake: 0, secondsWithTwo: 0, secondsWithThree: 0, closestTells: Infinity, crowdedTells: 0, tells: 0, followUps: 0, fromAnotherSide: 0, alarms: [] };
	const rand = new Rng(seed + 1000);
	let time = 0;
	let dazedUntil = 0.2 + rand.next() * 0.6;
	let dodgeAt = Infinity;
	let dodgeFrom = { x: 0, z: 0 };
	let lastTell = -Infinity;
	let lastTeller = '';
	let lastSide = 0;
	bus.on('player:damaged', ({ amount }) => {
		out.hits++;
		out.hearts += amount;
		dazedUntil = Math.max(dazedUntil, time + style.daze);
	});
	bus.on('player:died', () => (out.died = true));
	bus.on('enemy:died', () => out.kills++);
	bus.on('enemy:alarmed', () => out.alarms.push(Math.round(time * 100) / 100));
	bus.on('enemy:telegraph', ({ id, position: p }) => {
		if (Math.hypot(p.x - position.x, p.z - position.z) > 4) return;
		out.tells++;
		if (out.alarms.length && lastTell > out.alarms[0]!) out.closestTells = Math.min(out.closestTells, time - lastTell);
		if (time - lastTell < 0.3) out.crowdedTells++;
		const side = Math.atan2(p.z - position.z, p.x - position.x);
		if (id !== lastTeller && time - lastTell < 3) {
			out.followUps++;
			if (Math.cos(side - lastSide) < 0.5) out.fromAnotherSide++;
		}
		[lastTell, lastTeller, lastSide] = [time, id, side];
		if (style.dodgeAfter === null) return;
		dodgeAt = time + style.dodgeAfter + (rand.next() - 0.5) * 0.1;
		dodgeFrom = { x: p.x, z: p.z };
	});
	bus.emit('room:entered', { roomId, stateId: 'base', fromRoomId: null, doorId: null, spawn: { x: at.x, y: 0, z: at.z } });
	out.foes = game.enemies.length;

	let detour: Detour | null = null;
	let nextPress = 0;
	let lastPress = -Infinity;
	let pressGap = Infinity;
	let engaged: number | null = null;
	let strikeAt = Infinity;
	let nextRush = 0;
	/** Per enemy: the nearest the heir has been, and when. One it can't get at is left alone. */
	const chase = new Map<string, { best: number; at: number }>();
	const left = new Set<string>();
	for (; time < limit && !out.died; time += DT) {
		const alive = game.enemies.filter((e) => !left.has(e.id));
		if (!alive.length) break;
		const awake = new Set(game.enemies.filter((e) => e.state !== 'idle' && e.state !== 'spawning').map((e) => (e.kind === 'swarm' ? e.id.replace(/\.\d+$/, '') : e.id))).size;
		out.mostAwake = Math.max(out.mostAwake, awake);
		if (awake >= 2) out.secondsWithTwo += DT;
		if (awake >= 3) out.secondsWithThree += DT;
		const away = (e: { x: number; z: number }) => Math.hypot(e.x - position.x, e.z - position.z);
		let near = alive[0]!;
		for (const e of alive) if (away(e) < away(near)) near = e;
		const d = away(near) || 1;
		const seen = chase.get(near.id) ?? { best: Infinity, at: time };
		if (d < seen.best - 0.5 || d < 2.6) chase.set(near.id, { best: Math.min(d, seen.best), at: time });
		else if (time - seen.at > 5) left.add(near.id);
		else chase.set(near.id, seen);
		const to = { x: (near.x - position.x) / d, z: (near.z - position.z) / d };

		let move = { x: 0, z: 0 };
		let dash = false;
		let attack = false;
		if (time >= dodgeAt && !motor.dashing) {
			dodgeAt = Infinity;
			const l = Math.hypot(position.x - dodgeFrom.x, position.z - dodgeFrom.z) || 1;
			// Square to the wind-up, to whichever side has more floor.
			const side = [1, -1].map((s) => {
				const dir = { x: (-s * (position.z - dodgeFrom.z)) / l, z: (s * (position.x - dodgeFrom.x)) / l };
				const p = resolveCircle(obstacles, position.x + dir.x * 3.4, position.z + dir.z * 3.4, HEIR_RADIUS);
				const others = style.picksSide ? game.enemies.filter((e) => e.state !== 'idle' && Math.hypot(e.x - dodgeFrom.x, e.z - dodgeFrom.z) > 0.5).map((e) => Math.hypot(e.x - p.x, e.z - p.z)) : [];
				return { dir, room: Math.min(Math.hypot(p.x - position.x, p.z - position.z), ...others) };
			});
			move = (side[0]!.room >= side[1]!.room ? side[0]! : side[1]!).dir;
			dash = true;
		} else if (time >= strikeAt) {
			strikeAt = Infinity;
			attack = true;
			move = to;
		} else if (time >= dazedUntil) {
			if (d > 1.3) {
				const step = 0.1;
				const p = stepAround(obstacles, position, { x: position.x + to.x * step, z: position.z + to.z * step }, near, HEIR_RADIUS, detour);
				detour = p.detour;
				const l = Math.hypot(p.x - position.x, p.z - position.z) || 1;
				move = { x: ((p.x - position.x) / l) * style.pace, z: ((p.z - position.z) / l) * style.pace };
			}
			if (style.rushes && d < 4 && time >= nextRush && !motor.dashing) {
				dash = true;
				move = to;
				nextRush = time + 0.5;
				strikeAt = time + 0.07;
			} else if (d < 2.6) {
				engaged ??= time;
				if (time - engaged >= style.reaction && time >= nextPress) {
					attack = true;
					nextPress = time + style.swingEvery;
				}
			} else engaged = null;
		}
		if (attack) {
			pressGap = time - lastPress;
			lastPress = time;
		}
		const step = motor.step(DT, { move, dash, attack, aim: dash ? null : to });
		if (step.dashStarted) bus.emit('player:dash', { from: heir.position(), direction: { x: step.dashStarted.x, y: 0, z: step.dashStarted.z } });
		if (step.swing) {
			const s = step.swing;
			bus.emit('player:attack', { origin: { x: position.x + s.direction.x * s.reach, y: 0.5, z: position.z + s.direction.z * s.reach }, direction: { x: s.direction.x, y: 0, z: s.direction.z }, radius: s.radius, damage: s.damage, knockback: s.knockback, pressGap, ...(s.combo === -1 && { dashStrike: true as const }) });
		}
		const p = resolveCircle(obstacles, position.x + step.delta.x, position.z + step.delta.z, HEIR_RADIUS);
		position.x = p.x;
		position.z = p.z;
		handle.dashing = motor.dashing || (step.dashEnded && !step.swing);
		combat.update?.(DT);
		enemies.update?.(DT);
	}
	out.seconds = Math.min(time, limit);
	return out;
}
