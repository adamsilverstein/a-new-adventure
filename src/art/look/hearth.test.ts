import { describe, expect, it } from 'vitest';
import { lookFor } from '..';
import { buildTelling } from './hearth';

describe('the family by the fire (#803)', () => {
	const look = (g: number) => lookFor(3, g, 'adult');
	const telling = (n: number, still = false) => buildTelling({ teller: look(n + 1), family: Array.from({ length: n }, (_, i) => look(i + 1)), comes: Array.from({ length: n }, (_, i) => 5 + i * 2.4), seconds: 11 + n * 2.4, still });
	/** Heirs in the picture, the teller among them. */
	const seen = (stage: ReturnType<typeof buildTelling>, at: number) => {
		stage.pose(at, 16 / 9);
		return stage.scene.children.filter((o) => o.visible && o.getObjectByName('Hips')).length;
	};

	it.each([false, true])('comes in one by one and stays to the end (still: %s)', (still) => {
		const stage = telling(7, still);
		expect([4, 6, 13, 29].map((at) => seen(stage, at))).toEqual([1, 2, 5, 8]);
		stage.dispose();
	});

	it('never has more than eight round the one who tells it', () => {
		const stage = telling(20);
		for (let at = 0; at < 59; at += 0.5) expect(seen(stage, at)).toBeLessThanOrEqual(9);
		expect(seen(stage, 59)).toBe(9);
		stage.dispose();
	});
});
