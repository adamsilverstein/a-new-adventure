import type { GameContext } from '@core/context';
import { t } from '@core/strings';
import type { RoomId, RoomStateId } from '@core/types';
import { ROOMS } from '../world/rooms';
import { floorSpots, type Spot } from '../world/rooms/danger';
import { nearest, searchRoute, type Route } from './route';
import type { Hoard, SurprisesSlice } from './rules';
import type { Stage } from './stage';
import { createHoardView, createRunawayView, type HoardView, type RunawayView } from './runaway-view';

export const RUNAWAY = {
	/** Metres a second, a little under the heir's 7: a new player catches about half, one who knows the controls nearly all. Then without the chest. */
	speed: 6,
	light: 8,
	/** Metres round it that a blow may land in: more than its body, for the chest on its back. */
	radius: 0.65,
	/** Coins in the chest, and what is left of them once it has got away. */
	coins: 24,
	left: 12,
	/** Metres from which a later heir picks them up. */
	reach: 1.4,
	/** It has to pass at least this near the heir, metres, by the time its way is found. */
	near: 6,
	/** Metres between two clinks of the coins. */
	stride: 1.5,
} as const;

export const RUNAWAY_STRINGS: Record<string, string> = {
	'surprise.runaway.out': 'Something is running off with a chest!',
	'surprise.runaway.gone': 'Into the hedge, chest and all.',
	'surprise.runaway.found': 'Coins in the leaves! This is what got away from {name}.',
};

interface Run {
	roomId: RoomId;
	route: Route;
	/** Corners behind it. */
	at: number;
	x: number;
	z: number;
	facing: number;
	/** Metres since the last clink. */
	clink: number;
	loaded: boolean;
	remove: () => void;
}

