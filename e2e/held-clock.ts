import type { Page } from '@playwright/test';
import { gotoGame } from './game';

declare global {
	interface Window {
		/** Milliseconds the clock moves each frame, or null for real time. */
		__frameMs: number | null;
	}
}

/**
 * The game as a player gets it, past the title and the first card (`skipIntro` would skip the guardians' shots too),
 * with its clock standing still until a test moves it: see `__frameMs`.
 */
export async function bootHeld(page: Page, kingdom: string, query = ''): Promise<void> {
	await page.addInitScript(() => {
		const real = window.requestAnimationFrame.bind(window);
		let now = 0;
		let last = 0;
		window.__frameMs = null;
		// Every callback of one frame gets the same time.
		window.requestAnimationFrame = (cb) =>
			real((t) => {
				if (t !== last) now += window.__frameMs ?? t - last;
				last = t;
				cb(now);
			});
	});
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=${kingdom}${query ? `&${query}` : ''}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	// Past the generation's card.
	await page.waitForFunction(() => {
		const g = window.__game!;
		if (g.events.includes('intro:finished')) return true;
		g.press('interact', true);
		g.step(2);
		g.press('interact', false);
		g.step(10);
		return false;
	});
	await page.evaluate(() => void (window.__frameMs = 0));
}
