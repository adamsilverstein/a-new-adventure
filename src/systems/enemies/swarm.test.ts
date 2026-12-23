import { describe, expect, it } from 'vitest';
import { SWARM, aliveCount, createSwarm, hitSwarm, killSwarmMember, slot, stepSwarm, swarmSize, type Swarm, type SwarmAction } from './swarm';
import { SPAWN_GRACE } from './tuning';

const DT = 1 / 60;
const half = () => 0.5;

/** Step until `until` is true or `max` seconds pass; returns every action with the time it came. */
function run(s: Swarm, target: { x: number; z: number } | null, seconds: number, until?: (s: Swarm, a: SwarmAction[]) => boolean): { t: number; a: SwarmAction }[] {
	const all: { t: number; a: SwarmAction }[] = [];
	for (let t = 0; t < seconds; t += DT) {
		const out = stepSwarm(s, DT, target, half);
		for (const a of out) all.push({ t, a });
		if (until?.(s, out)) break;
	}
	return all;
}

function minSpacing(s: Swarm): number {
	let min = Infinity;
	const live = s.members.filter((m) => m.alive);
	for (let i = 0; i < live.length; i++)
		for (let j = i + 1; j < live.length; j++) min = Math.min(min, Math.hypot(live[i]!.x - live[j]!.x, live[i]!.z - live[j]!.z));
	return min;
}

