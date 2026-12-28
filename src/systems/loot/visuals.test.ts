import type { PlayerHandle } from '@core/entities';
import type { Relic } from '@core/kingdom';
import type { Mesh} from 'three';
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FloatText, PouchSack, pouchScale, RelicMarker } from './visuals';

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

describe('FloatText', () => {
	afterEach(() => vi.unstubAllGlobals());

	/** Where a line 200 px wide lands on a 1000 by 600 screen when it is put `above` a body at the origin. */
	const shown = (above: number, x = 0, hud: { left: number; top: number; right: number; bottom: number }[] = [], heir: { x: number; y: number; z: number } | null = null) => {
		const made: { style: { left?: string; top?: string } }[] = [];
		const element = () => {
			const el = { style: {}, clientWidth: 1000, clientHeight: 600, offsetWidth: 200, offsetHeight: 40, setAttribute() {}, appendChild() {}, remove() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), querySelectorAll: () => hud.map((b) => ({ getBoundingClientRect: () => ({ ...b, width: b.right - b.left, height: b.bottom - b.top }) })) };
			made.push(el);
			return el;
		};
		vi.stubGlobal('document', { createElement: element });
		const camera = new PerspectiveCamera(50, 1000 / 600);
		camera.position.set(0, 0, 10);
		camera.updateMatrixWorld();
		const floats = new FloatText(element() as unknown as HTMLElement);
		floats.show('+30 from Aldric', { x, y: above, z: 0 }, true, 1.3, 1, heir);
		floats.frame(1 / 60, camera);
		// The first frame waits, unseen, for a caption that comes with it.
		expect((made.at(-1)!.style as { opacity?: string }).opacity).toBe('0');
		floats.frame(1 / 60, camera);
		const { left, top } = made.at(-1)!.style;
		return { x: parseFloat(left ?? ''), y: parseFloat(top ?? '') };
	};

	it('is over the body while there is room there', () => {
		expect(shown(3).x).toBeCloseTo(500);
	});

	it('goes beside a body at the top of the screen, on the side with more room, clear of it (#638)', () => {
		// The body is a metre to each side, here 64 px, and half the line is 100.
		expect(shown(4.6).x).toBeGreaterThanOrEqual(660);
		expect(shown(4.6, 2).x).toBeLessThanOrEqual(500 + 128 - 160);
		expect(shown(4.6).y).toBeGreaterThan(60);
	});

	it('keeps off the hearts and the generation: the other side, or under the body', () => {
		const right = { left: 600, top: 0, right: 1000, bottom: 300 };
		const left = { left: 0, top: 0, right: 400, bottom: 300 };
		expect(shown(4.6, 0, [right]).x).toBeLessThanOrEqual(340);
		const under = shown(4.6, 0, [right, left]);
		expect(under.x).toBeCloseTo(500);
		expect(under.y).toBeGreaterThan(300);
	});

	it('goes part of the way to a side when that is where the room is', () => {
		const hud = [{ left: 0, top: 0, right: 445, bottom: 600 }, { left: 720, top: 0, right: 1000, bottom: 600 }];
		expect(shown(4.6, 0, hud).x).toBeCloseTo(582, 0);
	});

	it('is not shown when every place covers the HUD, the heir or a caption', () => {
		expect(shown(4.6, 0, [{ left: 0, top: 0, right: 1000, bottom: 600 }]).x).toBeNaN();
	});

	it('is not shown when the only room left is over the heir', () => {
		// Clear but for a gap round them, wide enough for the line.
		const hud = [{ left: 0, top: 0, right: 390, bottom: 600 }, { left: 610, top: 0, right: 1000, bottom: 600 }, { left: 390, top: 430, right: 610, bottom: 600 }];
		expect(shown(4.6, 0, hud).x).toBeCloseTo(500);
		expect(shown(4.6, 0, hud, { x: 0, y: -2, z: 0 }).x).toBeCloseTo(500);
		expect(shown(4.6, 0, [...hud, { left: 390, top: 0, right: 610, bottom: 310 }], { x: 0, y: -2, z: 0 }).x).toBeNaN();
	});

	it('goes below the feet of an heir who stands under the body, or beside them both (#638)', () => {
		const sides = [{ left: 600, top: 0, right: 1000, bottom: 300 }, { left: 0, top: 0, right: 400, bottom: 300 }];
		// Their feet are at 429 px here, and half the line is 20.
		expect(shown(4.6, 0, sides, { x: 0, y: -2, z: 0 }).y).toBeGreaterThanOrEqual(449);
		expect(shown(4.6, 0, [], { x: 0, y: -2, z: 0 }).x).toBeGreaterThanOrEqual(660);
	});
});
