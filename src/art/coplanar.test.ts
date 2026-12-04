import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { findCoplanar } from './coplanar';

const box = (name: string, w: number, h: number, d: number, at: [number, number, number]) => {
	const m = new Mesh(new BoxGeometry(w, h, d), new MeshStandardMaterial());
	m.name = name;
	m.position.set(...at);
	return m;
};
/** The game camera: from the south and above, looking north and down. */
const views = [new Vector3(0, -1, -1)];

describe('findCoplanar (#442)', () => {
	it('finds two pieces whose fronts share a plane, with the overlap', () => {
		const g = new Group();
		g.add(box('wall', 2, 1, 0.5, [0, 0.5, 0]), box('post', 0.2, 1, 0.5, [0.9, 0.5, 0]));
		const found = findCoplanar(g, { views });
		expect(found).toHaveLength(1);
		expect(found[0]).toMatchObject({ a: 'wall', b: 'post', self: false, normal: [0, 0, 1] });
		// 0.2 m by 1 m in front, and 0.2 m by 0.5 m on top.
		expect(found[0]!.cm2).toBeCloseTo(3000, 0);
	});

	it('lets a piece that stands a centimetre clear go', () => {
		const g = new Group();
		g.add(box('wall', 2, 1, 0.5, [0, 0.5, 0]), box('post', 0.2, 1, 0.52, [0.9, 0.5, 0]));
		expect(findCoplanar(g, { views }).filter((f) => f.normal[2] === 1)).toEqual([]);
	});

	it('ignores faces turned from the camera, and with occlusion, faces something covers', () => {
		const g = new Group();
		// Two boxes half overlapping: front, back, top and bottom each share 0.5 m by 1 m or 0.5 m.
		g.add(box('a', 1, 1, 0.5, [0, 0.5, 0]), box('b', 1, 1, 0.5, [0.5, 0.5, 0]));
		expect(findCoplanar(g)[0]!.cm2).toBeCloseTo(15000, 0);
		// From the south and above, only the front and top are drawn.
		expect(findCoplanar(g, { views })[0]!.cm2).toBeCloseTo(7500, 0);
		// A wall in front and a roof over them, and nothing of the pair shows.
		g.add(box('wall', 3, 3, 0.1, [0, 1, 1]), box('roof', 3, 0.1, 3, [0, 3, 0]));
		expect(findCoplanar(g, { views, occlusion: true }).filter((f) => f.a === 'a' || f.b === 'a')).toEqual([]);
	});
});
