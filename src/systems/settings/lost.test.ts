import { describe, expect, it } from 'vitest';
import { LOST, LostTracker } from './lost';

const wait = (t: LostTracker, seconds: number, inPlay = true) => {
	for (let i = 0; i < seconds * 10; i++) t.update(0.1, inPlay);
};

describe('LostTracker', () => {
	it('shows after a while with nothing new, and goes on progress', () => {
		const t = new LostTracker();
		wait(t, LOST.seconds - 1);
		expect(t.showing).toBe(false);
		wait(t, 2);
		expect(t.showing).toBe(true);
		t.progress();
		expect(t.showing).toBe(false);
		wait(t, LOST.seconds - 1);
		expect(t.showing).toBe(false);
	});

	it('does not count menus, cards and cinematics', () => {
		const t = new LostTracker();
		wait(t, LOST.seconds * 3, false);
		expect(t.showing).toBe(false);
		expect(t.seconds).toBe(0);
	});

	it('does not count a fight, and hides during one', () => {
		const t = new LostTracker();
		for (let i = 0; i < LOST.seconds; i++) {
			t.fought();
			wait(t, 1);
		}
		expect(t.seconds).toBe(0);
		wait(t, LOST.seconds + LOST.calm + 1);
		expect(t.showing).toBe(true);
		t.fought();
		expect(t.showing).toBe(false);
		wait(t, LOST.calm + 1);
		expect(t.showing).toBe(true);
	});

	it('counts a guardian\'s fight from start to end, however long between blows', () => {
		const t = new LostTracker();
		wait(t, LOST.seconds + 1);
		expect(t.showing).toBe(true);
		t.guardianFight(true);
		wait(t, LOST.calm * 5);
		expect(t.showing).toBe(false);
		t.guardianFight(false);
		expect(t.showing).toBe(false);
		wait(t, LOST.calm + 1);
		expect(t.showing).toBe(true);
	});

	it('leaves an heir walking towards the goal alone, but not one going back and forth', () => {
		const t = new LostTracker();
		for (const steps of [5, 4, 3, 2, 1]) {
			t.entered(steps);
			wait(t, LOST.seconds - 10);
		}
		expect(t.showing).toBe(false);
		t.entered(2);
		t.entered(1);
		wait(t, 11);
		expect(t.showing).toBe(true);
	});

	it('stays up through known rooms while it is followed', () => {
		const t = new LostTracker();
		t.entered(5);
		wait(t, LOST.seconds + 1);
		t.entered(4);
		t.entered(3);
		expect(t.showing).toBe(true);
	});
});
