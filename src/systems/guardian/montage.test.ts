import { Box3, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { ROOMS } from '../world/rooms';
import { DIORAMA_TREE_MAX, buildDiorama } from './montage';

describe('seal montage dioramas', () => {
	it('keeps every miniature tree low on its plate, in every state of every room (#125)', () => {
		for (const room of Object.values(ROOMS)) {
			for (const [stateId, state] of Object.entries(room.states)) {
				const d = buildDiorama(room, state, state);
				d.group.updateMatrixWorld(true);
				let trees = 0;
				d.group.traverse((o) => {
					if (!(o instanceof Mesh) || o.name !== 'diorama:tree') return;
					const top = new Box3().setFromObject(o).max.y;
					expect(top, `${room.id}/${stateId}`).toBeLessThanOrEqual(DIORAMA_TREE_MAX + 1e-6);
					trees++;
				});
				expect(trees, `${room.id}/${stateId}`).toBe(2 * state.blocks.filter((b) => b.kind === 'tree').length);
				d.dispose();
			}
		}
	});
});
