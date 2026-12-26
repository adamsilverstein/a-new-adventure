import { Rng } from '@core/rng';
import { Color, type InstancedBufferGeometry, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Clippings } from './clippings';
import { type FieldLayout, finish, groundField, pathLines } from './field';
import { grass, GRASS_SHARE } from './grass';
import { layGround, livingGround } from './ground';
import { stream, streamMap, type StreamLayout } from './stream';
import { Trample } from './trample';

const exit = (x: number, z: number, side: number): FieldLayout['exits'][number] => ({ x, z, door: { x: x + side * 1.5, z }, use: 1 });
const layout: FieldLayout = {
	w: 20,
	d: 16,
	seed: 7,
	exits: [exit(-8.5, 0, -1), exit(8.5, 0, 1)],
	solids: [{ x: 0, z: 0, w: 3, d: 5 }],
	trees: [{ x: -4, z: 5, w: 1.4, d: 1.4 }],
	holes: [{ x: 5, z: -6, w: 4, d: 2 }],
	clear: [{ x: 3, z: 5, r: 0.75 }],
	wet: true,
};

const places = (m: Mesh): [number, number][] => {
	const a = (m.geometry as InstancedBufferGeometry).getAttribute('place');
	return Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i)]);
};
const meadow = (l: FieldLayout = layout) => {
	const field = groundField(l);
	const trample = new Trample(l.w, l.d);
	const plants = grass({ field, look: 'river', trample });
	plants.grow();
	return { field, trample, plants };
};

describe('ground field', () => {
	it('is the same every visit, and another seed is another ground', () => {
		expect(groundField(layout).wear).toEqual(groundField(layout).wear);
		expect(groundField({ ...layout, seed: 8 }).wear).not.toEqual(groundField(layout).wear);
	});

	it('wears a way from every exit out through its door', () => {
		const f = groundField(layout);
		for (const e of layout.exits) {
			expect(f.at('wear', e.x, e.z)).toBeGreaterThan(0.6);
			expect(f.at('wear', e.door.x, e.door.z)).toBeGreaterThan(0.6);
		}
	});

	it('takes paths round what blocks them', () => {
		for (const { points } of pathLines(layout)) for (const p of points) expect(Math.abs(p.x) < 1.4 && Math.abs(p.z) < 2.4).toBe(false);
	});

	it('wets the bank and shades the foot of a tree', () => {
		const f = groundField(layout);
		expect(f.at('mud', 5, -4.9)).toBeGreaterThan(0.6);
		expect(f.at('mud', -8, -6)).toBe(0);
		expect(f.at('shade', -4, 5)).toBeGreaterThan(0.6);
	});
});

describe('living ground', () => {
	const f = groundField(layout);
	const mesh = livingGround(finish(layGround({ field: f, look: 'river', holes: layout.holes!, sills: [{ x: 10.5, z: 0, w: 1, d: 2 }] })));
	const pos = mesh.geometry.getAttribute('position');

	it('is flat at floor height, so rings and marks lie on it', () => {
		for (let i = 0; i < pos.count; i++) if (pos.getY(i) !== 0) expect(pos.getY(i)).toBe(-0.5);
	});

	it('covers the room and its sills once, less the holes, with no facet folded over', () => {
		let area = 0;
		for (let i = 0; i < pos.count; i += 3) {
			if ([0, 1, 2].some((k) => pos.getY(i + k) !== 0)) continue;
			const one = ((pos.getX(i + 1) - pos.getX(i)) * (pos.getZ(i + 2) - pos.getZ(i)) - (pos.getX(i + 2) - pos.getX(i)) * (pos.getZ(i + 1) - pos.getZ(i))) / -2;
			expect(one).toBeGreaterThan(0);
			area += one;
		}
		expect(area).toBeCloseTo(20 * 16 - 8 + 2, 2);
	});
});

