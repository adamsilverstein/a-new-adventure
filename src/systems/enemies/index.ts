import type { Group, Mesh } from 'three';
import { lifeOf } from '@core/life';
import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel, isAmbusher } from '@core/danger';
import type { HitInfo } from '@core/entities';
import { groups, Layer } from '@core/physics';
import type { Grudge } from '@core/kingdom';
import type { Rng } from '@core/rng';
import { registerStrings } from '@core/strings';
import type { RoomArea, RoomId, RoomStateId } from '@core/types';
import { RIVER_OPEN, ROOMS, START_ROOM, canReach, isFirstLook, onFirstLook, spawnsIn, thiefSpawn, type SpawnDef } from '../world/rooms';
import { ALARM, Alarm, flankFor, hearsAlarm } from './alarm';
import { AlarmMarks, hopHeight } from './alarm-view';
import { alarmBrain, closeIn, createBrain, rallyBrain, springBrain, staggerBrain, stepBrain, type Brain } from './ai';
import { soak, strikeArmour } from './armour';
import { BRAMBLE_SLOW, blocksShot, buildObstacles, clearBramble, inBramble, resolveCircle, stepAround, type Detour, type Obstacles } from './obstacles';
import { deflectBolt, firstTouch, judgeSwing, lateDeflect, stepProjectiles, type Projectile } from './projectiles';
import { CAPE_MOMENT, LooseCape, THIEF_STRINGS, ThiefName } from './thief';
import { SPRING, leapHeight, springWay } from './spring';
import { SWARM, alarmSwarm, aliveCount, createSwarm, hitSwarm, killSwarmMember, stepSwarm, type Swarm } from './swarm';
import { DEFLECT, HOME_EXIT_CALM, SPAWN_GRACE, TUNING, perchedFirstShot, swarmCountFor, tuningFor, type EnemyKind } from './tuning';
import { behindBoat } from './hidden';
import { createTankView, prepareTankModel, slamAim, tankWarmUp, type TankView } from './tank-view';
import { createCritterView, createEnemyView, createShotView, createSwarmTellView, createWarmUp, prepareEnemyModels, type EnemyView, type ShotView, type SwarmTellView } from './views';

/** Enemy body centre height, for event positions. */
const BODY_Y = 0.6;
const SHOT_Y = 1;
/** Not in the fight yet, or out of it. */
const RESTING: ReadonlySet<Brain['state']> = new Set(['spawning', 'idle', 'alarmed', 'dead']);
/** Foot of the alarm's mark: clear of the tallest head, mid-jump. */
const HEAD_Y = 2;
/** Metres a beaten body is thrown, by an ordinary blow and by one of more than `heavyFrom` knockback. */
const THROW = { light: 1.2, heavy: 2.1, critter: 1.5, tank: 0.8, heavyFrom: 7 } as const;
const blowOf = (hit: HitInfo) => ({ x: hit.direction.x, z: hit.direction.z, knockback: hit.knockback });

/** How far through its wind-up it is, 0 to 1, or null. A spring back is the first part of the counter's. */
function telling(b: Brain): number | null {
	const total = SPRING.time + SPRING.tell;
	if (b.state === 'spring') return (SPRING.time - b.timer) / total;
	if (b.state !== 'telegraph') return null;
	return b.spring ? 1 - b.timer / total : 1 - b.timer / b.tuning.telegraph;
}

/** Frames the warm-up is drawn for in a new room. Three draws shadows with the lights of the frame before, so one is too few. */
const WARM_FRAMES = 4;
/** Swarm critters hover higher than they are wide. */
const CRITTER_Y = 0.75;
/** Height of a tank's collider: taller than the heir, who only walks into it. */
const SOLID_HEIGHT = 2;

type Collider = ReturnType<GameContext['physics']['world']['createCollider']>;

interface Enemy {
	id: string;
	/** `roomId:spawnId`, remembered for the run once killed. */
	spawnKey: string;
	roomId: RoomId;
	brain: Brain;
	view: EnemyView;
	/** Where it leaps out from as it arrives: only its look moves, it stands where it lands. */
	from: { x: number; z: number } | null;
	/** The same view, for a tank. */
	tank: TankView | null;
	/** `enemy:woke` has been sent. */
	woken: boolean;
	/** It has gone round to a side of its own once (#615). */
	rallied: boolean;
	/** It has a fallen heir's cape (#638). */
	thief: ThiefName | null;
	unregister: () => void;
	/** The path it is following round blocks, if any. */
	detour: Detour | null;
	/** Only a tank's: solid to the heir's walk, so it can't be shoved about. A dash still goes through. */
	solid: Collider | null;
}

/** Saved per kingdom. Kept for one heir: another generation starts it again. */
interface EnemiesSlice {
	generation: number;
	/** Danger level each room was met at. */
	met: Record<RoomId, number>;
}

interface CritterBody {
	/** `roomId:spawnId.index`, remembered for the run once killed. */
	id: string;
	view: EnemyView;
	unregister: () => void;
}

/** One swarm: a shared brain, one damageable per critter, and the group tell. */
interface SwarmGroup {
	id: string;
	roomId: RoomId;
	swarm: Swarm;
	/** Indexed like `swarm.members`; null once that critter has gone. */
	bodies: (CritterBody | null)[];
	tell: SwarmTellView;
	/** As an enemy's. */
	from: { x: number; z: number } | null;
}

/** Height of the leap out of a hedge, metres. */
const LEAP = 0.9;

/**
 * enemies/ (#5): melee rusher and ranged caster AI, spawning from room data,
 * and enemy projectiles. Attacks are requests: `enemy:attack` for melee and
 * for a projectile touching the heir; combat/ decides whether they land.
 */
