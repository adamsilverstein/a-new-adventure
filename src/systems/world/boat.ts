import type { GameContext } from '@core/context';
import { lyingRelics } from '@core/kingdom';
import { t } from '@core/strings';
import type { RoomId } from '@core/types';
import type { Object3D } from 'three';
import { BOAT, ROWED_PAST, type BoatEnd } from './rooms/boats';

export const ROW = {
	/** Seconds on the water, and of those how long the picture takes to go dark at the end. */
	seconds: 1.5,
	dark: 0.35,
	/** Milliseconds before a press skips it: the press that pushed off must not. */
	skip: 300,
	/** From the middle of the boat, metres: to use it, and to say what it would pass by. */
	reach: 2.3,
	near: 3.2,
	/** The heir sits this much lower than they stand. */
	sit: -0.14,
} as const;

export const BOAT_STRINGS = {
	'prompt.boat.fishers-hut': "Row to the fisher's hut",
	'prompt.boat.willow-gate': 'Row to the willow gate',
	'boat.held': 'Not now. Not until they are beaten.',
	'boat.pouch': 'The pouch lies on the way. Rowing would pass it by.',
	'boat.cape': 'The cape is on the way. Rowing would pass it by.',
};

/** Whether the boat lies in this room: at the hut always, and at the willow gate once an earlier heir has been to the hut. */
export const boatIn = (ctx: Pick<GameContext, 'kingdom'>, roomId: RoomId): BoatEnd | null => {
	const end = BOAT[roomId];
	return end && (roomId === 'fishers-hut' || ctx.kingdom.knewBefore('fishers-hut')) ? end : null;
};

/** Minnow's boat (#724): Use rows the heir between the willow gate and the fisher's hut. `enter` takes them to the room; `held` is whether something shuts the doors here. */
export function createBoat(ctx: GameContext, enter: (roomId: RoomId, at: { x: number; z: number }) => void, held: () => boolean, still: () => boolean) {
	let here: { roomId: RoomId; end: BoatEnd; body: Object3D | null; unregister: () => void } | null = null;
	/** Seconds since they pushed off, or null. */
	let rowing: number | null = null;
	/** The river is out, or about to be. */
	let wave = false;
	/** The heir who has heard what rowing would pass by. */
	let told = 0;

	const say = (id: string) => {
		const { x, z } = ctx.entities.player!.position;
		ctx.bus.emit('bark:show', { id, text: t(id), speaker: null, position: { x, y: 2.2, z }, durationMs: 2600, channel: 'bark' });
	};

	function arrive(): void {
		const { to } = here!.end;
		rowing = null;
		const player = ctx.entities.player;
		if (player) player.lift = 0;
		// The room's own way out ends the shot.
		enter(to, BOAT[to]!.arrive);
	}

	function use(): void {
		const player = ctx.entities.player;
		if (!here || rowing !== null || !player?.controllable) return;
		if (held() || ctx.entities.foesAwake) return say('boat.held');
		const { block, row } = here.end;
		ctx.bus.emit('fx:sound', { cue: 'door', position: { x: block.x, y: 0.5, z: block.z } });
		if (still()) return arrive();
		rowing = 0;
		player.lift = ROW.sit;
		player.teleport({ x: block.x, y: 0, z: block.z });
		player.facing.set(row.x, 0, row.z).normalize();
		ctx.bus.emit('cinematic:request', { id: 'boat:row', focus: { x: block.x + row.x, y: 0.4, z: block.z + row.z }, distance: 12, pitchDeg: 48, pushMs: ROW.seconds * 1000, holdMs: 400, skipAfterMs: ROW.skip });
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
		const k = (rowing / ROW.seconds) ** 1.6;
		const at = { x: block.x + row.x * k * k, z: block.z + row.z * k };
		player.teleport({ x: at.x, y: 0, z: at.z });
		if (here.body) {
			here.body.position.set(at.x, Math.sin(rowing * 5) * 0.02, at.z);
			here.body.rotation.y = Math.sin(rowing * 4) * 0.03 + Math.atan2(-row.x, -row.z) * k * k * 0.3;
		}
		// Two strokes of the oars.
		for (const beat of [0.3, 0.95]) if (was < beat && rowing >= beat) ctx.bus.emit('fx:sound', { cue: 'whoosh', position: { x: at.x, y: 0, z: at.z }, strength: 0.35 });
	}

	/** Only for a family that knows the way: the first heir at the hut has walked, and has Minnow's word for it. */
	const usable = () => ctx.kingdom.knewBefore('fishers-hut');

	ctx.bus.on('surprise:warned', ({ event }) => void (wave ||= event === 'ebb'));
	for (const over of ['surprise:ended', 'surprise:called-off', 'room:exited', 'run:started'] as const) ctx.bus.on(over, () => void (wave = false));
	ctx.bus.on('cinematic:skipped', ({ id }) => void (id === 'boat:row' && rowing !== null && arrive()));
	ctx.bus.on('player:died', () => void (rowing = null));

	return {
		step,
		/** How dark the picture is, 0 to 1. */
		dark: () => (rowing === null ? 0 : Math.max(0, 1 - (ROW.seconds - rowing) / ROW.dark)),
		rowing: () => rowing !== null,
		leave(): void {
			here?.unregister();
			here = null;
			rowing = null;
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
				enabled: () => usable() && !wave && rowing === null,
				interact: use,
			});
			here = { roomId, end, body, unregister };
		},
	};
}
