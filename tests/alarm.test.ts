import { describe, expect, it } from 'vitest';
import { KITS, STYLES, roomFight, type RoomFight } from './room-fight';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const play = (room: string, kit: keyof typeof KITS, style: keyof typeof STYLES): RoomFight[] => SEEDS.map((seed) => roomFight(room, KITS[kit], STYLES[style], seed));
const mean = (fights: RoomFight[], of: (f: RoomFight) => number) => fights.reduce((sum, f) => sum + of(f), 0) / fights.length;

describe('hitting one enemy wakes its neighbours (#615)', () => {
	it.each(['mushroom-ring', 'thorn-maze'])('in %s, for the first heir', (room) => {
		expect(mean(play(room, 'fresh', 'masher'), (f) => f.alarms.length)).toBeGreaterThan(0.8);
	});

	it.each(['forest-edge', 'bramble-path', 'woodcutter-camp'])('but not in %s until a seal is broken', (room) => {
		expect(play(room, 'fresh', 'masher').flatMap((f) => f.alarms)).toEqual([]);
	});

	it('in the first rooms too, once a seal is broken', () => {
		expect(mean(play('woodcutter-camp', 'middle', 'masher'), (f) => f.alarms.length)).toBeGreaterThan(0.8);
	});

	it('costs one who dodges to the open side next to nothing', () => {
		for (const room of ['woodcutter-camp', 'mushroom-ring', 'bramble-path']) expect(mean(play(room, 'first', 'mover'), (f) => f.hearts), room).toBeLessThan(0.3);
	});

	it('kills no new heir after the first seal: whoever comes can still be staggered', () => {
		const rooms = ['bramble-path', 'woodcutter-camp', 'mushroom-ring', 'thorn-maze'];
		for (const kit of ['first', 'middle'] as const) {
			const died = rooms.map((room) => `${room} ${play(room, kit, 'new').filter((f) => f.died).length}`);
			expect(died, kit).toEqual(rooms.map((room) => `${room} 0`));
		}
	});

	it('leaves a new player\'s first forest rooms survivable', () => {
		for (const room of ['bramble-path', 'woodcutter-camp', 'ember-hollow', 'mushroom-ring', 'thorn-maze'])
			expect(play(room, 'fresh', 'new').filter((f) => f.died).length, room).toBe(0);
	});

	it.each(['fresh', 'first'] as const)('costs a %s family nothing in the ring: the neighbour watches until the fight is over', (kit) => {
		for (const style of ['new', 'steady'] as const) {
			const fights = play('mushroom-ring', kit, style);
			expect(mean(fights, (f) => f.alarms.length), style).toBeGreaterThan(0.8);
			expect(mean(fights, (f) => f.hearts), style).toBeLessThan(0.3);
		}
	});

	it('brings nobody round to another side below danger level 2', () => {
		const flanked = (kit: 'first' | 'middle') => play('bramble-path', kit, 'new').reduce((sum, f) => sum + f.fromAnotherSide, 0);
		expect(flanked('first')).toBeLessThanOrEqual(3);
		expect(flanked('middle')).toBeGreaterThan(8);
	});

	it('never starts two wind-ups on top of each other', () => {
		for (const room of ['mushroom-ring', 'thorn-maze']) for (const f of play(room, 'middle', 'new')) expect(f.closestTells, room).toBeGreaterThanOrEqual(0.4);
	});

	it('never on the river', () => {
		expect(play('mill-race', 'first', 'masher').flatMap((f) => f.alarms)).toEqual([]);
	});
});
