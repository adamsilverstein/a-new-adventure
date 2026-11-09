import { describe, expect, it } from 'vitest';
import { createBrain, staggerBrain, stepBrain, type Brain, type BrainAction } from './ai';
import { HOME_EXIT_CALM, SPAWN_GRACE } from './tuning';

const DT = 1 / 60;

/** Step until `until` is true or `max` seconds pass; returns every action emitted. */
function run(b: Brain, target: { x: number; z: number } | null, seconds: number, until?: (b: Brain, a: BrainAction[]) => boolean): BrainAction[] {
	const all: BrainAction[] = [];
	for (let t = 0; t < seconds; t += DT) {
		const out = stepBrain(b, DT, target);
		all.push(...out);
		if (until?.(b, out)) break;
	}
	return all;
}

describe('enemy AI', () => {
	describe('home-exit calm (#213)', () => {
		// Just inside aggro range, well outside the wake distance.
		const far = { x: 8, z: 0 };

		it('stays idle for the calm, then gives chase', () => {
			const b = createBrain('rusher', 0, 0, 1, HOME_EXIT_CALM.seconds);
			run(b, far, HOME_EXIT_CALM.seconds - 0.05);
			expect(b.state).toBe('idle');
			expect(b.x).toBe(0);
			run(b, far, 0.1);
			expect(b.state).toBe('chase');
		});

		it('wakes early when the heir walks close', () => {
			const b = createBrain('rusher', 0, 0, 1, HOME_EXIT_CALM.seconds);
			run(b, far, SPAWN_GRACE + 0.1);
			expect(b.state).toBe('idle');
			run(b, { x: HOME_EXIT_CALM.wake - 0.1, z: 0 }, 2 * DT);
			expect(b.state).toBe('chase');
		});

		it('wakes when hit', () => {
			const b = createBrain('rusher', 0, 0, 1, HOME_EXIT_CALM.seconds);
			run(b, far, SPAWN_GRACE + 0.1);
			staggerBrain(b, { x: -1, z: 0 }, 1);
			expect(b.calm).toBe(0);
			run(b, far, b.tuning.stagger + 0.05);
			expect(b.state).toBe('chase');
		});

		it('without a calm, notices the heir as soon as it has spawned in', () => {
			const b = createBrain('rusher', 0, 0);
			run(b, far, SPAWN_GRACE + 0.05);
			expect(b.state).toBe('chase');
		});
	});

	it('is harmless while spawning in', () => {
		const b = createBrain('rusher', 0, 0);
		const actions = run(b, { x: 1, z: 0 }, SPAWN_GRACE - 0.05);
		expect(actions).toEqual([]);
		expect(b.state).toBe('spawning');
	});

	it('rusher chases, telegraphs, then makes exactly one hit request per lunge', () => {
		const b = createBrain('rusher', 0, 0);
		const target = { x: 6, z: 0 };
		const actions = run(b, target, 3, (brain) => brain.state === 'recover');
		const types = actions.map((a) => a.type);
		expect(types).toEqual(['telegraph', 'attack']);
		expect(actions[0]).toMatchObject({ durationMs: b.tuning.telegraph * 1000 });
		const attack = actions[1] as Extract<BrainAction, { type: 'attack' }>;
		expect(attack.direction.x).toBeCloseTo(1);
		expect(b.x).toBeGreaterThan(3.5);
	});

	it('rusher locks its aim at the start of the wind-up so side-stepping dodges', () => {
		const b = createBrain('rusher', 0, 0);
		const target = { x: 2, z: 0 };
		run(b, target, 2, (brain) => brain.state === 'telegraph');
		target.z = 3;
		const attack = run(b, target, 1, (_b, out) => out.some((a) => a.type === 'attack')).find((a) => a.type === 'attack') as Extract<BrainAction, { type: 'attack' }>;
		expect(attack.direction.z).toBeCloseTo(0);
		expect(attack.direction.x).toBeCloseTo(1);
	});

	it('a hit during the wind-up cancels the attack and knocks the enemy back', () => {
		const b = createBrain('rusher', 0, 0);
		run(b, { x: 2, z: 0 }, 2, (brain) => brain.state === 'telegraph');
		staggerBrain(b, { x: -1, z: 0 }, 9);
		expect(b.state).toBe('stagger');
		const x0 = b.x;
		const actions = run(b, { x: 2, z: 0 }, b.tuning.stagger - 0.02);
		expect(actions).toEqual([]);
		expect(b.x).toBeLessThan(x0 - 0.3);
	});

	it('caster keeps its distance and fires a projectile at the heir after a tell', () => {
		const b = createBrain('caster', 0, 0);
		const target = { x: 3, z: 0 };
		const actions = run(b, target, 4, (_b, out) => out.some((a) => a.type === 'projectile'));
		expect(actions.map((a) => a.type)).toEqual(['telegraph', 'projectile']);
		const shot = actions[1] as Extract<BrainAction, { type: 'projectile' }>;
		expect(Math.hypot(shot.velocity.x, shot.velocity.z)).toBeCloseTo(b.tuning.ranged!.projectileSpeed);
		expect(shot.velocity.x).toBeGreaterThan(0);
		// It backed away from a heir standing too close.
		expect(b.x).toBeLessThan(0);
	});

	it('caster waits its cooldown between shots', () => {
		const b = createBrain('caster', 0, 0);
		const actions = run(b, { x: 6, z: 0 }, 6);
		const shots = actions.filter((a) => a.type === 'projectile').length;
		expect(shots).toBeGreaterThanOrEqual(2);
		expect(shots).toBeLessThanOrEqual(3);
	});

	it('stands down when there is no heir to fight', () => {
		const b = createBrain('rusher', 0, 0);
		expect(run(b, null, 3)).toEqual([]);
		expect(b.state).toBe('idle');
		expect(b.x).toBe(0);
	});

	it('ignores a heir outside aggro range', () => {
		const b = createBrain('weak-rusher', 0, 0);
		run(b, { x: 20, z: 0 }, 2);
		expect(b.state).toBe('idle');
	});
});

