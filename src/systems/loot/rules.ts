import type { Relic } from '@core/kingdom';
import type { Rng } from '@core/rng';
import type { RoomId, Vec3 } from '@core/types';
import { DENOMINATIONS, MAGNET, MAX_COINS_PER_DROP, MAX_RELICS, SPILL, SPRAY } from './tuning';

/**
 * Split a value into coin denominations, preferring many small coins (a pot's
 * 3 coins read better as 3 than as one) and using larger ones only to stay
 * under the cap. Sums to `value`, largest first.
 */
export function splitValue(value: number, maxCoins = MAX_COINS_PER_DROP): number[] {
	let remaining = Math.max(0, Math.floor(value));
	const counts = DENOMINATIONS.map((d) => {
		const n = Math.floor(remaining / d);
		remaining -= n * d;
		return n;
	});
	let total = counts.reduce((a, b) => a + b, 0);
	// Break coins into the next size down, smallest first, while they still fit.
	for (let broke = true; broke; ) {
		broke = false;
		for (let i = DENOMINATIONS.length - 2; i >= 0; i--) {
			const parts = DENOMINATIONS[i] / DENOMINATIONS[i + 1];
			if (counts[i] > 0 && total - 1 + parts <= maxCoins) {
				counts[i]--;
				counts[i + 1] += parts;
				total += parts - 1;
				broke = true;
				break;
			}
		}
	}
	return DENOMINATIONS.flatMap((d, i) => Array<number>(counts[i]).fill(d));
}

/** The physics world's, metres a second squared. */
const GRAVITY = 20;

/** Launch velocity for one sprayed coin: a fountain biased along `direction` (XZ). */
export function sprayVelocity(rng: Rng, direction: Vec3 | null, speedScale = 1): Vec3 {
	const angle = rng.range(0, Math.PI * 2);
	let x = Math.cos(angle);
	let z = Math.sin(angle);
	const len = direction ? Math.hypot(direction.x, direction.z) : 0;
	if (direction && len > 1e-6) {
		x = x * (1 - SPRAY.bias) + (direction.x / len) * SPRAY.bias;
		z = z * (1 - SPRAY.bias) + (direction.z / len) * SPRAY.bias;
		const n = Math.hypot(x, z) || 1;
		x /= n;
		z /= n;
	}
	const speed = rng.range(SPRAY.horizontal[0], SPRAY.horizontal[1]) * speedScale;
	return { x: x * speed, y: rng.range(SPRAY.up[0], SPRAY.up[1]), z: z * speed };
}

/** Launch velocity for a coin thrown high from `from` to land about `to`. A long throw goes higher. */
export function throwVelocity(rng: Rng, from: Vec3, to: { x: number; z: number }): Vec3 {
	const dx = to.x - from.x + rng.range(-0.3, 0.3);
	const dz = to.z - from.z + rng.range(-0.3, 0.3);
	const up = SPRAY.up[0] + Math.min(5, Math.hypot(dx, dz) * 0.6) + rng.range(0, 0.8);
	const seconds = (up + Math.sqrt(up * up + 2 * GRAVITY * from.y)) / GRAVITY;
	// A little hard, for the drag on the way.
	return { x: (dx / seconds) * 1.2, y: up, z: (dz / seconds) * 1.2 };
}

export interface Pull {
	position: Vec3;
	speed: number;
}

/**
 * One fixed step of a magnet-pulled coin towards `target`. Speed ramps up so
 * coins start lazily and snap in. Returns true when the coin is collected.
 */
export function pullStep(coin: Pull, target: Vec3, dt: number): boolean {
	coin.speed = Math.min(MAGNET.maxSpeed, coin.speed + MAGNET.accel * dt);
	const dx = target.x - coin.position.x;
	const dy = target.y - coin.position.y;
	const dz = target.z - coin.position.z;
	const dist = Math.hypot(dx, dy, dz);
	const step = coin.speed * dt;
	if (dist <= MAGNET.pickup || step >= dist) {
		coin.position.x = target.x;
		coin.position.y = target.y;
		coin.position.z = target.z;
		return true;
	}
	coin.position.x += (dx / dist) * step;
	coin.position.y += (dy / dist) * step;
	coin.position.z += (dz / dist) * step;
	return dist - step <= MAGNET.pickup;
}