describe('grass', () => {
	it('stays off paths, holes, blocks, doorways and props', () => {
		const { field, plants } = meadow();
		expect(plants.count).toBeGreaterThan(300);
		for (const m of plants.group.children as Mesh[]) {
			if (m.name !== 'living:tuft') continue;
			for (const [x, z] of places(m)) {
				expect(field.at('wear', x, z)).toBeLessThan(0.6);
				for (const r of [...layout.solids, ...layout.holes!]) expect(Math.abs(x - r.x) < r.w / 2 && Math.abs(z - r.z) < r.d / 2).toBe(false);
				expect(Math.hypot(x - 3, z - 5)).toBeGreaterThan(0.75);
			}
		}
	});

	it('grows a little at a time into the same meadow', () => {
		const { field, trample, plants } = meadow();
		const slow = grass({ field, look: 'river', trample });
		slow.setShare(0.5);
		expect(slow.grow(0)).toBe(false);
		expect(slow.count).toBe(0);
		while (!slow.grow(0));
		expect(slow.count).toBe(plants.count);
		const drawn = (slow.group.children as Mesh[]).reduce((n, m) => n + (m.geometry as InstancedBufferGeometry).instanceCount, 0);
		expect(drawn).toBeLessThan(slow.count * 0.55);
		slow.setShare(1);
		(slow.group.children as Mesh[]).forEach((m, i) => expect(places(m)).toEqual(places(plants.group.children[i] as Mesh)));
	});

	it('thins with the quality step and comes back', () => {
		const { plants } = meadow();
		const drawn = () => (plants.group.children as Mesh[]).reduce((n, m) => n + (m.geometry as InstancedBufferGeometry).instanceCount, 0);
		plants.setShare(GRASS_SHARE.at(-1)!);
		expect(drawn()).toBeLessThan(plants.count * 0.4);
		plants.setShare(1);
		expect(drawn()).toBe(plants.count);
	});
});

describe('trample', () => {
	const run = (t: Trample, seconds: number) => {
		for (let i = 0; i < seconds * 60; i++) t.update(1 / 60);
	};

	it('parts round a body and springs back', () => {
		const t = new Trample(10, 10);
		t.part(0, 0, 1, 1);
		t.update(1 / 60);
		expect(t.moving).toBeGreaterThan(0);
		run(t, 4);
		expect(t.moving).toBe(0);
		const d = t.texture.image.data as Uint8Array;
		for (let i = 0; i < d.length; i += 4) expect([d[i], d[i + 1], d[i + 2], d[i + 3]]).toEqual([127, 127, 0, 255]);
	});

	it('keeps cut grass cut, and reports each cell once', () => {
		const t = new Trample(10, 10);
		let first = 0;
		t.cut(0, 0, 1, 0.25, () => first++);
		expect(first).toBeGreaterThan(20);
		t.cut(0, 0, 1, 0.25, () => expect.fail('cut twice'));
		run(t, 4);
		expect(t.standing(0, 0)).toBe(0.25);
		expect(t.standing(3, 0)).toBe(1);
	});

	it('mows only the fan a swing covers', () => {
		const t = new Trample(10, 10);
		t.cut(0, 0, 1.5, 0.2, undefined, { x: 1, z: 0, half: 1.3 });
		expect(t.standing(1, 0)).toBeCloseTo(0.2);
		expect(t.standing(0.5, 1)).toBeCloseTo(0.2);
		expect(t.standing(-1, 0)).toBe(1);
		// Clearing room for a pouch is not mowing, and leaves no mark on the floor.
		const marked = () => (t.mown.image.data as Uint8Array).reduce((n, v) => n + (v ? 1 : 0), 0);
		const before = marked();
		expect(before).toBeGreaterThan(20);
		t.cut(-3, 0, 1, 0.06);
		expect(marked()).toBe(before);
	});

	it('keeps a dash trail open for a second or two, then closes it', () => {
		const t = new Trample(10, 10);
		t.trail(0, 0, 0.75, 1, 0);
		const lean = (z: number) => t.texture.image.data![(Math.round((z + 5) / 0.25) * t.cols + 20) * 4 + 1]! - 127;
		run(t, 0.8);
		expect(lean(0.25)).toBeGreaterThan(8);
		expect(lean(-0.25)).toBeLessThan(-8);
		run(t, 2.5);
		expect(t.moving).toBe(0);
	});

	it('keeps the whole length of a trail made step by step', () => {
		const t = new Trample(10, 10);
		for (let x = -2; x <= 2; x += 0.1) t.trail(x, 0, 0.75, 1, 0);
		run(t, 0.5);
		const d = t.texture.image.data as Uint8Array;
		for (const x of [-1.5, 0, 1.5]) {
			const k = (20 * t.cols + Math.round((x + 5) / 0.25)) * 4;
			expect((d[k]! - 127) / 90, `lean at ${x}`).toBeGreaterThan(0.35);
		}
	});

	it('takes grass from under a warning however hard it is pushed about, and gives it back', () => {
		const t = new Trample(10, 10);
		for (let i = 0; i < 30; i++) {
			t.clear(0, 0, 2);
			t.part(0, 0, 1, 1, 1, 0);
			t.update(1 / 60);
		}
		expect(t.cleared(0, 0)).toBe(1);
		expect(t.cleared(1.5, 0)).toBe(1);
		expect(t.cleared(3, 0)).toBe(0);
		// It was only hidden: nothing is cut.
		expect(t.standing(0, 0)).toBe(1);
		run(t, 1);
		expect(t.cleared(0, 0)).toBe(0);
		expect(t.hiddenCells).toBe(0);
	});

	it('ignores what happens outside the room', () => {
		const t = new Trample(10, 10);
		t.part(40, 40, 2, 1);
		expect(t.moving).toBe(0);
		expect(t.standing(40, 0)).toBe(0);
	});
});

