import { newKingdom } from '@core/kingdom';
import { describe, expect, it } from 'vitest';
import { ROOMS } from './rooms';
import { canTravel, dueToLight, WAYSTONES, waystonesIn } from './waystones';
import { inRect } from './geometry';

describe('the waystone pair (D35)', () => {
	it('joins the village square and the seal-stone, each pointing at the other', () => {
		expect(waystonesIn('village').map((w) => w.id)).toEqual(['village-square']);
		expect(waystonesIn('seal-stone').map((w) => w.id)).toEqual(['seal-stone']);
		for (const w of Object.values(WAYSTONES)) expect(WAYSTONES[w.to]!.to).toBe(w.id);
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

	it('is due to light once the forest seal breaks, and travels only when both ends are lit', () => {
		const k = newKingdom('t', 1);
		expect(dueToLight(k)).toEqual([]);
		expect(canTravel(k, 'village-square', 'seal-stone')).toBe(false);
		k.seals['seal-stone'] = { broken: true, generation: 2, heirName: 'Ada', outcome: 'spared' };
		expect(dueToLight(k).map((w) => w.id).sort()).toEqual(['seal-stone', 'village-square']);
		k.waystones['village-square'] = { lit: true, generation: 2 };
		expect(canTravel(k, 'village-square', 'seal-stone')).toBe(false);
		k.waystones['seal-stone'] = { lit: true, generation: 2 };
		expect(dueToLight(k)).toEqual([]);
		expect(canTravel(k, 'village-square', 'seal-stone')).toBe(true);
		expect(canTravel(k, 'seal-stone', 'village-square')).toBe(true);
		expect(canTravel(k, 'village-square', 'village-square')).toBe(false);
		expect(canTravel(k, 'nowhere', 'seal-stone')).toBe(false);
	});
});
