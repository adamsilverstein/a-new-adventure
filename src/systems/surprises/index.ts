import type { GameContext, GameSystem } from '@core/context';
import { dangerLevel } from '@core/danger';
import { registerStrings, t } from '@core/strings';
import type { RoomId } from '@core/types';
import { AMBUSH_WAVES, ROOMS, ambushWave, arrival } from '../world/rooms';
import { SURPRISE, mayAmbush, roomsBefore, type SurprisesSlice } from './rules';

/** The ambush under way. `wait` counts down to the next wave; null while one is being fought. */
interface Ambush {
	roomId: RoomId;
	level: number;
	wave: number;
	wait: number | null;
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

	function slice(): SurprisesSlice {
		const s = ctx.kingdom.slice<SurprisesSlice>('surprises', () => ({ generation: 0, rooms: 0, done: false, last: null }));
		const { generation } = ctx.kingdom.get();
		if (s.generation !== generation) Object.assign(s, { generation, rooms: 0, done: false });
		return s;
	}

	const stateOf = (roomId: RoomId) => ctx.kingdom.room(roomId).stateId;
	const foesLeft = (roomId: RoomId) => ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === roomId && d.health > 0);

	function say(id: string): void {
		const p = ctx.entities.player?.position;
		ctx.bus.emit('bark:show', { id, text: t(id), speaker: null, position: p ? { x: p.x, y: 2.2, z: p.z } : null, durationMs: 2600, channel: 'bark' });
	}

	function spring(roomId: RoomId): void {
		const save = ctx.kingdom.get();
		const s = slice();
		s.done = true;
		s.last = { event: 'ambush', roomId };
		// Saved now, so a reload in the middle of it isn't a second one.
		ctx.kingdom.save();
		armed = null;
		ambush = { roomId, level: dangerLevel(save), wave: 0, wait: SURPRISE.warning, age: 0 };
		ctx.bus.emit('doors:shut', { roomId, shut: true });
		ctx.bus.emit('fx:shake', { strength: 0.35, durationMs: 260 });
		ctx.bus.emit('surprise:started', { event: 'ambush', roomId, generation: save.generation });
		say('surprise.ambush.shut');
	}

	function end(won: boolean): void {
		if (!ambush) return;
		const { roomId } = ambush;
		ambush = null;
		ctx.bus.emit('doors:shut', { roomId, shut: false });
		if (won) {
			ctx.bus.emit('heal:request', { amount: SURPRISE.heal, sourceId: 'surprise:ambush' });
			say('surprise.ambush.open');
		}
		ctx.bus.emit('surprise:ended', { event: 'ambush', roomId, generation: ctx.kingdom.get().generation, won });
	}

	/** Whether the heir stands where the doors may slam: the room is quiet, they are well inside it and fit to fight. */
	function ready(roomId: RoomId): boolean {
		const player = ctx.entities.player;
		const body = ctx.entities.damageables.get('player');
		const room = ROOMS[roomId];
		if (!player?.controllable || !body || body.health < SURPRISE.hearts || !room || foesLeft(roomId)) return false;
		return room.doors.every((d) => {
			const at = arrival(room, d);
			return Math.hypot(at.x - player.position.x, at.z - player.position.z) >= SURPRISE.doorGap;
		});
	}

	function step(a: Ambush, dt: number): void {
		a.age += dt;
		if (a.age >= SURPRISE.limit) return end(false);
		if (a.wait === null) {
			if (foesLeft(a.roomId)) return;
			if (++a.wave >= AMBUSH_WAVES[a.level]!.length) return end(true);
			a.wait = SURPRISE.between;
			return;
		}
		a.wait -= dt;
		const player = ctx.entities.player;
		if (a.wait > 0 || !player) return;
		a.wait = null;
		const spawns = ambushWave(ROOMS[a.roomId]!, stateOf(a.roomId), a.level, a.wave, player.position, ctx.kingdom.get().seed + ctx.kingdom.get().generation);
		ctx.bus.emit('enemy:reinforce', { roomId: a.roomId, spawns: spawns.map(({ id, kind, x, z, count }) => ({ id, kind: kind as 'rusher', x, z, ...(count !== undefined && { count }) })) });
	}

	return {
		id: 'surprises',
		init(c) {
			ctx = c;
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
			});
			c.bus.on('room:exited', () => {
				armed = null;
				end(false);
			});
			c.bus.on('player:died', () => end(false));
			c.debug.expose('surprise', () => ({ armed, ambush: ambush && { ...ambush }, ...slice() }));
			/** Arm it in this room now, for specs. */
			c.debug.action('armSurprise', (() => void (armed = c.entities.currentRoomId)) as never);
		},
		update(dt) {
			if (ambush) return step(ambush, dt);
			if (!armed) return;
			quiet = ready(armed) ? quiet + dt : 0;
			if (quiet >= SURPRISE.quiet) spring(armed);
		},
	};
}