describe('swarm', () => {
	it('sizes groups from the spawn count, 6 by default and never more than 8', () => {
		expect(swarmSize(undefined)).toBe(SWARM.defaultCount);
		expect(swarmSize(4)).toBe(4);
		expect(swarmSize(20)).toBe(SWARM.maxCount);
		expect(createSwarm(0, 0, 5).members).toHaveLength(5);
	});

	it('is harmless while spawning in', () => {
		const s = createSwarm(0, 0, 6);
		expect(run(s, { x: 1, z: 0 }, SPAWN_GRACE - 0.05)).toEqual([]);
		expect(s.state).toBe('spawning');
	});

	it('flocking keeps spacing while circling the heir', () => {
		const s = createSwarm(0, 0, 8);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		let worst = Infinity;
		run(s, target, 4, (sw) => {
			if (sw.state === 'circle') worst = Math.min(worst, minSpacing(sw));
			return sw.state === 'bunch';
		});
		expect(worst).toBeGreaterThanOrEqual(SWARM.spacing * 0.85);
	});

	it('circles at a distance rather than sitting on the heir', () => {
		const s = createSwarm(0, 0, 6);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		s.cooldown = 99;
		const target = { x: 3, z: 0 };
		run(s, target, 0.8, (sw) => sw.state === 'circle');
		s.cooldown = 99;
		run(s, target, 3);
		const near = Math.min(...s.members.map((m) => Math.hypot(m.x - target.x, m.z - target.z)));
		expect(near).toBeGreaterThan(SWARM.radius * 3);
		expect(s.state).toBe('circle');
	});

	it('bunches tight and buzzes for the whole tell before any nip', () => {
		const s = createSwarm(0, 0, 8);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		const actions = run(s, target, 6, (_sw, a) => a.some((x) => x.type === 'attack'));
		const tell = actions.find((x) => x.a.type === 'telegraph')!;
		const nip = actions.find((x) => x.a.type === 'attack')!;
		expect(tell.a).toMatchObject({ durationMs: SWARM.telegraph * 1000 });
		// The nip lands after the full tell plus half the dart.
		expect(nip.t - tell.t).toBeGreaterThanOrEqual(SWARM.telegraph + SWARM.nipTime / 2 - 2 * DT);
		// One tell for the group, not one per critter.
		expect(actions.filter((x) => x.a.type === 'telegraph')).toHaveLength(1);
	});

	it('gathers into a bunch about a dash wide by the end of the tell', () => {
		const s = createSwarm(0, 0, 8);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		run(s, target, 6, (sw) => sw.state === 'bunch');
		run(s, target, SWARM.telegraph - 2 * DT);
		expect(s.state).toBe('bunch');
		const xs = s.members.map((m) => m.x);
		const zs = s.members.map((m) => m.z);
		const cx = xs.reduce((a, b) => a + b) / xs.length;
		const cz = zs.reduce((a, b) => a + b) / zs.length;
		const spread = Math.max(...s.members.map((m) => Math.hypot(m.x - cx, m.z - cz)));
		expect(spread).toBeLessThan(1.3);
		expect(minSpacing(s)).toBeGreaterThanOrEqual(SWARM.bunchSpacing * 0.8);
	});

	it('sends nippers at the heir, nearest first, each with one quarter-heart request', () => {
		const s = createSwarm(0, 0, 6);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		const actions = run(s, target, 6, (sw) => sw.state === 'scatter').filter((x) => x.a.type === 'attack');
		expect(actions).toHaveLength(SWARM.nippers);
		const members = new Set(actions.map((x) => (x.a as Extract<SwarmAction, { type: 'attack' }>).member));
		expect(members.size).toBe(SWARM.nippers);
		for (const { a } of actions) {
			const at = a as Extract<SwarmAction, { type: 'attack' }>;
			expect(Math.hypot(at.origin.x - target.x, at.origin.z - target.z)).toBeLessThan(SWARM.hitRadius + 0.45 + 0.1);
		}
		expect(SWARM.damage).toBe(0.25);
	});

	it('between group nips, a critter just out of swing reach stings alone, after its own tell', () => {
		const s = createSwarm(0, 0, 6);
		const target = { x: 4, z: 0 };
		s.cooldown = 99;
		run(s, target, 1, (sw) => sw.state === 'circle');
		s.cooldown = 99;
		s.sting = 0;
		// One critter in sting range; the rest out of it.
		s.members.forEach((m, i) => {
			m.x = i === 3 ? target.x - 2 : target.x - 6;
			m.z = target.z;
		});
		const actions = run(s, target, SWARM.stingTell + SWARM.nipTime);
		const tell = actions.find((x) => x.a.type === 'telegraph')!;
		expect(tell.a).toMatchObject({ durationMs: SWARM.stingTell * 1000, member: 3 });
		const sting = actions.find((x) => x.a.type === 'attack')!;
		expect(sting.a).toMatchObject({ member: 3 });
		expect(sting.t - tell.t).toBeGreaterThanOrEqual(SWARM.stingTell + SWARM.nipTime / 2 - 2 * DT);
		expect(s.state).toBe('circle');
	});

	it('a critter that was just hit does not sting, and a hit cancels a sting tell', () => {
		const s = createSwarm(0, 0, 6);
		const target = { x: 4, z: 0 };
		run(s, target, 1, (sw) => sw.state === 'circle');
		s.cooldown = 99;
		for (const m of s.members) {
			m.x = target.x - 2;
			m.z = target.z;
		}
		s.members.forEach((_, i) => hitSwarm(s, i, { x: -1, z: 0 }, 0));
		s.sting = 0;
		expect(run(s, target, SWARM.stingAfterHit * 0.5).filter((x) => x.a.type === 'telegraph')).toEqual([]);
		run(s, target, SWARM.stingAfterHit, (_sw, a) => a.some((x) => x.type === 'telegraph'));
		const i = s.members.findIndex((m) => m.tell > 0);
		expect(i).toBeGreaterThanOrEqual(0);
		hitSwarm(s, i, { x: -1, z: 0 }, 0);
		expect(s.members[i]!.tell).toBe(0);
	});

	it('a critter already stinging is not picked as a group nipper', () => {
		const s = createSwarm(0, 0, 6);
		const target = { x: 4, z: 0 };
		s.sting = Infinity;
		run(s, target, 6, (sw) => sw.state === 'bunch');
		// A long sting, still in flight when the bunch turns into a nip.
		const lone = { x: 0, z: 1, swung: true, t: 0, swingAt: 0, end: 5, lone: true };
		const near = s.members.reduce((best, m, i) => (Math.hypot(m.x - target.x, m.z - target.z) < Math.hypot(s.members[best]!.x - target.x, s.members[best]!.z - target.z) ? i : best), 0);
		s.members[near]!.dart = lone;
		run(s, target, SWARM.telegraph, (sw) => sw.state === 'nip');
		expect(s.members[near]!.dart).toBe(lone);
		expect(s.members.filter((m) => m.dart && !m.dart.lone)).toHaveLength(SWARM.nippers);
	});

	it('waits out the nip cooldown between nips', () => {
		const s = createSwarm(0, 0, 6);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		const tells = run(s, target, 12).filter((x) => x.a.type === 'telegraph' && x.a.member === undefined).map((x) => x.t);
		expect(tells.length).toBeGreaterThanOrEqual(2);
		// Tell, dart, drift back out, then the cooldown (0.5 of the way through its range with this rand).
		const gap = SWARM.telegraph + SWARM.nipTime + SWARM.recover + (SWARM.cooldown[0] + SWARM.cooldown[1]) / 2;
		for (let i = 1; i < tells.length; i++) expect(tells[i]! - tells[i - 1]!).toBeCloseTo(gap, 1);
	});

	it('a hit during the tell scatters the swarm and cancels the nip', () => {
		const s = createSwarm(0, 0, 6);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		run(s, target, 6, (sw) => sw.state === 'bunch');
		hitSwarm(s, 0, { x: 1, z: 0 }, SWARM.knockback);
		expect(s.state).toBe('scatter');
		const after = run(s, target, SWARM.stagger + 0.1);
		expect(after.filter((x) => x.a.type === 'attack')).toEqual([]);
	});

	it('shrugs off hits in the bunch after one was broken up, so the next nip comes', () => {
		const s = createSwarm(0, 0, 6);
		// Group behaviour only: no lone stings.
		s.sting = Infinity;
		const target = { x: 4, z: 0 };
		run(s, target, 6, (sw) => sw.state === 'bunch');
		expect(hitSwarm(s, 0, { x: 1, z: 0 }, 6)).toBe(false);
		run(s, target, 6, (sw) => sw.state === 'bunch');
		const kx = s.members[1]!.kx;
		expect(hitSwarm(s, 1, { x: 1, z: 0 }, 6)).toBe(true);
		expect(s.state).toBe('bunch');
		expect(s.members[1]!.kx).toBe(kx);
		expect(run(s, target, 1).filter((x) => x.a.type === 'attack')).toHaveLength(SWARM.nippers);
		// That nip was its answer: the bunch after it can be broken up again.
		run(s, target, 6, (sw) => sw.state === 'bunch');
		hitSwarm(s, 2, { x: 1, z: 0 }, 6);
		expect(s.state).toBe('scatter');
	});

	it('dies when the last critter does', () => {
		const s = createSwarm(0, 0, 3);
		killSwarmMember(s, 0);
		killSwarmMember(s, 1);
		expect(aliveCount(s)).toBe(1);
		expect(s.state).not.toBe('dead');
		killSwarmMember(s, 2);
		expect(s.state).toBe('dead');
		expect(stepSwarm(s, DT, { x: 1, z: 0 }, half)).toEqual([]);
	});

	it('settles back home when the heir is gone', () => {
		const s = createSwarm(0, 0, 4);
		run(s, { x: 3, z: 0 }, 1.2);
		run(s, null, 3);
		expect(s.state).toBe('idle');
		expect(s.members.every((m) => Number.isFinite(m.x) && Number.isFinite(m.z))).toBe(true);
	});

	it('slot spacing matches the asked-for spacing', () => {
		let min = Infinity;
		for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) min = Math.min(min, Math.hypot(slot(i, 1).x - slot(j, 1).x, slot(i, 1).z - slot(j, 1).z));
		expect(min).toBeGreaterThan(0.75);
		expect(min).toBeLessThan(1.4);
	});
});