export function createEnemiesSystem(opts: { deflect?: boolean } = {}): GameSystem {
	/** Deflect ships with the river (#289): with it shut every bolt is swatted, as in M2. */
	const canDeflect = opts.deflect ?? RIVER_OPEN;
	let ctx: GameContext;
	let rng: Rng;
	let obstacles: Obstacles | null = null;
	const enemies = new Map<string, Enemy>();
	const swarms = new Map<string, SwarmGroup>();
	/** Hitting one wakes its neighbours, where `alarmOn` (#615). */
	const alarm = new Alarm();
	let alarmOn = false;
	/** The family is new to this (`ALARM.joinsFrom`): whoever hears watches from where it stands until the fight it heard is over. */
	let watchful = false;
	let marks: AlarmMarks | null = null;
	/** Somebody here has heard: the group takes turns from now on. */
	let raised = false;
	/** `now` when any enemy last started a wind-up. */
	let lastTell = -Infinity;
	/** An heir's cape, on its way down from the enemy that had it. */
	let loose: LooseCape | null = null;
	/** Beaten bodies still falling after the enemy left the simulation. */
	const dying: { view: EnemyView; puffed: boolean; size: number }[] = [];
	const shots = new Map<string, { p: Projectile; view: ShotView }>();
	/** Spawn points killed this run, so walking back into a room doesn't refill it. */
	const killed = new Set<string>();
	let killedRunId = '';
	/** An ambush's own aren't kept past a closed tab: it starts over (#830). */
	const beaten = (spawnKey: string): void => {
		killed.add(spawnKey);
		if (!isAmbusher(spawnKey)) lifeOf(ctx.kingdom).beaten.push(spawnKey);
	};
	/**
	 * Brambles broken this run, as `roomId:propId`. world/ keeps brambles per run, not in
	 * `kingdom.rooms[room].cleared`, so enemies track them too: a hedge broken and left
	 * behind must not slow anyone on the way back.
	 */
	const smashedBrambles = new Set<string>();
	let warmUp: Group | null = null;
	let warm = 0;
	/** Danger level this heir first met each room at (#569), so a seal or a find doesn't refill rooms already fought through. Saved, or a reload would. */
	function metLevel(roomId: RoomId, record: boolean): number {
		const save = ctx.kingdom.get();
		const slice = ctx.kingdom.slice<Partial<EnemiesSlice>>('enemies', () => ({}));
		if (slice.generation !== save.generation) {
			slice.generation = save.generation;
			slice.met = {};
		}
		const met = (slice.met ??= {});
		const level = met[roomId] ?? dangerLevel(save);
		if (record && met[roomId] === undefined) {
			met[roomId] = level;
			ctx.kingdom.save();
		}
		return level;
	}
	let shotSeq = 0;
	let debugSeq = 0;
	/** Deflect window in seconds: the base plus `HeirMods.deflectWindowMs`. */
	let deflectWindow = DEFLECT.windowMs / 1000;
	/** Simulated seconds, for the age of the last swing. */
	let now = 0;
	/** Real seconds between the presses behind the heir's last swing. This handler runs before combat/ settles the swing. */
	let pressGap = Infinity;
	/** The heir's last swing, so a bolt arriving just after it is still met (the swing came early). */
	let lastSwing: { at: number; direction: { x: number; z: number } } | null = null;

	function areaOf(roomId: RoomId): RoomArea | undefined {
		return ROOMS[roomId]?.area;
	}

	function spawn(kind: EnemyKind, roomId: RoomId, x: number, z: number, spawnId: string, calm = 0, opts: { health?: number; perch?: boolean; firstShot?: number; hunts?: boolean; from?: { x: number; z: number }; thief?: Grudge } = {}): Enemy {
		const usual = { ...tuningFor(kind, areaOf(roomId)), ...(opts.health !== undefined && { health: opts.health }) };
		// An ambusher knows where the heir is: the doors stay shut until it is beaten.
		const tuning = opts.hunts ? { ...usual, aggro: Infinity } : usual;
		const id = `${roomId}:${spawnId}`;
		const brain = createBrain(kind, x, z, rng.next() < 0.5 ? 1 : -1, calm, { tuning, perch: opts.perch, firstShot: opts.firstShot });
		const tank: TankView | null = kind === 'tank' ? createTankView(tuning) : null;
		const view: EnemyView = kind === 'tank' ? tank! : createEnemyView(kind, tuning.radius, tuning.radius + 0.2, opts.thief !== undefined);
		view.group.position.set(x, 0, z);
		ctx.scene.add(view.group);
		const enemy: Enemy = {
			id,
			spawnKey: id,
			roomId,
			brain,
			view,
			from: opts.from ?? null,
			tank,
			woken: false,
			rallied: false,
			thief: opts.thief ? new ThiefName(opts.thief, view.group) : null,
			solid: tank ? solidBody(x, z, tuning.radius) : null,
			detour: null,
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
				awake: () => brain.state !== 'idle' && brain.state !== 'spawning',
				windingUp: () => telling(brain) !== null,
				...(tank && {
					aim: () => slamAim(brain, tuning),
				}),
				...(tuning.armour && { soak: (hit) => soak(brain, hit.amount, hit.dashStrike === true) }),
				evades: (hit) => hit.amount >= (ctx.entities.damageables.get(id)?.health ?? 0) && mashed(brain, hit) && springBack(enemy),
				onHit: (hit) => {
					enemy.thief?.hide();
					cry(brain);
					rally(enemy);
					if (tuning.armour) {
						const answer = strikeArmour(brain, hit.amount, hit.dashStrike === true);
						if (answer === 'shrugged') {
							view.shrug();
							return 'shrugged';
						}
						view.flash(blowOf(hit));
						if (answer === 'broke') breakArmour(enemy, hit.direction);
						return;
					}
					if (staggerBrain(brain, { x: hit.direction.x, z: hit.direction.z }, hit.knockback)) {
						view.shrug();
						return 'shrugged';
					}
					view.setTelegraph(null);
					view.flash(blowOf(hit));
				},
				onDeath: (hit) => {
					brain.state = 'dead';
					beaten(enemy.spawnKey);
					// Before the body is thrown, so the cape lifts off where it stood.
					const home = comesHome(enemy);
					const cape = home ? enemy.view.loosen?.() : null;
					remove(enemy, hit);
					if (cape) drape(cape);
					if (home) settle(brain);
				},
			}),
		};
		enemies.set(id, enemy);
		ctx.bus.emit('enemy:spawned', { id, kind, roomId, position: { x, y: BODY_Y, z } });
		return enemy;
	}

	/**
	 * The spawn here that has a fallen heir's cape (#638), if any. When its own is gone another of its kind takes over;
	 * when there is none the grudge is over, and loot/ sets the coins down where the heir fell.
	 */
	function thiefHere(roomId: RoomId, stateId: RoomStateId, spawns: readonly SpawnDef[]): string | null {
		const save = ctx.kingdom.get();
		const grudge = save.grudge;
		// Not for the heir who fell to it: they are dead, or it is a room looked at behind the title.
		if (!grudge || grudge.roomId !== roomId || grudge.generation >= save.generation) return null;
		const who = thiefSpawn(grudge, spawns.filter((s) => !killed.has(`${roomId}:${s.id}`)), canReach(ROOMS[roomId]!, stateId));
		if (who?.id === grudge.spawnId) return who.id;
		ctx.kingdom.update((s) => {
			if (who) s.grudge!.spawnId = who.id;
			else delete s.grudge;
		});
		ctx.kingdom.save();
		return who?.id ?? null;
	}

	/**
	 * Whether beating this one ends the grudge. Not once the heir has fallen, to a spell of theirs still in the air: the
	 * coins would burst out with nobody to pick them up. Nor when the grudge is another's by now.
	 */
	function comesHome(enemy: Enemy): boolean {
		const { grudge } = ctx.kingdom.get();
		return enemy.thief !== null && !heirFallen() && grudge !== undefined && `${grudge.roomId}:${grudge.spawnId}` === enemy.spawnKey;
	}

	function drape(cape: Mesh): void {
		loose?.dispose();
		loose = new LooseCape(cape);
		ctx.scene.add(loose.group);
		if (!othersUp()) ctx.time.linger(CAPE_MOMENT);
	}

	/** The one with the cape is beaten: the grudge is over, and what it took comes back. */
	function settle(at: { x: number; z: number }): void {
		const grudge = ctx.kingdom.get().grudge;
		if (!grudge) return;
		ctx.kingdom.update((s) => delete s.grudge);
		const { name, heirName, generation, relicId, roomId } = grudge;
		ctx.bus.emit('grudge:beaten', { name, heirName, fromGeneration: generation, relicId, roomId, position: { x: at.x, y: 0, z: at.z } });
	}

	/** Everyone idle, with where they are. A tank sleeps through it: waking one is the heir's choice. An ambusher needs no telling. */
	function sleepers(): { id: string; x: number; z: number }[] {
		const out: { id: string; x: number; z: number }[] = [];
		for (const { id, brain: b } of enemies.values()) if (b.kind !== 'tank' && !isAmbusher(id) && !b.roused && (b.state === 'idle' || b.state === 'spawning')) out.push({ id, x: b.x, z: b.z });
		for (const g of swarms.values()) if (!isAmbusher(g.id) && g.swarm.alarmed === null && (g.swarm.state === 'idle' || g.swarm.state === 'spawning')) out.push({ id: g.id, x: g.swarm.homeX, z: g.swarm.homeZ });
		return out;
	}

	/** One was hit, or has just heard: whoever is idle nearby will hear it next. */
	function cry(from: { x: number; z: number }): void {
		if (alarmOn && !heirFallen()) alarm.cry(from, sleepers());
	}

	/** In a group that is up, no more than `ALARM.together` wind up at once, and never two on the same beat. Swarms don't ask: they keep their own time. */
	function myTurn(): boolean {
		let winding = 0;
		for (const e of enemies.values()) if (e.brain.state === 'telegraph') winding++;
		return winding < ALARM.together && now - lastTell >= ALARM.turn;
	}

	/** Which side of the heir each of the others is on, or is making for. */
	function sidesTaken(heir: { x: number; z: number }, but: Enemy): number[] {
		return [...enemies.values()]
			.filter((o) => o !== but && o.brain.tuning.melee && o.brain.state !== 'idle' && o.brain.state !== 'spawning')
			.map((o) => o.brain.flank?.angle ?? Math.atan2(o.brain.z - heir.z, o.brain.x - heir.x));
	}

	/** The rest of the group, already on its way when `hit` is struck, spreads out round the heir. Once each. */
	function rally(hit: Enemy): void {
		const heir = target();
		if (!alarmOn || watchful || !heir) return;
		for (const e of enemies.values()) {
			const b = e.brain;
			if (e === hit || isAmbusher(e.id) || e.rallied || !b.tuning.melee || b.kind === 'tank' || b.state !== 'chase') continue;
			if (Math.hypot(b.x - heir.x, b.z - heir.z) <= ALARM.flankRadius) continue;
			e.rallied = raised = true;
			rallyBrain(b, flankFor(b, heir, sidesTaken(heir, e)));
		}
	}

	/** An idle enemy or swarm hears its neighbour. */
	function hear(id: string, heir: { x: number; z: number } | null): void {
		const e = enemies.get(id);
		const g = swarms.get(id);
		if (e) {
			if (!alarmBrain(e.brain, heir && !watchful && e.brain.tuning.melee ? flankFor(e.brain, heir, sidesTaken(heir, e)) : null)) return;
			e.rallied = true;
		} else if (!g || !alarmSwarm(g.swarm)) return;
		raised = true;
		const at = e ? e.brain : { x: g!.swarm.homeX, z: g!.swarm.homeZ };
		const who = e?.id ?? g!.bodies.find((b) => b !== null)!.id;
		marks?.show(id);
		ctx.bus.emit('enemy:alarmed', { id: who, kind: e?.brain.kind ?? 'swarm', roomId: (e ?? g)!.roomId, position: { x: at.x, y: BODY_Y, z: at.z } });
		cry(at);
	}

	/** Somebody is up and after the heir. */
	function fighting(): boolean {
		for (const { brain: b } of enemies.values()) if (b.kind !== 'tank' && !RESTING.has(b.state)) return true;
		for (const { swarm: s } of swarms.values()) if (s.alarmed === null && s.state !== 'idle' && s.state !== 'spawning') return true;
		return false;
	}

	/** Whether the heir still has a fight on, or one about to start: a tank counts, and whoever has heard and will join. */
	function othersUp(): boolean {
		if (fighting() || (!watchful && alarm.pending)) return true;
		for (const { brain: b } of enemies.values()) if (b.state !== 'idle' && b.state !== 'spawning' && !(watchful && b.state === 'alarmed')) return true;
		return !watchful && [...swarms.values()].some((g) => g.swarm.alarmed !== null);
	}

	/** Those that heard hold still, unless the heir comes as near as would have woken them anyway. */
	function watch(heir: { x: number; z: number }): void {
		for (const { brain: b } of enemies.values()) if (b.state === 'alarmed' && Math.hypot(b.x - heir.x, b.z - heir.z) > b.tuning.aggro) b.timer = Math.max(b.timer, 0.1);
		for (const { swarm: s } of swarms.values()) if (s.alarmed !== null && Math.hypot(s.homeX - heir.x, s.homeZ - heir.z) > SWARM.aggro) s.alarmed = Math.max(s.alarmed, 0.1);
	}

	/** A blow from a hammered button, at a rusher outside the village, in a family that has broken a seal. */
	function mashed(b: Brain, hit: HitInfo): boolean {
		if (b.kind !== 'rusher' || hit.attackerId !== 'player' || hit.dashStrike || pressGap > SPRING.quick) return false;
		const room = ctx.entities.currentRoomId;
		if (room && areaOf(room) === 'village') return false;
		return Object.values(ctx.kingdom.get().seals).some((s) => s.broken);
	}

	/** Out of the masher's reach, if there is floor for it and nobody else is at it: two at once couldn't be read. */
	function springBack(e: Enemy): boolean {
		const b = e.brain;
		const heir = target();
		// One that an ambush holds would land and stand there, its warning for nothing.
		if (!heir || held(e.id) || b.sprung || b.state === 'lunge' || [...enemies.values()].some((o) => o.brain.spring)) return false;
		const way = springWay(b, heir, (dir) => floorAlong(b, dir, b.tuning.radius, SPRING.distance));
		if (!way) return false;
		springBrain(b, way);
		lastTell = now;
		// The warning starts as it leaves the ground, so it is as long as any other.
		ctx.bus.emit('enemy:telegraph', { id: e.id, position: { x: b.x, y: BODY_Y, z: b.z }, durationMs: (SPRING.time + SPRING.tell) * 1000 });
		return true;
	}

	/** What a walking heir stops at, as at a guardian (#518). Null without physics (unit tests). */
	function solidBody(x: number, z: number, radius: number): Collider | null {
		if (!ctx.physics) return null;
		const { rapier, world } = ctx.physics;
		const h = SOLID_HEIGHT / 2;
		return world.createCollider(rapier.ColliderDesc.cylinder(h, radius).setTranslation(x, h, z).setCollisionGroups(groups(Layer.enemy, Layer.player)));
	}

	/** A dash strike got through: the boat comes off in splinters. juice/ makes it the biggest blow in the game. */
	function breakArmour(e: Enemy, direction: { x: number; z: number }): void {
		const position = { x: e.brain.x, y: BODY_Y, z: e.brain.z };
		e.tank?.breakOpen(direction, e.brain.breaks);
		ctx.bus.emit('enemy:armour-broken', { id: e.id, kind: e.brain.kind, roomId: e.roomId, position });
		ctx.bus.emit('fx:sound', { cue: 'smash-crate', position, strength: 1 });
	}

	/** Seconds an ambush still holds everyone but its own. */
	let hush = 0;
	const held = (id: string) => hush > 0 && !isAmbusher(id);

	/** Put a body where it stands, or, arriving `from` a hedge, part way through its leap there. */
	function standAt(body: { position: { set(x: number, y: number, z: number): unknown } }, x: number, z: number, from: { x: number; z: number } | null, arrived: number): void {
		const left = from && arrived < 1 ? (1 - arrived) ** 2 : 0;
		body.position.set(x + (from ? (from.x - x) * left : 0), left ? Math.sin(Math.PI * (1 - left)) * LEAP : 0, z + (from ? (from.z - z) * left : 0));
	}

	function spawnSwarm(roomId: RoomId, x: number, z: number, spawnId: string, count: number | undefined): SwarmGroup | null {
		const id = `${roomId}:${spawnId}`;
		const swarm = createSwarm(x, z, swarmCountFor(count, areaOf(roomId)), rng.next() < 0.5 ? 1 : -1);
		swarm.members.forEach((_, i) => {
			if (killed.has(`${id}.${i}`)) killSwarmMember(swarm, i);
		});
		if (aliveCount(swarm) === 0) return null;
		const tell = createSwarmTellView();
		ctx.scene.add(tell.group);
		const group: SwarmGroup = { id, roomId, swarm, bodies: [], tell, from: null };
		swarm.members.forEach((m, i) => {
			if (!m.alive) {
				group.bodies.push(null);
				return;
			}
			const memberId = `${id}.${i}`;
			const view = createCritterView(SWARM.radius, i * 1.37);
			view.group.position.set(m.x, 0, m.z);
			ctx.scene.add(view.group);
			const body: CritterBody = {
				id: memberId,
				view,
				unregister: ctx.entities.damageables.add({
					id: memberId,
					team: 'enemy',
					kind: 'enemy',
					subkind: 'swarm',
					roomId,
					radius: SWARM.radius,
					maxHealth: SWARM.health,
					health: SWARM.health,
					position: () => ({ x: m.x, y: CRITTER_Y, z: m.z }),
					awake: () => swarm.state !== 'idle' && swarm.state !== 'spawning',
					windingUp: () => swarm.state === 'bunch' || m.tell > 0,
					onHit: (hit) => {
						cry(m);
						if (hitSwarm(swarm, i, { x: hit.direction.x, z: hit.direction.z }, hit.knockback)) {
							view.shrug();
							return 'shrugged';
						}
						view.flash(blowOf(hit));
					},
					onDeath: (hit) => {
						killSwarmMember(swarm, i);
						beaten(memberId);
						removeCritter(group, i, hit);
					},
				}),
			};
			group.bodies.push(body);
			ctx.bus.emit('enemy:spawned', { id: memberId, kind: 'swarm', roomId, position: { x: m.x, y: CRITTER_Y, z: m.z } });
		});
		swarms.set(id, group);
		return group;
	}

	/** @param hit The killing blow, or null to take it away at once. */
	function removeCritter(group: SwarmGroup, i: number, hit: HitInfo | null): void {
		const body = group.bodies[i];
		if (!body) return;
		group.bodies[i] = null;
		body.unregister();
		if (hit) {
			body.view.die(blowOf(hit), floorAlong(body.view.group.position, hit.direction, SWARM.radius, THROW.critter));
			dying.push({ view: body.view, puffed: false, size: 0.5 });
		} else {
			body.view.group.removeFromParent();
			body.view.dispose();
		}
		if (group.bodies.every((b) => b === null)) removeSwarm(group);
	}

	function removeSwarm(group: SwarmGroup): void {
		swarms.delete(group.id);
		for (let i = 0; i < group.bodies.length; i++) removeCritter(group, i, null);
		group.tell.group.removeFromParent();
	}

	/** Metres from `at` along `dir`, up to `most`, before a wall, a block or a gap. */
	function floorAlong(at: { x: number; z: number }, dir: { x: number; z: number }, radius: number, most: number): number {
		if (!obstacles) return most;
		for (let d = 0; d < most; d += 0.2) {
			const px = at.x + dir.x * (d + 0.2);
			const pz = at.z + dir.z * (d + 0.2);
			const p = resolveCircle(obstacles, px, pz, radius);
			if (Math.hypot(p.x - px, p.z - pz) > 1e-3) return d;
		}
		return most;
	}

	/** @param hit The killing blow, or null to take it away at once. */
	function remove(enemy: Enemy, hit: HitInfo | null): void {
		enemy.unregister();
		enemies.delete(enemy.id);
		enemy.thief?.dispose();
		if (enemy.solid) ctx.physics.world.removeCollider(enemy.solid, false);
		enemy.solid = null;
		if (hit) {
			const heavy = hit.knockback > THROW.heavyFrom;
			enemy.view.die(blowOf(hit), floorAlong(enemy.view.group.position, hit.direction, enemy.brain.tuning.radius, enemy.tank ? THROW.tank : heavy ? THROW.heavy : THROW.light));
			dying.push({ view: enemy.view, puffed: false, size: 1 });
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
		for (const { view } of dying.splice(0)) {
			view.group.removeFromParent();
			view.dispose();
		}
		for (const e of [...enemies.values()]) remove(e, null);
		for (const g of [...swarms.values()]) removeSwarm(g);
		for (const id of [...shots.keys()]) removeShot(id);
		loose?.dispose();
		loose = null;
		alarm.clear();
		marks?.clear();
		raised = false;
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
		view.face(p.vx, p.vz);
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

	/** A timed swing sends the bolt back at whoever fired it. */
	function deflect(p: Projectile): void {
		const owner = enemies.get(p.ownerId);
		deflectBolt(p, owner ? { x: owner.brain.x, z: owner.brain.z } : null, DEFLECT.speedScale, DEFLECT.life);
		const position = { x: p.x, y: SHOT_Y, z: p.z };
		ctx.bus.emit('projectile:deflected', { id: p.id, position });
		ctx.bus.emit('fx:impact', { position, strength: 0.7, kind: 'hit' });
		const view = shots.get(p.id)?.view;
		view?.setDeflected();
		view?.face(p.vx, p.vz);
	}

	/** Returned bolts hit the first enemy-team body they touch (the guardian included); combat/ resolves it. */
	function strikeWithReturned(): void {
		const room = ctx.entities.currentRoomId;
		const bodies: { id: string; x: number; z: number; r: number }[] = [];
		for (const d of ctx.entities.damageables.all()) {
			if (d.team !== 'enemy' || d.health <= 0 || d.roomId !== room) continue;
			const at = d.position();
			bodies.push({ id: d.id, x: at.x, z: at.z, r: d.radius });
		}
		for (const { p } of [...shots.values()]) {
			if (!p.deflected) continue;
			const hit = firstTouch(p, bodies);
			if (!hit) continue;
			const speed = Math.hypot(p.vx, p.vz) || 1;
			removeShot(p.id);
			ctx.bus.emit('deflect:attack', {
				id: `deflect:${p.id}`,
				casterId: p.ownerId,
				origin: { x: p.x, y: SHOT_Y, z: p.z },
				direction: { x: p.vx / speed, y: 0, z: p.vz / speed },
				radius: p.radius,
				damage: DEFLECT.damage,
				knockback: DEFLECT.knockback,
			});
		}
	}

	function heirFallen(): boolean {
		return (ctx.entities.damageables.get('player')?.health ?? 1) <= 0;
	}

	/** The heir as a target, or null when enemies should stand down. */
	function target(): { x: number; z: number; r: number } | null {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		if (!player || !player.controllable || heirFallen()) return null;
		return { x: player.position.x, z: player.position.z, r: body?.radius ?? 0.45 };
	}

	/** Whether anything here has noticed the heir. */
	function anyAwake(): boolean {
		if (shots.size > 0) return true;
		for (const { brain: b } of enemies.values()) if (b.state !== 'idle' && b.state !== 'dead' && !(b.state === 'spawning' && !b.roused)) return true;
		for (const { swarm: s } of swarms.values()) if (s.alarmed !== null || (s.state !== 'idle' && s.state !== 'dead' && s.state !== 'spawning')) return true;
		return false;
	}

	return {
		id: 'enemies',
		init(c) {
			registerStrings(THIEF_STRINGS);
			prepareEnemyModels();
			prepareTankModel();
			warmUp = createWarmUp(...tankWarmUp());
			c.scene.add(warmUp);
			marks = new AlarmMarks();
			c.scene.add(marks.group);
			ctx = c;
			rng = c.rng.fork('enemies');

			c.bus.on('room:entered', ({ roomId, stateId, fromRoomId, resumed }) => {
				clear();
				warm = WARM_FRAMES;
				// Per-run memory resets here, not on run:started: world/ enters the first room inside its own run:started handler, before ours.
				if (c.run.runId !== killedRunId) {
					killed.clear();
					smashedBrambles.clear();
					killedRunId = c.run.runId;
					// What this heir did before a closed tab. Empty for a new one.
					const life = lifeOf(c.kingdom);
					for (const id of life.beaten) killed.add(id);
					for (const id of life.smashed) smashedBrambles.add(id);
				}
				const room = ROOMS[roomId];
				const state = room?.states[stateId] ?? room?.states.base;
				const broken = [...c.kingdom.room(roomId).cleared, ...[...smashedBrambles].filter((k) => k.startsWith(`${roomId}:`)).map((k) => k.slice(roomId.length + 1))];
				obstacles = room && state ? buildObstacles(room, state, broken) : null;
				// Whoever comes back to a closed tab first has to find the keys again (#830).
				const calm = fromRoomId === START_ROOM || resumed ? HOME_EXIT_CALM.seconds : 0;
				let perched = 0;
				const save = c.kingdom.get();
				const seals = Object.values(save.seals).filter((s) => s.broken).length;
				alarmOn = hearsAlarm(roomId, room?.area, seals);
				const danger = metLevel(roomId, (state?.spawns.length ?? 0) > 0);
				watchful = seals === 0 || danger < ALARM.joinsFrom;
				// Not for the heir it felled, as in `thiefHere`.
				const held = save.grudge && save.grudge.generation < save.generation ? save : undefined;
				const spawns = room ? spawnsIn(room, stateId, danger, save.seed, held) : [];
				const thief = thiefHere(roomId, stateId, spawns);
				for (const s of room && isFirstLook(room.area, danger) ? onFirstLook(room, spawns, thief) : spawns) {
					if (s.kind === 'guardian') continue;
					if (s.kind === 'swarm') spawnSwarm(roomId, s.x, s.z, s.id, s.count);
					else if (!killed.has(`${roomId}:${s.id}`)) {
						const perch = s.perch === true && s.kind === 'caster';
						spawn(s.kind, roomId, s.x, s.z, s.id, calm, { health: s.health, ...(s.id === thief && { thief: save.grudge }), ...(perch && { perch, firstShot: perchedFirstShot(perched++) + (s.holdFire ?? 0) }) });
					}
				}
			});
			c.bus.on('room:exited', () => {
				clear();
				lastSwing = null;
				hush = 0;
			});
			// Whoever was here before an ambush lets the heir be until it is over: a bowman on an islet, say.
			c.bus.on('surprise:warned', ({ event, seconds }) => {
				if (event === 'ambush') hush = seconds + 1;
			});
			c.bus.on('doors:shut', ({ shut }) => (hush = shut ? Infinity : 0));
			c.bus.on('enemy:reinforce', ({ roomId, spawns }) => {
				if (roomId !== c.entities.currentRoomId) return;
				for (const s of spawns) {
					if (s.kind !== 'swarm') spawn(s.kind, roomId, s.x, s.z, s.id, 0, { hunts: true, from: s.from });
					else {
						const group = spawnSwarm(roomId, s.x, s.z, s.id, s.count);
						if (group) {
							group.swarm.hunts = true;
							group.from = s.from ?? null;
						}
					}
				}
			});
			// A broken bramble stops slowing anyone.
			c.bus.on('breakable:smashed', ({ id, kind, roomId }) => {
				if (kind !== 'bramble') return;
				smashedBrambles.add(`${roomId}:${id.slice(id.lastIndexOf(':') + 1)}`);
				if (obstacles && roomId === c.entities.currentRoomId) clearBramble(obstacles, id);
			});
			c.bus.on('kingdom:reset', () => smashedBrambles.clear());

			// A shot that landed is spent; a dodged one keeps flying.
			c.bus.on('combat:hit', (h) => removeShot(h.attackerId));

			// A swing swats enemy shots out of the air, or, timed to a bolt about to land, sends it back.
			c.bus.on('player:attack', (a) => {
				pressGap = a.pressGap ?? Infinity;
				lastSwing = { at: now, direction: { x: a.direction.x, z: a.direction.z } };
				const heir = target();
				for (const { p } of [...shots.values()]) {
					const verdict = judgeSwing(p, { origin: { x: a.origin.x, z: a.origin.z }, radius: a.radius }, canDeflect ? heir : null, deflectWindow);
					if (verdict === 'deflect') deflect(p);
					else if (verdict === 'swat') {
						removeShot(p.id);
						c.bus.emit('projectile:swatted', { id: p.id, position: { x: p.x, y: SHOT_Y, z: p.z } });
						c.bus.emit('fx:impact', { position: { x: p.x, y: SHOT_Y, z: p.z }, strength: 0.4, kind: 'hit' });
					}
				}
			});
			c.bus.on('magic:changed', ({ mods }) => {
				deflectWindow = (DEFLECT.windowMs + mods.deflectWindowMs) / 1000;
			});

			c.debug.expose('enemies', () => [
				...[...enemies.values()].map((e) => ({
					id: e.id,
					kind: e.brain.kind as string,
					state: e.brain.state as string,
					health: c.entities.damageables.get(e.id)?.health ?? 0,
					x: e.brain.x,
					z: e.brain.z,
					perch: e.brain.perch !== null,
					...(e.thief && { thief: true }),
					...(e.tank && { armoured: e.brain.armoured, braced: e.brain.steady > 0, breaks: e.brain.breaks }),
				})),
				...[...swarms.values()].flatMap((g) =>
					g.swarm.members.flatMap((m, i) => {
						const body = g.bodies[i];
						if (!body || !m.alive) return [];
						return [{ id: body.id, kind: 'swarm', state: m.dart ? 'nip' : g.swarm.state, health: c.entities.damageables.get(body.id)?.health ?? 0, x: m.x, z: m.z }];
					}),
				),
			]);
			c.debug.expose('swarms', () =>
				[...swarms.values()].map((g) => {
					const live = g.swarm.members.filter((m) => m.alive);
					return {
						id: g.id,
						state: g.swarm.state,
						alive: live.length,
						size: g.swarm.members.length,
						x: live.reduce((a, m) => a + m.x, 0) / (live.length || 1),
						z: live.reduce((a, m) => a + m.z, 0) / (live.length || 1),
					};
				}),
			);
			c.debug.expose('projectiles', () => [...shots.values()].map(({ p }) => ({ id: p.id, x: p.x, z: p.z, vx: p.vx, vz: p.vz, deflected: p.deflected === true })));
			c.debug.expose('danger', () => ({ level: dangerLevel(c.kingdom.get()), here: (c.kingdom.get().systems.enemies as Partial<EnemiesSlice> | undefined)?.met?.[c.entities.currentRoomId ?? ''] ?? null }));
			c.debug.expose('deflectWindowMs', () => Math.round(deflectWindow * 1000));
			c.debug.action('spawnEnemy', ((kind: EnemyKind | 'swarm', x: number, z: number, count?: number) => {
				const room = c.entities.currentRoomId;
				if (room && kind === 'swarm') return spawnSwarm(room, x, z, `debug-${++debugSeq}`, count)?.id ?? null;
				if (!room || kind === 'swarm' || !TUNING[kind]) throw new Error(`spawnEnemy: no room or unknown kind ${kind}`);
				return spawn(kind, room, x, z, `debug-${++debugSeq}`).id;
			}) as never);
			c.debug.action('clearEnemies', (() => clear()) as never);
			// One in an heir's cape, for captures.
			c.debug.action('spawnThief', ((kind: 'rusher' | 'caster', x: number, z: number) => {
				const room = c.entities.currentRoomId;
				if (!room) throw new Error('spawnThief: no room');
				return spawn(kind, room, x, z, `debug-${++debugSeq}`, 0, { thief: { name: 'Bramblejaw', heirName: 'Aldric', kind, roomId: room, spawnId: '', generation: 0, relicId: null } }).id;
			}) as never);
			// A perched caster where the room has none, for tests and the deflect capture.
			c.debug.action('spawnPerched', ((x: number, z: number) => {
				const room = c.entities.currentRoomId;
				if (!room) throw new Error('spawnPerched: no room');
				const n = [...enemies.values()].filter((e) => e.brain.perch && e.roomId === room).length;
				return spawn('caster', room, x, z, `debug-${++debugSeq}`, 0, { perch: true, firstShot: perchedFirstShot(n) }).id;
			}) as never);
		},
		update(dt) {
			now += dt;
			const heir = target();
			hush = Math.max(0, hush - dt);
			const seenBy = (id: string) => (held(id) ? null : heir);
			// A cry dies with the heir: a mark must not come up over their fall.
			if (heirFallen()) alarm.clear();
			for (const id of alarm.step(dt)) hear(id, heir);
			if (watchful && heir && fighting()) watch(heir);
			// Round at their sides, they wait for the last of them, then go together.
			const flankers = [...enemies.values()].map((e) => e.brain).filter((b) => b.flank && b.state === 'chase');
			if (flankers.every((b) => b.flank!.there)) flankers.forEach(closeIn);
			for (const e of [...enemies.values()]) {
				const b = e.brain;
				const from = { x: b.x, z: b.z };
				for (const action of stepBrain(b, dt, seenBy(e.id), !raised || isAmbusher(e.id) || myTurn())) {
					if (action.type === 'telegraph') {
						lastTell = now;
						e.thief?.hide();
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
						// The claw hits the ground whoever is under it.
						if (e.tank) {
							const at = { x: action.origin.x, y: 0.1, z: action.origin.z };
							ctx.bus.emit('fx:impact', { position: at, strength: 1.6, kind: 'land' });
							ctx.bus.emit('fx:shake', { strength: 0.3, durationMs: 260 });
							ctx.bus.emit('fx:sound', { cue: 'boom', position: at, strength: 0.7 });
						}
					} else fire(e, action.origin, action.velocity);
				}
				// It may have seen the heir just now, or been hit since the last step.
				if (e.tank && !e.woken && b.state !== 'idle' && b.state !== 'spawning') {
					e.woken = true;
					ctx.bus.emit('enemy:woke', { id: e.id, kind: b.kind, roomId: e.roomId, position: { x: b.x, y: BODY_Y, z: b.z } });
				}
				// Pushing through a bramble is slow going (#147); a lunge or a leap, once launched, isn't.
				if (obstacles && b.state !== 'lunge' && b.state !== 'spring' && inBramble(obstacles, b.x, b.z, b.tuning.radius)) {
					b.x = from.x + (b.x - from.x) * BRAMBLE_SLOW;
					b.z = from.z + (b.z - from.z) * BRAMBLE_SLOW;
				}
				// Bodies stop at the heir rather than walking through; a lunge may pass through.
				if (heir && b.state !== 'lunge' && !e.solid) {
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
					// Chasing, a blocked step slides round the block; anything else (a lunge, knockback) just stops at it.
					if (b.state === 'chase' && heir) {
						const p = stepAround(obstacles, from, b, b.via ?? heir, b.tuning.radius, e.detour);
						e.detour = p.detour;
						b.x = p.x;
						b.z = p.z;
					} else {
						e.detour = null;
						const p = resolveCircle(obstacles, b.x, b.z, b.tuning.radius);
						b.x = p.x;
						b.z = p.z;
					}
				}
			}

			const rand = () => rng.next();
			for (const g of [...swarms.values()]) {
				for (const action of stepSwarm(g.swarm, dt, seenBy(g.id), rand)) {
					if (action.type === 'telegraph') {
						lastTell = now;
						// A sting is one critter's tell; a bunch is the group's, under a live critter's id.
						const teller = action.member !== undefined ? g.bodies[action.member] : g.bodies.find((b) => b !== null);
						const position = { x: action.position.x, y: CRITTER_Y, z: action.position.z };
						ctx.bus.emit('enemy:telegraph', { id: teller?.id ?? g.id, position, durationMs: action.durationMs });
						const strength = action.member !== undefined ? 1 / SWARM.maxCount : aliveCount(g.swarm) / SWARM.maxCount;
						ctx.bus.emit('fx:sound', { cue: 'swarm-buzz', position, strength });
					} else {
						ctx.bus.emit('enemy:attack', {
							id: g.bodies[action.member]?.id ?? g.id,
							origin: { x: action.origin.x, y: CRITTER_Y, z: action.origin.z },
							direction: { x: action.direction.x, y: 0, z: action.direction.z },
							radius: action.radius,
							damage: SWARM.damage,
							knockback: SWARM.knockback,
						});
					}
				}
				for (const m of g.swarm.members) {
					if (!m.alive) continue;
					if (heir && !m.dart) {
						const dx = m.x - heir.x;
						const dz = m.z - heir.z;
						const d = Math.hypot(dx, dz);
						const min = heir.r + SWARM.radius;
						if (d < min && d > 1e-6) {
							m.x = heir.x + (dx / d) * min;
							m.z = heir.z + (dz / d) * min;
						}
					}
					if (obstacles) {
						const p = resolveCircle(obstacles, m.x, m.z, SWARM.radius);
						m.x = p.x;
						m.z = p.z;
					}
				}
			}

			// Keep bodies from stacking so a pack reads as separate threats.
			const list: { x: number; z: number; r: number }[] = [];
			for (const e of enemies.values()) list.push({ x: e.brain.x, z: e.brain.z, r: e.brain.tuning.radius });
			for (const g of swarms.values()) for (const m of g.swarm.members) if (m.alive && !m.dart) list.push({ x: m.x, z: m.z, r: SWARM.radius });
			for (let i = 0; i < list.length; i++) {
				for (let j = i + 1; j < list.length; j++) {
					const a = list[i]!;
					const b = list[j]!;
					const dx = b.x - a.x;
					const dz = b.z - a.z;
					const d = Math.hypot(dx, dz);
					const min = a.r + b.r;
					if (d >= min || d < 1e-6) continue;
					const push = (min - d) / 2;
					a.x -= (dx / d) * push;
					a.z -= (dz / d) * push;
					b.x += (dx / d) * push;
					b.z += (dz / d) * push;
				}
			}
			// Write the separated positions back: single brains first, then critters in the same order.
			let k = 0;
			for (const e of enemies.values()) {
				const p = list[k++]!;
				e.brain.x = p.x;
				e.brain.z = p.z;
				e.solid?.setTranslation({ x: p.x, y: SOLID_HEIGHT / 2, z: p.z });
			}
			for (const g of swarms.values())
				for (const m of g.swarm.members) {
					if (!m.alive || m.dart) continue;
					const p = list[k++]!;
					m.x = p.x;
					m.z = p.z;
				}

			const step = stepProjectiles(
				[...shots.values()].map((s) => s.p),
				dt,
				(x, z) => (obstacles ? blocksShot(obstacles, x, z) : false),
				heir,
			);
			for (const p of step.expired) removeShot(p.id);
			strikeWithReturned();
			for (const p of step.touching) {
				// The heir swung a moment ago and this bolt came from that side: the swing meets it after all.
				if (canDeflect && heir && lastSwing && lateDeflect(p, { direction: lastSwing.direction, age: now - lastSwing.at }, heir, deflectWindow, DEFLECT.facing)) {
					deflect(p);
					continue;
				}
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
			ctx.entities.foesAwake = anyAwake();
		},
		frame(_alpha, frameDt) {
			const realDt = frameDt * ctx.time.slow;
			const boats = [...enemies.values()].filter((e) => e.tank).map((e) => e.brain);
			const { colourSafe } = ctx.settings.get();
			const behind = (at: { x: number; z: number }) => boats.some((b) => behindBoat(at, b, ctx.camera.position));
			const frozen = ctx.time.inHitStop;
			const heir = target();
			if (warmUp) warmUp.visible = warm > 0;
			warm = Math.max(0, warm - 1);
			for (const e of enemies.values()) {
				const b = e.brain;
				const arrived = b.state === 'spawning' ? 1 - b.timer / SPAWN_GRACE : 1;
				standAt(e.view.group, b.x, b.z, e.from, arrived);
				e.view.group.rotation.y = Math.atan2(b.fx, b.fz);
				e.tank?.follow(b);
				e.view.lift?.(b.state === 'spring' ? leapHeight(1 - b.timer / SPRING.time) : hopHeight(marks!.since(e.id)));
				e.view.setTelegraph(telling(b));
				e.view.hidden?.(behind(b), colourSafe);
				e.view.animate(realDt, e.from ? Math.min(1, arrived * 4) : arrived, frozen);
				e.thief?.frame(realDt, heir, heir ? Math.hypot(b.x - heir.x, b.z - heir.z) : Infinity, ctx.camera, ctx.overlay);
			}
			for (const g of swarms.values()) {
				const sw = g.swarm;
				const arrived = sw.state === 'spawning' ? 1 - sw.timer / SPAWN_GRACE : 1;
				const telling = sw.state === 'bunch' ? 1 - sw.timer / SWARM.telegraph : null;
				let cx = 0;
				let cz = 0;
				let n = 0;
				sw.members.forEach((m, i) => {
					const view = g.bodies[i]?.view;
					if (!view || !m.alive) return;
					standAt(view.group, m.x, m.z, g.from, arrived);
					view.group.rotation.y = Math.atan2(m.fx, m.fz);
					// A stinging critter buzzes and pulses on its own, outside a bunch.
					view.lift?.(hopHeight(marks!.since(g.id) - i * 0.03));
					view.setTelegraph(telling ?? (m.tell > 0 ? 1 - m.tell / SWARM.stingTell : null));
					view.hidden?.(behind(m), colourSafe);
					view.animate(realDt, g.from ? Math.min(1, arrived * 4) : arrived, frozen);
					cx += m.x;
					cz += m.z;
					n++;
				});
				g.tell.set(n ? telling : null, cx / (n || 1), cz / (n || 1));
			}
			marks?.update(frozen ? 0 : realDt, ctx.camera, (id) => {
				const e = enemies.get(id);
				// The red warning takes over from the mark.
				if (e) return e.brain.state === 'telegraph' ? null : { x: e.brain.x, y: HEAD_Y, z: e.brain.z };
				const live = swarms.get(id)?.swarm.members.filter((m) => m.alive);
				if (!live?.length) return null;
				return { x: live.reduce((a, m) => a + m.x, 0) / live.length, y: HEAD_Y, z: live.reduce((a, m) => a + m.z, 0) / live.length };
			});
			if (loose && !loose.frame(frozen ? 0 : realDt, heir && ctx.entities.player, ctx.camera)) {
				loose.dispose();
				loose = null;
			}
			for (let i = dying.length - 1; i >= 0; i--) {
				const body = dying[i]!;
				const { view } = body;
				const lasts = view.animate(realDt, 1, frozen);
				if (view.dust && !body.puffed) {
					body.puffed = true;
					ctx.bus.emit('fx:puff', { position: { x: view.group.position.x, y: 0.2, z: view.group.position.z }, strength: body.size });
				}
				if (!lasts) {
					view.group.removeFromParent();
					view.dispose();
					dying.splice(i, 1);
				}
			}
			for (const { p, view } of shots.values()) view.group.position.set(p.x, 0, p.z);
		},
		dispose() {
			warmUp?.removeFromParent();
			marks?.dispose();
			clear();
		},
	};
}
