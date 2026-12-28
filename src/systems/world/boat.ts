import type { GameContext } from '@core/context';
import { lyingRelics } from '@core/kingdom';
import { t } from '@core/strings';
import type { RoomId } from '@core/types';
import { OAR, STROKE_SECONDS, oarTurn, stroke } from '@art/heir/stroke';
import { type Object3D, Quaternion, Vector3 } from 'three';
import './boat.css';
import { outOfReach, ROOMS } from './rooms';
import { BOAT, ROWED_PAST, type BoatEnd } from './rooms/boats';
import { floorSpots, type Spot } from './rooms/danger';

export const ROW = {
	/** Seconds on the water, and of those how long the picture takes to go dark at the end. */
	seconds: 2,
	dark: 0.35,
	/** Milliseconds before a press skips it: the press that pushed off must not. */
	skip: 300,
	/** From the middle of the boat, metres: to use it, and to say what it would pass by. */
	reach: 2.3,
	near: 3.2,
	/** Dry ground in front of it, at either end. */
	beside: 2,
	/** Seconds to take the oars up from the bottom of the boat. */
	take: 0.14,
	/** Metres from the collar of an oar to where its blade goes in. */
	blade: 1.2,
	/** How far the bow comes up at each pull, radians. */
	bow: 0.07,
	/** Seconds between the rings of the wake, how strong they are, and metres from the middle to the stern. */
	wake: 0.3,
	soft: 0.22,
	stern: 1.3,
} as const;

export const BOAT_STRINGS = {
	'prompt.boat.fishers-hut': 'Row to the hut',
	'prompt.boat.willow-gate': 'Row to the gate',
	'boat.held': 'Not now. Not until they are beaten.',
	'boat.pouch': 'The pouch lies on the way. Rowing would pass it by.',
	'boat.cape': 'The cape is on the way. Rowing would pass it by.',
};

/** Whether the boat lies in this room: at the hut always, and at the willow gate once an earlier heir has been to the hut. */
export const boatIn = (ctx: Pick<GameContext, 'kingdom'>, roomId: RoomId): BoatEnd | null => {
	const end = BOAT[roomId];
	return end && (roomId === 'fishers-hut' || ctx.kingdom.knewBefore('fishers-hut')) ? end : null;
};

interface Oar {
	side: number;
	part: Object3D;
	/** How it lies in the boat. */
	at: Vector3;
	lies: Quaternion;
}

const UP = new Vector3(0, 1, 0);
const along = new Vector3();
const spot = new Vector3();
const turn = new Quaternion();

/** How far across they are at `u` of the way, 0 to 1: slow off the bank, and on with each pull. */
const across = (u: number) => u ** 1.25 + 0.035 * (Math.sin(4 * Math.PI * u - 2.5) + Math.sin(2.5));

