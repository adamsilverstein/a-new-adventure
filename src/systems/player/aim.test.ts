import { PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { MOUSE_AIM_SECONDS, MouseAim, pointerOnGround } from './aim';

describe('pointerOnGround', () => {
	const camera = new PerspectiveCamera(40, 16 / 9, 0.1, 200);
	camera.position.set(0, 13, 10);
	camera.lookAt(0, 0, 0);

	it('maps the screen centre to the look-at point', () => {
		const p = pointerOnGround(camera, { x: 0, y: 0 })!;
		expect(p.x).toBeCloseTo(0);
		expect(p.z).toBeCloseTo(0);
	});

	it('maps screen right to +x and screen up to -z (away from the camera)', () => {
		expect(pointerOnGround(camera, { x: 0.5, y: 0 })!.x).toBeGreaterThan(0);
		expect(pointerOnGround(camera, { x: 0, y: 0.5 })!.z).toBeLessThan(0);
	});

	it('returns null above the horizon', () => {
		expect(pointerOnGround(camera, { x: 0, y: 50 })).toBeNull();
	});
});

describe('MouseAim (#211)', () => {
	const parked = { x: -0.9, y: 0.9 };
	const moved = (aim: MouseAim, at: number) => {
		aim.observe({ x: 0, y: 0 }, at - 0.1, false);
		aim.observe(parked, at, false);
	};

	it('aims a key attack at the mouse just after it moves, and not once it has sat still', () => {
		const aim = new MouseAim();
		moved(aim, 10);
		expect(aim.active(10.5, 'keyboard', false)).toBe(true);
		aim.observe(parked, 10 + MOUSE_AIM_SECONDS + 0.1, false);
		expect(aim.active(10 + MOUSE_AIM_SECONDS + 0.1, 'keyboard', false)).toBe(false);
	});

	it('rule 1: a move made in a menu does not count once play resumes (the resume-click repro)', () => {
		const aim = new MouseAim();
		aim.observe({ x: 0, y: 0 }, 5, false);
		// Paused: no steps run while the mouse goes to Resume and clicks. Resuming rebases.
		aim.rebase();
		aim.observe(parked, 5.02, false);
		expect(aim.active(5.02, 'keyboard', false)).toBe(false);
		// A real move after that still counts.
		aim.observe({ x: 0.2, y: 0.2 }, 5.5, false);
		expect(aim.active(5.5, 'keyboard', false)).toBe(true);
	});

	it('rule 2: a fresh move-key press hands aim back to the walk (the walking-right repro)', () => {
		const aim = new MouseAim();
		moved(aim, 3);
		aim.observe(parked, 3.2, true);
		expect(aim.active(4, 'keyboard', false)).toBe(false);
		// Until the mouse moves again.
		aim.observe({ x: 0.1, y: 0.1 }, 4.2, false);
		expect(aim.active(4.2, 'keyboard', false)).toBe(true);
	});

	it('rule 2 holds when the mouse moves in the very step the key is pressed (#606)', () => {
		const aim = new MouseAim();
		aim.observe({ x: 0, y: 0 }, 3, false);
		aim.observe(parked, 3.1, true);
		expect(aim.active(3.2, 'keyboard', false)).toBe(false);
	});

	it('rule 3: a click always aims at the cursor, however long the mouse has sat still', () => {
		const aim = new MouseAim();
		aim.observe(parked, 0, false);
		expect(aim.active(60, 'keyboard', true)).toBe(true);
		aim.observe(parked, 60, true);
		expect(aim.active(60, 'keyboard', true)).toBe(true);
	});

	it('never aims at the mouse for a gamepad player', () => {
		const aim = new MouseAim();
		moved(aim, 1);
		expect(aim.active(1, 'gamepad', false)).toBe(false);
		expect(aim.active(1, 'gamepad', true)).toBe(false);
	});

	it('never aims at the pointer on touch: attack and cast go along the stick or the facing', () => {
		const aim = new MouseAim();
		moved(aim, 1);
		expect(aim.active(1, 'touch', false)).toBe(false);
		expect(aim.active(1, 'touch', true)).toBe(false);
	});
});
