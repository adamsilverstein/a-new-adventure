import { applyLighting } from '@art/lighting';
import { airDim, airMood, airStill, airTime, dimAir, enterAir, relight, stepDim } from '@art/look/air';
import { waveGrass } from '@art/kit/living/wave';
import { Clippings } from '@art/kit/living/clippings';
import { floorPlan, groundInput } from './floor-plan';
import { type Body, prepareGround } from './living';
import { advanceWind, WIND } from '@art/wind';
import type * as RiverKit from '@art/kit/river/index';
import type { Castle } from '@art/kit/river/castle';
import type { Mood } from '@art/look/moods';
import type { View } from '@core/entities';
import type { GameEvents } from '@core/events';
import type { GameContext, GameSystem } from '@core/context';
import { lyingRelics } from '@core/kingdom';
import { registerNoArticle, registerPrepositions, registerStrings, t } from '@core/strings';
import { groups, Layer } from '@core/physics';
import type { RoomId, RoomStateId, Vec2 } from '@core/types';
import type RAPIER from '@dimforge/rapier3d-compat';
import { BOAT_STRINGS, boatIn, createBoat } from './boat';
import { buildRoom, type BuiltRoom, forestFirsts, riverFirsts } from './build';
import { createReveal, revealSpots } from './glint';
import { arrivalPoint, clearOfArrival, doorPosition, inDoorway, inRect, inward, nearDoorway, stopAtDoor } from './geometry';
import { applyPalette, createMaterials } from './materials';
import { PitTracker } from './pits';
import { plankBreakCue } from './planks';
import { atCastleGate, barredLine } from './barred-lines';
import { clearFade } from './fade';
import { Footfalls } from './footfalls';
import { INDOOR_ROOMS } from './indoors';
import { lightRoom, type RoomLights } from './lamps';
import { nextProject, projectStep, VILLAGE_PROJECTS } from '@core/village';
import { lanternSpots, lit, SEAL_ROOM, type SealLanterns, sealLanterns } from './seal-lanterns';
import { KEY_LIGHTS, wildness } from './wildness';
import { NAME_PREPOSITIONS, NO_ARTICLE_NAMES, RIVER_NAMES, RIVER_OPEN, ROOMS, START_ROOM, type BlockDef, type DoorDef, type RoomDef, type RoomStateDef } from './rooms';
import { BOAT_ID } from './rooms/boats';
import { dueToLight, isLit, leadsTo, STAG_ROOM, WAYSTONES, type WaystoneDef } from './waystones';

/** Frames of black behind a door with a large shader to draw, which is drawn in the second. */
const DARK_FRAMES = 5;
/** Game seconds before a barred door answers again, so leaning on it doesn't repeat the line. */
const BARRED_REPEAT = 2.5;
/** Seconds between the rings a wader leaves on the water. */
const WADE_EVERY = 0.4;
/** How strong the rings are where a foot comes down at full stride. */
const KICK_RINGS = 1.1;
/** How far round the heir the grass leans in before a surprise, metres. */
const LEAN_REACH = 9;
/** Milliseconds a frame spends on the ground of the rooms next door, once this one is settled. */
const AHEAD_MS = 1;
/** The family house's lights, its lantern the last, and how far apart they come on. */
const HOUSE_LIGHTS = 4;
const LIGHT_GAP_S = 0.28;
/** How long the castle gate's line stays, ms: two sentences. */
const GATE_LINE_MS = 4500;

/** Where the heir is set down at home: before the house's door, a step short of its prompt. */
const HOME_STEP = { x: -7.35, z: -2.4 } as const;
/** Where the castle's card stands, just behind its gate, and how far that is north of the seal's stone. */
const CASTLE_Z = -7.8;
const SEAL_FROM_GATE = 5.8;
/** Rooms framed their own way: low and wide at the river seal, so that the castle is there at first glance (#835). */
const OUTLOOKS: Partial<Record<RoomId, View>> = { [SEAL_ROOM]: { pitchDeg: 28, distance: 20, lead: 0, z: 0, beside: null } };

/**
 * world/ (#4): builds the current room state from data and owns doors, room
 * transitions, pits, breakable props and chests. One room is loaded at a time.
 */
