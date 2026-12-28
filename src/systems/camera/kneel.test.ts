import { describe, expect, it } from 'vitest';
import type { Box } from './clear';
import { RIG } from './framing';
import { clearLook, hiddenAt, KneelView } from './kneel';

/** The stag's points as camera/ takes them, facing south. */
const stag = (x: number, z: number) => [[0, 0.6, 0], [0, 2, 0], [1.2, 0.7, 0], [-1.2, 0.7, 0], [0, 0.7, -1.4], [0, 0.6, 1.7], [0.8, 0.5, 2.8], [-0.8, 0.5, 2.8]].map(([dx, y, dz]) => ({ x: x + dx!, y: y!, z: z + dz! }));
const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
/** An 844x390 phone at a kneel: hearts and menu, family, bar and choice at the foot, stick and buttons. */
const phone = { width: 844, height: 390, boxes: [box(12, 12, 103, 86), box(751, 12, 81, 42), box(262, 318, 320, 62), box(17, 271, 102, 102), box(671, 223, 156, 150)] };
const desk = { width: 1280, height: 720, boxes: [box(12, 12, 103, 64), box(1187, 12, 81, 42), box(480, 12, 320, 90)] };

describe('clearLook (#750)', () => {
	it('has a kneeling guardian and the heir wholly in the clear from wherever the fight left the picture', () => {
		for (const screen of [phone, desk]) {
			let hiddenBefore = 0;
			for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3.5], [0, -3], [2.5, 2.5], [-2.5, -2.5]] as const) {
				for (const [fx, fz] of [[0, 0], [6, 3], [-7, 3], [-7, -4], [6, -4], [0, 5]] as const) {
					const [foe, heir, from] = [stag(0, 0), { x: dx, z: dz }, { x: fx, z: fz, distance: RIG.distance }];
					if (hiddenAt(from, foe, heir, RIG, screen)) hiddenBefore++;
					expect(hiddenAt(clearLook(from, foe, heir, RIG, screen).look, foe, heir, RIG, screen), `${dx},${dz} from ${fx},${fz}`).toBe(0);
				}
			}
			expect(hiddenBefore).toBeGreaterThan(10);
		}
	});

	it('leaves room over its head for what it says', () => {
		const [foe, heir] = [stag(0, 0), { x: 2.6, z: 1 }];
		const screen = { ...phone, head: 90 };
		const { look } = clearLook({ x: 0, z: 0, distance: RIG.distance }, foe, heir, RIG, screen);
		expect(hiddenAt(look, foe, heir, RIG, screen)).toBe(0);
	});

	it('comes no further out than it must, with the guardian well inside the picture', () => {
		const { look } = clearLook({ x: 5, z: 4, distance: 21 }, stag(0, 0), { x: 2.6, z: 1 }, RIG, desk);
		expect(look.distance).toBe(RIG.distance);
		expect(Math.hypot(look.x, look.z)).toBeLessThan(3);
	});
});

describe('KneelView (#750)', () => {
	it('lets go of an heir who walks off, and takes them back only once they are well within reach', () => {
		const bare = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 844, bottom: 390, width: 844, height: 390 }), querySelectorAll: () => [], querySelector: () => null } as unknown as HTMLElement;
		const view = new KneelView();
		const holds = (apart: number) => !!view.follow(bare, 1, { x: 0, z: 0, distance: RIG.distance }, [{ x: 0, y: 0.6, z: 0 }], { x: apart, z: 0 }, RIG);
		expect([4, 12.5, 13.5, 12.5, 11.5, 10.5].map(holds)).toEqual([true, true, false, false, false, true]);
	});
});
