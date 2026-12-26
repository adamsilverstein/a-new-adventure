import { Scene } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createLights } from '../lighting';
import { airMood, type AirRoom, airTime, enterAir, FLAME, holdAir, stepAir } from './air';
import { ATMOSPHERE } from './atmosphere';
import { moodFor } from './moods';

const room = (over: Partial<AirRoom> = {}): AirRoom => ({ place: 'village', distance: 0, halfWidth: 10, halfDepth: 8, glows: [], ...over });
const bridge = room({ place: 'river', distance: 1, glows: [{ x: 1, y: 2, z: 3, reach: 5, color: FLAME, strength: 2 }] });

describe('air (#573)', () => {
	afterEach(() => holdAir(false));

	it('eases from one room to the next instead of jumping, and gets there', () => {
		const scene = new Scene();
		createLights(scene);
		enterAir(room(), true);
		stepAir(scene, 0.016);
		const home = airMood().contrast + airMood().saturation;
		enterAir(bridge);
		stepAir(scene, 0.016);
		expect(Math.abs(airMood().contrast + airMood().saturation - home)).toBeLessThan(0.02);
		for (let i = 0; i < 120; i++) stepAir(scene, 0.016);
		expect(airMood()).toBe(moodFor('river', 1));
		expect(stepAir(scene, 0.016)).toBe(false);
	});

	it('lights only the lamps of the room the heir is in', () => {
		const scene = new Scene();
		createLights(scene);
		enterAir(bridge, true);
		stepAir(scene, 0.016);
		expect(ATMOSPHERE.atmGlowPos.value.map((g) => g.w)).toEqual([5, 0, 0, 0, 0, 0, 0, 0]);
		enterAir(room(), true);
		stepAir(scene, 0.016);
		expect(ATMOSPHERE.atmGlowPos.value.every((g) => g.w === 0)).toBe(true);
	});

	it('holds mist, leaf light and flames still under reduced motion', () => {
		const scene = new Scene();
		createLights(scene);
		holdAir(true);
		enterAir(bridge, true);
		stepAir(scene, 0.016);
		const at = airTime();
		const flame = ATMOSPHERE.atmGlowColor.value[0]!.getHex();
		for (let i = 0; i < 30; i++) stepAir(scene, 0.05);
		expect(airTime()).toBe(at);
		expect(ATMOSPHERE.atmGlowColor.value[0]!.getHex()).toBe(flame);
	});

	it('keeps mist off the doorways of the room the heir is in, and forgets the last room\'s', () => {
		const scene = new Scene();
		createLights(scene);
		enterAir({ ...bridge, doors: [{ x: 3, z: -8 }, { x: -9, z: 0 }] }, true);
		expect(ATMOSPHERE.atmDoors.value.slice(0, 3).map((d) => d.x)).toEqual([3, -9, 1e4]);
		enterAir(room(), true);
		expect(ATMOSPHERE.atmDoors.value.every((d) => d.x === 1e4)).toBe(true);
	});

	it('draws enemy outlines brighter the duller the place', () => {
		const scene = new Scene();
		createLights(scene);
		enterAir(room(), true);
		stepAir(scene, 0.016);
		const home = ATMOSPHERE.atmInk.value;
		enterAir(bridge, true);
		stepAir(scene, 0.016);
		expect(ATMOSPHERE.atmInk.value).toBeGreaterThan(home + 0.2);
	});
});
