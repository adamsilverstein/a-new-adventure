import { describe, expect, it } from 'vitest';
import { readOn, runsOn } from './readon';

/** A line of text `rows` tall with `shown` rows in view, clamping its scroll as a browser does. */
function line(rows: number, shown: number, height = 20) {
	let top = 0;
	return {
		scrollHeight: rows * height,
		clientHeight: shown * height,
		get scrollTop() {
			return top;
		},
		set scrollTop(to: number) {
			top = Math.max(0, Math.min(to, (rows - shown) * height));
		},
	};
}
const height = () => 20;

describe('runsOn', () => {
	it('is true only for a line longer than its box, a rounded pixel aside', () => {
		expect(runsOn(line(3, 2))).toBe(true);
		expect(runsOn(line(2, 2))).toBe(false);
		expect(runsOn({ scrollTop: 0, scrollHeight: 41, clientHeight: 40 })).toBe(false);
	});
});

describe('readOn', () => {
	it('reads the first line to its end, then the next, and back the same way', () => {
		const room = line(4, 2);
		const goal = line(2, 1);
		const at = () => [room.scrollTop, goal.scrollTop];
		const on = [1, 1, 1, 1].map(() => (readOn([room, goal], 1, height), at()));
		expect(on).toEqual([[20, 0], [40, 0], [40, 20], [40, 20]]);
		const back = [1, 1, 1, 1].map(() => (readOn([room, goal], -1, height), at()));
		expect(back).toEqual([[40, 0], [20, 0], [0, 0], [0, 0]]);
	});

	it('passes over a line that fits', () => {
		const room = line(1, 2);
		const goal = line(2, 1);
		readOn([room, goal], 1, height);
		expect(goal.scrollTop).toBe(20);
	});

	it('lands on whole rows after a swipe left it between two', () => {
		const room = line(5, 2);
		room.scrollTop = 27;
		readOn([room], 1, height);
		expect(room.scrollTop).toBe(40);
		room.scrollTop = 27;
		readOn([room], -1, height);
		expect(room.scrollTop).toBe(20);
	});

	it('steps a whole row from a scroll the browser rounded down', () => {
		const room = line(5, 2, 20.8);
		room.scrollTop = 20.5;
		readOn([room], 1, () => 20.8);
		expect(room.scrollTop).toBeCloseTo(41.6);
	});
});
