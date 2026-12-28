import { newKingdom, type KingdomSave } from '@core/kingdom';
import { describe, expect, it } from 'vitest';
import { ROOMS } from './rooms';
import { clearanceOf, dangerSpawns, type DangerKind } from './rooms/danger';
import { dueToLight, isLit, leadsTo, WAYSTONES, waystonesIn } from './waystones';
import { inRect } from './geometry';

describe('the waystones (D35, #802)', () => {
	it('join the village to the seal-stone and the mushroom ring, there and back', () => {
		expect(waystonesIn('village').map((w) => w.id)).toEqual(['village-square']);
		expect(waystonesIn('seal-stone').map((w) => w.id)).toEqual(['seal-stone']);
		expect(waystonesIn('mushroom-ring').map((w) => w.id)).toEqual(['mushroom-ring']);
		for (const w of Object.values(WAYSTONES)) for (const to of w.to) expect(WAYSTONES[to]!.to).toContain(w.id);
	});

	it('stands inside its room, clear of blocks and props, with the arrival point clear too', () => {
		for (const w of Object.values(WAYSTONES)) {
			const room = ROOMS[w.roomId]!;
			for (const p of [w, w.arrive]) {
				expect(Math.abs(p.x)).toBeLessThan(room.size.width / 2 - 1.5);
				expect(Math.abs(p.z)).toBeLessThan(room.size.depth / 2 - 1.5);
			}
			for (const state of Object.values(room.states)) {
				for (const b of state.blocks) expect(inRect(w.arrive, b, -0.5), `${w.id} arrival in ${b.id}`).toBe(false);
				for (const b of state.blocks) expect(inRect(w, b, -0.7), `${w.id} in ${b.id}`).toBe(false);
				for (const p of state.props) expect(Math.hypot(p.x - w.x, p.z - w.z), `${w.id} by ${p.id}`).toBeGreaterThan(1.8);
				for (const n of state.npcs ?? []) expect(Math.hypot(n.x - w.x, n.z - w.z), `${w.id} by ${n.id}`).toBeGreaterThan(2);
			}
		}
	});

	/** Light whatever is due, as world/ does. */
	const light = (k: KingdomSave) => {
		const due = dueToLight(k);
		for (const { stone, generation } of due) k.waystones[stone.id] = { lit: true, generation };
		return due.map(({ stone, generation }) => `${stone.id}:${generation}`).sort();
	};

	it('wake at the ring once an heir has reached the stag, and lead to the seal from the moment it breaks', () => {
		const k = newKingdom('t', 1);
		expect(light(k)).toEqual([]);
		expect(leadsTo(k, 'village-square')).toBeNull();

		k.rooms['guardian-glade'] = { stateId: 'base', changedInGeneration: 0, visited: true, firstVisitedIn: 2, cleared: [], scuffs: [] };
		expect(light(k)).toEqual(['mushroom-ring:2', 'village-square:2']);
		expect(leadsTo(k, 'village-square')).toBe('mushroom-ring');
		expect(leadsTo(k, 'mushroom-ring')).toBe('village-square');
		expect(leadsTo(k, 'seal-stone')).toBeNull();

		k.seals['seal-stone'] = { broken: true, generation: 4, heirName: 'Ada', outcome: 'spared' };
		expect(light(k)).toEqual(['seal-stone:4']);
		expect(leadsTo(k, 'village-square')).toBe('seal-stone');
		// Both still lead home.
		expect(leadsTo(k, 'seal-stone')).toBe('village-square');
		expect(leadsTo(k, 'mushroom-ring')).toBe('village-square');
		expect(light(k)).toEqual([]);
		expect(leadsTo(k, 'nowhere')).toBeNull();
	});

	it('light in a save from before them, and need both ends', () => {
		const k = newKingdom('t', 1);
		k.generation = 6;
		k.seals['seal-stone'] = { broken: true, generation: 3, heirName: 'Ada', outcome: 'spared' };
		k.waystones['village-square'] = { lit: true, generation: 3 };
		expect(leadsTo(k, 'village-square')).toBeNull();
		expect(light(k)).toEqual(['seal-stone:3']);
		expect(isLit(k, 'mushroom-ring')).toBe(false);
	});

	it('nobody danger adds stands where an heir arrives', () => {
		for (const w of Object.values(WAYSTONES)) {
			const room = ROOMS[w.roomId]!;
			for (const stateId of Object.keys(room.states)) for (let seed = 1; seed <= 20; seed++) for (const s of [...room.states[stateId]!.spawns, ...dangerSpawns(room, stateId, 3, seed)]) {
				expect(Math.hypot(s.x - w.arrive.x, s.z - w.arrive.z), `${w.id} ${stateId} ${seed} ${s.id}`).toBeGreaterThanOrEqual(clearanceOf(s.kind as DangerKind));
			}
		}
	});
});
