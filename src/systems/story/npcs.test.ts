import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { FALLBACK_NPCS, buildNpcView, npcsFor } from './npcs';
import { WITNESS_NAMES } from './content/witnesses';

describe('witness spots', () => {
	it('falls back to story/ spots for rooms without npcs', () => {
		expect(npcsFor('village', 'base').map((n) => n.role)).toEqual(['elder', 'child']);
		expect(npcsFor('forest-edge', 'base')).toEqual([]);
		expect(npcsFor('nowhere', 'base')).toEqual([]);
	});

	it('stands every fallback witness inside its room, with lines to say', () => {
		for (const [roomId, npcs] of Object.entries(FALLBACK_NPCS)) {
			const room = ROOMS[roomId]!;
			for (const npc of npcs) {
				expect(Math.abs(npc.x), `${npc.id} x`).toBeLessThan(room.size.width / 2 - 1);
				expect(Math.abs(npc.z), `${npc.id} z`).toBeLessThan(room.size.depth / 2 - 1);
				expect(WITNESS_NAMES[npc.role], npc.role).toBeDefined();
			}
		}
	});

	it('keeps every fallback witness clear of props and blocks in every state of its room', () => {
		for (const [roomId, npcs] of Object.entries(FALLBACK_NPCS)) {
			for (const [stateId, state] of Object.entries(ROOMS[roomId]!.states)) {
				for (const npc of npcs) {
					for (const p of state.props) expect(Math.hypot(p.x - npc.x, p.z - npc.z), `${npc.id} vs ${stateId}/${p.id}`).toBeGreaterThan(1.2);
					// Water is shallow: a witness may stand in the flood.
					for (const b of state.blocks.filter((x) => x.kind !== 'water')) {
						const dx = Math.max(Math.abs(npc.x - b.x) - b.w / 2, 0);
						const dz = Math.max(Math.abs(npc.z - b.z) - b.d / 2, 0);
						expect(Math.hypot(dx, dz), `${npc.id} vs ${stateId}/${b.id}`).toBeGreaterThan(0.8);
					}
				}
			}
		}
	});

	it('builds and disposes a placeholder villager', () => {
		const view = buildNpcView({ id: 'elder', role: 'elder', x: 1, z: 2 });
		expect(view.object.position.toArray()).toEqual([1, 0, 2]);
		view.frame(1);
		view.dispose();
		expect(view.object.parent).toBeNull();
	});
});
