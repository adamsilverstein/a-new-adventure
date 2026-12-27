import { describe, expect, it } from 'vitest';
import { Lead } from './lead';

/** An heir at full stride along +x who stops at once with something after them: where the picture is, seconds later, drawn at `dt`. */
function after(seconds: number, dt: number, alarmed = true) {
	const lead = new Lead();
	const position = { x: 0, z: 0 };
	const focus = { x: 0, z: 0 };
	let slowest = 0;
	const draw = (speed: number, stride: number, alarm: boolean) => {
		position.x += speed * dt;
		const ahead = lead.step(dt, { position, velocity: { x: speed, z: 0 }, dashing: false, stride, focus, alarmed: alarm });
		const moved = (position.x + ahead.x - focus.x) * (1 - Math.exp(-7 * dt));
		focus.x += moved;
		slowest = Math.min(slowest, moved / dt);
	};
	for (let i = 0; i < Math.round(2 / dt); i++) draw(8.75, 1, false);
	const from = focus.x - position.x;
	for (let i = 0; i < Math.round(seconds / dt); i++) draw(0, 0, alarmed);
	return { from, to: focus.x - position.x, slowest };
}

describe("a stride's lead", () => {
	it('is let go gently and by the clock, not by the frame, when something wakes', () => {
		const [slow, usual, fast] = [1 / 30, 1 / 60, 1 / 120].map((dt) => after(1, dt));
		expect(slow!.from).toBeGreaterThan(1);
		expect(slow!.to).toBeLessThan(slow!.from * 0.6);
		expect(Math.abs(slow!.to - fast!.to)).toBeLessThan(0.12);
		expect(Math.abs(usual!.to - fast!.to)).toBeLessThan(0.05);
	});

	it('is kept by an heir who stands with nothing after them', () => {
		const { from, to, slowest } = after(3, 1 / 60, false);
		expect(to).toBeGreaterThanOrEqual(from);
		expect(slowest).toBe(0);
	});

	it('gives way to one who turns back', () => {
		const lead = new Lead();
		const at = { position: { x: 0, z: 0 }, dashing: false, focus: { x: 1.3, z: 0 }, alarmed: false };
		lead.step(1 / 60, { ...at, velocity: { x: 8.75, z: 0 }, stride: 1 });
		let ahead = { x: 0, z: 0 };
		for (let i = 0; i < 150; i++) ahead = lead.step(1 / 60, { ...at, velocity: { x: -7, z: 0 }, stride: 0 });
		expect(ahead.x).toBeCloseTo(-0.84, 1);
	});
});
