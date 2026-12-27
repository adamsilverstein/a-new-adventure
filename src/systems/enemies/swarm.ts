import type { Vec2 } from '@core/types';
import { ALARM } from './alarm';
import { SPAWN_GRACE } from './tuning';

/**
 * Swarm numbers (#57). Times in seconds, distances in metres, speeds in m/s.
 * Built for dash-smash: the group tell pulls the whole swarm into one tight
 * bunch beside the heir, so a dash through it during the tell pops most of it.
 * It cancels the nip too, unless the swarm is `steady`.
 */
export const SWARM = {
	/** Two swings each, so a swing into the cloud doesn't clear it; a dash still pops them outright (combat/). */
	health: 2,
	radius: 0.28,
	/** Slower than the heir's 7 m/s run, so running away works. */
	speed: 4.6,
	/** Closing into the bunch, so the tell has gathered them by the time it ends. */
	bunchSpeed: 6.5,
	/** Steering response: share of the gap to the wanted velocity closed per second. */
	response: 9,
	aggro: 8,
	/** Distance from the heir to the cloud's centre while circling. */
	orbit: 2.8,
	/** Radians per second the cloud drifts around the heir. */
	orbitRate: 0.6,
	/** Least centre distance between critters while idle or circling. */
	spacing: 1.4,
	/** The same while bunched: nearly touching. */
	bunchSpacing: 0.6,
	/** Distance from the heir to the bunch's centre during the tell. */
	bunchDistance: 1.9,
	/** The group tell: bunch and buzz before a nip. */
	telegraph: 0.7,
	/** Time between nips, picked at random in this range. The first one comes sooner. */
	cooldown: [1.4, 2.2] as [number, number],
	firstCooldown: 0.9,
	/** Critters that dart out of the bunch per nip, nearest the heir first. */
	nippers: 2,
	nipSpeed: 10,
	nipTime: 0.22,
	hitRadius: 0.45,
	/** Drift back out to the cloud after a nip. */
	recover: 0.6,
	/** Scatter after a hit during the tell or nip, which cancels it. */
	stagger: 0.45,
	/** After a hit has scattered it, hits don't break up a bunch or nip for this long, as `EnemyTuning.steady`. Outlasts the longest `cooldown`. */
	steady: 2.5,
	/** A quarter heart. */
	damage: 0.25,
	knockback: 3,
	/** Members when a spawn has no `count`, and the most a swarm may have. */
	defaultCount: 6,
	maxCount: 8,
	/** Hover wobble while circling. */
	wobble: 0.15,
	/**
	 * Stings (#132): between group nips, one critter close to the heir that
	 * hasn't just been hit buzzes alone for `stingTell`, then darts like a
	 * nipper. A heir busy swinging at the near side of the cloud gets stung
	 * from the other, so the swarm can cost hearts without a dodge.
	 */
	stingCooldown: [1.0, 1.6] as [number, number],
	firstSting: 0.5,
	stingTell: 0.45,
	/** Critters between these distances can sting: out past a swing's reach, near enough to dart in. */
	stingRange: [1.2, 3.2] as [number, number],
	/** A sting's hit request goes when the dart is this far from where the heir stood at launch. */
	stingStop: 0.4,
	/** A critter hit this recently is still reeling and won't sting. */
	stingAfterHit: 0.6,
} as const;

export type SwarmState = 'spawning' | 'idle' | 'circle' | 'bunch' | 'nip' | 'scatter' | 'dead';

export interface Critter {
	x: number;
	z: number;
	/** Steered velocity. */
	vx: number;
	vz: number;
	/** Knockback velocity, decays every step. */
	kx: number;
	kz: number;
	/** Unit facing, towards the heir when there is one. */
	fx: number;
	fz: number;
	alive: boolean;
	/**
	 * Locked dart direction while nipping, and seconds into it. The hit request
	 * goes at `swingAt` (once, then `swung`). A `lone` sting's dart ends at
	 * `end` and is the critter's own; a group nip's darts end together.
	 */
	dart: { x: number; z: number; swung: boolean; t: number; swingAt: number; end: number; lone: boolean } | null;
	/** Seconds left of this critter's own sting tell, 0 when not stinging. */
	tell: number;
	/** Seconds since it was last hit. */
	hitAgo: number;
}

