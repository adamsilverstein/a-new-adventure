import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameContext } from '@core/context';
import { KingdomStore } from '@core/kingdom';
import { lifeOf } from '@core/life';
import { MemoryStorage } from '@core/storage';
import { WAYSTONES } from '../waystones';
import { BOAT } from './boats';
import { ROOMS, arrival } from '.';
import { resumePoint, standsClear } from './resume';

function setup(options: Partial<GameContext['options']> = {}) {
	const kingdom = new KingdomStore(new MemoryStorage(), new EventBus(), 'k', 1);
	Object.assign(lifeOf(kingdom), { hearts: 1.5, begun: true, at: { roomId: 'weir', doorId: ROOMS.weir!.doors[0]!.id, x: 0, z: 0 } });
	return { kingdom, options: { resume: true, ...options } } as unknown as GameContext;
}

describe('where a closed tab comes back to (#830)', () => {
	it('is the room the heir was in, at the door they came by, with the hearts they had', () => {
		const door = ROOMS.weir!.doors[0]!;
		expect(resumePoint(setup())).toEqual({ roomId: 'weir', doorId: door.id, at: arrival(ROOMS.weir!, door), hearts: 1.5 });
	});

	it('is the village without the switch, for a room asked for by name, and for a save from before', () => {
		expect(resumePoint(setup({ resume: false }))).toBeNull();
		expect(resumePoint(setup({ room: 'chapel' }))).toBeNull();
		const old = setup();
		delete old.kingdom.get().systems.life;
		expect(resumePoint(old)).toBeNull();
	});

	it('is the village for a room or a door that is gone, a heir whose card is unread, and a room that keeps closing the tab', () => {
		for (const change of [
			{ at: { roomId: 'no-such-room', doorId: null, x: 0, z: 0 } },
			{ at: { roomId: 'weir', doorId: 'no-such-door', x: 0, z: 0 } },
			{ hearts: null },
			{ begun: false },
		]) {
			const ctx = setup();
			Object.assign(lifeOf(ctx.kingdom), change);
			expect(resumePoint(ctx), JSON.stringify(change)).toBeNull();
		}
		const ctx = setup();
		ctx.kingdom.tries = 3;
		expect(resumePoint(ctx)).toBeNull();
	});

	it('is the village when the heir would stand in a wall or a gap, or outside the room', () => {
		const size = { width: 20, depth: 20 };
		const block = (kind: 'wall' | 'gap' | 'water' | 'plank', w = 4) => ({ id: kind, kind, x: 0, z: 0, w, d: w, h: 1 });
		const state = (...blocks: ReturnType<typeof block>[]) => ({ blocks, props: [], spawns: [] }) as never;
		for (const kind of ['wall', 'gap'] as const) expect(standsClear(state(block(kind)), size, { x: 1, z: 0 }), kind).toBe(false);
		expect(standsClear(state(block('wall')), size, { x: 2.3, z: 0 })).toBe(false);
		expect(standsClear(state(block('wall')), size, { x: 3, z: 0 })).toBe(true);
		// Shallows are waded, and a plank is floor.
		for (const kind of ['water', 'plank'] as const) expect(standsClear(state(block(kind)), size, { x: 0, z: 0 }), kind).toBe(true);
		expect(standsClear(state(), size, { x: 9.9, z: 0 })).toBe(false);
	});

	it('is never the village only because of how a door, a boat or a room is laid out', () => {
		const bad: string[] = [];
		for (const room of Object.values(ROOMS)) {
			for (const [id, state] of Object.entries(room!.states)) {
				if (!state) continue;
				for (const door of room!.doors) if (!standsClear(state, room!.size, arrival(room!, door))) bad.push(`${room!.id} ${id} ${door.id}`);
				if (!standsClear(state, room!.size, room!.spawn)) bad.push(`${room!.id} ${id} spawn`);
			}
		}
		for (const { to } of Object.values(BOAT)) {
			for (const [id, state] of Object.entries(ROOMS[to]!.states)) if (state && !standsClear(state, ROOMS[to]!.size, BOAT[to]!.arrive)) bad.push(`${to} ${id} boat`);
		}
		for (const { roomId, arrive } of Object.values(WAYSTONES)) {
			for (const [id, state] of Object.entries(ROOMS[roomId]!.states)) if (state && !standsClear(state, ROOMS[roomId]!.size, arrive)) bad.push(`${roomId} ${id} waystone`);
		}
		expect(bad).toEqual([]);
	});
});
