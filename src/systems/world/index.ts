import { applyLighting } from '@art/lighting';
import type { GameContext, GameSystem } from '@core/context';
import { registerStrings, t } from '@core/strings';
import type { RoomId } from '@core/types';
import { buildRoom, type BuiltRoom } from './build';
import { arrivalPoint, clearOfArrival, doorPosition, inDoorway, inward, nearDoorway } from './geometry';
import { applyPalette, createMaterials } from './materials';
import { PitTracker } from './pits';
import { RIVER_NAMES, ROOMS, START_ROOM, type DoorDef, type RoomDef } from './rooms';

/** Game seconds before a barred door answers again, so leaning on it doesn't repeat the line. */
const BARRED_REPEAT = 2.5;

/** Real seconds the black fade takes to clear after a room transition. */
const FADE_SECONDS = 0.22;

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
	let room: RoomDef | null = null;
	let built: BuiltRoom | null = null;
	/** Door the heir arrived through; it re-arms once they are clear of it or head back into it. */
	let disarmedDoor: string | null = null;
	let falls = 0;
	/** Wall-clock ms the last room took to build (meshes, colliders, kit pieces), for art:rooms. */
	let lastBuildMs = 0;
	/** Set by player:attack and spell:attack (world/ hears them before combat/), cleared each step. */
	let attackOrigin: { x: number; z: number } | null = null;
	let clock = 0;
	/** Ids of cinematics now running (camera/ may overlap them). */
	const cinematics = new Set<string>();
	let fade = 0;
	/** Game time a barred door last answered. */
	let barredAt = -Infinity;
	let fadeEl: HTMLDivElement | null = null;

	/** `newRun`: the heir starts here rather than walking in, so there is no `fromRoomId`. */
	function enterRoom(roomId: RoomId, viaDoor: string | null, newRun = false): void {
		const def = ROOMS[roomId];
		if (!def) throw new Error(`Unknown room ${roomId}`);
		const fromRoomId = newRun ? null : (room?.id ?? null);
		const transition = built !== null;
		if (room) ctx.bus.emit('room:exited', { roomId: room.id });
		built?.dispose();
		const record = ctx.kingdom.room(roomId);
		const state = def.states[record.stateId] ?? def.states.base;
		room = def;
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
				inCinematic: () => cinematics.size > 0,
				onBarred: barred,
			},
			def,
			state,
		);
		lastBuildMs = performance.now() - buildStart;
		record.visited = true;
		ctx.entities.currentRoomId = roomId;
		if (!ctx.run.roomsVisited.includes(roomId)) ctx.run.roomsVisited.push(roomId);
		const door = viaDoor ? def.doors.find((d) => d.id === viaDoor) : undefined;
		disarmedDoor = door?.id ?? null;
		const spawn = door ? arrivalPoint(def, door) : { x: def.spawn.x, y: 0, z: def.spawn.z };
		pits.reset(built.gaps, spawn);
		if (transition) fade = 1;
		ctx.bus.emit('room:entered', { roomId, stateId: record.stateId, fromRoomId, doorId: viaDoor, spawn });
		ctx.kingdom.save();
	}

	/** A barred door answers a bump, a swing or a press: a short line over it and a dull knock (#209). */
	function barred(doorId: string): void {
		if (!room || ctx.time.elapsed - barredAt < BARRED_REPEAT) return;
		const door = room.doors.find((d) => d.id === doorId);
		if (!door) return;
		barredAt = ctx.time.elapsed;
		const p = doorPosition(room, door);
		ctx.bus.emit('fx:sound', { cue: 'blocked', position: { x: p.x, y: 1, z: p.z } });
		ctx.bus.emit('bark:show', { id: 'door-blocked', text: t('door.barred'), speaker: null, position: { x: p.x, y: 2.4, z: p.z }, durationMs: 2200, channel: 'bark' });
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
			if (disarmedDoor === door.def.id || door.blocked) continue;
			ctx.bus.emit('door:opened', { doorId: door.def.id, roomId: room.id, to: door.def.to });
			enterRoom(door.def.to, door.def.toDoor);
			return;
		}
	}

	function checkPits(): void {
		const player = ctx.entities.player;
		if (!player || !player.controllable) return;
		const move = ctx.input.move();
		const result = pits.step(player.position, player.dashing, move.x !== 0 || move.y !== 0);
		if (!result) return;
		player.teleport({ x: result.to.x, y: 0, z: result.to.z });
		if (result.kind === 'hold') return;
		// One fall: a quick dip to black and a single soft thud, never a buzz.
		falls++;
		fade = Math.max(fade, 0.8);
		ctx.bus.emit('fx:impact', { position: { x: result.to.x, y: 0, z: result.to.z }, strength: 0.3, kind: 'land' });
		ctx.bus.emit('fx:shake', { strength: 0.15, durationMs: 120 });
	}

	return {
		id: 'world',
		init(c) {
			ctx = c;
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
				'door.barred': 'Barred shut. Something on the other side has to change first.',
				'prompt.barred': 'Try the door',
			});
			applyPalette(mats, c.settings.get().colourSafe);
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
			c.bus.on('cinematic:started', ({ id }) => cinematics.add(id));
			c.bus.on('cinematic:ended', ({ id }) => cinematics.delete(id));
			c.bus.on('run:started', () => {
				// A cinematic cut short by a death or reload never sends its end; don't let it hide pins all run.
				cinematics.clear();
				smashedThisRun.clear();
				inheritedOpenedThisRun = false;
				enterRoom(c.options.room && ROOMS[c.options.room] ? c.options.room : START_ROOM, null, true);
			});

			if (typeof document !== 'undefined') {
				fadeEl = document.createElement('div');
				fadeEl.className = 'world-fade';
				Object.assign(fadeEl.style, { position: 'absolute', inset: '0', background: '#000', opacity: '0', pointerEvents: 'none' });
				c.overlay.appendChild(fadeEl);
			}

			c.debug.action('enterRoom', ((id: string, door?: string) => enterRoom(id, door ?? null)) as never);
			c.debug.action('reloadRoom', (() => room && enterRoom(room.id, null)) as never);
			c.debug.expose('roomState', () => (room ? c.kingdom.room(room.id).stateId : null));
			c.debug.expose('world', () =>
				built && room
					? {
							room: room.id,
							doors: built.doors.map((d) => ({ id: d.def.id, to: d.def.to, tell: d.tell, blocked: d.blocked })),
							breakables: built.breakables(),
							tellBoard: built.tellBoard,
							gaps: built.gaps,
							falls,
							buildMs: lastBuildMs,
						}
					: null,
			);
		},
		update() {
			attackOrigin = null;
			checkDoors();
			checkPits();
		},
		frame(_alpha, realDt) {
			clock += realDt;
			const p = ctx.entities.player?.position;
			built?.animate(clock, p ? { x: p.x, z: p.z } : null);
			if (fade > 0) fade = Math.max(0, fade - realDt / FADE_SECONDS);
			if (fadeEl) fadeEl.style.opacity = fade.toFixed(3);
		},
		dispose() {
			built?.dispose();
			built = null;
			fadeEl?.remove();
		},
	};
}
