import { riverKit } from '@art/kit/river/index';
import { MAX_GLOWS } from '@art/look/atmosphere';
import type { KingdomSave } from '@core/kingdom';
import { describe, expect, it, vi } from 'vitest';
import { lightRoom } from './lamps';
import { ROOMS } from './rooms';
import { cameBefore, flameAt, lanternSpots, lit, MOST, SEAL_ROOM, sealLanterns } from './seal-lanterns';

const room = ROOMS[SEAL_ROOM]!;
const base = room.states.base;
const PATH = { x: 0, z: 6 };

function oldSave(over: Record<string, unknown> = {}): KingdomSave {
	return {
		generation: 6,
		rooms: { [SEAL_ROOM]: { visited: true, firstVisitedIn: 2 } },
		guardians: { troll: { deeds: [{ generation: 2 }, { generation: 4 }, { generation: 6 }] } },
		seals: {},
		history: [{ generation: 3, roomId: SEAL_ROOM }, { generation: 5, roomId: 'village' }],
		systems: {},
		...over,
	} as unknown as KingdomSave;
}

describe('who came to the river seal (#835)', () => {
	it('counts them in an older save by what they did, each once, and not the living heir', () => {
		expect(cameBefore(oldSave())).toEqual([2, 3, 4]);
		expect(cameBefore(oldSave({ seals: { [SEAL_ROOM]: { generation: 6 } } }))).toEqual([2, 3, 4, 6]);
	});

	it('finds nobody while the room has not been walked into, whoever settled with the troll', () => {
		expect(cameBefore(oldSave({ rooms: {} }))).toEqual([]);
		expect(cameBefore(oldSave({ rooms: { [SEAL_ROOM]: { visited: false } } }))).toEqual([]);
	});

	it('keeps its own count from then on', () => {
		const save = oldSave({ rooms: {} });
		lit(save).push(6);
		save.generation = 7;
		save.rooms[SEAL_ROOM] = { visited: true } as never;
		expect(lit(save)).toEqual([6]);
	});
});

describe('the lanterns by the river seal', () => {
	const past = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

	it("has none burning for a family's first there, whose own lights as they walk by, once", () => {
		const onLit = vi.fn();
		const l = sealLanterns(riverKit, base, [], 1, onLit);
		expect(l.flames()).toEqual([0]);
		expect(l.glows).toEqual([]);
		expect(l.animate(1, PATH, false)).toBe(false);
		expect(l.animate(1, null, false)).toBe(false);
		expect(l.animate(0.2, { x: 0, z: 4.2 }, false)).toBe(true);
		for (let i = 0; i < 10; i++) l.animate(0.2, PATH, false);
		expect(l.flames()).toEqual([1]);
		expect(l.glows).toHaveLength(1);
		expect(l.animate(0.2, PATH, false)).toBe(false);
		expect(onLit).toHaveBeenCalledTimes(1);
	});

	it("lights the heir's own as they stand at the seal, however many came before, if they walk straight there from the west", () => {
		for (const state of Object.values(room.states)) {
			for (let before = 0; before <= MOST; before++) {
				const onLit = vi.fn();
				const l = sealLanterns(riverKit, state, past(before), before + 1, onLit);
				for (let k = 0; k <= 1; k += 0.02) l.animate(0.05, { x: -7.2 * (1 - k), z: -0.6 * k }, false);
				expect(onLit, `${before} before`).toHaveBeenCalledTimes(1);
				for (let i = 0; i < 20; i++) l.animate(0.05, { x: 0, z: -0.6 }, false);
				expect(l.flames().at(-1)).toBe(1);
			}
		}
	});

	it('burns one for each who came before, with the living heir among eight at most', () => {
		expect(sealLanterns(riverKit, base, past(3), 4, () => {}).flames()).toEqual([1, 1, 1, 0]);
		expect(sealLanterns(riverKit, base, past(20), 21, () => {}).flames()).toEqual([1, 1, 1, 1, 1, 1, 1, 0]);
		expect(sealLanterns(riverKit, base, past(3), 3, () => {}).flames()).toEqual([1, 1, 1]);
	});

	it("lights the heir's own as the seal breaks at the latest, and all burn as before when it is over", () => {
		const onLit = vi.fn();
		const l = sealLanterns(riverKit, base, past(7), 8, onLit);
		l.break();
		for (let i = 0; i < 100; i++) l.animate(0.1, null, false);
		expect(l.flames()).toEqual(Array(MOST).fill(1));
		expect(onLit).toHaveBeenCalledTimes(1);
	});

	it('flares them one after another towards the gate, and holds them steady under reduced motion', () => {
		const brightest = past(MOST).map((_, i) => past(60).reduce((best, s) => (flameAt(i, s / 10) > flameAt(i, best / 10) ? s : best), 1));
		for (let i = 1; i < MOST; i++) expect(brightest[i]).toBeGreaterThan(brightest[i - 1]!);
		expect(flameAt(0, 0)).toBe(1);
		const l = sealLanterns(riverKit, base, past(7), 7, () => {});
		l.break();
		for (let i = 0; i < 40; i++) {
			l.animate(0.1, null, true);
			expect(l.flames()).toEqual(Array(7).fill(1));
		}
	});

	it('leaves the room within the lights its shader has, with the lamps the family paid for', () => {
		for (const state of Object.values(room.states)) {
			const { glows } = sealLanterns(riverKit, state, past(8), 8, () => {});
			expect(glows).toHaveLength(4);
			expect(glows.length + lightRoom(room, state, undefined, 5000).glows.length).toBeLessThanOrEqual(MAX_GLOWS);
		}
	});

	it('stands them on the ground or a low stone, clear of the seal, the chests and the water', () => {
		for (const [id, state] of Object.entries(room.states)) {
			for (const s of lanternSpots(state)) {
				const inside = (b: { x: number; z: number; w: number; d: number }) => Math.abs(s.x - b.x) < b.w / 2 + 0.2 && Math.abs(s.z - b.z) < b.d / 2 + 0.2;
				const on = state.blocks.filter((b) => b.kind !== 'water' && inside(b));
				expect(on.map((b) => b.h), `${id} ${s.x}, ${s.z}`).toEqual(s.y > 0 ? [s.y] : []);
				for (const p of state.props) expect(Math.hypot(p.x - s.x, p.z - s.z), `${id} ${p.id}`).toBeGreaterThan(1.5);
			}
		}
	});
});
