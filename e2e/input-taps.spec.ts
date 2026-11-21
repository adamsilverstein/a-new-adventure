import { expect, test, type Page } from '@playwright/test';
import { bootGame } from './game';

type Hook = {
	step(n: number): void;
	bus: { log: { type: string }[] };
	ctx: { entities: { player: { controllable: boolean } | null } };
};

/** Taps E `taps` times in one task, so no animation frame can poll between the events, then counts the Use presses the steps saw. */
async function usesFrom(page: Page, taps: number, steps: number): Promise<number> {
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { __game: Hook }).__game.ctx.entities.player?.controllable ?? false))
		.toBe(true);
	return page.evaluate(
		([taps, steps]) => {
			const g = (window as unknown as { __game: Hook }).__game;
			const count = () => g.bus.log.filter((e) => e.type === 'player:interact').length;
			const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyE' }));
			const before = count();
			for (let i = 0; i < taps; i++) {
				key('keydown');
				key('keyup');
			}
			g.step(steps);
			return count() - before;
		},
		[taps, steps] as const,
	);
}

/** #405: two taps of one key inside one frame used to read as one hold. */
test('two Use taps inside one frame are two presses', async ({ page }) => {
	await bootGame(page, 'input-taps', 'renderer=none');
	expect(await usesFrom(page, 2, 2)).toBe(2);
});

test('a burst of Use taps inside one long frame is two presses, not one a step', async ({ page }) => {
	await bootGame(page, 'input-taps-burst', 'renderer=none');
	expect(await usesFrom(page, 5, 8)).toBe(2);
});