/** Whether a loose coin should start flying to the heir. `scale` is `HeirMods.magnetRadius` (the lodestone). */
export function inMagnetRange(coin: Vec3, heirFeet: Vec3, age: number, settle = MAGNET.settle, scale = 1): boolean {
	if (age < settle) return false;
	return Math.hypot(coin.x - heirFeet.x, coin.z - heirFeet.z) <= MAGNET.radius * scale;
}

/** How many coins a hit knocks out of a pouch. */
export function spillAmount(pouch: number): number {
	if (pouch <= 0 || SPILL.fraction <= 0) return 0;
	return Math.min(pouch, SPILL.max, Math.max(SPILL.min, Math.round(pouch * SPILL.fraction)));
}

/** Add a relic, dropping the oldest beyond the cap, but never the one an enemy carries (`held`, #638). Returns the relics that were lost. */
export function addRelic(relics: Relic[], relic: Relic, cap = MAX_RELICS, held: string | null = null): Relic[] {
	relics.push(relic);
	const lost: Relic[] = [];
	while (relics.length > cap) {
		const oldest = relics.findIndex((r) => r.id !== held);
		lost.push(...relics.splice(oldest, 1));
	}
	return lost;
}

/** An id not yet used by any relic: `base`, then `base-2`, `base-3`... */
export function uniqueRelicId(relics: readonly Relic[], base: string): string {
	let id = base;
	for (let n = 2; relics.some((r) => r.id === id); n++) id = `${base}-${n}`;
	return id;
}

/** The unbanked pouch as of the last step, saved with every checkpoint so a reload can't eat it (QA P5). */
export interface Carried {
	coins: number;
	roomId: RoomId;
	position: Vec3;
	generation: number;
	heirName: string;
}

/**
 * What a reload leaves behind: the carried pouch as a relic where the heir
 * last stood. Null when there was nothing to carry.
 */
export function relicFromCarried(carried: Carried | null, relics: readonly Relic[], size?: { width: number; depth: number }): Relic | null {
	if (!carried || carried.coins <= 0) return null;
	const { roomId, position, coins, generation, heirName } = carried;
	const at = size ? clampToRoom(position, size) : { x: position.x, y: 0, z: position.z };
	return { id: uniqueRelicId(relics, `relic-${generation}-left`), roomId, position: at, coins, generation, heirName };
}

/** Keep a point inside a room's walls, `margin` metres in. */
export function clampToRoom(p: Vec3, size: { width: number; depth: number }, margin = 1): Vec3 {
	const hx = Math.max(0, size.width / 2 - margin);
	const hz = Math.max(0, size.depth / 2 - margin);
	return { x: Math.min(hx, Math.max(-hx, p.x)), y: 0, z: Math.min(hz, Math.max(-hz, p.z)) };
}

/** Whether `pouch` covers a spend of `coins`: a whole number of at least one coin, all or nothing. */
export function canSpend(pouch: number, coins: number): boolean {
	return Number.isInteger(coins) && coins >= 1 && coins <= pouch;
}

/** Coins a recovered relic pays with `bonus` (`HeirMods.relicBonus`), to the nearest coin and never fewer than it held. */
export function relicPayout(coins: number, bonus: number): number {
	return Number.isFinite(bonus) ? Math.max(coins, Math.round(coins * bonus)) : coins;
}

/** How far a killing blow throws a body at most, and how high its head and horns get, metres. */
const THROWN = { by: 2.1, head: 3.1 };

/** Over the head of an enemy the heir has just struck down at `from`, wherever its throw takes it: the further up the screen (-z) of its two ends. */
export function overThrown(from: { x: number; z: number }, heir: { x: number; z: number }): { x: number; y: number; z: number } {
	const dx = from.x - heir.x;
	const dz = from.z - heir.z;
	const far = Math.hypot(dx, dz) || 1;
	return { x: from.x + (dx / far) * THROWN.by * 0.5, y: THROWN.head, z: Math.min(from.z, from.z + (dz / far) * THROWN.by) };
}
