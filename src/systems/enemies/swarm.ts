import type { Vec2 } from '@core/types';
import { SPAWN_GRACE } from './tuning';

/**
 * Swarm numbers (#57). Times in seconds, distances in metres, speeds in m/s.
 * Built for dash-smash: the group tell pulls the whole swarm into one tight
 * bunch beside the heir, so a dash through it during the tell pops most of it
 * and cancels the nip.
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
	/** A quarter heart. */
	damage: 0.25,
	knockback: 3,
	/** Members when a spawn has no `count`, and the most a swarm may have. */
	defaultCount: 6,
	maxCount: 8,
	/** Hover wobble while circling. */
	wobble: 0.15,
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
	/** Locked dart direction while nipping; the hit request has been sent once `swung`. */
	dart: { x: number; z: number; swung: boolean } | null;
}

/** One swarm's simulation state on the XZ plane. Pure data so it is unit-testable without Three. */
export interface Swarm {
	state: SwarmState;
	/** Seconds left in the current timed state. */
	timer: number;
	/** Seconds until the next bunch may start. */
	cooldown: number;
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
}

export type SwarmAction =
	| { type: 'telegraph'; durationMs: number; position: Vec2 }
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
		members.push({ x: x + s.x, z: z + s.z, vx: 0, vz: 0, kx: 0, kz: 0, fx: 0, fz: 1, alive: true, dart: null });
	}
	return { state: 'spawning', timer: SPAWN_GRACE, cooldown: SWARM.firstCooldown, homeX: x, homeZ: z, bearing: 0, strafe, clock: 0, members };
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

/** A hit knocks the critter back; during the tell or a nip it scatters the whole swarm and cancels the nip. */
export function hitSwarm(s: Swarm, member: number, direction: Vec2, knockback: number): void {
	const m = s.members[member];
	if (!m || s.state === 'dead') return;
	const len = Math.hypot(direction.x, direction.z) || 1;
	m.kx = (direction.x / len) * knockback;
	m.kz = (direction.z / len) * knockback;
	if (s.state === 'bunch' || s.state === 'nip') {
		s.state = 'scatter';
		s.timer = SWARM.stagger;
		for (const c of s.members) c.dart = null;
	}
}

export function killSwarmMember(s: Swarm, member: number): void {
	const m = s.members[member];
	if (!m) return;
	m.alive = false;
	m.dart = null;
	if (aliveCount(s) === 0) s.state = 'dead';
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

	const decay = Math.max(0, 1 - 10 * dt);
	for (const m of s.members) {
		if (!m.alive) continue;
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
			if (target && away <= SWARM.aggro) {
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
					.map((m, i) => ({ i, d: m.alive ? Math.hypot(m.x - target.x, m.z - target.z) : Infinity }))
					.filter((o) => o.d < Infinity)
					.sort((a, b) => a.d - b.d)
					.slice(0, SWARM.nippers);
				for (const { i } of order) {
					const m = s.members[i]!;
					const dx = target.x - m.x;
					const dz = target.z - m.z;
					const d = Math.hypot(dx, dz) || 1;
					m.dart = { x: dx / d, z: dz / d, swung: false };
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
		if (m.dart) {
			m.x += m.dart.x * SWARM.nipSpeed * dt;
			m.z += m.dart.z * SWARM.nipSpeed * dt;
			m.fx = m.dart.x;
			m.fz = m.dart.z;
			// One hit request per dart, at its midpoint, so a dash or side-step at the end of the tell escapes.
			if (!m.dart.swung && s.timer <= SWARM.nipTime / 2) {
				m.dart.swung = true;
				const ahead = SWARM.radius * 0.8;
				out.push({ type: 'attack', member: i, origin: { x: m.x + m.dart.x * ahead, z: m.z + m.dart.z * ahead }, direction: { x: m.dart.x, z: m.dart.z }, radius: SWARM.hitRadius });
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
		for (const m of s.members) {
			if (!m.dart) continue;
			// Carry the dart's speed into the drift back so it doesn't stop dead.
			m.vx = m.dart.x * SWARM.speed;
			m.vz = m.dart.z * SWARM.speed;
			m.dart = null;
		}
	}

	separate(s, spacing * 0.9);
	return out;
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
