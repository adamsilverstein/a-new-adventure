import { describe, expect, it } from 'vitest';
import { deriveState } from './derive';
import type { RoomStateDef } from './types';

const base: RoomStateDef = {
	label: 'Base',
	blocks: [
		{ id: 'front', kind: 'wall', x: 0, z: 0, w: 1, d: 4 },
		{ kind: 'pillar', x: 2, z: 2, w: 1, d: 1 },
	],
	props: [
		{ id: 'pot-1', kind: 'pot', x: 1, z: 1 },
		{ id: 'pot-2', kind: 'pot', x: 2, z: 1 },
	],
	spawns: [{ id: 'r', kind: 'rusher', x: 0, z: 3 }],
};

describe('deriveState', () => {
	it('applies removals and additions on top of the base', () => {
		const opened = deriveState(base, {
			label: 'Opened',
			tell: { kind: 'opened-wall', label: 'tell.opened-wall' },
			removeBlocks: ['front'],
			removeProps: ['pot-2'],
			addProps: [{ id: 'chest', kind: 'chest', x: 0, z: 0 }],
		});
		expect(opened.blocks).toEqual([base.blocks[1]]);
		expect(opened.props.map((p) => p.id)).toEqual(['pot-1', 'chest']);
		expect(opened.spawns).toEqual(base.spawns);
		expect(opened.tell?.kind).toBe('opened-wall');
		expect(base.blocks).toHaveLength(2);
	});

	it('replaces spawns and blocked doors when given', () => {
		const s = deriveState(base, { label: 'x', tell: { kind: 'flooded', label: 'l' }, spawns: [], blockedDoors: ['north'], minGeneration: 3 });
		expect(s.spawns).toEqual([]);
		expect(s.blockedDoors).toEqual(['north']);
		expect(s.minGeneration).toBe(3);
	});

	it('carries chain, deed and NPC fields, inheriting NPCs unless replaced', () => {
		const withNpc = { ...base, npcs: [{ id: 'smith', role: 'blacksmith', x: 1, z: 1 }] };
		const s = deriveState(withNpc, { label: 'x', tell: { kind: 'scorched', label: 'l' }, from: ['base', 'overgrown'], deeds: ['fought'] });
		expect(s).toMatchObject({ from: ['base', 'overgrown'], deeds: ['fought'], npcs: withNpc.npcs });
		expect(deriveState(withNpc, { label: 'y', tell: { kind: 'cleared', label: 'l' }, npcs: [] }).npcs).toEqual([]);
	});
});