export function createWorldSystem(): GameSystem {
	let ctx: GameContext;
	const mats = createMaterials();
	const pits = new PitTracker();
	const smashedThisRun = new Set<string>();
	let inheritedOpenedThisRun = false;
	/** This life has been shown the chest it left shut. */
	let chestPassed = false;
	/** The ancestor's letter is up. */
	let reading = false;
	let room: RoomDef | null = null;
	let built: BuiltRoom | null = null;
	let boat: ReturnType<typeof createBoat> | null = null;
	let lights: RoomLights | null = null;
	/** What the coins just given still have to change, and when, on `clock`. */
	let works: { at: number; show(): void }[] = [];
	/** Door the heir arrived through; it re-arms once they are clear of it or head back into it. */
	let disarmedDoor: string | null = null;
	let falls = 0;
	/** When the castle gate last answered, game seconds. */
	let gateAt = -Infinity;
	/** Wall-clock ms the last room took to build (meshes, colliders, kit pieces), for art:rooms. */
	let lastBuildMs = 0;
	/** Set by player:attack and spell:attack (world/ hears them before combat/), cleared each step. */
	let attackOrigin: { x: number; z: number } | null = null;
	let clock = 0;
	/** Ids of cinematics now running (camera/ may overlap them). */
	const cinematics = new Set<string>();
	let fade = 0;
	/** Frames the black behind a door was held for a shader. */
	let darkFrames = 0;
	/** Game time a barred door last answered. */
	let barredAt = -Infinity;
	/** Something holds the doors (`doors:shut`), and the line they answer with meanwhile. */
	let held = false;
	let heldLine = 'door.held';
	/** The river here has run out (#588): a level floor over every gap, so coins lie on its bed. */
	let bedFloor: RAPIER.Collider[] | null = null;
	let fadeEl: HTMLDivElement | null = null;
	/** Planks a spec placed with the `placePlank` debug action, until the river rooms have their own. */
	const devPlanks = new Map<RoomId, BlockDef[]>();
	/** The lantern moth's glints (`HeirMods.revealRadius`), kept apart from the room build. */
	const reveal = createReveal();
	let revealRadius = 0;
	/** The river kit, loaded after the title card so it stays out of the first load (M3a definition of done). */
	let river: typeof RiverKit | null = null;
	let riverLoading: Promise<void> | null = null;
	/** Counts runs, so a start that waited on the river kit doesn't land in a run that has moved on. */
	let runs = 0;
	/** Cut grass in the air (#578), kept across rooms so its shader compiles once. */
	let clippings: Clippings | null = null;
	let reducedMotion = false;
	/** A guardian kneels here, neither spared nor slain yet. */
	let choosing = false;
	let hunted = false;
	/** Game time at the last frame. */
	let gameWas = 0;
	/** Game time this frame took. */
	let played = 0;
	/** Whoever is in the grass this frame, kept so a frame makes no garbage. */
	const bodies: Body[] = [];
	let offMotion = () => {};
	/** The quality step last heard (#460): grass thins with it. */
	let quality = 0;
	/** Where the heir was last frame, for the way it leans the grass. */
	const footfalls = new Footfalls();
	let heirWas: { x: number; z: number } | null = null;
	/** Seconds until waders leave their next rings. */
	let wading = 0;
	/** The ground of the rooms next door, being worked out. */
	let ahead: Generator<void> | null = null;
	/** Whether grass has been kept off this room's interactables yet. */
	let cleared = false;
	/** What stands only by the river seal: the castle over its gate, and the lanterns of the heirs who came there (#835). */
	let castle: Castle | null = null;
	let lanterns: SealLanterns | null = null;
	/** The air the castle was last painted with. */
	let tinted: Mood | null = null;
	/** Whether the current room was built with the river kit, for specs. */
	let builtWithRiverKit = false;

	function loadRiver(): Promise<void> {
		riverLoading ??= import('@art/kit/river/index').then(
			(m) => {
				river = m;
				ctx.shaders?.add(() => riverFirsts(m, mats));
			},
			// Offline or a failed chunk: the river rooms build with the forest's kit instead.
			() => undefined,
		);
		return riverLoading;
	}

	/** Start a run in a room, waiting for the river kit first if it's a river room (a dev or spec start) and the kit is on its way. */
	function startIn(roomId: RoomId): void {
		if (ROOMS[roomId]?.area !== 'river' || river || !RIVER_OPEN) return enterRoom(roomId, null, true);
		const run = runs;
		void loadRiver().then(() => {
			if (run === runs) enterRoom(roomId, null, true);
		});
	}

	/** Light the room again as it stands now, with `coins` given to the village and the cold fires in `fires` lit. */
	function lightAgain(coins?: number, fires?: ReadonlySet<string>): void {
		if (!room || !built || !lights) return;
		lights.group.removeFromParent();
		lights = lightRoom(room, stateOf(room, ctx.kingdom.room(room.id).stateId), built.group, coins, fires);
		built.group.add(lights.group);
		relight(lights.glows);
	}

	/** Show the coins given at work: the house a step at a time, its lights one after another, then the lamps. The first change comes with the first coin (#749). */
	function mend({ amount, given, firstMs, landMs }: GameEvents['village:given']): void {
		const before = given - amount;
		const was = projectStep(before, 'house');
		const house = projectStep(given, 'house');
		const next = nextProject(given)?.id ?? null;
		const first = firstMs / 1000;
		const pour = (landMs - firstMs) / 1000;
		works = [];
		const at = (seconds: number, show: () => void) => void works.push({ at: clock + seconds, show });
		if (was < 3) {
			for (let step = was + 1; step <= Math.min(house, 2); step++) at(first + (pour * (step - was - 1)) / (house - was), () => built?.mendHouse(step, 0, 'house'));
			const lit = first + (was < 2 ? pour * 0.5 : 0);
			if (house === 3) for (let i = 1; i <= HOUSE_LIGHTS; i++) at(lit + (i - 1) * LIGHT_GAP_S, () => built?.mendHouse(3, i, i < HOUSE_LIGHTS ? null : next));
			at(works.length ? works[works.length - 1]!.at - clock : first, () => lightAgain(given));
		} else {
			// One post after another, the first with the first coin.
			const price = nextProject(0)!.needs;
			const posts = VILLAGE_PROJECTS.find(({ id }) => id === 'lamps')!.steps.map((s) => price + s).filter((s) => s > before && s <= given);
			posts.forEach((coins, i) => at(first + (pour * i) / posts.length, () => lightAgain(coins)));
			at(first + pour, () => {
				// Whatever a gift just before this one had still to light comes on with the last.
				lightAgain(given);
				built?.mendHouse(3, HOUSE_LIGHTS, next);
			});
		}
		works.sort((a, b) => a.at - b.at);
	}

	/**
	 * `newRun`: the heir starts here rather than walking in, so there is no `fromRoomId`.
	 * `at`: where the heir appears when they come by waystone rather than a door.
	 */
	function enterRoom(roomId: RoomId, viaDoor: string | null, newRun = false, at?: { x: number; z: number }): void {
		const def = ROOMS[roomId];
		if (!def) throw new Error(`Unknown room ${roomId}`);
		const fromRoomId = newRun ? null : (room?.id ?? null);
		const transition = built !== null;
		if (room) {
			ctx.bus.emit('room:exited', { roomId: room.id });
			drain(room.id, false);
		}
		built?.dispose();
		boat?.leave();
		works = [];
		clippings?.clear();
		const record = ctx.kingdom.room(roomId);
		const state = stateOf(def, record.stateId);
		room = def;
		held = false;
		choosing = hunted = false;
		const buildStart = performance.now();
		applyLighting(ctx.scene, def.area === 'forest' ? 'forest' : 'village');
		built = buildRoom(
			{
				ctx,
				mats,
				smashedThisRun,
				inheritedOpened: () => inheritedOpenedThisRun || ctx.kingdom.get().inheritedChest.opened,
				markInheritedOpened: () => (inheritedOpenedThisRun = true),
				attackOrigin: () => attackOrigin,
				viaDoor,
				river,
				clippings,
				reading: () => reading,
				inCinematic: () => cinematics.size > 0 || ctx.time.fall.on || !!ctx.camera.userData.viewing,
				choosing: () => choosing,
				hunted: () => hunted,
				onBarred: barred,
				waystoneLit: (id) => isLit(ctx.kingdom.get(), id),
				waystoneTo: (id) => leadsTo(ctx.kingdom.get(), id),
				onWaystone: (from, to) => ctx.bus.emit('waystone:travel', { from, to }),
			},
			def,
			state,
		);
		// Its own group in the room's, so the lights go when the room does.
		// Without the river's pieces there are no lanterns at the seal: plain lamps on the low stones then.
		const lamps = roomId === SEAL_ROOM && !river ? lanternSpots(state).flatMap((s) => (s.y ? [{ ...s, facing: s.x > 0 ? Math.PI : 0, strength: 1.1 }] : [])) : state.lamps;
		lights = lightRoom(def, { ...state, lamps }, built.group, ctx.kingdom.get().given);
		built.group.add(lights.group);
		castle = lanterns = tinted = null;
		if (roomId === SEAL_ROOM && river) {
			const { generation } = ctx.kingdom.get();
			castle = river.riverKit.castleCard(SEAL_FROM_GATE);
			castle.group.position.z = CASTLE_Z;
			const heirs = lit(ctx.kingdom.get());
			lanterns = sealLanterns(river.riverKit, state, heirs, generation, () => {
				heirs.push(generation);
				ctx.kingdom.save();
			});
			built.group.add(castle.group, lanterns.group);
		}
		waveGrass(def.spawn, 0, 0);
		enterAir(
			{ place: INDOOR_ROOMS.has(roomId) ? 'indoors' : def.area, distance: wildness(roomId), halfWidth: def.size.width / 2, halfDepth: def.size.depth / 2, glows: [...(lanterns?.glows ?? []), ...lights.glows], lane: KEY_LIGHTS[roomId], doors: def.doors.map((d) => doorPosition(def, d)) },
			newRun,
		);
		boat?.enter(roomId, built.group.getObjectByName(`block:${BOAT_ID}`) ?? null);
		built.living?.setLevel(quality);
		heirWas = null;
		cleared = false;
		ahead = nextDoor(def);
		lastBuildMs = performance.now() - buildStart;
		reveal.setRoom(revealSpots(state.props), (id) => ctx.kingdom.room(roomId).cleared.includes(id));
		builtWithRiverKit = def.area === 'river' && river !== null;
		ctx.kingdom.visit(roomId);
		if (roomId === STAG_ROOM) lightWaystones();
		ctx.entities.currentRoomId = roomId;
		ctx.entities.outlook = OUTLOOKS[roomId] ?? null;
		ctx.entities.dry = built.dry;
		if (!ctx.run.roomsVisited.includes(roomId)) ctx.run.roomsVisited.push(roomId);
		const door = viaDoor ? def.doors.find((d) => d.id === viaDoor) : undefined;
		disarmedDoor = door?.id ?? null;
		const spawn = door ? arrivalPoint(def, door) : at ? { x: at.x, y: 0, z: at.z } : { x: def.spawn.x, y: 0, z: def.spawn.z };
		pits.reset(built.gaps, spawn, {
			room: { x: 0, z: 0, w: def.size.width, d: def.size.depth },
			solids: state.blocks.filter((b) => b.kind !== 'gap' && b.kind !== 'water' && b.kind !== 'plank'),
		});
		if (transition) {
			fade = 1;
			darkFrames = 0;
		}
		ctx.bus.emit('room:entered', { roomId, stateId: record.stateId, fromRoomId, doorId: viaDoor, spawn });
		// Walked out past the family's chest: its picture, once a life, over the way back (#726).
		if (door?.to === START_ROOM && fromRoomId === START_ROOM && !chestPassed && !inheritedOpenedThisRun && !ctx.kingdom.get().inheritedChest.opened) {
			chestPassed = true;
			built.remind(door.id);
			ctx.bus.emit('chest:passed', { roomId, doorId: door.id });
		}
		// Doors whose seal broke on an earlier visit, or in an earlier generation, are open now.
		for (const d of built.doors) if (d.seal && !d.sealed && !d.blocked) ctx.bus.emit('door:unsealed', { roomId, doorId: d.def.id, sealId: d.seal });
		ctx.kingdom.save();
	}

	function stateOf(def: RoomDef, stateId: RoomStateId): RoomStateDef {
		const authored = def.states[stateId] ?? def.states.base;
		const extra = [...(devPlanks.get(def.id) ?? []), ...(RIVER_OPEN ? [boatIn(ctx, def.id)?.block ?? []].flat() : [])];
		return extra.length ? { ...authored, blocks: [...authored.blocks, ...extra] } : authored;
	}

	/** Work out the ground behind every door, so walking through one doesn't wait for it. */
	function* nextDoor(from: RoomDef): Generator<void> {
		for (const door of from.doors) {
			const def = ROOMS[door.to];
			// Without its kit a river room would be built another way.
			if (!def || (def.area === 'river' && !river)) continue;
			const wet = def.area === 'river';
			const stateId = ctx.kingdom.get().rooms[def.id]?.stateId ?? 'base';
			const state = stateOf(def, stateId);
			const input = groundInput(def, state, floorPlan(def, state, stateId, wet), wet);
			if (input) yield* prepareGround(input);
			yield;
		}
	}

	/**
	 * Draws a large shader behind a door's black: its first draw holds the picture, and nobody sees it there. The graphics
	 * process runs a few frames behind, so the black stays until it has caught up. True while it has to.
	 */
	function drawUnseen(): boolean {
		if (fade < 1 || darkFrames === DARK_FRAMES || (darkFrames === 0 && !ctx.shaders?.largeReady)) return false;
		// The first frame only puts the black on the screen.
		if (++darkFrames === 2) ctx.shaders?.drawUnseen();
		return true;
	}

	/** This room's own grass comes first, and nothing while the screen is still fading. */
	function lookAhead(): void {
		// Before the first room there is no light or fog yet, and shaders built then would be the wrong ones.
		if (!room || fade > 0 || built?.living?.stats().grown === false) return;
		// Never in a fight. One thing a frame, and that is enough for the frame.
		if (ctx.shaders?.waiting && !ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === room?.id)) return ctx.shaders.step();
		if (!ahead) return;
		const until = performance.now() + AHEAD_MS;
		do {
			if (ahead.next().done) ahead = null;
		} while (ahead && performance.now() < until);
	}

	/** Grass answers whoever is in it: the heir, then every enemy in the room (#578). Real time, so it moves through hit-stop. */
	function stirGrass(dt: number): void {
		const gameDt = (played = Math.max(0, ctx.time.elapsed - gameWas));
		gameWas = ctx.time.elapsed;
		stepDim(gameDt);
		advanceWind(dt);
		clippings?.update(dt);
		if (!built || !room || dt <= 0) return;
		const { living, stream } = built;
		stream?.update(dt);
		if (!living && !stream) return;
		if (living && !cleared) {
			// Pouches, villagers and anything else to use: every system has set its own down by the first frame.
			cleared = true;
			for (const i of ctx.entities.interactables.all()) if (i.roomId === room.id) living.bare(i.position(), 0.8);
			// A fallen heir's pouch is walked over, not used, so it isn't among them.
			for (const relic of lyingRelics(ctx.kingdom.get())) if (relic.roomId === room.id) living.bare(relic.position, 1);
		}
		let n = 0;
		const stand = (x: number, z: number, r: number, vx: number, vz: number, aim: Body['aim']) => {
			const b = (bodies[n++] ??= { x, z, r, vx, vz, aim });
			b.x = x;
			b.z = z;
			b.r = r;
			b.vx = vx;
			b.vz = vz;
			b.aim = aim;
		};
		const heir = ctx.entities.player;
		if (heir) {
			const { x, z } = heir.position;
			const was = heirWas ?? { x, z };
			// At full stride they part more of it.
			stand(x, z, reducedMotion ? 0.35 : 0.35 + 0.3 * (heir.stride ?? 0), (x - was.x) / dt, (z - was.z) / dt, null);
			if (heir.dashing) {
				const len = Math.hypot(x - was.x, z - was.z);
				if (len > 0.01) living?.dash(was, { x, z }, { x: (x - was.x) / len, z: (z - was.z) / len });
			}
			heirWas = { x, z };
		}
		for (const e of ctx.entities.damageables.all()) {
			if (e.kind !== 'enemy' || e.roomId !== room.id) continue;
			const p = e.position();
			stand(p.x, p.z, e.radius, 0, 0, e.aim?.() ?? null);
		}
		bodies.length = n;
		if (leaning > 0 && heir && !reducedMotion) {
			leaning -= gameDt;
			living?.blast(heir.position, LEAN_REACH, -0.8);
		}
		living?.step(dt, gameDt, bodies);
		// Whoever wades leaves rings behind them. Held still for reduced motion.
		wading -= dt;
		if (stream && !reducedMotion && wading <= 0) {
			wading = WADE_EVERY;
			for (const b of bodies) stream.touch(b.x, b.z, b.r);
		}
	}

	/** At full stride the heir's feet raise a little dust, or rings where they wade. juice/ draws the dust. */
	function kickUp(): void {
		const heir = ctx.entities.player;
		if (!heir) return;
		footfalls.step(heir.position, reducedMotion ? 0 : (heir.stride ?? 0), (x, z) => {
			if (built?.stream?.wet(x, z)) built.stream.touch(x, z, KICK_RINGS);
			else ctx.bus.emit('fx:puff', { position: { x, y: 0.12, z }, strength: 1, kick: true });
		});
	}

	/** The grass leaning in on the heir before a surprise, and the seconds left of it. */
	let leaning = 0;

	/** What the game's own events do to the grass. Nothing here changes combat or movement. */
	function listenForGrass(c: GameContext): void {
		c.bus.on('player:attack', ({ origin, direction, radius }) => built?.living?.slash(c.entities.player?.position ?? origin, radius, direction));
		c.bus.on('spell:attack', ({ origin, radius, burns }) => (burns ? built?.living?.burn(origin, radius * 0.8) : built?.living?.blast(origin, radius + 0.6, 1)));
		c.bus.on('enemy:attack', ({ origin, radius }) => built?.living?.blast(origin, radius + 0.5, 0.9));
		c.bus.on('fx:impact', ({ position, strength, kind }) => kind !== 'dash' && built?.living?.blast(position, 0.8 + strength, Math.min(1, 0.4 + strength)));
		c.bus.on('enemy:telegraph', ({ id, position, durationMs }) => {
			const guardian = room?.id !== undefined && /guardian|stag|fawn|troll/.test(id);
			built?.living?.warn(id, position, durationMs / 1000, guardian, () => c.entities.damageables.get(id)?.position() ?? null);
		});
		const splash = ({ x, z }: { x: number; z: number }, strength: number) => reducedMotion || built?.stream?.touch(x, z, strength);
		c.bus.on('player:fell', ({ position }) => splash(position, 1.4));
		c.bus.on('fx:impact', ({ position, strength }) => splash(position, 0.6 + strength));
		c.bus.on('surprise:warned', ({ seconds }) => (leaning = seconds));
		c.bus.on('room:exited', () => (leaning = 0));
		c.bus.on('loot:dropped', ({ position }) => built?.living?.bare(position, 0.6));
		c.bus.on('relic:dropped', ({ position }) => built?.living?.bare(position, 1));
		c.bus.on('quality:changed', ({ level }) => {
			quality = level;
			built?.living?.setLevel(level);
		});
	}

	/** Light every waystone the family has woken: by breaking the forest seal (D35), or by reaching the stag (#802). */
	function lightWaystones(): void {
		if (!RIVER_OPEN) return;
		const due = dueToLight(ctx.kingdom.get());
		if (!due.length) return;
		ctx.kingdom.update((k) => {
			for (const { stone, generation } of due) k.waystones[stone.id] = { lit: true, generation };
		});
		for (const { stone, generation } of due) ctx.bus.emit('waystone:lit', { waystoneId: stone.id, roomId: stone.roomId, generation });
		ctx.kingdom.save();
	}

	/** Move the heir from a lit waystone to the one it leads to, as through a door. */
	function travel(from: string, to: string): void {
		const player = ctx.entities.player;
		const there: WaystoneDef | undefined = WAYSTONES[to];
		if (!room || !there || !player?.controllable || WAYSTONES[from]?.roomId !== room.id) return;
		if (held) return ctx.bus.emit('bark:show', { id: 'waystone-held', text: t('waystone.held'), speaker: null, position: { ...ctx.entities.player!.position, y: 2.2 }, durationMs: 2600, channel: 'bark' });
		if (leadsTo(ctx.kingdom.get(), from) !== to) return;
		ctx.bus.emit('fx:sound', { cue: 'door', position: { x: player.position.x, y: 1, z: player.position.z } });
		enterRoom(there.roomId, null, false, there.arrive);
	}

	/** A barred door answers a bump, a swing or a press: a short line over it and a dull knock (#209). */
	function barred(doorId: string): void {
		if (!room || ctx.time.elapsed - barredAt < BARRED_REPEAT) return;
		const door = room.doors.find((d) => d.id === doorId);
		if (!door) return;
		const sealed = built?.doors.find((d) => d.def.id === doorId)?.sealed === true;
		// A door its own room bars says so even now: that bar stays when this is over.
		const slammed = held && !ROOMS[room.id]?.states[ctx.kingdom.room(room.id).stateId]?.blockedDoors?.includes(doorId);
		barredAt = ctx.time.elapsed;
		const p = doorPosition(room, door);
		ctx.bus.emit('fx:sound', { cue: 'blocked', position: { x: p.x, y: 1, z: p.z } });
		const text = t(sealed ? 'door.sealed' : slammed ? heldLine : barredLine(ROOMS, room.id, doorId, (id) => ctx.kingdom.get().rooms[id]?.stateId ?? 'base'));
		// The lines that say what may open it take longer to read.
		ctx.bus.emit('bark:show', { id: 'door-blocked', text, speaker: null, position: { x: p.x, y: 2.4, z: p.z }, durationMs: Math.max(2200, 60 * text.length), channel: 'bark' });
	}

	/** True while the player steers towards `door`'s wall: a knockback alone never counts. */
	function headingInto(door: DoorDef): boolean {
		const move = ctx.input.move();
		const n = inward(door.side);
		return -(move.x * n.x + move.y * n.z) > 0.5;
	}

	function checkDoors(): void {
		const player = ctx.entities.player;
		if (!room || !built || !player || !player.controllable) return;
		for (const door of built.doors) {
			// The door the heir came in by re-arms once they're clear of it, or as soon as they steer back into it.
			if (disarmedDoor === door.def.id && (clearOfArrival(room, door.def, player.position) || headingInto(door.def))) disarmedDoor = null;
			if (!inDoorway(room, door.def, player.position)) continue;
			// Only a push into it answers: a heir standing still on the threshold mustn't knock forever (#246 review).
			if (door.blocked && headingInto(door.def)) barred(door.def.id);
			if (disarmedDoor === door.def.id || door.blocked || carriedInto(door.def)) continue;
			ctx.bus.emit('door:opened', { doorId: door.def.id, roomId: room.id, to: door.def.to });
			enterRoom(door.def.to, door.def.toDoor);
			return;
		}
	}

	/** Thrown by a blow, and not dashing at `door`: whatever brings them to it isn't their choice. */
	function carriedInto(door: DoorDef): boolean {
		const player = ctx.entities.player;
		if (!player?.thrown) return false;
		const n = inward(door.side);
		return !player.dashing || -(player.facing.x * n.x + player.facing.z * n.z) < 0.5;
	}

	/** A blow never carries the heir out of the room: that would end the fight. */
	function stopAtDoors(from: Vec2, to: Vec2): Vec2 {
		if (!room || !built || held) return to;
		for (const door of built.doors) if (!door.blocked && carriedInto(door.def)) to = stopAtDoor(room, door.def, from, to);
		return to;
	}

	/** The castle's gate answers a heir who pushes at it once its seal is broken: nothing past it is built yet (#571). */
	function checkGate(): void {
		const player = ctx.entities.player;
		if (!room || !player?.controllable || ctx.time.elapsed - gateAt < GATE_LINE_MS / 1000) return;
		const gate = atCastleGate(room, ctx.kingdom.get().seals, player.position, ctx.input.move());
		if (!gate) return;
		gateAt = ctx.time.elapsed;
		ctx.bus.emit('fx:sound', { cue: 'blocked', position: { x: gate.x, y: 1, z: gate.z } });
		ctx.bus.emit('bark:show', { id: 'castle-gate', text: t('gate.castle'), speaker: null, position: { x: gate.x, y: 2.4, z: gate.z }, durationMs: GATE_LINE_MS, channel: 'bark' });
	}

	/** Let the heir walk the bed of a river that has run out, or give it its depth back. */
	function drain(roomId: RoomId, drained: boolean): void {
		if (!built || room?.id !== roomId || drained === (bedFloor !== null)) return;
		const { rapier, world } = ctx.physics;
		// A bare bed is as good to lie on as the bank: the river stays away until the next heir (#588).
		const floor = { x: 0, z: 0, w: room.size.width, d: room.size.depth };
		ctx.entities.dry = drained ? (x, z) => inRect({ x, z }, floor) : built.dry;
		if (drained) {
			bedFloor = built.gaps.map((g) => world.createCollider(rapier.ColliderDesc.cuboid(g.w / 2, 0.25, g.d / 2).setTranslation(g.x, -0.25, g.z).setCollisionGroups(groups(Layer.static, 0xffff))));
			return;
		}
		for (const c of bedFloor!) world.removeCollider(c, false);
		bedFloor = null;
		// They crossed the gaps on foot, so the last safe spot is wherever they are now.
		const p = ctx.entities.player?.position;
		if (p && !built.gaps.some((g) => inRect(p, g, -0.4))) pits.settle(p);
	}

	function checkPits(): void {
		if (bedFloor) return;
		const player = ctx.entities.player;
		if (!player || !player.controllable) return;
		const move = ctx.input.move();
		const result = pits.step(player.position, player.dashing, move.x !== 0 || move.y !== 0);
		if (!result) return;
		player.teleport({ x: result.to.x, y: 0, z: result.to.z });
		if (result.kind !== 'fall') return;
		// One fall: a quick dip to black and a single soft thud, never a buzz.
		falls++;
		fade = Math.max(fade, 0.8);
		ctx.bus.emit('fx:impact', { position: { x: result.to.x, y: 0, z: result.to.z }, strength: 0.3, kind: 'land' });
		ctx.bus.emit('fx:shake', { strength: 0.15, durationMs: 120 });
		if (room) ctx.bus.emit('player:fell', { position: { x: result.to.x, y: 0, z: result.to.z }, roomId: room.id });
	}

	return {
		id: 'world',
		init(c) {
			ctx = c;
			c.entities.stopAtDoors = stopAtDoors;
			registerStrings({
				'room.village': 'Village square',
				'room.pot-corridor': 'Pot corridor',
				'room.dash-gap': 'Broken lane',
				'room.cracked-wall': 'Old storehouse',
				'room.back-alley': 'Back alley',
				'room.market-street': 'Market street',
				'room.chapel': 'Chapel',
				'room.well-yard': 'Well yard',
				'room.cellar': 'Cellar',
				'room.forest-edge': 'Forest edge',
				'room.bramble-path': 'Bramble path',
				'room.ember-hollow': 'Ember hollow',
				'room.mossy-bridge': 'Mossy bridge',
				'room.woodcutter-camp': 'Woodcutter camp',
				'room.fallen-oak': 'Fallen oak',
				'room.swarm-hive': 'Swarm hive',
				'room.mushroom-ring': 'Mushroom ring',
				'room.hunter-blind': "Hunter's blind",
				'room.sunken-path': 'Sunken path',
				'room.old-shrine': 'Old shrine',
				'room.thorn-maze': 'Thorn maze',
				'room.stag-approach': 'Stag approach',
				'room.guardian-glade': 'Guardian glade',
				'room.seal-stone': 'Seal stone',
				...RIVER_NAMES,
				'tell.collapsed-floor': 'The floor gave way',
				'tell.flooded': 'Water under the door',
				'tell.opened-wall': 'A wall came down',
				'tell.overgrown': 'Overgrown',
				'tell.scorched': 'Scorched',
				'tell.barricaded': 'Barricaded',
				'tell.cleared': 'Cleared',
				'tell.mended': 'Mended',
				'tell.silted': 'Silted up',
				'tell.fallen-tree': 'A tree came down',
				'tell.cairn': 'A cairn was raised',
				'tell.garden': 'A garden was planted',
				'tell.fallen-bridge': 'The bridge fell',
				'tell.weir-boards': 'The boards came down',
				'door.barred': 'Barred shut.',
				'door.barred.camp': "A fallen log bars the way. Smash up the woodcutters' camp, and they may clear it for the next heir.",
				'door.barred.ferry': 'No ferryman, no ferry. Smash things at the ferry landing, and he may come back for the next heir.',
				'door.barred.ferry.flooded': 'The river runs too high for the ferry.',
				'gate.castle': 'The castle is still to come. For now, the road ends at this gate.',
				'door.barred.bridge': 'Barred shut. The bridge has fallen into the river.',
				'door.barred.ford': 'Barred shut. The ford runs too deep to cross.',
				'door.held': 'Held fast. Not until they are beaten.',
				...BOAT_STRINGS,
				'waystone.held': 'The stone stays dark. Not until they are beaten.',
				'door.sealed': 'Sealed with the old rune. It will open when the seal breaks.',
				'prompt.barred': 'Try the door',
				// Each stone's prompt names where it goes (#334), keyed by the stone it travels to.
				'prompt.waystone.seal-stone': 'Travel to the seal',
				'prompt.waystone.mushroom-ring': 'Travel to the mushroom ring',
				'prompt.waystone.village-square': 'Travel to the village',
			});
			// "Fell at the bridge foot", not "in the" (#340).
			registerPrepositions(NAME_PREPOSITIONS);
			// "Fell on Heron island", not "on the heron island" (#380).
			registerNoArticle(NO_ARTICLE_NAMES);
			applyPalette(mats, c.settings.get().colourSafe);
			c.scene.add(reveal.group);
			boat = createBoat(c, (to, at) => enterRoom(to, null, false, at), () => held, () => reducedMotion, (x, z, strength) => built?.stream?.touch(x, z, strength));
			clippings = new Clippings(c.rng.fork('world:clippings'));
			c.scene.add(clippings.mesh);
			const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
			const settle = () => {
				reducedMotion = still?.matches ?? false;
				WIND.windStrength.value = reducedMotion ? 0 : 1;
				clippings?.setStill(reducedMotion);
			};
			settle();
			still?.addEventListener('change', settle);
			offMotion = () => still?.removeEventListener('change', settle);
			listenForGrass(c);
			c.bus.on('magic:changed', ({ mods }) => (revealRadius = mods.revealRadius));
			c.bus.on('settings:changed', ({ settings }) => applyPalette(mats, settings.colourSafe));
			// world/ subscribes before combat/, so the origin is set while combat/ resolves the attack.
			c.bus.on('player:attack', ({ origin, radius }) => {
				attackOrigin = origin;
				// A swing that reaches a barred door gets the door's answer.
				const hit = room && built?.doors.find((d) => d.blocked && nearDoorway(room!, d.def, origin, radius));
				if (hit) barred(hit.def.id);
			});
			c.bus.on('spell:attack', ({ origin }) => (attackOrigin = origin));
			// Door-tell edge pins are play UI: they hide while any cinematic runs.
			// The village changes while the coins land.
			c.bus.on('village:given', mend);
			c.bus.on('doorstep:stage', ({ stage }) => void (reading = stage === 'letter'));
			c.bus.on('cinematic:started', ({ id }) => cinematics.add(id));
			c.bus.on('cinematic:ended', ({ id }) => cinematics.delete(id));
			c.bus.on('seal:broken', ({ sealId }) => {
				if (sealId === SEAL_ROOM) lanterns?.break();
				lightWaystones();
				if (!room || !built || !RIVER_OPEN) return;
				for (const doorId of built.unseal(sealId)) c.bus.emit('door:unsealed', { roomId: room.id, doorId, sealId });
			});
			c.bus.on('block:break', ({ roomId, blockId, cause }) => {
				if (!room || !built || roomId !== room.id) return;
				const at = built.breakPlank(blockId);
				if (!at) return;
				// The wooden smash, unless the cause plays its own (the troll's slam sends plank-break).
				if (plankBreakCue(cause)) c.bus.emit('fx:sound', { cue: 'smash-log', position: { x: at.x, y: 0, z: at.z } });
				c.bus.emit('fx:impact', { position: at, strength: 0.5, kind: 'smash' });
				c.bus.emit('block:broken', { roomId, blockId, position: at });
			});
			c.bus.on('fire:light', ({ roomId, blockId, fresh }) => {
				if (roomId !== room?.id) return;
				lightAgain(c.kingdom.get().given, new Set([blockId]));
				const ring = stateOf(room, c.kingdom.room(roomId).stateId).blocks.find((b) => b.id === blockId);
				if (!fresh || !ring) return;
				const position = { x: ring.x, y: 0.3, z: ring.z };
				c.bus.emit('fx:puff', { position, strength: 0.6 });
				c.bus.emit('fx:sound', { cue: 'ember-burn', position, strength: 0.7 });
			});
			c.bus.on('doors:ready', ({ roomId }) => {
				if (roomId === room?.id) built?.readyDoors();
			});
			c.bus.on('doors:shut', ({ roomId, shut, line = 'door.held' }) => {
				if (!room || !built || roomId !== room.id || held === shut) return;
				held = shut;
				heldLine = line;
				// Whoever stands in a doorway as it opens goes through only if they mean to.
				const player = c.entities.player;
				if (!shut && player) disarmedDoor = built.doors.find((d) => inDoorway(room!, d.def, player.position))?.def.id ?? disarmedDoor;
				built.shutDoors(shut, reducedMotion);
				for (const door of room.doors) c.bus.emit('fx:sound', { cue: shut ? 'smash-log' : 'door', position: { x: doorPosition(room, door).x, y: 1, z: doorPosition(room, door).z }, strength: 0.8 });
				if (shut) for (const door of room.doors) c.bus.emit('fx:impact', { position: { ...doorPosition(room, door), y: 0.4 }, strength: 0.7, kind: 'smash' });
			});
			c.bus.on('river:drained', ({ roomId, drained }) => drain(roomId, drained));
			c.bus.on('goal:point', ({ target }) => built?.point(target));
			c.bus.on('guardian:encountered', ({ guardianId, roomId, disposition }) => {
				if (disposition === 'friendly') return;
				built?.oppose(() => {
					const body = c.entities.damageables.get(`${roomId}:${guardianId}`);
					if (!body) return null;
					const { x, z } = body.position();
					return { x, z, windingUp: body.windingUp?.() ?? false };
				});
			});
			c.bus.on('guardian:hunting', ({ on }) => (hunted = on));
			c.bus.on('trees:shake', ({ roomId, x, z, durationMs }) => {
				if (roomId === room?.id && !reducedMotion) built?.shakeTrees(x, z, durationMs / 1000);
			});
			c.bus.on('guardian:yielded', () => (choosing = true));
			c.bus.on('guardian:resolved', () => {
				choosing = false;
				built?.oppose(null);
			});
			c.bus.on('home:return', () => enterRoom(START_ROOM, null, false, HOME_STEP));
			c.bus.on('waystone:travel', ({ from, to }) => travel(from, to));
			c.shaders?.add(() => forestFirsts(mats));
			c.bus.on('run:started', () => {
				// A cinematic cut short by a death or reload never sends its end; don't let it hide pins all run.
				cinematics.clear();
				smashedThisRun.clear();
				inheritedOpenedThisRun = chestPassed = false;
				// A stag reached or a seal broken before the waystones existed lights them now.
				lightWaystones();
				runs++;
				// The title card is behind us: fetch the river kit now, long before a heir can walk to the river.
				if (RIVER_OPEN) void loadRiver();
				startIn(c.options.room && ROOMS[c.options.room] ? c.options.room : START_ROOM);
			});

			if (typeof document !== 'undefined') {
				fadeEl = document.createElement('div');
				fadeEl.className = 'world-fade';
				Object.assign(fadeEl.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none' });
				c.overlay.appendChild(fadeEl);
			}

			// Synchronous, so a spec can read the new room straight after: a river room entered before the kit lands builds without it.
			c.debug.expose('air', () => ({ mood: airMood(), time: airTime(), still: airStill(), dim: airDim() }));
			c.debug.action('dimAir', dimAir as never);
			c.debug.action('waveGrass', waveGrass as never);
			c.debug.action('enterRoom', ((id: string, door?: string) => enterRoom(id, door ?? null)) as never);
			c.debug.action('reloadRoom', (() => room && enterRoom(room.id, null)) as never);
			// Lay a weak plank in this room and rebuild it, like guardian/'s placeSeal, for specs that need one before room data has any.
			c.debug.action('placePlank', ((id: string, x: number, z: number, w: number, d: number) => {
				if (!room) return;
				devPlanks.set(room.id, [...(devPlanks.get(room.id) ?? []).filter((b) => b.id !== id), { id, kind: 'plank', x, z, w, d }]);
				enterRoom(room.id, null);
			}) as never);
			c.debug.expose('reveal', () => ({ radius: revealRadius, lit: reveal.lit() }));
			c.debug.expose('sealLanterns', () => lanterns?.flames() ?? null);
			c.debug.expose('riverKitLoaded', () => river !== null);
			c.debug.expose('shadersWaiting', () => c.shaders?.waiting ?? 0);
			c.debug.action('buildShaders', () => c.shaders?.finish());
			c.debug.expose('roomState', () => (room ? c.kingdom.room(room.id).stateId : null));
			c.debug.expose('world', () =>
				built && room
					? {
							room: room.id,
							doors: built.doors.map((d) => ({ id: d.def.id, to: d.def.to, tell: d.tell, blocked: d.blocked, seal: d.seal, sealed: d.sealed })),
							breakables: built.breakables(),
							planks: built.planks(),
							waystones: built.waystones,
							tellBoard: built.tellBoard,
							gaps: built.gaps,
							falls,
							pointer: built.pointer(),
							buildMs: lastBuildMs,
							riverKit: builtWithRiverKit,
							living: built.living?.stats() ?? null,
						}
					: null,
			);
		},
		update(dt) {
			attackOrigin = null;
			boat?.step(dt);
			checkDoors();
			checkGate();
			// Whoever rows is over deep water, and isn't falling in.
			if (!boat?.rowing()) checkPits();
		},
		frame(_alpha, realDt) {
			clock += realDt;
			stirGrass(realDt);
			kickUp();
			ctx.shaders?.sweep();
			const held = drawUnseen();
			lookAhead();
			const p = ctx.entities.player?.position;
			built?.animate(clock, p ? { x: p.x, z: p.z } : null);
			lights?.animate();
			if (lanterns && lights && lanterns.animate(played, p && ctx.entities.player!.controllable ? p : null, reducedMotion)) relight([...lanterns.glows, ...lights.glows]);
			// The castle is painted, so it is given the air it stands in.
			if (castle && tinted !== airMood()) {
				tinted = airMood();
				castle.tint(tinted.deepHigh, tinted.mistHigh);
			}
			while (works[0] && works[0].at <= clock) works.shift()!.show();
			reveal.animate(clock, p ? { x: p.x, z: p.z } : null, revealRadius);
			if (fade > 0 && !held) fade = clearFade(fade, realDt);
			if (fadeEl) fadeEl.style.opacity = Math.max(fade, boat?.dark() ?? 0).toFixed(3);
		},
		dispose() {
			built?.dispose();
			built = null;
			reveal.dispose();
			offMotion();
			clippings?.mesh.removeFromParent();
			clippings?.dispose();
			fadeEl?.remove();
		},
	};
}
