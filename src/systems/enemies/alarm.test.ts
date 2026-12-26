import { describe, expect, it } from 'vitest';
import { ALARM, Alarm, flankFor, hearsAlarm, steerTo } from './alarm';

const DT = 1 / 60;
/** When each sleeper hears, in seconds. Whoever hears cries on, as enemies/ has it. */
function spread(alarm: Alarm, sleepers: { id: string; x: number; z: number }[], seconds = 5): [string, number][] {
	const heard: [string, number][] = [];
	for (let t = 0; t < seconds; t += DT)
		for (const id of alarm.step(DT)) {
			heard.push([id, t]);
			alarm.cry(sleepers.find((s) => s.id === id)!, sleepers.filter((s) => !heard.some(([h]) => h === s.id)));
		}
	return heard;
}

describe('the alarm (#615)', () => {
	it('is quiet in the first forest rooms until the family has broken a seal', () => {
		for (const room of ALARM.quietRooms) {
			expect(hearsAlarm(room, 'forest', 0), room).toBe(false);
			expect(hearsAlarm(room, 'forest', 1), room).toBe(true);
		}
		expect(hearsAlarm('mushroom-ring', 'forest', 0)).toBe(true);
	});

	it('is only raised in the forest', () => {
		for (const area of ['village', 'river', 'castle'] as const) expect(hearsAlarm('somewhere', area, 2)).toBe(false);
	});

	it('passes from one to the next, nearest first, one at a time', () => {
		const sleepers = [{ id: 'far', x: 14, z: 0 }, { id: 'mid', x: 7, z: 0 }, { id: 'near', x: 3, z: 0 }];
		const alarm = new Alarm();
		alarm.cry({ x: 0, z: 0 }, sleepers);
		const heard = spread(alarm, sleepers);
		expect(heard.map(([id]) => id)).toEqual(['near', 'mid', 'far']);
		for (let i = 1; i < heard.length; i++) expect(heard[i]![1] - heard[i - 1]![1]).toBeGreaterThanOrEqual(ALARM.gap - DT);
	});

	it('does not reach one too far from everybody', () => {
		const sleepers = [{ id: 'away', x: ALARM.carry + 0.5, z: 0 }];
		const alarm = new Alarm();
		alarm.cry({ x: 0, z: 0 }, sleepers);
		expect(spread(alarm, sleepers)).toEqual([]);
	});

	it('is heard once, however often the first one is hit', () => {
		const sleepers = [{ id: 'a', x: 3, z: 0 }];
		const alarm = new Alarm();
		for (let i = 0; i < 5; i++) alarm.cry({ x: 0, z: 0 }, sleepers);
		expect(spread(alarm, sleepers)).toHaveLength(1);
	});
});

describe('coming from another side', () => {
	const heir = { x: 0, z: 0 };
	const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

	it('picks a side nobody is on', () => {
		// One fights from the east; another comes from behind it.
		const one = flankFor({ x: 6, z: 0.5 }, heir, [0]);
		expect(apart(one, 0)).toBeGreaterThan(Math.PI / 3);
		const two = flankFor({ x: 6, z: -0.5 }, heir, [0, one]);
		expect(apart(two, 0)).toBeGreaterThan(Math.PI / 3);
		expect(apart(two, one)).toBeGreaterThan(Math.PI / 3);
	});

	it('walks round the heir, not through them', () => {
		const at = { x: 5, z: 0 };
		let nearest = Infinity;
		for (let t = 0; t < 6; t += DT) {
			const to = steerTo(at, heir, Math.PI);
			const d = Math.hypot(to.x - at.x, to.z - at.z);
			if (d < 0.05) break;
			at.x += ((to.x - at.x) / d) * 3.4 * DT;
			at.z += ((to.z - at.z) / d) * 3.4 * DT;
			nearest = Math.min(nearest, Math.hypot(at.x, at.z));
		}
		expect(nearest).toBeGreaterThan(2.35);
		expect(at.x).toBeLessThan(-2.7);
	});
});
