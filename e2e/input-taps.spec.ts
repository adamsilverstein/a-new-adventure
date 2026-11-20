import { expect, test } from '@playwright/test';
import { bootGame } from './game';

type Hook = {
	step(n: number): void;
	bus: { log: { type: string }[] };
	ctx: { entities: { player: { controllable: boolean } | null } };
};

/** #405: two taps of one key inside one frame used to read as one hold. */
test('two Use taps inside one frame are two presses', async ({ page }) => {
	await bootGame(page, 'input-taps', 'renderer=none');
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { __game: Hook }).__game.ctx.entities.player?.controllable ?? false))
		.toBe(true);
	// One task, so no animation frame can poll between the events.
	const uses = await page.evaluate(() => {
		const g = (window as unknown as { __game: Hook }).__game;
		const count = () => g.bus.log.filter((e) => e.type === 'player:interact').length;
		const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
		const before = count();
		key('keydown');
		key('keyup');
		key('keydown');
		g.step(2);
		key('keyup');
		return count() - before;
	});
	expect(uses).toBe(2);
});
