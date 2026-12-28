import { Scene } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { createLights } from '../lighting';
import { airDim, airMood, airRains, type AirRoom, airTime, dimAir, enterAir, FLAME, holdAir, stepAir, stepDim } from './air';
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

	it('rains out of doors in a rainy life, and never under a roof (#804)', () => {
		const wet = (over: Partial<AirRoom>) => {
			const scene = new Scene();
			createLights(scene);
			enterAir(room({ hour: 'rain', ...over }), true);
			stepAir(scene, 0.016);
			return [airRains(), ATMOSPHERE.atmWet.value];
		};
		expect(wet({})).toEqual([true, 1]);
		expect(wet({ place: 'indoors' })).toEqual([false, 0]);
		expect(wet({ hour: 'moon' })).toEqual([false, 0]);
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

	describe('darkening a room', () => {
		const glade = room({ place: 'forest', distance: 0.5 });
		const light = () => airMood().ramp.reduce((sum, c) => sum + c.r + c.g + c.b, 0);
		const enter = (scene: Scene, to = glade, atOnce = true) => {
			enterAir(to, atOnce);
			stepAir(scene, 0.016);
		};
		const play = (scene: Scene, seconds: number, speed = 1) => {
			for (let i = 0; i < seconds * 50; i++) {
				stepDim(0.02 * speed);
				stepAir(scene, 0.02);
			}
		};
		const sceneWithLights = () => {
			const scene = new Scene();
			createLights(scene);
			return scene;
		};

		it('goes dark over the time given, and comes back', () => {
			const scene = sceneWithLights();
			enter(scene);
			const own = light();
			dimAir(2);
			play(scene, 0.5);
			expect(light()).toBeLessThan(own);
			const half = light();
			play(scene, 0.6);
			expect(airDim()).toBe(1);
			expect(light()).toBeLessThan(half);
			expect(light()).toBeGreaterThan(own * 0.4);
			dimAir(0, 0.5);
			play(scene, 0.6);
			expect(airMood()).toEqual(moodFor('forest', 0.5));
			expect(stepAir(scene, 0.016)).toBe(false);
		});

		it('takes the light out of the darkest room there is, and its lane of light', () => {
			const scene = sceneWithLights();
			enter(scene, bridge);
			const own = { light: light(), lane: airMood().laneStrength };
			dimAir(1, 0);
			play(scene, 0.1);
			expect(light()).toBeLessThan(own.light * 0.9);
			expect(airMood().laneStrength).toBeLessThan(own.lane * 0.5);
		});

		it('holds in a pause and slows with the game', () => {
			const scene = sceneWithLights();
			enter(scene);
			dimAir(1);
			play(scene, 0.4);
			const at = airDim();
			play(scene, 2, 0);
			expect(airDim()).toBe(at);
			play(scene, 1, 0.25);
			expect(airDim()).toBeGreaterThan(at);
			expect(airDim()).toBeLessThan(1);
		});

		it('leaves the sun and the pattern of shade where they were', () => {
			const scene = sceneWithLights();
			enter(scene);
			const sun = ATMOSPHERE.atmSun.value.clone();
			const { x, w } = ATMOSPHERE.atmGobo.value;
			dimAir(1, 0);
			play(scene, 0.1);
			expect(ATMOSPHERE.atmSun.value).toEqual(sun);
			expect(ATMOSPHERE.atmGobo.value).toMatchObject({ x, w });
		});

		it('ends when the heir enters a room, without a jump', () => {
			const scene = sceneWithLights();
			enter(scene);
			dimAir(1, 0);
			play(scene, 0.1);
			const dark = light();
			enter(scene, room(), false);
			expect(airDim()).toBe(0);
			expect(Math.abs(light() - dark)).toBeLessThan(0.05);
			play(scene, 1.5);
			expect(airMood()).toBe(moodFor('village', 0));
		});
	});
});