/** One swarm's simulation state on the XZ plane. Pure data so it is unit-testable without Three. */
export interface Swarm {
	/** Goes for the heir from any distance: an ambush's. */
	hunts?: boolean;
	state: SwarmState;
	/** Seconds left in the current timed state. */
	timer: number;
	/** Seconds until the next bunch may start. */
	cooldown: number;
	/** Seconds left of shrugging hits off while bunched. The clock stops while it bunches and nips. */
	steady: number;
	/** Seconds until the next lone sting may start. */
	sting: number;
	/** Where it hovers when there is no heir to fly at. */
	homeX: number;
	homeZ: number;
	/** Angle of the cloud (or bunch) around the heir. */
	bearing: number;
	/** Which way the cloud drifts around the heir. */
	strafe: 1 | -1;
	/** Seconds since spawn, for the hover wobble. */
	clock: number;
	members: Critter[];
	/** Woken by a neighbour (alarm.ts): seconds until it sets off, however far off the heir is. */
	alarmed: number | null;
}

export type SwarmAction =
	/** A group tell, or with `member` one critter's sting tell. */
	| { type: 'telegraph'; durationMs: number; position: Vec2; member?: number }
	| { type: 'attack'; member: number; origin: Vec2; direction: Vec2; radius: number };

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Slot `i` in a sunflower disc whose neighbours sit about `spacing` apart.
 * Each point owns about pi * c^2 of area, so c = spacing / sqrt(pi) gives that spacing.
 */
