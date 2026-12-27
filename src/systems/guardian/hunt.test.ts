import { describe, expect, it } from 'vitest';
import { guardianGlade } from '../world/rooms/forest/guardian-glade';
import { buildArena } from './arena';
import { createBrain, damageTaken, hitBrain, kneelBrain, opened, stepBrain, type Brain, type BrainAction } from './brain';
import { CROWDED, fixed, hidden, huntDue, huntFloor, lurkFor, LURKS, startHunt } from './hunt';
import { FORMS } from './tuning';

const DT = 1 / 60;
const { states } = guardianGlade;
const arena = buildArena(guardianGlade, states.base);
const T = FORMS['old-stag'].hunt!;
const heirAt = (x: number, z: number) => ({ x, z, r: 0.45 });

function hunted(heir = heirAt(0, 3), ground = arena): Brain {
	const b = createBrain('old-stag', 0, 0);
	b.state = 'circle';
	startHunt(b, heir, ground);
	return b;
}

/** Step until `done`, or fail after 20 s. */
function until(b: Brain, heir: ReturnType<typeof heirAt> | null, done: () => boolean, seen = () => true, ground = arena): BrainAction[] {
	const out: BrainAction[] = [];
	for (let i = 0; i < 1200; i++) {
		if (done()) return out;
		out.push(...stepBrain(b, DT, heir, ground, seen));
	}
	throw new Error(`still ${b.state}`);
}

