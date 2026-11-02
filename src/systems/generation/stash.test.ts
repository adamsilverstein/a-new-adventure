import { describe, expect, it } from 'vitest';
import { newKingdom } from '@core/kingdom';
import { ROOMS } from '../world/rooms';
import { HIDE_TIMING, OPEN_TIMING, STAGE, STASH_ITEM, chestToRoom, kneelFacing, newStash, openFrame, stashStatus } from './stash';

const prop = { id: 'stash-chest', kind: 'stash-chest' as const, x: 0, z: -2.2 };

function save(generation: number) {
	const s = newKingdom('test', 7);
	s.generation = generation;
	s.heir = { name: `Heir ${generation}`, generation };
	return s;
}

describe('stash rules', () => {
	it('opens for the grandchild of the heir who hid it, and from then on, once', () => {
		const stash = newStash(save(1), 'old-shrine', prop);
		expect(stash).toMatchObject({ id: 'old-shrine:stash-chest', itemId: STASH_ITEM, opensFrom: 3, opened: false, hiddenBy: { name: 'Heir 1', generation: 1 } });
		expect(stashStatus(undefined, 1)).toBe('unclaimed');
		expect(stashStatus(stash, 1)).toBe('locked');
		expect(stashStatus(stash, 2)).toBe('locked');
		expect(stashStatus(stash, 3)).toBe('ready');
		expect(stashStatus(stash, 5)).toBe('ready');
		expect(stashStatus({ ...stash, opened: true }, 5)).toBe('opened');
	});

	it('remembers the hiding heir\'s look, from the save or else from the seed, the same every time', () => {
		const look = { seed: 3, age: 'adult' as const, params: { beard: 1 } };
		const withLook = save(2);
		withLook.heir.look = look;
		expect(newStash(withLook, 'old-shrine', prop).hiddenBy.look).toEqual(look);
		expect(newStash(save(2), 'old-shrine', prop).hiddenBy.look).toEqual(newStash(save(2), 'old-shrine', prop).hiddenBy.look);
		expect(newStash(save(2), 'old-shrine', prop).hiddenBy.look.seed).not.toBe(newStash(save(4), 'old-shrine', prop).hiddenBy.look.seed);
	});

	it('stages the scene in the chest\'s own frame, so a turned chest turns the stage with it', () => {
		expect(chestToRoom(prop, STAGE.kneel)).toEqual({ x: STAGE.kneel.x, y: 0, z: -2.2 + STAGE.kneel.z });
		const turned = chestToRoom({ ...prop, rotation: Math.PI }, STAGE.kneel);
		expect(turned.x).toBeCloseTo(-STAGE.kneel.x);
		expect(turned.z).toBeCloseTo(-2.2 - STAGE.kneel.z);
	});
});

describe('the kneel spot (#173)', () => {
	const shrine = ROOMS['old-shrine'];
	const chest = shrine.states.base.props.find((p) => p.kind === 'stash-chest')!;
	const at = chestToRoom(chest, STAGE.kneel);

	/** player/'s RADIUS, plus room to spare so the heir doesn't brush anything as they kneel. */
	const CLEAR = 0.4 + 0.1;
	const states = Object.entries(shrine.states);

	it('leaves the heir clear of every block, the plinth included, in every state', () => {
		for (const [name, st] of states) {
			for (const b of st.blocks) {
				const dx = Math.max(Math.abs(at.x - b.x) - b.w / 2, 0);
				const dz = Math.max(Math.abs(at.z - b.z) - b.d / 2, 0);
				expect(Math.hypot(dx, dz), `${name}:${b.id}`).toBeGreaterThan(CLEAR);
			}
		}
	});

	it("leaves the heir clear of the chest's collider and every other prop (#182)", () => {
		// world/build.ts gives the chest a 1.2 by 0.8 collider in its own frame.
		const dx = Math.max(Math.abs(STAGE.kneel.x) - 0.6, 0);
		const dz = Math.max(Math.abs(STAGE.kneel.z) - 0.4, 0);
		expect(Math.hypot(dx, dz)).toBeGreaterThan(CLEAR);
		// How far each prop's collider in world/build.ts reaches from its centre; 1.6 m covers the largest, a turned log's corner.
		const reach: Partial<Record<string, number>> = { pot: 0.3, crate: 0.425 * Math.SQRT2 };
		for (const [name, st] of states) {
			for (const p of st.props) {
				if (p.id === chest.id) continue;
				expect(Math.hypot(at.x - p.x, at.z - p.z), `${name}:${p.id}`).toBeGreaterThan(CLEAR + (reach[p.kind] ?? 1.6));
			}
		}
	});

	it('turns the heir towards the camera (+z), not away from it', () => {
		const f = kneelFacing(chest);
		expect(f.x).toBeLessThan(0);
		expect(f.z).toBeGreaterThan(0.5);
	});
});

describe('the opening', () => {
	it('fits the camera: push, hold and return add up to the whole moment', () => {
		expect(OPEN_TIMING.pushMs * 2 + OPEN_TIMING.holdMs).toBe(OPEN_TIMING.end);
		expect(HIDE_TIMING.pushMs * 2 + HIDE_TIMING.holdMs).toBe(HIDE_TIMING.end);
		// The flare lands while the camera still holds the close-up.
		expect(OPEN_TIMING.glow).toBeLessThan(OPEN_TIMING.pushMs + OPEN_TIMING.holdMs);
	});

	it('the grandfather flickers in, places the blade and is gone before the heir lifts it', () => {
		expect(openFrame(0).ancestor).toBe(0);
		expect(openFrame(1800).ancestor).toBeGreaterThan(0.5);
		expect(openFrame(OPEN_TIMING.lift[0]).ancestor).toBe(0);
		expect(openFrame(OPEN_TIMING.place[1]).place).toBe(1);
		expect(openFrame(OPEN_TIMING.lift[0]).lift).toBe(0);
		expect(openFrame(OPEN_TIMING.glow).lift).toBe(1);
		expect(openFrame(OPEN_TIMING.glow).glow).toBeGreaterThan(openFrame(OPEN_TIMING.end).glow);
	});
});
