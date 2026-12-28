import { test as base, type BrowserContext, type CDPSession, type Page } from '@playwright/test';

export { expect } from '@playwright/test';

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
 * Hides the machine's own gamepads from every page in `target`. Headless Chromium reads a real pad, so one on the
 * desk of whoever runs the suite can take the device or move the heir (#448). `navigator.getGamepads()` returns
 * `window.__pads`: push a fake there, or define `getGamepads` again, in a test that needs a pad. The `test` below
 * calls it for every context it hands out; call it yourself only on a context made with `browser.newContext`.
 */
export async function hideGamepads(target: Page | BrowserContext): Promise<void> {
	await target.addInitScript(() => {
		// The real one sits on the prototype. An own one is a test's fake, or this stub from an earlier call.
		if (Object.getOwnPropertyDescriptor(navigator, 'getGamepads')) return;
		const pads: unknown[] = [];
		Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true, writable: true });
		window.__pads = pads;
	});
}

/**
 * Collects each different "Frame failed" the pages of `context` write. The loop catches what a frame throws and plays
 * on (core/loop.ts), so a test may not notice. That text only: browsers and graphics drivers have remarks of their own.
 */
export function failedFrames(context: BrowserContext): Set<string> {
	const failed = new Set<string>();
	context.on('console', (m) => void (m.type() === 'error' && m.text().startsWith('Frame failed') && failed.add(m.text())));
	return failed;
}

/**
 * Playwright's `test` with the gamepad stub on the whole context, so every page has it without asking: popups,
 * second tabs and bare `page.goto` loads included (#456). A test also fails if a frame of the game did (#836).
 * Specs import `test` and `expect` from here; lint holds them to it.
 */
export const test = base.extend({
	context: async ({ context }, use) => {
		await hideGamepads(context);
		const failed = failedFrames(context);
		await use(context);
		if (failed.size) throw new Error(`The game played on, but not every frame was drawn:\n${[...failed].join('\n')}`);
	},
});

/**
 * `page.goto` for the game, past the title screen if the page opens on it (#580): neither ?skipIntro=1 nor ?title=0.
 * Every page already has the gamepad stub.
 */
export async function gotoGame(page: Page, url: string): Promise<void> {
	await page.goto(url);
	const query = new URL(url, 'http://localhost').searchParams;
	if (!query.has('skipIntro') && query.get('title') !== '0') await passTitle(page);
}

/**
 * Build every shader the game would get ready during its first seconds (core/compile-ahead.ts), at once. For a test that
 * counts shaders: before it counts, or it would find those too.
 */
export async function buildShaders(page: Page): Promise<void> {
	await page.waitForFunction(
		() => {
			const g = window.__game as (GameHook & { riverKitLoaded: boolean; shadersWaiting: number }) | undefined;
			if (!g?.ready || !g.currentRoom || !g.riverKitLoaded) return false;
			g.do('buildShaders');
			return g.shadersWaiting === 0;
		},
		null,
		{ polling: 50 },
	);
}

/** Press start on the title from the page itself, so no device, focus or user activation is set for the spec that follows. */
export async function passTitle(page: Page): Promise<void> {
	await page.waitForFunction(() => document.querySelector('#title-start') !== null);
	await page.evaluate(() => document.querySelector<HTMLButtonElement>('#title-start')!.click());
	await page.waitForFunction(() => document.querySelector('#title-screen') === null);
}

/**
 * A small window for a long test that must draw but doesn't check the picture's size. CI draws in software, where a
 * frame at this size costs about half of one at 1280x720, and every call into the page waits for a frame.
 */
export const smallWindow = (page: Page): Promise<void> => page.setViewportSize({ width: 640, height: 360 });

/**
 * For tests that need a real renderer but never look at the picture. It does all its work but the last step: shaders
 * and models are built and every frame is prepared, but no pixels are filled, which is most of what drawing in software
 * costs on CI. Call before the page loads. A test that needs no renderer at all is faster still with `renderer=none`.
 */
export async function noPixels(page: Page): Promise<void> {
	await page.addInitScript(() => {
		for (const draw of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced'] as const) WebGL2RenderingContext.prototype[draw] = () => {};
	});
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

export type Point = { x: number; y: number };

/**
 * Fingers on the glass, each with its own id, so one can stay down while the game moves on under it. Raw touch
 * events (`Input.dispatchTouchEvent`, which `page.touchscreen` and `locator.tap()` send too): the path a thumb takes.
 */
export class Fingers {
	private readonly points = new Map<number, Point>();
	private constructor(
		private readonly page: Page,
		private readonly cdp: CDPSession,
	) {}

	static async on(page: Page): Promise<Fingers> {
		return new Fingers(page, await page.context().newCDPSession(page));
	}

	/** Two frames on, whatever the touch did has reached the page and been drawn. */
	private settle(): Promise<void> {
		return this.page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	}

	private all() {
		return [...this.points].map(([id, p]) => ({ id, ...p }));
	}

	async down(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.all() });
		await this.settle();
	}

	/** Slides a finger that is already down. */
	async move(id: number, to: Point): Promise<void> {
		this.points.set(id, to);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: this.all() });
		await this.settle();
	}

	/**
	 * Lifts one finger; the others stay where they are. The last finger up sends a touchEnd with no points, as
	 * CDP documents. While others stay down it names the finger: Chromium lifts the points a touchEnd names, and a
	 * touchEnd with none lifts every finger, while a touchMove that leaves a finger out lifts nothing (#487).
	 */
	async up(id: number): Promise<void> {
		const at = this.points.get(id)!;
		this.points.delete(id);
		const lifted = this.points.size > 0 ? [{ id, ...at }] : [];
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: lifted });
		await this.settle();
	}

	/** Down and up with no frame between, as a quick thumb is. */
	async tap(id: number, at: Point): Promise<void> {
		this.points.set(id, at);
		await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: this.all() });
		await this.up(id);
	}
}
