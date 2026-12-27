import { describe, expect, it } from 'vitest';
import { EventBus } from '@core/bus';
import type { GameEvents } from '@core/events';
import { DEFAULT_BINDINGS, STICK_DEADZONE } from '@core/input/bindings';
import { Input } from '@core/input/input';
import { clickWithoutPointer, controlsShown, cooldownLeft, FieldTaps, Holds, inPlay, inReach, inStickZone, knobOffset, restShown, Stick, stickRadius, stickVector, tapPasses, type PlayState } from './model';

describe('stickVector', () => {
	it('gives nothing inside the dead zone, the pad stick\'s own', () => {
		expect(stickVector(0, 0, 50)).toEqual({ x: 0, y: 0 });
		expect(stickVector(50 * STICK_DEADZONE, 0, 50)).toEqual({ x: 0, y: 0 });
		expect(stickVector(6, -6, 50)).toEqual({ x: 0, y: 0 });
	});

	it('gives the raw tilt past the dead zone, as a pad does, not one rescaled from its edge', () => {
		const just = stickVector(50 * STICK_DEADZONE + 1, 0, 50);
		expect(just.x).toBeCloseTo(STICK_DEADZONE + 0.02);
		expect(stickVector(25, 0, 50)).toEqual({ x: 0.5, y: 0 });
		expect(stickVector(0, -40, 50)).toEqual({ x: 0, y: -0.8 });
	});

	it('is length 1 at the rim and beyond, in the thumb\'s direction', () => {
		expect(stickVector(50, 0, 50)).toEqual({ x: 1, y: 0 });
		const far = stickVector(300, -400, 50);
		expect(far.x).toBeCloseTo(0.6);
		expect(far.y).toBeCloseTo(-0.8);
		expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
	});

	it('keeps screen-up as negative y', () => {
		expect(stickVector(0, -50, 50).y).toBe(-1);
	});
});

describe('the stick on screen', () => {
	it('has a reach that grows with the screen between 40 and 64 px', () => {
		expect(stickRadius(320, 200)).toBe(40);
		expect(stickRadius(667, 375)).toBeCloseTo(48.75);
		expect(stickRadius(844, 390)).toBeCloseTo(50.7);
		expect(stickRadius(1180, 820)).toBe(64);
	});

	it('keeps the knob under the thumb, held at the rim', () => {
		expect(knobOffset(10, -20, 50)).toEqual({ x: 10, y: -20 });
		const held = knobOffset(0, 200, 50);
		expect(held.x).toBeCloseTo(0);
		expect(held.y).toBeCloseTo(50);
	});

	it('starts in the left half only', () => {
		expect(inStickZone(0, 844)).toBe(true);
		expect(inStickZone(421, 844)).toBe(true);
		expect(inStickZone(422, 844)).toBe(false);
		expect(inStickZone(800, 844)).toBe(false);
	});
});

describe('Stick', () => {
	it('floats: the base is where the thumb landed, and the axis is measured from there', () => {
		const stick = new Stick();
		expect(stick.begin(3, { x: 120, y: 300 }, 50)).toBe(true);
		expect(stick.base).toEqual({ x: 120, y: 300 });
		expect(stick.axis).toEqual({ x: 0, y: 0 });
		expect(stick.move(3, 145, 300)).toEqual({ x: 0.5, y: 0 });
		expect(stick.move(3, 120, 200)).toEqual({ x: 0, y: -1 });
		expect(stick.knob).toEqual({ x: 0, y: -50 });
	});

	it('belongs to the finger that started it', () => {
		const stick = new Stick();
		stick.begin(3, { x: 100, y: 100 }, 50);
		expect(stick.begin(4, { x: 200, y: 200 }, 50), 'a second finger does not move the base').toBe(false);
		expect(stick.base).toEqual({ x: 100, y: 100 });
		expect(stick.move(4, 300, 100), 'nor steer').toBeNull();
		expect(stick.end(4), 'nor let go').toBe(false);
		expect(stick.id).toBe(3);
		expect(stick.move(3, 150, 100)).toEqual({ x: 1, y: 0 });
	});

	it('lets go when its finger lifts, and a new finger can start it elsewhere', () => {
		const stick = new Stick();
		stick.begin(3, { x: 100, y: 100 }, 50);
		stick.move(3, 150, 100);
		expect(stick.end(3)).toBe(true);
		expect(stick.id).toBeNull();
		expect(stick.axis).toEqual({ x: 0, y: 0 });
		expect(stick.end(3), 'only once').toBe(false);
		expect(stick.begin(7, { x: 40, y: 250 }, 50)).toBe(true);
		expect(stick.base).toEqual({ x: 40, y: 250 });
	});

	it('lets go of whoever has it when asked with no finger named', () => {
		const stick = new Stick();
		expect(stick.end()).toBe(false);
		stick.begin(3, { x: 100, y: 100 }, 50);
		expect(stick.end()).toBe(true);
		expect(stick.id).toBeNull();
	});
});

