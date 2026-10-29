import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { buildNpcView, npcsFor } from './npcs';
import { WITNESS_NAMES } from './content/witnesses';

/** Every room state's own witnesses, by room. */
const WITNESSES = Object.fromEntries(
	Object.values(ROOMS).flatMap((room) => Object.entries(room.states).filter(([, s]) => s.npcs?.length).map(([sid, s]) => [`${room.id}/${sid}`, { room, npcs: s.npcs!, state: s }])),
);

describe('witness spots', () => {
	it('reads witnesses from room data only', () => {
		expect(npcsFor('village', 'base').map((n) => n.role)).toEqual(['elder', 'child']);
		expect(npcsFor('forest-edge', 'base')).toEqual([]);
		expect(npcsFor('nowhere', 'base')).toEqual([]);
	});

	it('stands every witness inside its room, with lines to say', () => {
		expect(Object.keys(WITNESSES).length).toBeGreaterThan(0);
		for (const { room, npcs } of Object.values(WITNESSES)) {
			for (const npc of npcs) {
				expect(Math.abs(npc.x), `${npc.id} x`).toBeLessThan(room.size.width / 2 - 1);
				expect(Math.abs(npc.z), `${npc.id} z`).toBeLessThan(room.size.depth / 2 - 1);
				expect(WITNESS_NAMES[npc.role], npc.role).toBeDefined();
			}
		}
	});

	it('keeps every witness clear of props and blocks in its state', () => {
		for (const [stateId, { npcs, state }] of Object.entries(WITNESSES)) {
			{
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