/** Minnow's boat (#724): Use rows the heir between the willow gate and the fisher's hut. `enter` takes them to the room; `held` is whether something shuts the doors here. */
export function createBoat(ctx: GameContext, enter: (roomId: RoomId, at: { x: number; z: number }) => void, held: () => boolean, still: () => boolean, ring: (x: number, z: number, strength: number) => void) {
	let here: { roomId: RoomId; end: BoatEnd; body: Object3D | null; oars: Oar[]; unregister: () => void } | null = null;
	/** Seconds since they pushed off, or null. */
	let rowing: number | null = null;
	/** The river is out, or about to be. */
	let wave = false;
	/** The heir who has heard what rowing would pass by. */
	let told = 0;
	/** Everywhere the heir can walk to from beside the boat, once somebody there makes it matter. */
	let bank: readonly Spot[] | null = null;

	const say = (id: string) => {
		const { x, z } = ctx.entities.player!.position;
		ctx.bus.emit('bark:show', { id, text: t(id), speaker: null, position: { x, y: 2.2, z }, durationMs: 2600, channel: 'bark' });
	};

	function arrive(): void {
		const { to } = here!.end;
		rowing = null;
		show();
		// The room's own way out ends the shot.
		enter(to, BOAT[to]!.arrive);
	}

	function use(): void {
		const player = ctx.entities.player;
		if (!here || rowing !== null || !player?.controllable) return;
		if (held()) return say('boat.held');
		const { block, row } = here.end;
		ctx.bus.emit('fx:sound', { cue: 'door', position: { x: block.x, y: 0.5, z: block.z } });
		if (still()) return arrive();
		rowing = 0;
		if (ctx.overlay) ctx.overlay.dataset.scene = 'row';
		player.teleport({ x: block.x, y: 0, z: block.z });
		// Whoever rows looks back at the bank they leave.
		player.facing.set(0, 0, 1);
		ctx.bus.emit('cinematic:request', { id: 'boat:row', focus: { x: block.x + row.x * 0.3, y: 0.4, z: block.z + row.z * 0.5 }, distance: 7.5, pitchDeg: 34, pushMs: 700, holdMs: ROW.seconds * 1000 - 300, skipAfterMs: ROW.skip });
	}

	function step(dt: number): void {
		const player = ctx.entities.player;
		if (!here || !player) return;
		const { block, row } = here.end;
		if (rowing === null) {
			const { generation, grudge } = ctx.kingdom.get();
			if (told === generation || wave || !player.controllable || !usable() || Math.hypot(player.position.x - block.x, player.position.z - block.z) > ROW.near) return;
			told = generation;
			if (lyingRelics(ctx.kingdom.get()).some((r) => ROWED_PAST.includes(r.roomId))) say('boat.pouch');
			else if (grudge && ROWED_PAST.includes(grudge.roomId)) say('boat.cape');
			return;
		}
		const was = rowing;
		rowing += dt;
		if (rowing >= ROW.seconds) return arrive();
		// Off the bank first, then along the river.
		const k = across(rowing / ROW.seconds);
		const at = { x: block.x + row.x * k * k, z: block.z + row.z * k };
		const yaw = Math.atan2(-row.x, -row.z) * k * k * 0.3;
		const now = stroke((rowing / STROKE_SECONDS) % 1);
		player.teleport({ x: at.x, y: 0, z: at.z });
		player.facing.set(Math.sin(yaw), 0, Math.cos(yaw));
		const { body, oars } = here;
		if (body) {
			body.position.set(at.x, Math.sin(rowing * 5) * 0.015, at.z);
			body.rotation.set(ROW.bow * now.pull, yaw, 0, 'YXZ');
		}
		const taken = Math.min(1, rowing / ROW.take);
		const { sweep, droop } = oarTurn(now);
		for (const { side, part, at: from, lies } of oars) {
			along.set(side * Math.cos(sweep) * Math.cos(droop), -Math.sin(droop), Math.sin(sweep) * Math.cos(droop));
			part.position.copy(from).lerp(spot.set(side * OAR.at[0], OAR.at[1], OAR.at[2]), taken);
			part.quaternion.copy(lies).slerp(turn.setFromUnitVectors(UP, along), taken);
		}
		const lands = (x: number, z: number) => [at.x + x * Math.cos(yaw) + z * Math.sin(yaw), at.z - x * Math.sin(yaw) + z * Math.cos(yaw)] as const;
		const passed = (every: number, first: number) => Math.floor((was - first) / every) !== Math.floor((rowing! - first) / every);
		// A ring where each blade goes in, and the wake.
		if (passed(STROKE_SECONDS, 0.12)) {
			for (const side of [-1, 1]) ring(...lands(side * (OAR.at[0] + ROW.blade * Math.cos(sweep) * Math.cos(droop)), OAR.at[2] + ROW.blade * Math.sin(sweep)), 0.5);
			ctx.bus.emit('fx:sound', { cue: 'whoosh', position: { x: at.x, y: 0, z: at.z }, strength: 0.35 });
		}
		if (passed(ROW.wake, 0)) ring(...lands(0, ROW.stern), ROW.soft);
	}

	/** The hearts, hints and buttons are back. */
	const show = () => {
		if (ctx.overlay?.dataset.scene === 'row') delete ctx.overlay.dataset.scene;
	};

	/** Only for a family that knows the way: the first heir at the hut has walked, and has Minnow's word for it. */
	const usable = () => ctx.kingdom.knewBefore('fishers-hut');

	const ready = () => usable() && !wave && rowing === null;

	ctx.bus.on('surprise:warned', ({ event }) => void (wave ||= event === 'ebb'));
	for (const over of ['surprise:ended', 'surprise:called-off', 'room:exited', 'run:started'] as const) ctx.bus.on(over, () => void (wave = false));
	ctx.bus.on('cinematic:skipped', ({ id }) => void (id === 'boat:row' && rowing !== null && arrive()));
	ctx.bus.on('player:died', () => {
		rowing = null;
		show();
	});

	/**
	 * Whether anyone is still to be beaten here. An heir who dashes in is at the boat before they wake, so those standing
	 * idle count too, but nobody across the water: whoever the heir can't walk to would keep the boat for good.
	 */
	function guarded(roomId: RoomId, { x, z }: { x: number; z: number }): boolean {
		const foes = ctx.entities.damageables.all().filter((d) => d.kind === 'enemy' && d.roomId === roomId && d.health > 0);
		if (!foes.length) return false;
		const room = ROOMS[roomId]!;
		bank ??= floorSpots(room, room.states[ctx.kingdom.room(roomId).stateId] ?? room.states.base, { x, z: z + ROW.beside });
		return !outOfReach(bank, foes.map((d) => d.position()));
	}

	return {
		step,
		/** How dark the picture is, 0 to 1. */
		dark: () => (rowing === null ? 0 : Math.max(0, 1 - (ROW.seconds - rowing) / ROW.dark)),
		rowing: () => rowing !== null,
		leave(): void {
			here?.unregister();
			here = null;
			bank = null;
			rowing = null;
			show();
		},
		/** `body`: the boat as built. */
		enter(roomId: RoomId, body: Object3D | null): void {
			this.leave();
			const end = boatIn(ctx, roomId);
			if (!end) return;
			const { block, to } = end;
			const unregister = ctx.entities.interactables.add({
				id: `${roomId}:boat`,
				roomId,
				radius: ROW.reach,
				prompt: `prompt.boat.${to}`,
				labelled: true,
				position: () => ({ x: block.x, y: 0, z: block.z }),
				enabled: () => ready() && !guarded(roomId, block),
				waits: () => ready() && guarded(roomId, block),
				interact: use,
			});
			const oars = [-1, 1].flatMap((side) => {
				const part = body?.getObjectByName(`oar:${side}`);
				return part ? [{ side, part, at: part.position.clone(), lies: part.quaternion.clone() }] : [];
			});
			here = { roomId, end, body, oars, unregister };
		},
	};
}
