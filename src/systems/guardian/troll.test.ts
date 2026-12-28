import { describe, expect, it } from 'vitest';
import { breakPlank, buildArena, collide, inRect, planksNear, type Arena } from './arena';
import { testDeck } from './fixtures';
import { createTroll, hitTroll, landing, provokeTroll, sitTroll, stepTroll, trollDamageTaken, trollOpened, type TrollAction, type TrollBrain } from './troll';
import { TROLL } from './tuning';

const DT = 1 / 60;
const deck = testDeck.states.base.spawns[0]!.arena!;
const arena = (): Arena => ({ ...buildArena(testDeck, testDeck.states.base), bounds: deck });

function run(b: TrollBrain, seconds: number, heir: { x: number; z: number; r: number } | null, a = arena()): TrollAction[] {
	const out: TrollAction[] = [];
	for (let i = 0; i < Math.round(seconds / DT); i++) out.push(...stepTroll(b, DT, heir, a));
	return out;
}

/** Provoked and past its intro, with the next attack due now. */
function ready(x = 0, z = 0): TrollBrain {
	const b = createTroll(x, z);
	provokeTroll(b);
	b.state = 'stalk';
	b.cooldown = 0;
	return b;
}

const tells = (actions: TrollAction[]) => actions.flatMap((a) => (a.type === 'telegraph' ? [a] : []));

