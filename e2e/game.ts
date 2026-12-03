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
		/** The pads the page can see, set by `hideGamepads`. Empty until a test adds one. */
		__pads?: unknown[];
	}
}

/**
 * Hides the machine's own gamepads from the page. Headless Chromium reads a real pad, so one on the desk of whoever
 * runs the suite can take the device or move the heir (#448). `navigator.getGamepads()` returns `window.__pads`: push
 * a fake there, or define `getGamepads` again, in a test that needs a pad. `gotoGame` and `bootGame` call it.
 */
export async function hideGamepads(page: Page): Promise<void> {
	await page.addInitScript(() => {
		// The real one sits on the prototype. An own one is a test's fake, or this stub from an earlier call.
		if (Object.getOwnPropertyDescriptor(navigator, 'getGamepads')) return;
		const pads: unknown[] = [];
		Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true, writable: true });
		window.__pads = pads;
	});
}

/** `page.goto` for the game: no load without `hideGamepads`. Specs use this in place of `page.goto`. */
export async function gotoGame(page: Page, url: string): Promise<void> {
	await hideGamepads(page);
	await page.goto(url);
}

/** Open the game with a fresh, test-unique kingdom and wait until the first room is built. */
export async function bootGame(page: Page, kingdom: string, query = ''): Promise<void> {
	await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&kingdom=${encodeURIComponent(kingdom)}${query ? `&${query}` : ''}`);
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