describe('clippings', () => {
	it('settle and go, and never outgrow their pool', () => {
		const c = new Clippings(new Rng(1));
		for (let i = 0; i < 500; i++) c.throw(0, 0, 1, 0, new Color(0x80a040));
		expect(c.count).toBeLessThanOrEqual(c.mesh.instanceMatrix.count);
		for (let i = 0; i < 120; i++) c.update(1 / 60);
		expect(c.count).toBe(0);
		expect(c.mesh.visible).toBe(false);
	});

	it('draw one blade at no size as a room opens, so the first cut builds no shader', () => {
		const c = new Clippings(new Rng(1));
		c.clear();
		c.update(1 / 60);
		expect([c.mesh.visible, c.mesh.count, c.count]).toEqual([true, 1, 0]);
		expect(Math.max(...c.mesh.instanceMatrix.array.slice(0, 12).map(Math.abs))).toBe(0);
		for (let i = 0; i < 10; i++) c.update(1 / 60);
		expect([c.mesh.visible, c.mesh.count]).toEqual([false, 0]);
	});

	it('stop in the air when motion is reduced, and fly again after', () => {
		const c = new Clippings(new Rng(1));
		const toss = () => c.throw(0, 0, 1, 0, new Color(0x80a040));
		toss();
		c.setStill(true);
		expect(c.count).toBe(0);
		toss();
		expect(c.count).toBe(0);
		c.setStill(false);
		toss();
		expect(c.count).toBe(1);
	});
});

describe('stream', () => {
	// A channel along x that meets one along z at its east end, with a post and a stone in it.
	const river: StreamLayout = {
		w: 20,
		d: 16,
		water: [{ x: -2, z: 0, w: 12, d: 3, along: 'x' }, { x: 5.5, z: 0, w: 3, d: 12, along: 'z' }],
		banks: [{ x0: -8, x1: 4, z0: -1.5, z1: -1.5 }, { x0: -8, x1: 4, z0: 1.5, z1: 1.5 }],
		posts: [{ x: -4, z: 0, w: 0.5, d: 0.5 }],
		stones: [{ x: 0, z: 0, r: 0.2 }],
	};
	const at = (x: number, z: number) => {
		const { data, nx } = streamMap(river);
		const k = (Math.floor((z + 8) / 0.2) * nx + Math.floor((x + 10) / 0.2)) * 4;
		return { off: data[k]! / 255, turn: data[k + 1]! / 255 };
	};

	it('measures from banks, posts and stones', () => {
		const metres = (x: number, z: number) => at(x, z).off * 1.5;
		expect(metres(-6.1, 1.1)).toBeCloseTo(0.4, 1);
		expect(metres(-4.1, 0.5)).toBeCloseTo(0.25, 1);
		expect(metres(0.1, 0.5)).toBeCloseTo(0.31, 1);
		expect(metres(-1.9, 0.1)).toBeCloseTo(1.4, 1);
		expect(at(5.5, 5).off).toBe(1);
	});

	it('turns the current gradually where channels meet', () => {
		expect(at(-6, 0).turn).toBe(0);
		expect(at(5.5, 5).turn).toBe(1);
		expect(at(4.1, 0.1).turn).toBeGreaterThan(0);
		expect(at(4.1, 0.1).turn).toBeLessThan(1);
	});

	it('knows wet from dry', () => {
		const s = stream(river);
		expect(s.wet(-6, 1)).toBe(true);
		expect(s.wet(-6, 2)).toBe(false);
		s.touch(-6, 2);
		s.dispose();
	});
});
