import { describe, expect, it } from 'vitest';
import { createBrain, stepBrain, type Brain } from './ai';
import { soak, strikeArmour } from './armour';
import { slamAim } from './tank-view';
import { SPAWN_GRACE, TUNING } from './tuning';

const DT = 1 / 60;
const T = TUNING.tank;
const A = T.armour!;

function run(b: Brain, seconds: number, target: { x: number; z: number } | null) {
	const actions = [];
	for (let t = 0; t < seconds; t += DT) actions.push(...stepBrain(b, DT, target));
	return actions;
}

/** A tank past its spawn fade, facing +z. */
function awake(): Brain {
	const b = createBrain('tank', 0, 0);
	run(b, SPAWN_GRACE + DT, null);
	return b;
}

/** A hit as combat/ makes it: soaked first, then felt. */
function hit(b: Brain, amount: number, dashStrike = false) {
	const cost = soak(b, amount, dashStrike);
	return { cost, answer: strikeArmour(b, cost, dashStrike) };
}

const broken = (): Brain => {
	const b = awake();
	expect(hit(b, 2, true)).toEqual({ cost: 2, answer: 'broke' });
	return b;
};

describe('the tank\'s hull', () => {
	it('takes most of an ordinary swing, and shrugs it off', () => {
		const b = awake();
		expect(hit(b, 2)).toEqual({ cost: 2 * A.chip, answer: 'shrugged' });
		expect(b.armoured).toBe(true);
	});

	it('is woken by a hit from further off than it can see, and comes for the heir', () => {
		const b = awake();
		const far = { x: 0, z: T.aggro + 2 };
		run(b, 0.5, far);
		expect(b.state).toBe('idle');
		expect(hit(b, 1)).toEqual({ cost: A.chip, answer: 'shrugged' });
		run(b, 1, far);
		expect(b.state).toBe('chase');
		expect(b.z).toBeGreaterThan(1);
	});

	it('is woken by a hit while it fades in too, once it can act', () => {
		const b = createBrain('tank', 0, 0);
		const far = { x: 0, z: T.aggro + 2 };
		run(b, SPAWN_GRACE / 2, far);
		expect(hit(b, 1)).toEqual({ cost: A.chip, answer: 'shrugged' });
		expect(b.state).toBe('spawning');
		run(b, SPAWN_GRACE / 2 + 0.1, far);
		expect(b.state).toBe('chase');
	});

	it('comes off to a dash strike, wind-up or not, and the attack with it', () => {
		const b = awake();
		run(b, 0.5, { x: 0, z: 2 });
		expect(b.state).toBe('telegraph');
		expect(hit(b, 2, true).answer).toBe('broke');
		expect(b).toMatchObject({ state: 'open', armoured: false, breaks: 1 });
		expect(run(b, A.open - 0.1, { x: 0, z: 2 })).toEqual([]);
	});

	it('leaves it taking every hit in full while it is off', () => {
		const b = broken();
		expect(hit(b, 2)).toEqual({ cost: 2, answer: 'open' });
	});

	it('goes back on when the opening runs out', () => {
		const b = broken();
		run(b, A.open + DT, { x: 0, z: 20 });
		expect(b.armoured).toBe(true);
		expect(hit(b, 1).answer).toBe('shrugged');
	});

	it('goes back on sooner once it has been hurt enough, so no opening is the whole fight', () => {
		const b = broken();
		hit(b, A.nerve / 2);
		run(b, A.close, { x: 0, z: 20 });
		expect(b.armoured).toBe(false);
		hit(b, A.nerve / 2);
		run(b, A.close + DT, { x: 0, z: 20 });
		expect(b.armoured).toBe(true);
	});

	it('is held shut until it has answered with a slam, then can be broken again', () => {
		const b = broken();
		run(b, A.open + DT, { x: 0, z: 2 });
		expect(hit(b, 4, true)).toEqual({ cost: 4 * A.chip, answer: 'shrugged' });
		const actions = run(b, T.telegraph + T.melee!.lungeTime + 0.1, { x: 0, z: 2 });
		expect(actions.map((a) => a.type)).toContain('attack');
		expect(b.state).toBe('recover');
		expect(hit(b, 2, true).answer).toBe('broke');
		expect(b.breaks).toBe(2);
	});

	it('is not held shut for ever against an heir who keeps away', () => {
		const b = broken();
		run(b, A.open + T.steady + 0.1, { x: 0, z: 30 });
		expect(hit(b, 2, true).answer).toBe('broke');
	});
});

describe('the tank on its feet', () => {
	it('turns slowly, so an heir who dashes past it is behind it for a while', () => {
		const b = awake();
		run(b, 0.2, { x: 0, z: -6 });
		expect(b.fz).toBeGreaterThan(0);
		run(b, Math.PI / T.turn!, { x: 0, z: -6 });
		expect(b.fz).toBeLessThan(-0.9);
	});

	it('winds up only at an heir it faces, and slams where it faced', () => {
		const b = awake();
		// It starts with its back to the heir.
		run(b, 0.3, { x: 0, z: -2 });
		expect(b.state).toBe('chase');
		run(b, 1, { x: 0, z: -2 });
		expect(b.state).toBe('telegraph');
		const slam = run(b, T.telegraph + T.melee!.lungeTime, { x: 2, z: 2 }).find((a) => a.type === 'attack');
		expect(slam && slam.type === 'attack' && slam.origin.z).toBeLessThan(-0.5);
	});

	it('says where the slam will land while it winds up, and only then', () => {
		const b = awake();
		expect(slamAim(b, T)).toBeNull();
		run(b, 0.5, { x: 0, z: 2 });
		expect(b.state).toBe('telegraph');
		const aim = slamAim(b, T)!;
		const blow = run(b, T.telegraph + T.melee!.lungeTime, { x: 0, z: 2 }).find((a) => a.type === 'attack');
		if (blow?.type !== 'attack') throw new Error('no slam');
		// The ring is centred on the blow, and holds all of it.
		const apart = Math.hypot(blow.origin.x - aim.x, blow.origin.z - aim.z);
		expect(apart).toBeLessThan(0.1);
		expect(apart + T.melee!.hitRadius).toBeLessThan(aim.r);
		expect(slamAim(b, T)).toBeNull();
	});

	it('reaches an heir swinging from as far as a sword can, but not one behind it', () => {
		const swing = 0.85 + 1 + T.radius;
		const m = T.melee!;
		expect(m.ahead! + m.hitRadius + 0.45).toBeGreaterThan(swing);
		expect(T.radius + 0.45).toBeGreaterThan(m.hitRadius - m.ahead! + 0.45);
	});
});
