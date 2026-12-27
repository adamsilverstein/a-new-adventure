import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { AlarmMarks } from './alarm-view';

it('shows the "!" for three quarters of a second and no longer (#615)', () => {
	const marks = new AlarmMarks();
	const camera = new PerspectiveCamera();
	marks.show('a');
	const up = () => marks.group.children.some((m) => m.visible);
	let t = 0;
	const until = (seconds: number) => {
		for (; t < seconds - 1e-9; t += 1 / 60) marks.update(1 / 60, camera, () => ({ x: 0, y: 2, z: 0 }));
	};
	until(0.7);
	expect(up()).toBe(true);
	until(0.8);
	expect(up()).toBe(false);
	expect(marks.since('a')).toBe(-1);
});
