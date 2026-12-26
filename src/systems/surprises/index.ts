import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel } from '@core/danger';
import { registerStrings, t } from '@core/strings';
import type { RoomId } from '@core/types';
import { AMBUSH_WAVES, ROOMS, ambushWave, arrival, type Ambusher } from '../world/rooms';
import { SURPRISE, mayAmbush, roomsBefore, type SurprisesSlice } from './rules';
import { createStage, type Stage } from './stage';

/** The ambush under way. `wait` counts down to the doors slamming or the next wave, `next`; null while one is being fought. */
interface Ambush {
	roomId: RoomId;
	level: number;
	wave: number;
	wait: number | null;
	next: Ambusher[];
	/** The doors have slammed. Until then it is only a feeling, and an heir who walks out has escaped it. */
	shut: boolean;
	age: number;
}

/**
 * surprises/ (#588): one event in each life that isn't on the map. It is armed after a few rooms and
 * springs in the next one that can hold it, so every heir who goes on meets it wherever they go.
 */
export function createSurprisesSystem(): GameSystem {
	let ctx: GameContext;
	/** The room it may spring in, while the heir is there. */
	let armed: RoomId | null = null;
	let quiet = 0;
	let ambush: Ambush | null = null;
	let stage: Stage | null = null;
	/** Seconds left to read about what the heir has just been given. */
	let reading = 0;
	/** Game time since the last frame. */
	let passed = 0;

	function slice(): SurprisesSlice {
		const s = ctx.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null }));
		const { generation } = ctx.kingdom.get();
		if (s.generation !== generation) Object.assign(s, { generation, rooms: 0, done: false });
		return s;
	}

	const stateOf = (roomId: RoomId) => ctx.kingdom.room(roomId).stateId;
	const foesLeft = (roomId: RoomId) => ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === roomId && d.health > 0);

	const here = () => ctx.entities.player?.position ?? { x: 0, z: 0 };

	function say(id: string): void {
		const p = ctx.entities.player?.position;
		ctx.bus.emit('bark:show', { id, text: t(id), speaker: null, position: p ? { x: p.x, y: 2.2, z: p.z } : null, durationMs: 2600, channel: 'bark' });
	}

	/** Choose the next wave's places and light the eyes there. */
	function lurk(a: Ambush, wait: number): void {
		const { seed, generation } = ctx.kingdom.get();
		a.wait = wait;
		a.next = ambushWave(ROOMS[a.roomId]!, stateOf(a.roomId), a.level, a.wave, here(), seed + generation);
		stage?.eyes(a.next.map((s) => s.from));
	}

	/** The dread: birds go up, the grass leans in, eyes open in the hedge and the edges darken. */
	function spring(roomId: RoomId): void {
		armed = null;
		ambush = { roomId, level: dangerLevel(ctx.kingdom.get()), wave: 0, wait: 0, next: [], shut: false, age: 0 };
		lurk(ambush, SURPRISE.dread);
		stage?.dim(true);
		stage?.birds('away', here(), ROOMS[roomId]!.size);
		ctx.bus.emit('surprise:warned', { event: 'ambush', roomId, seconds: SURPRISE.dread });
	}

	function slam(a: Ambush): void {
		const { roomId } = a;
		const s = slice();
		s.done = true;
		s.last = { event: 'ambush', roomId };
		// Saved now, so a reload in the middle of it isn't a second one.
		ctx.kingdom.save();
		a.shut = true;
		a.wait = SURPRISE.warning;
		ctx.bus.emit('doors:shut', { roomId, shut: true });
		ctx.bus.emit('fx:shake', { strength: 0.6, durationMs: 320 });
		ctx.bus.emit('surprise:started', { event: 'ambush', roomId, generation: ctx.kingdom.get().generation });
		say('surprise.ambush.shut');
	}

	function end(won: boolean): void {
		if (!ambush) return;
		const { roomId, shut } = ambush;
		ambush = null;
		if (won) {
			stage?.dim(false);
			stage?.birds('back', here(), ROOMS[roomId]!.size);
		} else stage?.clear();
		if (!shut) return;
		ctx.bus.emit('doors:shut', { roomId, shut: false });
		if (won) {
			ctx.bus.emit('heal:request', { amount: SURPRISE.heal, sourceId: 'surprise:ambush' });
			say('surprise.ambush.open');
		}
		ctx.bus.emit('surprise:ended', { event: 'ambush', roomId, generation: ctx.kingdom.get().generation, won });
	}

	const byDoor = (roomId: RoomId, at: { x: number; z: number }) =>
		ROOMS[roomId]!.doors.some((d) => {
			const p = arrival(ROOMS[roomId]!, d);
			return Math.hypot(p.x - at.x, p.z - at.z) < SURPRISE.doorGap;
		});

	/** Whether the heir is at something they could use: a shrine, a chest, a waystone. */
	const busy = (roomId: RoomId, at: { x: number; z: number }) =>
		ctx.entities.interactables.all().some((i) => i.roomId === roomId && i.enabled() && Math.hypot(i.position().x - at.x, i.position().z - at.z) <= i.radius);

	/** Whether the doors may slam: the room is quiet, and the heir well inside it, doing nothing else and fit to fight. */
	function ready(roomId: RoomId): boolean {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		if (!player?.controllable || reading > 0 || !body || body.health < SURPRISE.hearts || !ROOMS[roomId] || foesLeft(roomId)) return false;
		return !byDoor(roomId, player.position) && !busy(roomId, player.position);
	}

	function step(a: Ambush, dt: number): void {
		a.age += dt;
		if (a.age >= SURPRISE.limit) return end(false);
		if (a.wait === null) {
			if (foesLeft(a.roomId)) return;
			if (++a.wave >= AMBUSH_WAVES[a.level]!.length) return end(true);
			return lurk(a, SURPRISE.between);
		}
		a.wait -= dt;
		const player = ctx.entities.player;
		// Running for a way out brings the planks down in front of them.
		if (!a.shut && (a.wait <= 0 || (player && byDoor(a.roomId, player.position)))) return slam(a);
		if (a.wait > 0) return;
		a.wait = null;
		stage?.eyes([]);
		for (const { from, x, z } of a.next) {
			stage?.burst(from, { x, z });
			ctx.bus.emit('fx:impact', { position: { ...from, y: 0.8 }, strength: 0.4, kind: 'land' });
		}
		// Under reduced motion they come up where they stand, as any enemy does.
		const leaps = !stage?.still;
		ctx.bus.emit('enemy:reinforce', { roomId: a.roomId, spawns: a.next.map(({ id, kind, x, z, count, from }) => ({ id, kind: kind as 'rusher', x, z, ...(count !== undefined && { count }), ...(leaps && { from }) })) });
	}

	return {
		id: 'surprises',
		init(c) {
			ctx = c;
			// Only where there is a page to show it on.
			if (typeof document !== 'undefined' && c.overlay) stage = createStage(c);
			registerStrings({
				'surprise.ambush.shut': 'The way out slams shut. Something was waiting.',
				'surprise.ambush.open': 'Quiet again. The way is open.',
			});
			c.bus.on('room:entered', ({ roomId, stateId }) => {
				armed = null;
				quiet = 0;
				if (!mayAmbush(roomId, stateId)) return;
				const s = slice();
				if (s.done) return;
				const save = c.kingdom.get();
				if (s.rooms++ < roomsBefore(save.seed, save.generation) || s.last?.roomId === roomId) return;
				armed = roomId;
				stage?.ready();
			});
			c.bus.on('room:exited', () => {
				armed = null;
				end(false);
			});
			c.bus.on('player:died', () => end(false));
			const read = () => void (reading = SURPRISE.reading);
			c.bus.on('chest:opened', read);
			c.bus.on('item:granted', read);
			c.debug.expose('surprise', () => ({ armed, ambush: ambush && { ...ambush }, stage: stage?.stats() ?? null, ...slice() }));
			/** Arm it in this room now, for specs. */
			c.debug.action('armSurprise', (() => {
				armed = c.entities.currentRoomId;
				if (armed) stage?.ready();
			}) as never);
		},
		update(dt) {
			passed += dt;
			reading = Math.max(0, reading - dt);
			if (ambush) return step(ambush, dt);
			if (!armed) return;
			quiet = ready(armed) ? quiet + dt : 0;
			if (quiet >= SURPRISE.quiet) spring(armed);
		},
		frame() {
			stage?.frame(passed);
			passed = 0;
		},
	};
}
