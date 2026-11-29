import type { Page } from '@playwright/test';

/** Shape of window.__game that specs read. Extend locally with intersection types rather than editing. */
export interface GameHook {
	ready: boolean;
	seed: number;
	currentRoom: string | null;
	roomState: string | null;
	generation: number;
	heir: string;
	playerPosition: { x: number; y: number; z: number } | null;
	pouch: number;
	bank: number;
	hearts: { hearts: number; max: number };
	settings: Record<string, unknown>;
	renderer: 'webgl' | 'none';
	events: string[];
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down?: boolean): void;
	move(x: number, y: number): void;
	step(n?: number): void;
	ctx: unknown;
}

declare global {
	interface Window {
		__game?: GameHook;
	}
}

/** Open the game with a fresh, test-unique kingdom and wait until the first room is built. */
export async function bootGame(page: Page, kingdom: string, query = ''): Promise<void> {
	await page.goto(`/?seed=1&skipIntro=1&fresh=1&kingdom=${encodeURIComponent(kingdom)}${query ? `&${query}` : ''}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

/**
 * Makes the page a laptop with a touch screen and a trackpad. Touch emulation alone (`hasTouch`) reads as a phone:
 * no fine pointer anywhere, so the game boots with touch as the device (#426). Call before the page loads.
 */
export async function addFinePointer(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const real = window.matchMedia.bind(window);
		window.matchMedia = (query: string) => (query === '(any-pointer: fine)' ? ({ matches: true, media: query } as MediaQueryList) : real(query));
	});
}
