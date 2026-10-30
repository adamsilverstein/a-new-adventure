import { describe, expect, it } from 'vitest';
import { SWARM, aliveCount, createSwarm, hitSwarm, killSwarmMember, stepSwarm, type Swarm } from './swarm';

/**
 * QA H3 (#76): a plain chase-and-swing heir against a swarm of six, step by
 * step. The heir runs at the nearest critter and mashes the three-hit combo,
 * never dodging or dashing. Numbers mirror player/ (run 7 m/s, reach 0.85,
 * recoveries 0.18/0.18/0.3, radii 1/1/1.3) and combat/ (1 s i-frames).
 */
const DT = 1 / 60;
const HEIR_R = 0.45;
const RUN = 7;
const REACH = 0.85;
const RECOVERY = [0.18, 0.18, 0.3];
const RADIUS = [1, 1, 1.3];
const KNOCKBACK = [6, 6, 10];

interface Result {
	swings: number;
	seconds: number;
	hearts: number;
}

/** Fixed rand, so the run is deterministic. */
const half = () => 0.5;

function fight(damage: number[], limit = 60): Result {
	const s: Swarm = createSwarm(0, 0, 6);
	const hp: number[] = s.members.map(() => SWARM.health);
	const heir = { x: 0, z: 7 };
	let combo = 0;
	let busy = 0;
	let iframes = 0;
	const out: Result = { swings: 0, seconds: limit, hearts: 0 };

	for (let time = 0; time < limit; time += DT) {
		for (const a of stepSwarm(s, DT, heir, half)) {
			if (a.type !== 'attack' || iframes > 0) continue;
			if (Math.hypot(a.origin.x - heir.x, a.origin.z - heir.z) > a.radius + HEIR_R) continue;
			out.hearts += SWARM.damage;
			iframes = 1;
		}
		iframes = Math.max(0, iframes - DT);
		// Bodies stop at the heir, as enemies/ does.
		for (const m of s.members) {
			if (!m.alive || m.dart) continue;
			const dx = m.x - heir.x;
			const dz = m.z - heir.z;
			const d = Math.hypot(dx, dz);
			const min = HEIR_R + SWARM.radius;
			if (d < min && d > 1e-6) {
				m.x = heir.x + (dx / d) * min;
				m.z = heir.z + (dz / d) * min;
			}
		}
		if (aliveCount(s) === 0) {
			out.seconds = time;
			return out;
		}

		busy -= DT;
		if (busy > 0) continue;
		let near = -1;
		let nd = Infinity;
		s.members.forEach((m, i) => {
			const d = Math.hypot(m.x - heir.x, m.z - heir.z);
			if (m.alive && d < nd) {
				near = i;
				nd = d;
			}
		});
		const target = s.members[near]!;
		const dx = (target.x - heir.x) / (nd || 1);
		const dz = (target.z - heir.z) / (nd || 1);
		if (nd > REACH + RADIUS[combo]! * 0.8) {
			const step = Math.min(RUN * DT, nd - HEIR_R - SWARM.radius);
			heir.x += dx * step;
			heir.z += dz * step;
			combo = 0;
			continue;
		}
		const hx = heir.x + dx * REACH;
		const hz = heir.z + dz * REACH;
		out.swings++;
		s.members.forEach((m, i) => {
			if (!m.alive || Math.hypot(m.x - hx, m.z - hz) > RADIUS[combo]! + SWARM.radius) return;
			hp[i] = hp[i]! - damage[combo]!;
			hitSwarm(s, i, { x: m.x - heir.x, z: m.z - heir.z }, KNOCKBACK[combo]!);
			if (hp[i]! <= 0) killSwarmMember(s, i);
		});
		busy = RECOVERY[combo]!;
		combo = (combo + 1) % 3;
	}
	return out;
}

describe('swarm fight, plain chase-and-swing (QA H3)', () => {
	it('takes more than a couple of swings with no items, and stings a heir who never dodges', () => {
		const r = fight([1, 1, 2]);
		expect(r.swings).toBeGreaterThanOrEqual(8);
		expect(r.seconds).toBeGreaterThanOrEqual(4);
		expect(r.seconds).toBeLessThan(30);
		// #132: it can cost a heir who never dodges something, but it stays a light intro enemy.
		expect(r.hearts).toBeGreaterThanOrEqual(SWARM.damage);
		expect(r.hearts).toBeLessThanOrEqual(1);
	});

	it('takes more than a couple of swings with the ancestor blade and gauntlets', () => {
		const r = fight([2, 2, 4]);
		expect(r.swings).toBeGreaterThanOrEqual(5);
		expect(r.seconds).toBeGreaterThanOrEqual(2.5);
		expect(r.hearts).toBeLessThanOrEqual(1);
	});
});
