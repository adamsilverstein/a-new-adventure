import { Box3, type BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bladeGeometry, bridgeIronGeometry, cairnGeometry, coinGeometry, crestBarGeometry, crestGeometry, dizzyStarGeometry, flameGeometry, graveGeometry, sackGeometry, shardGeometries, type ShardKind } from './loot';

const boxOf = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute('position') as never);
const triangles = (g: BufferGeometry) => g.getAttribute('position').count / 3;

describe('loot', () => {
	it('mints coins the size asked for, cheap enough to spray', () => {
		for (const r of [0.13, 0.17, 0.21, 0.26]) {
			const coin = coinGeometry(r);
			const size = boxOf(coin).getSize(new Vector3());
			expect(size.x).toBeCloseTo(r * 2, 2);
			expect(size.y).toBeLessThan(0.075);
			expect(triangles(coin)).toBeLessThan(300);
			// One colour, from the caller's material.
			expect(coin.getAttribute('color')).toBeUndefined();
		}
		expect(triangles(coinGeometry(0.26))).toBeGreaterThan(triangles(coinGeometry(0.13)));
	});

	it('sews a sack no wider than its radius, so a full pouch stays a pack', () => {
		const size = boxOf(sackGeometry(0.22)).getSize(new Vector3());
		expect(size.x).toBeLessThan(0.22 * 2 * 1.12);
		expect(size.z).toBeLessThan(0.22 * 2 * 1.12);
		expect(triangles(sackGeometry(0.22))).toBeLessThan(700);
	});

	it('piles a cairn about 1.1 m high on the ground', () => {
		const box = boxOf(cairnGeometry());
		expect(box.max.y).toBeGreaterThan(1);
		expect(box.max.y).toBeLessThan(1.25);
		expect(triangles(cairnGeometry())).toBeLessThan(1000);
	});

	it('lays a stranger low, so their grave is not taken for an heir\'s cairn', () => {
		const box = boxOf(graveGeometry());
		expect(box.max.y).toBeLessThan(0.85);
		expect(box.max.x - box.min.x).toBeGreaterThan(1.4);
		expect(triangles(graveGeometry())).toBeLessThan(1700);
	});

	it('forges the blade point down from its guard', () => {
		const { steel, gold, grip } = bladeGeometry();
		expect(boxOf(steel).min.y).toBeCloseTo(-0.895, 3);
		expect(boxOf(gold).max.y).toBeGreaterThan(boxOf(grip).max.y);
	});

	it('burns a bolt as wide as it hurts, its flames all behind it', () => {
		const flame = flameGeometry();
		const box = boxOf(flame);
		for (const side of [box.max.x, -box.min.x, box.max.y, -box.min.y, box.max.z]) {
			expect(side).toBeGreaterThan(0.88);
			expect(side).toBeLessThan(1.08);
		}
		expect(box.min.z).toBeLessThan(-2);
		expect(triangles(flame)).toBeLessThan(400);
	});

	it('keeps the crest, its bar, the iron and the stars to the size of what they replaced', () => {
		const size = (g: BufferGeometry) => boxOf(g).getSize(new Vector3());
		expect(size(crestGeometry()).x).toBeCloseTo(0.74, 1);
		expect(size(crestBarGeometry()).x).toBeLessThan(size(crestGeometry()).x);
		expect(size(bridgeIronGeometry()).x).toBeCloseTo(0.93, 1);
		expect(size(dizzyStarGeometry()).x).toBeLessThan(0.21);
		for (const g of [crestGeometry(), crestBarGeometry(), bridgeIronGeometry(), dizzyStarGeometry()]) {
			expect(triangles(g)).toBeLessThan(500);
			expect(g.getAttribute('color')).toBeUndefined();
		}
	});

	it('breaks each material into three shards, the same every time', () => {
		for (const kind of ['pot', 'crate', 'stone', 'bone'] as ShardKind[]) {
			const shards = shardGeometries(kind);
			// juice/ picks one of three with the room's own dice.
			expect(shards).toHaveLength(3);
			shards.forEach((g, i) => {
				const size = boxOf(g).getSize(new Vector3());
				expect(Math.max(size.x, size.y, size.z)).toBeLessThan(1.5);
				expect(triangles(g)).toBeLessThan(60);
				expect(Array.from(g.getAttribute('position').array)).toEqual(Array.from(shardGeometries(kind)[i]!.getAttribute('position').array));
			});
		}
	});
});