describe('the Old Stag goes into the trees (#636)', () => {
	it('at half health, or a little before with a stagger, once a fight', () => {
		const b = createBrain('old-stag', 0, 0);
		b.state = 'circle';
		expect(huntFloor(b, 30)).toBe(15);
		expect(huntDue(b, 15.25, 30)).toBe(false);
		expect(huntDue(b, 15, 30)).toBe(true);
		b.state = 'stagger';
		expect(huntDue(b, 18, 30)).toBe(true);
		startHunt(b, heirAt(0, 3), arena);
		expect(huntFloor(b, 30)).toBe(0);
		expect(huntDue(b, 10, 30)).toBe(false);
	});

	it('not the fawn', () => {
		const b = createBrain('fawn', 0, 0);
		expect([huntFloor(b, 30), huntDue(b, 1, 30)]).toEqual([0, false]);
	});

	it('charges twice, from two sides, and fights on', () => {
		const heir = heirAt(0, 3);
		const b = hunted(heir);
		const from: { x: number; z: number }[] = [];
		const out = until(b, heir, () => {
			if (b.state === 'lurk-tell' && from.at(-1) !== b.hunt!.at) from.push(b.hunt!.at);
			return b.state === 'circle';
		});
		expect(out.filter((a) => a.type === 'telegraph').map((a) => a.type === 'telegraph' && a.durationMs)).toEqual([1500, 1200]);
		expect(from).toHaveLength(2);
		const [a, c] = from.map((p) => Math.atan2(p.z - heir.z, p.x - heir.x));
		expect(Math.cos(a! - c!)).toBeLessThan(0.65);
		expect(b.hunt).toBeNull();
	});

	it('nothing hurts it in the trees; an opening after each charge takes full blows', () => {
		const b = hunted();
		until(b, heirAt(0, 3), () => b.state === 'lurk-tell');
		expect(hidden(b)).toBe(true);
		expect(damageTaken(b, 4)).toBe(0);
		const { x, z } = b;
		expect(hitBrain(b, { direction: { x: 1, z: 0 }, knockback: 10, amount: 40, heavy: true })).toBe(false);
		expect([b.x, b.z, b.state]).toEqual([x, z, 'lurk-tell']);
		until(b, heirAt(0, 3), () => b.state === 'skid');
		expect(opened(b)).toBe(true);
		expect(damageTaken(b, 4)).toBe(4);
		// A stagger would end the opening early.
		expect(hitBrain(b, { direction: { x: 1, z: 0 }, knockback: 0, amount: 40, heavy: true })).toBe(false);
	});

	it('fixes its aim half a second before it comes, so a walk to the side is enough', () => {
		const heir = heirAt(0, 3);
		const b = hunted(heir);
		until(b, heir, () => fixed(b) > 0);
		expect(b.timer).toBeCloseTo(T.lock, 1);
		const aim = [b.aimX, b.aimZ];
		const side = { x: -b.aimZ, z: b.aimX };
		let hit = false;
		for (let i = 0; i < 180 && b.state !== 'skid'; i++) {
			// Slower than the heir runs (7).
			heir.x += side.x * 5 * DT;
			heir.z += side.z * 5 * DT;
			for (const a of stepBrain(b, DT, heir, arena)) if (a.type === 'attack') hit ||= Math.hypot(a.origin.x - heir.x, a.origin.z - heir.z) <= a.radius + heir.r;
		}
		expect(b.state).toBe('skid');
		expect([b.aimX, b.aimZ]).toEqual(aim);
		expect(hit).toBe(false);
	});

	it('gives no warning while its eyes are covered, and moves on', () => {
		const heir = heirAt(0, 3);
		const b = hunted(heir);
		const first = b.hunt!.at;
		until(b, heir, () => b.state === 'lurk-tell', () => b.hunt!.at !== first);
		expect(b.hunt!.at).not.toBe(first);
	});

	it('charges in the end from where it is, if every place is covered', () => {
		const b = hunted();
		until(b, heirAt(0, 3), () => b.state === 'rush', () => false);
	});

	it('leaves a hedge the heir runs up to', () => {
		const b = hunted();
		const { at } = b.hunt!;
		const heir = heirAt(at.x * 0.8, at.z * 0.8);
		until(b, heir, () => b.state === 'lurk-tell');
		expect(b.hunt!.at).not.toBe(at);
		expect(Math.hypot(b.x - heir.x, b.z - heir.z)).toBeGreaterThan(CROWDED);
	});

	it('waits in the trees over a fallen heir', () => {
		const b = hunted();
		until(b, heirAt(0, 3), () => b.state === 'lurk-tell');
		for (let i = 0; i < 300; i++) expect(stepBrain(b, DT, null, arena)).toEqual([]);
		expect(b.state).toBe('lurk');
	});

	it('is out of the trees for good once it kneels', () => {
		const b = hunted();
		until(b, heirAt(0, 3), () => b.state === 'skid');
		kneelBrain(b);
		expect(b.hunt).toBeNull();
	});

	it.each(Object.keys(states))('has a clear run at an heir anywhere in the glade, never from on top of them (%s)', (state) => {
		const ground = buildArena(guardianGlade, states[state]);
		for (let x = -6; x <= 6; x += 2)
			for (let z = -6; z <= 6; z += 1.5) {
				// Among the trees, and past the stones of the south lane, they are safe from it.
				if (Math.hypot(x, z) > 6.5) continue;
				const heir = heirAt(x, z);
				const first = lurkFor(heir, { x: 0, z: 0 }, null, ground, 1.1);
				for (const p of [first, lurkFor(heir, heir, first, ground, 1.1)]) expect(Math.hypot(p.x - x, p.z - z), `heir ${x},${z}`).toBeGreaterThan(CROWDED);
				const b = hunted(heir, ground);
				let crashed = false;
				let near = Infinity;
				for (let i = 0; i < 1200 && b.state !== 'circle'; i++) {
					for (const a of stepBrain(b, DT, heir, ground)) crashed ||= a.type === 'crash';
					// Its antlers reach two metres.
					if (b.state === 'rush' || b.state === 'skid') near = Math.min(near, Math.hypot(b.x - x, b.z - z));
				}
				expect(b.state).toBe('circle');
				expect(near, `reaches an heir at ${x},${z}${crashed ? ', crashing' : ''}`).toBeLessThan(2.1);
			}
	});

	it('keeps every lurking place out of the trees themselves', () => {
		for (const p of LURKS) for (const b of arena.boxes) expect(Math.hypot(p.x - (b.minX + b.maxX) / 2, p.z - (b.minZ + b.maxZ) / 2)).toBeGreaterThan(1.4);
	});
});
