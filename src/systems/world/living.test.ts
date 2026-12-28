import { describe, expect, it } from 'vitest';
import { type Body, buildLiving } from './living';
import { ROOMS } from './rooms';

const FRAME = 1 / 60;

function camp() {
	const def = ROOMS['woodcutter-camp']!;
	return buildLiving({ def, state: def.states.base!, look: 'forest', seed: 1, cut: [], shores: [], wet: false, decks: [], stones: [], sills: [] }, null);
}

describe('warnings and the grass', () => {
	/** Run `seconds` of real time with the game at `speed`. */
	const run = (living: ReturnType<typeof camp>, seconds: number, speed: number, bodies: Body[] = []) => {
		for (let i = 0; i < seconds * 60; i++) living.step(FRAME, FRAME * speed, bodies);
	};

	it('keeps the grass away for a whole wind-up at quarter speed and through a pause', () => {
		const living = camp();
		living.warn('rusher-1', { x: 0, z: 0 }, 0.55, false, () => null);
		run(living, 2.2, 0.25);
		const cells = living.stats().hidden;
		expect(cells).toBeGreaterThan(200);
		run(living, 5, 0);
		expect(living.stats().hidden).toBe(cells);
		run(living, 2, 1);
		expect(living.stats().hidden).toBe(0);
		living.dispose();
	});

	it('keeps it off the place a blow is aimed at for as long as it is', () => {
		const living = camp();
		const troll: Body = { x: 0, z: 0, r: 1, vx: 0, vz: 0, aim: { x: 5, z: 0, r: 1.5 } };
		run(living, 3, 1, [troll]);
		expect(living.stats().hidden).toBeGreaterThan(50);
		troll.aim = null;
		run(living, 1, 1, [troll]);
		expect(living.stats().hidden).toBe(0);
		living.dispose();
	});
});