describe('troll brain', () => {
	it('guards the deck until provoked, then waits its intro before it moves', () => {
		const b = createTroll(0, 8);
		const heir = { x: 0, z: 3, r: 0.45 };
		expect(run(b, 5, heir)).toEqual([]);
		expect(b.state).toBe('guard');
		provokeTroll(b);
		expect(b.state).toBe('waiting');
		expect(run(b, TROLL.intro - 0.1, heir)).toEqual([]);
		run(b, 0.2, heir);
		expect(b.state).toBe('stalk');
	});

	it('a strike provokes it too', () => {
		const b = createTroll(0, 8);
		hitTroll(b, { direction: { x: 0, z: -1 }, knockback: 6, amount: 0.25, heavy: false });
		expect(b.state).toBe('waiting');
	});

	it('tells each move for the brief\'s time: slam 1.0 s, lob 0.8 s, sweep 0.6 s', () => {
		const slam = ready();
		expect(tells(run(slam, DT, { x: 0, z: 4.5, r: 0.45 }))).toEqual([{ type: 'telegraph', attack: 'slam', durationMs: 1000 }]);
		const lob = ready();
		expect(tells(run(lob, DT, { x: 0, z: 9.5, r: 0.45 }))).toEqual([{ type: 'telegraph', attack: 'lob', durationMs: 800 }]);
		const sweep = ready();
		expect(tells(run(sweep, DT, { x: 0, z: 2.5, r: 0.45 }))[0]).toMatchObject({ attack: 'sweep' });
		expect(tells(run(ready(), DT, { x: 0, z: 2.5, r: 0.45 }))[0]!.durationMs).toBeCloseTo(600);
	});

	it('throws at an heir on the bank behind the low wall, where the club would reach them and their sword not him (#748)', () => {
		for (const x of [-3.2, 3.2]) {
			const b = ready(Math.sign(x) * 1.2, 9.7);
			const heir = { x, z: 12, r: 0.45 };
			expect(tells(run(b, 30, heir)).map((a) => a.attack)).toSatisfy((all: string[]) => all.length > 3 && all.every((a) => a === 'lob'));
		}
		// In front of the deck they can hit each other.
		expect(tells(run(ready(0, 9), DT, { x: 0, z: 13.4, r: 0.45 }))[0]).toMatchObject({ attack: 'slam' });
	});

	it('lets an heir on the bank walk out from under every boulder, half a second late (#748)', () => {
		const b = ready(-1.2, 9.7);
		const a = arena();
		const heir = { x: -3.2, z: 12, r: 0.45 };
		let late = 0;
		let way = -1;
		let landed = 0;
		for (let i = 0; i < 60 / DT; i++) {
			for (const act of stepTroll(b, DT, heir, a)) {
				if (act.type === 'attack' && Math.hypot(act.origin.x - heir.x, act.origin.z - heir.z) <= act.radius + heir.r) landed++;
			}
			const at = landing(b);
			late = at ? late + DT : 0;
			if (late < 0.5 || Math.hypot(at!.x - heir.x, at!.z - heir.z) > at!.r + heir.r + 0.1) continue;
			// Along the bank at a run, and back again before its end.
			if (heir.x < -5) way = 1;
			if (heir.x > -3) way = -1;
			heir.x += way * 7 * DT;
		}
		expect(landed).toBe(0);
	});

	it('lands a slam at club length, with a shockwave 3 m along the deck away from it', () => {
		const b = ready(0, 0);
		const heir = { x: 0, z: TROLL.holdDistance, r: 0.45 };
		const actions = run(b, TROLL.slam.telegraph + 0.05, heir);
		const slam = actions.find((a) => a.type === 'attack' && a.attack === 'slam');
		expect(slam).toMatchObject({ origin: { x: 0, z: TROLL.slam.reach }, radius: TROLL.slam.hitRadius, damage: 0.5 });
		const waves = actions.flatMap((a) => (a.type === 'attack' && a.attack === 'wave' ? [a.origin.z] : []));
		expect(waves).toEqual([1, 2, 3].map((d) => TROLL.slam.reach + d));
		expect(actions.find((a) => a.type === 'slam')).toEqual({ type: 'slam', x: 0, z: TROLL.slam.reach });
	});

	it('the slam ring follows the heir, then locks for the end of the tell', () => {
		const b = ready(0, 0);
		run(b, TROLL.slam.telegraph * 0.3, { x: 0, z: 5, r: 0.45 });
		run(b, TROLL.slam.telegraph * 0.3, { x: 0, z: 5, r: 0.45 });
		const locked = { x: b.ringX, z: b.ringZ };
		run(b, TROLL.slam.telegraph * 0.3, { x: 2, z: 3, r: 0.45 });
		expect({ x: b.ringX, z: b.ringZ }).toEqual(locked);
	});

	it('says where a blow will land from the wind-up until the boulder is down', () => {
		const b = ready(0, 0);
		expect(landing(b)).toBeNull();
		run(b, TROLL.slam.telegraph * 0.5, { x: 0, z: 5, r: 0.45 });
		expect(landing(b)).toEqual({ x: b.ringX, z: b.ringZ, r: TROLL.slam.hitRadius });
		const far = ready(0, 0);
		const heir = { x: 0, z: TROLL.lob.range + 2, r: 0.45 };
		run(far, 0.1, heir);
		while (far.state !== 'lob-tell') run(far, 0.05, heir);
		run(far, TROLL.lob.telegraph + 0.1, heir);
		expect(far.boulder).not.toBeNull();
		expect(landing(far)).toEqual({ x: heir.x, z: heir.z, r: TROLL.lob.hitRadius });
		run(far, TROLL.lob.flight, heir);
		expect(landing(far)).toBeNull();
	});

	it('a missed slam sticks the club for 1.8 s, an opening; a landed one recovers without one', () => {
		const miss = ready(0, 0);
		const actions = run(miss, TROLL.slam.telegraph + 0.3, { x: 0, z: 4.6, r: 0.45 });
		expect(actions.some((a) => a.type === 'stuck')).toBe(true);
		expect(miss.state).toBe('stuck');
		expect(miss.stuckClubs).toBe(1);
		expect(trollOpened(miss)).toBe(true);
		expect(trollDamageTaken(miss, 4)).toBe(4);
		run(miss, TROLL.slam.stuck - 0.2, null);
		expect(miss.state).toBe('stuck');
		run(miss, 0.2, null);
		expect(miss.state).toBe('stalk');

		const hit = ready(0, 0);
		const heir = { x: 0, z: 4.6, r: 0.45 };
		for (let i = 0; i < 80 && hit.state !== 'slam'; i++) stepTroll(hit, DT, heir, arena());
		hit.landed = true;
		run(hit, 0.2, heir);
		expect(hit.state).toBe('recover');
		expect(trollOpened(hit)).toBe(false);
	});

	it('lobs a boulder at a heir far off: it lands where the ring locked, after its flight, and it recovers 1 s', () => {
		const b = ready(0, 0);
		const actions = run(b, TROLL.lob.telegraph + 0.05, { x: 0, z: 9, r: 0.45 });
		expect(actions.find((a) => a.type === 'throw')).toMatchObject({ x: 0, z: 9, flightMs: TROLL.lob.flight * 1000 });
		expect(b.state).toBe('lob-recover');
		expect(trollOpened(b)).toBe(true);
		// The heir runs off; the stone still lands on the locked spot.
		const later = run(b, TROLL.lob.flight, { x: 1, z: 5, r: 0.45 });
		expect(later.find((a) => a.type === 'attack')).toMatchObject({ attack: 'lob', origin: { x: 0, z: 9 }, damage: 0.5 });
		expect(later.some((a) => a.type === 'land')).toBe(true);
		expect(b.boulder).toBeNull();
	});

	it('answers a heir who stands off with boulders from where it stands, soon', () => {
		const b = createTroll(0, -8);
		provokeTroll(b);
		const actions = run(b, TROLL.intro + TROLL.lob.cooldown + TROLL.lob.telegraph + 0.1, { x: 0, z: 4, r: 0.45 });
		expect(actions.some((a) => a.type === 'throw')).toBe(true);
		expect(b.z).toBe(-8);
	});

	it('sweeps a crowding heir towards the rail, with no opening after it', () => {
		const b = ready(0, 0);
		const actions = run(b, TROLL.sweep.telegraph + 0.05, { x: 0.8, z: 2.4, r: 0.45 });
		const sweep = actions.find((a) => a.type === 'attack' && a.attack === 'sweep');
		expect(sweep).toBeDefined();
		if (sweep?.type !== 'attack') return;
		// Mostly sideways, on the heir's side of its arm.
		expect(Math.abs(sweep.direction.x)).toBeGreaterThan(Math.abs(sweep.direction.z));
		expect(sweep.direction.x).toBeGreaterThan(0);
		run(b, 0.25, null);
		expect(b.state).toBe('recover');
		expect(trollOpened(b)).toBe(false);
	});

	it('a heir who keeps crowding it sees the club after every two sweeps', () => {
		const b = ready(0, 0);
		const heir = { x: 0, z: 2.4, r: 0.45 };
		const attacks = tells(run(b, 40, heir)).map((a) => a.attack);
		expect(attacks.slice(0, 6)).toEqual(['sweep', 'sweep', 'slam', 'sweep', 'sweep', 'slam']);
	});

	it('guards: a chip of 0.25 outside an opening, and nothing more for the glance after it', () => {
		const b = ready(0, 0);
		expect(trollDamageTaken(b, 4)).toBe(TROLL.guard);
		expect(trollDamageTaken(b, 4)).toBe(0);
		run(b, TROLL.glance + 0.02, null);
		expect(trollDamageTaken(b, 4)).toBe(TROLL.guard);
	});

	it('every 14 damage breaks its poise, but it can\'t be stunlocked and never staggers with the club stuck', () => {
		const b = ready(0, 0);
		const blow = (amount: number) => hitTroll(b, { direction: { x: 0, z: -1 }, knockback: 6, amount, heavy: false });
		expect(blow(13)).toBe(false);
		expect(blow(1)).toBe(true);
		expect(b.state).toBe('stagger');
		// Armoured until its answer is done.
		expect(blow(14)).toBe(false);
		const answer = run(b, TROLL.stagger + TROLL.retreat.time + 0.05, { x: 0, z: 2.4, r: 0.45 });
		expect(tells(answer)).toHaveLength(1);

		const stuck = ready(0, 0);
		stuck.state = 'stuck';
		stuck.timer = 1;
		expect(hitTroll(stuck, { direction: { x: 0, z: -1 }, knockback: 6, amount: 20, heavy: false })).toBe(false);
		expect(stuck.state).toBe('stuck');
	});

	it('stays on its deck', () => {
		const b = ready(0, 0);
		run(b, 10, { x: 6, z: 0, r: 0.45 });
		expect(inRect(deck, b.x, b.z)).toBe(true);
	});

	it('sits when brought low and stops fighting', () => {
		const b = ready(0, 0);
		sitTroll(b);
		expect(run(b, 3, { x: 0, z: 2.4, r: 0.45 })).toEqual([]);
		expect(b.kneelTime).toBeCloseTo(3, 1);
	});
});

describe('troll arena', () => {
	it('finds the plank under a slam, and a broken plank becomes a gap it won\'t walk into', () => {
		const a = arena();
		expect(planksNear(a, 0, 1, TROLL.slam.plankRadius)).toEqual(['plank-1']);
		expect(planksNear(a, 0, 4, TROLL.slam.plankRadius)).toEqual([]);
		// Intact, it walks across it.
		expect(collide(a, 0, 1, TROLL.radius).blocked).toBe(false);
		breakPlank(a, 'plank-1');
		expect(a.planks.map((p) => p.id)).toEqual(['plank-2']);
		expect(collide(a, 0, 1, TROLL.radius).blocked).toBe(true);
	});
});