/** The runaway (#588): a small beast with a chest on its back, which crosses the room and hits nobody. One blow and it drops the chest. */
export function createRunaway(ctx: GameContext, slice: () => SurprisesSlice, held: () => boolean, stage: () => Stage | null) {
	let run: Run | null = null;
	let view: RunawayView | null = null;
	/** Looking for its way across, a little in each step. */
	let search: ReturnType<typeof searchRoute> | null = null;
	let hoard: { at: Spot; view: HoardView | null } | null = null;

	const generation = () => ctx.kingdom.get().generation;
	const heir = () => ctx.entities.player?.position ?? { x: 0, z: 0 };

	function say(id: string, params: Record<string, string> = {}): void {
		const { x, z } = heir();
		ctx.bus.emit('bark:show', { id, text: t(id, params), speaker: null, position: { x, y: 2.2, z }, durationMs: 2600, channel: 'bark' });
	}

	/** It bursts out of the hedge, if there is a way past the heir from here: false if there is none, null while it is still looking. */
	function start(roomId: RoomId, stateId: RoomStateId): boolean | null {
		const room = ROOMS[roomId];
		const { seed, heir: who } = ctx.kingdom.get();
		if (!room) return false;
		const { x, z } = heir();
		search ??= searchRoute(room, stateId, { x, z }, seed + generation(), stage()?.sees);
		const { done, value: route } = search.next();
		if (!done) return null;
		search = null;
		// They may have walked off meanwhile.
		if (!route || nearest(route.path, heir()) > RUNAWAY.near) return false;
		const s = slice();
		const end = route.path.at(-1)!;
		s.done = true;
		s.last = { event: 'runaway', roomId };
		// Saved as if it had got away, which is what a reload in the middle of the chase comes to.
		s.hoard = { generation: generation(), heir: who.name, roomId, x: end.x, z: end.z, coins: RUNAWAY.left };
		ctx.kingdom.save();
		const first = route.path[1]!;
		const r: Run = (run = { roomId, route, at: 0, x: route.from.x, z: route.from.z, facing: Math.atan2(first.x - route.from.x, first.z - route.from.z), clink: 0, loaded: true, remove: () => {} });
		// A breakable, so nothing takes it for a fight: no alarm, no mark at the screen's edge, and the room stays clear.
		r.remove = ctx.entities.damageables.add({
			id: `${roomId}:runaway-${generation()}`,
			team: 'neutral',
			kind: 'breakable',
			subkind: 'runaway',
			roomId,
			radius: RUNAWAY.radius,
			maxHealth: 1,
			health: 1,
			position: () => ({ x: r.x, y: 0.7, z: r.z }),
			onDeath: () => drop(r),
		});
		ready();
		stage()?.burst(route.from, first);
		ctx.bus.emit('fx:sound', { cue: 'step-leaf', position: { x: r.x, y: 0.5, z: r.z }, strength: 1.5 });
		ctx.bus.emit('surprise:started', { event: 'runaway', roomId, generation: generation() });
		say('surprise.runaway.out');
		return true;
	}

	/** Struck: the chest is the heir's, and it runs on without. */
	function drop(r: Run): void {
		r.loaded = false;
		r.remove();
		slice().hoard = null;
		ctx.kingdom.save();
		view?.drop();
		ctx.bus.emit('loot:give', { value: RUNAWAY.coins, position: { x: r.x, y: 1.1, z: r.z }, sourceId: 'surprise:runaway' });
		ctx.bus.emit('surprise:ended', { event: 'runaway', roomId: r.roomId, generation: generation(), won: true });
	}

	/** Out of the picture, with the chest if it still has it. */
	function away(): void {
		if (!run) return;
		const { roomId, loaded, remove } = run;
		run = null;
		remove();
		view?.dispose();
		view = null;
		if (loaded) ctx.bus.emit('surprise:ended', { event: 'runaway', roomId, generation: generation(), won: false });
	}

	function step(r: Run, dt: number): void {
		const speed = r.loaded ? RUNAWAY.speed : RUNAWAY.light;
		let left = speed * dt;
		r.clink += left;
		const way = [...r.route.path, r.route.to];
		while (left > 0 && r.at < way.length) {
			const to = way[r.at]!;
			const far = Math.hypot(to.x - r.x, to.z - r.z);
			if (far > 1e-3) {
				const k = Math.min(1, left / far);
				const turn = Math.atan2(to.x - r.x, to.z - r.z) - r.facing;
				r.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 14);
				r.x += (to.x - r.x) * k;
				r.z += (to.z - r.z) * k;
			}
			if (far > left) break;
			left -= far;
			r.at++;
		}
		if (r.loaded && r.clink >= RUNAWAY.stride) {
			r.clink = 0;
			ctx.bus.emit('fx:sound', { cue: 'sparkle', position: { x: r.x, y: 1, z: r.z }, strength: 0.6 });
		}
		if (r.at < way.length) return;
		stage()?.burst(r.route.to, r.route.path.at(-1)!);
		ctx.bus.emit('fx:sound', { cue: 'step-leaf', position: { x: r.x, y: 0.5, z: r.z }, strength: 1.5 });
		if (r.loaded) say('surprise.runaway.gone');
		away();
	}

	function putAway(): void {
		hoard?.view?.dispose();
		hoard = null;
	}

	function leave(): void {
		search = null;
		away();
		view?.dispose();
		view = null;
		putAway();
	}

	/** What got away from an earlier heir, where it dived into the hedge, or on the nearest floor if the room has changed. */
	function enter(roomId: RoomId, stateId: RoomStateId): void {
		leave();
		const h: Hoard | null = slice().hoard ?? null;
		const room = ROOMS[roomId];
		if (!h || !room || h.roomId !== roomId || h.generation >= generation()) return;
		const gap = (p: Spot) => Math.hypot(p.x - h.x, p.z - h.z);
		const at = floorSpots(room, room.states[stateId] ?? room.states.base).reduce<Spot | null>((best, p) => (best && gap(best) <= gap(p) ? best : p), null) ?? h;
		hoard = { at, view: ctx.scene ? createHoardView(ctx.scene, at) : null };
	}

	/** Have its body ready in a room it may cross, so nothing is first drawn as it breaks out. */
	function ready(): void {
		if (ctx.scene) view ??= createRunawayView(ctx.scene);
	}

	function update(dt: number): void {
		if (run && !held()) step(run, dt);
		const h = slice().hoard;
		if (!hoard || !h || held() || Math.hypot(heir().x - hoard.at.x, heir().z - hoard.at.z) > RUNAWAY.reach) return;
		const { x, z } = hoard.at;
		slice().hoard = null;
		ctx.kingdom.save();
		putAway();
		ctx.bus.emit('loot:give', { value: h.coins, position: { x, y: 0.6, z }, sourceId: 'surprise:hoard' });
		say('surprise.runaway.found', { name: h.heir });
	}

	return {
		ready,
		start,
		enter,
		leave,
		away,
		update,
		frame(dt: number): void {
			if (run) view?.frame(dt, run);
			hoard?.view?.frame(dt, ctx.camera);
		},
		stats: () => ({ run: run && { x: run.x, z: run.z, loaded: run.loaded, facing: run.facing, route: run.route }, hoard: hoard && { ...hoard.at } }),
	};
}