export function slot(i: number, spacing: number): Vec2 {
	const c = spacing / Math.sqrt(Math.PI);
	const r = c * Math.sqrt(i + 0.5);
	const a = i * GOLDEN_ANGLE;
	return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

export function swarmSize(count: number | undefined): number {
	return Math.max(1, Math.min(SWARM.maxCount, Math.round(count ?? SWARM.defaultCount)));
}

export function createSwarm(x: number, z: number, count: number | undefined, strafe: 1 | -1 = 1): Swarm {
	const n = swarmSize(count);
	const members: Critter[] = [];
	for (let i = 0; i < n; i++) {
		const s = slot(i, SWARM.spacing);
		members.push({ x: x + s.x, z: z + s.z, vx: 0, vz: 0, kx: 0, kz: 0, fx: 0, fz: 1, alive: true, dart: null, tell: 0, hitAgo: Infinity });
	}
	return { state: 'spawning', timer: SPAWN_GRACE, cooldown: SWARM.firstCooldown, steady: 0, sting: SWARM.firstSting, homeX: x, homeZ: z, bearing: 0, strafe, clock: 0, members, alarmed: null };
}

export function aliveCount(s: Swarm): number {
	let n = 0;
	for (const m of s.members) if (m.alive) n++;
	return n;
}

function centroid(s: Swarm): Vec2 {
	let x = 0;
	let z = 0;
	let n = 0;
	for (const m of s.members) {
		if (!m.alive) continue;
		x += m.x;
		z += m.z;
		n++;
	}
	return n ? { x: x / n, z: z / n } : { x: s.homeX, z: s.homeZ };
}

/**
 * A hit knocks the critter back; during the tell or a nip it scatters the whole swarm and cancels the nip.
 * The next bunch then holds: hits on it are shrugged off until it has nipped. Returns whether this one was.
 */
export function hitSwarm(s: Swarm, member: number, direction: Vec2, knockback: number): boolean {
	const m = s.members[member];
	if (!m || s.state === 'dead') return false;
	const attacking = s.state === 'bunch' || s.state === 'nip';
	if (attacking && s.steady > 0) {
		m.hitAgo = 0;
		return true;
	}
	const len = Math.hypot(direction.x, direction.z) || 1;
	m.kx = (direction.x / len) * knockback;
	m.kz = (direction.z / len) * knockback;
	// A hit stops this critter's own sting.
	m.hitAgo = 0;
	m.tell = 0;
	if (attacking) {
		s.state = 'scatter';
		s.timer = SWARM.stagger;
		s.steady = SWARM.stagger + SWARM.steady;
		for (const c of s.members) if (c.dart && !c.dart.lone) c.dart = null;
	}
	return false;
}

export function killSwarmMember(s: Swarm, member: number): void {
	const m = s.members[member];
	if (!m) return;
	m.alive = false;
	m.dart = null;
	if (aliveCount(s) === 0) s.state = 'dead';
}

/** It heard a neighbour being hit. Only an idle swarm listens, or one still fading in. */
export function alarmSwarm(s: Swarm): boolean {
	if (s.alarmed !== null || (s.state !== 'idle' && s.state !== 'spawning')) return false;
	s.alarmed = ALARM.startle;
	return true;
}

/**
 * Advance one fixed step. `target` is the heir, or null when there is nobody
 * to fight. `rand` returns [0, 1) for the nip cooldown. Returns requests for
 * the system to emit.
 */
export function stepSwarm(s: Swarm, dt: number, target: Vec2 | null, rand: () => number): SwarmAction[] {
	const out: SwarmAction[] = [];
	if (s.state === 'dead') return out;
	s.clock += dt;
	if (s.steady > 0 && s.state !== 'bunch' && s.state !== 'nip') s.steady = Math.max(0, s.steady - dt);

	const decay = Math.max(0, 1 - 10 * dt);
	for (const m of s.members) {
		if (!m.alive) continue;
		m.hitAgo += dt;
		m.x += m.kx * dt;
		m.z += m.kz * dt;
		m.kx *= decay;
		m.kz *= decay;
	}

	const c = centroid(s);
	const away = target ? Math.hypot(c.x - target.x, c.z - target.z) : Infinity;
	if (target && away > 1e-6 && (s.state === 'idle' || s.state === 'spawning')) s.bearing = Math.atan2(c.z - target.z, c.x - target.x);

	// Where each live critter wants to be this step, and how fast it may get there.
	let centre: Vec2 = { x: s.homeX, z: s.homeZ };
	let spacing: number = SWARM.spacing;
	let speed: number = SWARM.speed;
	let wobble: number = SWARM.wobble;

	switch (s.state) {
		case 'spawning':
			s.timer -= dt;
			if (s.timer <= 0) s.state = 'idle';
			return out;

		case 'idle':
			if (s.alarmed !== null) s.alarmed = Math.max(0, s.alarmed - dt);
			if (target && (s.hunts || away <= SWARM.aggro || s.alarmed === 0)) {
				s.alarmed = null;
				s.state = 'circle';
				s.cooldown = SWARM.firstCooldown;
			}
			break;

		case 'circle':
		case 'scatter':
			if (!target) {
				s.state = 'idle';
				s.homeX = c.x;
				s.homeZ = c.z;
				break;
			}
			s.bearing += SWARM.orbitRate * s.strafe * dt;
			centre = { x: target.x + Math.cos(s.bearing) * SWARM.orbit, z: target.z + Math.sin(s.bearing) * SWARM.orbit };
			if (s.state === 'scatter') {
				s.timer -= dt;
				if (s.timer <= 0) {
					s.state = 'circle';
					s.cooldown = SWARM.cooldown[0] + (SWARM.cooldown[1] - SWARM.cooldown[0]) * rand();
				}
			} else {
				s.cooldown -= dt;
				s.sting -= dt;
				// Not when the group is about to bunch: a sting in flight would leave a gap in the bunch.
				if (s.sting <= 0 && s.cooldown > SWARM.stingTell + SWARM.nipTime * 2) {
					const i = stinger(s, target);
					if (i < 0) s.sting = 0.25;
					else {
						const m = s.members[i]!;
						m.tell = SWARM.stingTell;
						s.sting = SWARM.stingCooldown[0] + (SWARM.stingCooldown[1] - SWARM.stingCooldown[0]) * rand();
						out.push({ type: 'telegraph', durationMs: SWARM.stingTell * 1000, position: { x: m.x, z: m.z }, member: i });
					}
				}
				if (s.cooldown <= 0) {
					s.state = 'bunch';
					s.timer = SWARM.telegraph;
					// Gather on the side the cloud is already on, so the bunch never crosses the heir.
					const pos = { x: target.x + Math.cos(s.bearing) * SWARM.bunchDistance, z: target.z + Math.sin(s.bearing) * SWARM.bunchDistance };
					out.push({ type: 'telegraph', durationMs: SWARM.telegraph * 1000, position: pos });
				}
			}
			break;

		case 'bunch':
			if (!target) {
				s.state = 'idle';
				break;
			}
			// Tracks the heir while buzzing; the dart's aim locks when it launches.
			centre = { x: target.x + Math.cos(s.bearing) * SWARM.bunchDistance, z: target.z + Math.sin(s.bearing) * SWARM.bunchDistance };
			spacing = SWARM.bunchSpacing;
			speed = SWARM.bunchSpeed;
			wobble = 0;
			s.timer -= dt;
			if (s.timer <= 0) {
				s.state = 'nip';
				s.timer = SWARM.nipTime;
				const order = s.members
					// A critter already on its own sting keeps that dart.
					.map((m, i) => ({ i, d: m.alive && !m.dart ? Math.hypot(m.x - target.x, m.z - target.z) : Infinity }))
					.filter((o) => o.d < Infinity)
					.sort((a, b) => a.d - b.d)
					.slice(0, SWARM.nippers);
				for (const { i } of order) {
					const m = s.members[i]!;
					const dx = target.x - m.x;
					const dz = target.z - m.z;
					const d = Math.hypot(dx, dz) || 1;
					m.dart = { x: dx / d, z: dz / d, swung: false, t: 0, swingAt: SWARM.nipTime / 2, end: SWARM.nipTime, lone: false };
				}
			}
			break;

		case 'nip':
			centre = target
				? { x: target.x + Math.cos(s.bearing) * SWARM.bunchDistance, z: target.z + Math.sin(s.bearing) * SWARM.bunchDistance }
				: centroid(s);
			spacing = SWARM.bunchSpacing;
			wobble = 0;
			s.timer -= dt;
			break;
	}

	for (let i = 0; i < s.members.length; i++) {
		const m = s.members[i]!;
		if (!m.alive) continue;
		// A sting tell runs out: dart at the heir, aim locked now.
		if (m.tell > 0) {
			m.tell -= dt;
			if (m.tell <= 0) {
				m.tell = 0;
				if (target) {
					const dx = target.x - m.x;
					const dz = target.z - m.z;
					const d = Math.hypot(dx, dz) || 1;
					// It stings from outside a swing's reach, so its hit request comes as it arrives, not mid-dart.
					const swingAt = Math.max(0, d - SWARM.stingStop) / SWARM.nipSpeed;
					m.dart = { x: dx / d, z: dz / d, swung: false, t: 0, swingAt, end: swingAt + SWARM.nipTime / 2, lone: true };
				}
			}
		}
		if (m.dart) {
			m.x += m.dart.x * SWARM.nipSpeed * dt;
			m.z += m.dart.z * SWARM.nipSpeed * dt;
			m.fx = m.dart.x;
			m.fz = m.dart.z;
			m.dart.t += dt;
			// One hit request per dart, at its midpoint, so a dash or side-step at the end of the tell escapes.
			if (!m.dart.swung && m.dart.t >= m.dart.swingAt) {
				m.dart.swung = true;
				const ahead = SWARM.radius * 0.8;
				out.push({ type: 'attack', member: i, origin: { x: m.x + m.dart.x * ahead, z: m.z + m.dart.z * ahead }, direction: { x: m.dart.x, z: m.dart.z }, radius: SWARM.hitRadius });
			}
			// A lone sting ends on its own; the group's nip ends together below.
			if (m.dart.lone && m.dart.t >= m.dart.end) {
				m.vx = m.dart.x * SWARM.speed;
				m.vz = m.dart.z * SWARM.speed;
				m.dart = null;
			}
			continue;
		}
		const p = slot(i, spacing);
		const w = wobble * Math.sin(s.clock * 3.1 + i * 1.7);
		const wantX = centre.x + p.x + w;
		const wantZ = centre.z + p.z + wobble * Math.cos(s.clock * 2.7 + i * 2.3);
		let vx = (wantX - m.x) * 4;
		let vz = (wantZ - m.z) * 4;
		const v = Math.hypot(vx, vz);
		if (v > speed) {
			vx = (vx / v) * speed;
			vz = (vz / v) * speed;
		}
		const k = Math.min(1, SWARM.response * dt);
		m.vx += (vx - m.vx) * k;
		m.vz += (vz - m.vz) * k;
		m.x += m.vx * dt;
		m.z += m.vz * dt;
		if (target) {
			const dx = target.x - m.x;
			const dz = target.z - m.z;
			const d = Math.hypot(dx, dz);
			if (d > 1e-6) {
				m.fx = dx / d;
				m.fz = dz / d;
			}
		}
	}

	if (s.state === 'nip' && s.timer <= 0) {
		s.state = 'scatter';
		s.timer = SWARM.recover;
		s.steady = 0;
		for (const m of s.members) {
			if (!m.dart || m.dart.lone) continue;
			// Carry the dart's speed into the drift back so it doesn't stop dead.
			m.vx = m.dart.x * SWARM.speed;
			m.vz = m.dart.z * SWARM.speed;
			m.dart = null;
		}
	}

	separate(s, spacing * 0.9);
	return out;
}

/**
 * The critter that stings next, or -1: one in range that isn't reeling from a
 * hit, from the flank. The heir is most likely swinging at the nearest
 * critter, so the sting comes from the one at the widest angle from it.
 */
function stinger(s: Swarm, target: Vec2): number {
	let near = -1;
	let nearD = Infinity;
	s.members.forEach((m, i) => {
		const d = Math.hypot(m.x - target.x, m.z - target.z);
		if (m.alive && d < nearD) {
			near = i;
			nearD = d;
		}
	});
	if (near < 0) return -1;
	const n = s.members[near]!;
	const ax = (n.x - target.x) / (nearD || 1);
	const az = (n.z - target.z) / (nearD || 1);
	let best = -1;
	let bestDot = Infinity;
	s.members.forEach((m, i) => {
		if (!m.alive || m.dart || m.tell > 0 || m.hitAgo < SWARM.stingAfterHit) return;
		const d = Math.hypot(m.x - target.x, m.z - target.z);
		if (d < SWARM.stingRange[0] || d > SWARM.stingRange[1]) return;
		const dot = ((m.x - target.x) * ax + (m.z - target.z) * az) / d;
		if (dot < bestDot) {
			best = i;
			bestDot = dot;
		}
	});
	return best;
}

/** Push live, non-darting critters apart to at least `min`. Two passes settle a tight bunch. */
function separate(s: Swarm, min: number): void {
	for (let pass = 0; pass < 2; pass++) {
		for (let i = 0; i < s.members.length; i++) {
			const a = s.members[i]!;
			if (!a.alive || a.dart) continue;
			for (let j = i + 1; j < s.members.length; j++) {
				const b = s.members[j]!;
				if (!b.alive || b.dart) continue;
				const dx = b.x - a.x;
				const dz = b.z - a.z;
				const d = Math.hypot(dx, dz);
				if (d >= min) continue;
				// Coincident critters split along a fixed axis per pair, so it stays deterministic.
				const nx = d > 1e-6 ? dx / d : Math.cos(i + j);
				const nz = d > 1e-6 ? dz / d : Math.sin(i + j);
				const push = (min - d) / 2;
				a.x -= nx * push;
				a.z -= nz * push;
				b.x += nx * push;
				b.z += nz * push;
			}
		}
	}
}