describe('Holds', () => {
	function recorder() {
		const calls: string[] = [];
		const holds = new Holds({
			press: (action, id) => calls.push(`press ${action} ${id}`),
			release: (action, id) => calls.push(`release ${action} ${id}`),
		});
		return { calls, holds };
	}

	it('passes each finger on with its pointer id', () => {
		const { calls, holds } = recorder();
		holds.press('attack', 1);
		holds.press('dash', 2);
		expect(holds.held('attack')).toBe(true);
		holds.release('attack', 1);
		expect(calls).toEqual(['press attack 1', 'press dash 2', 'release attack 1']);
		expect(holds.held('attack')).toBe(false);
		expect(holds.held('dash')).toBe(true);
	});

	it("passes on when the finger landed, so a slow frame doesn't change the rhythm of presses (#645)", () => {
		const times: (number | undefined)[] = [];
		new Holds({ press: (_action, _id, at) => times.push(at), release: () => {} }).press('attack', 1, 1234);
		expect(times).toEqual([1234]);
	});

	it('releases a finger once, however many of pointerup, pointercancel and lostpointercapture arrive', () => {
		const { calls, holds } = recorder();
		holds.press('attack', 1);
		holds.release('attack', 1);
		holds.release('attack', 1);
		holds.release('attack', 1);
		expect(calls).toEqual(['press attack 1', 'release attack 1']);
	});

	it('ignores a release for a finger that never pressed, and a second press from the same finger', () => {
		const { calls, holds } = recorder();
		holds.release('attack', 9);
		holds.press('attack', 1);
		holds.press('attack', 1);
		expect(calls).toEqual(['press attack 1']);
	});

	it('keeps a button held until both fingers on it lift', () => {
		const { holds } = recorder();
		holds.press('attack', 1);
		holds.press('attack', 2);
		holds.release('attack', 1);
		expect(holds.held('attack')).toBe(true);
		holds.release('attack', 2);
		expect(holds.held('attack')).toBe(false);
	});

	it('drops one button or all of them', () => {
		const { calls, holds } = recorder();
		holds.press('interact', 1);
		holds.press('attack', 2);
		holds.press('attack', 3);
		calls.length = 0;
		holds.drop('interact');
		expect(calls).toEqual(['release interact 1']);
		expect(holds.held('attack')).toBe(true);
		holds.drop();
		expect(calls).toEqual(['release interact 1', 'release attack 2', 'release attack 3']);
		expect(holds.held('attack')).toBe(false);
		// The late pointerup of a dropped finger is not a second release.
		holds.release('attack', 2);
		expect(calls).toHaveLength(3);
	});

	// Through the real Input: the stick and buttons together, as two or three fingers give them.
	describe('with Input', () => {
		function rig() {
			const input = new Input(structuredClone(DEFAULT_BINDINGS), new EventBus<GameEvents>());
			const step = () => {
				input.poll();
				const read = { attack: input.pressed('attack'), dash: input.pressed('dash'), move: input.move() };
				input.nextStep();
				return read;
			};
			return { input, holds: new Holds(input.touch), stick: new Stick(), step };
		}

		it('walks while swinging: the stick finger and the Attack finger do not disturb each other', () => {
			const { input, holds, stick, step } = rig();
			stick.begin(1, { x: 100, y: 300 }, 50);
			const axis = stick.move(1, 150, 300)!;
			input.touch.move(axis.x, axis.y);
			holds.press('attack', 2);
			expect(step()).toMatchObject({ attack: true, move: { x: 1, y: 0 } });
			holds.release('attack', 2);
			expect(step()).toMatchObject({ attack: false, move: { x: 1, y: 0 } });
			// A second swing with the thumb still on the stick.
			holds.press('attack', 2);
			expect(step()).toMatchObject({ attack: true, move: { x: 1, y: 0 } });
		});

		it('gives Dash then Attack as two presses with three fingers down, the dash strike\'s input', () => {
			const { input, holds, stick, step } = rig();
			stick.begin(1, { x: 100, y: 300 }, 50);
			const axis = stick.move(1, 100, 250)!;
			input.touch.move(axis.x, axis.y);
			holds.press('dash', 2);
			expect(step()).toMatchObject({ dash: true, attack: false });
			holds.press('attack', 3);
			expect(step()).toMatchObject({ dash: false, attack: true, move: { x: 0, y: -1 } });
			expect(input.held('dash')).toBe(true);
			expect(input.held('attack')).toBe(true);
		});

		it('a second finger on a held button is not a new press, and the first lifting does not release it', () => {
			const { input, holds, step } = rig();
			holds.press('attack', 2);
			expect(step().attack).toBe(true);
			holds.press('attack', 3);
			expect(step().attack).toBe(false);
			holds.release('attack', 2);
			step();
			expect(input.held('attack')).toBe(true);
			holds.release('attack', 3);
			step();
			expect(input.held('attack')).toBe(false);
		});

		it('drop releases what the game holds', () => {
			const { input, holds, step } = rig();
			holds.press('attack', 2);
			holds.press('dash', 3);
			step();
			holds.drop();
			step();
			expect(input.held('attack')).toBe(false);
			expect(input.held('dash')).toBe(false);
		});
	});
});

