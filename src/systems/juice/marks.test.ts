import { STROKE_ORDER } from '@art/strokes';
import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { Marks } from './marks';

const DT = 1 / 60;
const camera = new PerspectiveCamera();
const show = (m: Marks, kind: 'hit' | 'kill' = 'hit') => m.show(kind, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 1, camera);
const seen = (m: Marks) => m.group.children.filter((c) => c.visible);

describe('hit marks', () => {
	it('steps through its drawings and goes', () => {
		const m = new Marks();
		show(m);
		expect(m.showing).toEqual(['hit']);
		for (let i = 0; i < 12; i++) m.update(DT, false);
		expect(m.showing).toEqual([]);
		expect(seen(m)).toHaveLength(0);
	});

	it('stays up for the whole of a hit pause', () => {
		const m = new Marks();
		show(m);
		for (let i = 0; i < 60; i++) m.update(DT, true);
		expect(m.showing).toEqual(['hit']);
	});

	it('shrinks the marks that land with another, so a crowd stays readable', () => {
		const m = new Marks();
		for (let i = 0; i < 3; i++) show(m, 'kill');
		const [a, b, c] = seen(m).map((s) => s.scale.x);
		expect(a).toBe(1);
		expect(b!).toBeLessThan(a!);
		expect(c!).toBeLessThan(b!);
		m.update(DT, false);
		show(m);
		expect(seen(m)[3]!.scale.x).toBe(1);
	});

	it('reuses its pool under a flood, drawing under the red warnings', () => {
		const m = new Marks();
		const made = m.group.children.length;
		for (let i = 0; i < 50; i++) show(m);
		expect(m.group.children).toHaveLength(made);
		expect(m.group.children.every((c) => c.renderOrder === STROKE_ORDER)).toBe(true);
	});
});
