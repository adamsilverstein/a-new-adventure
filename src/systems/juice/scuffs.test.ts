import type { Scuff } from '@core/kingdom';
import { type BufferAttribute, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_SCUFFS_PER_ROOM } from './recipes';
import { addScuff, hash01, ScuffLayer, scuffOpacity } from './scuffs';

const scuff = (x: number, generation = 1): Scuff => ({ x, z: 0, r: 0.5, kind: 'scuff', generation });

describe('scuffs', () => {
	it('keeps the newest marks within the cap', () => {
		const list: Scuff[] = [];
		for (let i = 0; i < 35; i++) addScuff(list, scuff(i), 30);
		expect(list).toHaveLength(30);
		expect(list[0]!.x).toBe(5);
		expect(list.at(-1)!.x).toBe(34);
	});

	it('fades older generations but never to nothing', () => {
		expect(scuffOpacity('scorch', 0)).toBeGreaterThan(scuffOpacity('scorch', 2));
		expect(scuffOpacity('scorch', 50)).toBeGreaterThan(0.2);
	});

	it('hashes positions stably', () => {
		expect(hash01(1.5, -2)).toBe(hash01(1.5, -2));
		expect(hash01(1.5, -2)).toBeGreaterThanOrEqual(0);
		expect(hash01(1.5, -2)).toBeLessThan(1);
	});

	/** Every mesh drawn, and each corner in use: where it lies, its colour and its alpha. */
	const drawn = (layer: ScuffLayer) => {
		const meshes: Mesh[] = [];
		layer.group.traverseVisible((o) => o instanceof Mesh && meshes.push(o));
		const corners = meshes.flatMap((m) => {
			const [pos, col] = [m.geometry.getAttribute('position'), m.geometry.getAttribute('color')] as BufferAttribute[];
			return Array.from({ length: m.geometry.drawRange.count }, (_, i) => ({ x: pos!.getX(i), z: pos!.getZ(i), r: col!.getX(i), g: col!.getY(i), b: col!.getZ(i), a: col!.getW(i) }));
		});
		return { meshes, corners };
	};

	it('draws a full room of marks in one call', () => {
		const layer = new ScuffLayer();
		const kinds = ['scuff', 'scorch', 'crack'] as const;
		layer.rebuild(Array.from({ length: MAX_SCUFFS_PER_ROOM }, (_, i) => ({ ...scuff(i), kind: kinds[i % 3]!, r: 1.2 })), 3);
		expect(layer.count).toBe(MAX_SCUFFS_PER_ROOM);
		const { meshes, corners } = drawn(layer);
		expect(meshes).toHaveLength(1);
		// The last mark is there too: nothing was cut off for want of room.
		expect(Math.max(...corners.map((c) => c.x))).toBeGreaterThan(MAX_SCUFFS_PER_ROOM - 1);
		layer.dispose();
	});

	it('draws under every enemy\'s warning ring and shadow, wherever in the room its marks lie', () => {
		const layer = new ScuffLayer();
		layer.add(scuff(2), 1);
		// Those draw at the default order, sorted by one point a mesh, which says nothing about a mesh as wide as the room.
		expect(drawn(layer).meshes[0]!.renderOrder).toBeLessThan(0);
		layer.dispose();
	});

	it.each(['scuff', 'scorch'] as const)('a %s fades out at its rim instead of ending in an edge, and is never pit-dark', (kind) => {
		const layer = new ScuffLayer();
		layer.add({ ...scuff(2), r: 0.8, kind }, 1);
		const { corners } = drawn(layer);
		const out = (c: { x: number; z: number }) => Math.hypot(c.x - 2, c.z);
		const rim = Math.max(...corners.map(out));
		for (const c of corners) if (out(c) > 0.9 * rim) expect(c.a).toBe(0);
		// Worn through the middle, but the floor still shows.
		const peak = Math.max(...corners.map((c) => c.a));
		expect(peak).toBeGreaterThan(0.3);
		expect(peak).toBeLessThan(0.9);
		const light = corners.reduce((n, c) => n + 0.3 * c.r + 0.59 * c.g + 0.11 * c.b, 0) / corners.length;
		expect(light).toBeGreaterThan(kind === 'scuff' ? 0.1 : 0.02);
		layer.dispose();
	});

	it('counts one per mark and rebuilds from a list', () => {
		const layer = new ScuffLayer();
		layer.rebuild([scuff(0), { ...scuff(1), kind: 'crack', r: 1.2 }, { ...scuff(2), kind: 'scorch' }], 2);
		expect(layer.count).toBe(3);
		layer.rebuild([], 2);
		expect(layer.count).toBe(0);
		layer.dispose();
	});
});

describe('the warm-up', () => {
	it('draws an empty triangle, not a corner of the last room\'s marks', () => {
		const layer = new ScuffLayer();
		layer.add({ x: 3, z: 4, r: 1, kind: 'scuff', generation: 0 }, 0);
		layer.clear();
		layer.warm(true);
		const { geometry, visible } = layer.group.children[0] as Mesh;
		expect(visible).toBe(true);
		expect(geometry.drawRange.count).toBe(3);
		expect([...geometry.getAttribute('position').array.slice(0, 9)]).toEqual(Array(9).fill(0));
		layer.warm(false);
		expect(layer.group.children[0]!.visible).toBe(false);
		layer.dispose();
	});
});