describe('inReach', () => {
	const spot = (x: number, z: number, radius: number, enabled = true) => ({ position: () => ({ x, z }), radius, enabled: () => enabled });

	it('is true inside an enabled interactable\'s radius, edge included', () => {
		expect(inReach([spot(0, 0, 1.5)], { x: 1, z: 1 })).toBe(true);
		expect(inReach([spot(0, 0, 1.5)], { x: 1.5, z: 0 })).toBe(true);
	});

	it('is false out of reach, with nothing there, and for one that is not enabled', () => {
		expect(inReach([spot(0, 0, 1.5)], { x: 2, z: 0 })).toBe(false);
		expect(inReach([], { x: 0, z: 0 })).toBe(false);
		expect(inReach([spot(0, 0, 1.5, false)], { x: 0, z: 0 })).toBe(false);
	});

	it('is true when any one of several is in reach', () => {
		expect(inReach([spot(10, 10, 1), spot(0, 0, 1.5, false), spot(1, 0, 1.2)], { x: 0, z: 0 })).toBe(true);
	});
});

describe('cooldownLeft', () => {
	it('runs from 1 just after the cast to 0 when ready', () => {
		expect(cooldownLeft(10, 14, 4)).toBe(1);
		expect(cooldownLeft(12, 14, 4)).toBe(0.5);
		expect(cooldownLeft(14, 14, 4)).toBe(0);
		expect(cooldownLeft(20, 14, 4)).toBe(0);
	});

	it('is ready with no cast yet', () => {
		expect(cooldownLeft(0, 0, 0)).toBe(0);
	});
});

describe('when the controls show', () => {
	const play: PlayState = { paused: false, card: false, cinematic: false, controllable: true };

	it('shows them on touch in play', () => {
		expect(controlsShown('touch', play)).toBe(true);
	});

	it('never on keyboard or gamepad', () => {
		expect(controlsShown('keyboard', play)).toBe(false);
		expect(controlsShown('gamepad', play)).toBe(false);
	});

	it.each([
		['the pause menu', { paused: true }],
		['a generation card', { card: true }],
		['a cinematic', { cinematic: true }],
		['the Continue prompt or a fallen heir', { controllable: false }],
	] as const)('hides them behind %s', (_name, change) => {
		expect(controlsShown('touch', { ...play, ...change })).toBe(false);
		expect(inPlay({ ...play, ...change })).toBe(false);
	});

	it('lets the stick start in play whatever the device, so the first touch of all can steer', () => {
		expect(inPlay(play)).toBe(true);
	});
});

describe('a tap to pass a card or a cinematic (#425)', () => {
	const play: PlayState = { paused: false, card: false, cinematic: false, controllable: true };

	it('counts while a card or a cinematic has the screen, whether or not the heir takes input', () => {
		expect(tapPasses({ ...play, card: true })).toBe(true);
		expect(tapPasses({ ...play, cinematic: true })).toBe(true);
		expect(tapPasses({ ...play, card: true, controllable: false })).toBe(true);
	});

	it('does not count in play, behind the Continue prompt, or with the menu over the card', () => {
		expect(tapPasses(play)).toBe(false);
		expect(tapPasses({ ...play, controllable: false })).toBe(false);
		expect(tapPasses({ ...play, card: true, paused: true })).toBe(false);
		expect(tapPasses({ ...play, cinematic: true, paused: true })).toBe(false);
	});

	it('takes a lift for a tap only from a finger that landed on the card', () => {
		const taps = new FieldTaps();
		// Finger 1 was down before the card came up and never landed here.
		expect(taps.lift(1)).toBe(false);
		taps.land(2);
		expect(taps.lift(2)).toBe(true);
		// One lift, one tap.
		expect(taps.lift(2)).toBe(false);
	});

	it('forgets a cancelled touch, and every finger once the card is over', () => {
		const taps = new FieldTaps();
		taps.land(1);
		taps.land(2);
		taps.forget(1);
		expect(taps.lift(1)).toBe(false);
		taps.land(3);
		taps.forget();
		expect(taps.lift(2)).toBe(false);
		expect(taps.lift(3)).toBe(false);
	});
});

describe('clickWithoutPointer', () => {
	it('takes a click with no pointer event before it for a screen reader\'s', () => {
		expect(clickWithoutPointer(5000, -Infinity)).toBe(true);
		expect(clickWithoutPointer(5000, 1000)).toBe(true);
	});

	it('leaves alone the click that follows a finger\'s pointerup', () => {
		expect(clickWithoutPointer(5000, 4990)).toBe(false);
		expect(clickWithoutPointer(5000, 5000)).toBe(false);
	});
});

describe('restShown', () => {
	it('is up with the controls until a thumb has steered, but not under one (#572)', () => {
		expect(restShown(true, false, false)).toBe(true);
		expect(restShown(true, true, false)).toBe(false);
		expect(restShown(true, false, true)).toBe(false);
		expect(restShown(false, false, false)).toBe(false);
	});
});
