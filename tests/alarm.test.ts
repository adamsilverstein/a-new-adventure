import { describe, expect, it } from 'vitest';
import { KITS, STYLES, roomFight, type RoomFight } from './room-fight';

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const play = (room: string, kit: keyof typeof KITS, style: keyof typeof STYLES): RoomFight[] => SEEDS.map((seed) => roomFight(room, KITS[kit], STYLES[style], seed));
const mean = (fights: RoomFight[], of: (f: RoomFight) => number) => fights.reduce((sum, f) => sum + of(f), 0) / fights.length;

describe('hitting one enemy wakes its neighbours (#615)', () => {
	it.each(['fallen-oak', 'mushroom-ring', 'thorn-maze'])('in %s, for the first heir', (room) => {
		const fights = play(room, 'fresh', 'masher');
		expect(mean(fights, (f) => f.alarms.length)).toBeGreaterThan(0.8);
		expect(Math.min(...fights.map((f) => f.mostAwake))).toBeGreaterThanOrEqual(2);
	});

	it.each(['forest-edge', 'bramble-path', 'woodcutter-camp'])('but not in %s until a seal is broken', (room) => {
		expect(play(room, 'fresh', 'masher').flatMap((f) => f.alarms)).toEqual([]);
	});

	it('in the first rooms too, once a seal is broken', () => {
		expect(mean(play('woodcutter-camp', 'middle', 'masher'), (f) => f.alarms.length)).toBeGreaterThan(0.8);
	});

	it('never on the river', () => {
		expect(play('mill-race', 'first', 'masher').flatMap((f) => f.alarms)).toEqual([]);
	});
});
