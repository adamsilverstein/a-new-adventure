import type { PlayerHandle } from '@core/entities';
import type { Relic } from '@core/kingdom';
import type { Mesh} from 'three';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { PouchSack, pouchScale, RelicMarker } from './visuals';

const heir = { position: new Vector3(), facing: new Vector3(0, 0, 1) } as PlayerHandle;

describe('pouchScale', () => {
	it('grows with the pouch but caps at about half a metre across (QA P4)', () => {
		expect(pouchScale(1)).toBeLessThan(pouchScale(10));
		expect(pouchScale(10)).toBeLessThan(pouchScale(40));
		expect(pouchScale(96)).toBe(1.15);
		expect(pouchScale(10_000)).toBe(1.15);
		// The sack's sphere is 0.22 m in radius.
		expect(2 * 0.22 * pouchScale(96)).toBeLessThan(0.55);
	});
});

describe('PouchSack', () => {
	it('leaves the shot while hidden for a cinematic, then comes back', () => {
		const sack = new PouchSack();
		const run = (s: number) => {
			for (let t = 0; t < s; t += 1 / 60) sack.frame(1 / 60, heir, 96);
		};
		run(1);
		expect(sack.object.visible).toBe(true);
		sack.hidden = true;
		run(1);
		expect(sack.object.visible).toBe(false);
		sack.hidden = false;
		run(1);
		expect(sack.object.visible).toBe(true);
	});
});

describe('RelicMarker', () => {
	const relic = { id: 'r', heirName: 'Bram', coins: 5, roomId: 'village', position: { x: 0, y: 0, z: 0 } } as unknown as Relic;

	it('keeps its cairn solid when the camera cuts away what stands before the heir', () => {
		const cairn = new RelicMarker(relic).object.children[0] as Mesh;
		cairn.geometry.computeBoundingSphere();
		// Over the 0.75 m the cutaway starts at (camera/cutaway.ts), so only the flag saves it.
		expect(cairn.geometry.boundingSphere!.radius).toBeGreaterThan(0.75);
		expect(cairn.userData.noCutaway).toBe(true);
	});
});
