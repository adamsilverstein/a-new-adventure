import { describe, expect, it } from 'vitest';
import { createBrain, springBrain, stepBrain, type Brain } from './ai';
import { SPRING, springWay } from './spring';

const DT = 1 / 60;
const heir = { x: 0, z: 0 };
const resting = (b: Brain) => b.state === 'recover';

describe('springing back from a masher (#645)', () => {
	it('goes straight back when there is floor for it', () => {
		const way = springWay({ x: 1.2, z: 0 }, heir, () => 10)!;
		expect(way.dir.x).toBeCloseTo(1);
		expect(way.distance).toBeCloseTo(SPRING.land - 1.2);
	});

	it('slants off along a wall behind it, and stands its ground in a corner', () => {
		const way = springWay({ x: 1.2, z: 0 }, heir, (dir) => (dir.x > 0.9 ? 0.4 : 3))!;
		expect(Math.abs(way.dir.z)).toBeGreaterThan(0.4);
		expect(springWay({ x: 1.2, z: 0 }, heir, () => 1)).toBeNull();
	});

	it('is out of the next swing\'s reach by the time it comes, then hits where the heir now stands and is open for longer', () => {
		const b: Brain = createBrain('rusher', 1.2, 0);
		springBrain(b, { dir: { x: 1, z: 0 }, distance: SPRING.distance });
		let t = 0;
		for (; t < 0.18; t += DT) stepBrain(b, DT, heir);
		// A finisher reaches 0.85 + 1.3, and the rusher is 0.5 across the middle.
		expect(b.x).toBeGreaterThan(0.85 + 1.3 + b.tuning.radius);
		// The heir runs in after it.
		const at = { x: 1.5, z: 0 };
		let attack: { x: number; z: number } | null = null;
		let recovered = 0;
		for (; t < 4 && !(recovered > 0 && resting(b) === false); t += DT) {
			for (const a of stepBrain(b, DT, at)) if (a.type === 'attack' && !attack) attack = a.origin;
			if (resting(b)) recovered += DT;
		}
		expect(Math.hypot(attack!.x - at.x, attack!.z - at.z)).toBeLessThan(b.tuning.melee!.hitRadius + 0.45);
		expect(recovered).toBeGreaterThan(SPRING.recover - 0.1);
	});
});