describe('perched casters (W1-07)', () => {
	it('hold their spot whether the heir is near or far, and keep firing', () => {
		const b = createBrain('caster', 0, 0, 1, 0, { perch: true });
		const near = run(b, { x: 2, z: 0 }, 3);
		expect(Math.hypot(b.x, b.z)).toBeLessThan(0.01);
		const far = run(b, { x: 11, z: 0 }, 3);
		expect(Math.hypot(b.x, b.z)).toBeLessThan(0.01);
		expect([...near, ...far].filter((a) => a.type === 'projectile').length).toBeGreaterThanOrEqual(2);
	});

	it('walk back to the perch after a knockback', () => {
		const b = createBrain('caster', 0, 0, 1, 0, { perch: true });
		run(b, { x: 6, z: 0 }, SPAWN_GRACE + 0.1);
		staggerBrain(b, { x: -1, z: 0 }, 8);
		run(b, { x: 6, z: 0 }, 0.3);
		expect(b.x).toBeLessThan(-0.3);
		run(b, { x: 6, z: 0 }, 2);
		expect(Math.hypot(b.x, b.z)).toBeLessThan(0.06);
	});

	it('a caster without a perch still closes and circles', () => {
		const b = createBrain('caster', 0, 0);
		run(b, { x: 11, z: 0 }, 2);
		expect(b.x).toBeGreaterThan(0.5);
	});

	it('perch means nothing to a rusher', () => {
		expect(createBrain('rusher', 0, 0, 1, 0, { perch: true }).perch).toBeNull();
	});

	it('takes area tuning and a first-shot delay', () => {
		const b = createBrain('caster', 0, 0, 1, 0, { tuning: { ...createBrain('caster', 0, 0).tuning, health: 3 }, firstShot: 2 });
		expect(b.tuning.health).toBe(3);
		expect(b.cooldown).toBe(2);
	});
});
