import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** #460: the quality step. The stepping itself is unit-tested (src/core/quality.test.ts); this checks it reaches the renderer. */
type Snapshot = { level: number; pixelRatio: number; shadows: boolean; frameMs: number | null; phone: boolean; calm: boolean };
type Hook = {
	quality: Snapshot;
	do(action: string, ...args: unknown[]): unknown;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		renderer: { getPixelRatio(): number; domElement: HTMLCanvasElement };
		scene: { getObjectByName(name: string): { shadow: { intensity: number; autoUpdate: boolean } } | undefined };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const drawn = (page: Page) =>
	game(page, (g) => ({
		ratio: g.ctx.renderer.getPixelRatio(),
		sun: g.ctx.scene.getObjectByName('sun')!.shadow.intensity > 0,
		buffer: g.ctx.renderer.domElement.width / g.ctx.renderer.domElement.clientWidth,
	}));

/** Refused draws from here on: WebGL leaves out whatever they were for, and the game never hears of it. */
function refused(page: Page): string[] {
	const seen: string[] = [];
	page.on('console', (m) => {
		if (/GL_INVALID|INVALID_OPERATION/.test(m.text())) seen.push(m.text().slice(0, 200));
	});
	return seen;
}

/** How far the lightest and darkest parts of the canvas are apart: next to nothing where only the background is drawn. */
async function spread(page: Page): Promise<number> {
	const shot = (await page.locator('canvas').first().screenshot()).toString('base64');
	return page.evaluate(async (png) => {
		const image = new Image();
		image.src = `data:image/png;base64,${png}`;
		await image.decode();
		const canvas = document.createElement('canvas');
		canvas.width = 32;
		canvas.height = 18;
		const g = canvas.getContext('2d')!;
		// The middle of the room, clear of the HUD.
		g.drawImage(image, image.width * 0.25, image.height * 0.25, image.width * 0.5, image.height * 0.4, 0, 0, 32, 18);
		const { data } = g.getImageData(0, 0, 32, 18);
		const light = Array.from({ length: 32 * 18 }, (_, i) => (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3);
		return Math.max(...light) - Math.min(...light);
	}, shot);
}

test.describe('on a 2x screen', () => {
	test.use({ deviceScaleFactor: 2 });

	test('the Playwright build holds full quality: pixel ratio 2 and the sun casting shadows', async ({ page }) => {
		await bootGame(page, 'quality-full');
		expect(await game(page, (g) => g.quality)).toMatchObject({ level: 0, pixelRatio: 2, shadows: true, phone: false });
		expect(await drawn(page)).toEqual({ ratio: 2, sun: true, buffer: 2 });
	});

	test('each level reaches the renderer, and says so with quality:changed', async ({ page }) => {
		await bootGame(page, 'quality-levels');
		const expected = [
			{ ratio: 1.5, sun: true, buffer: 1.5 },
			{ ratio: 1.5, sun: true, buffer: 1.5 },
			{ ratio: 1, sun: true, buffer: 1 },
			{ ratio: 1, sun: true, buffer: 1 },
			{ ratio: 0.8, sun: false, buffer: 0.8 },
			{ ratio: 2, sun: true, buffer: 2 },
		];
		// In one call: between calls a machine without a GPU spends seconds on each frame.
		const seen = await game(page, (g) =>
			[1, 2, 3, 4, 5, 0].map((level) => {
				g.do('setQuality', level);
				const { renderer, scene } = g.ctx;
				const canvas = renderer.domElement;
				return { ratio: renderer.getPixelRatio(), sun: scene.getObjectByName('sun')!.shadow.intensity > 0, buffer: canvas.width / canvas.clientWidth };
			}),
		);
		expect(seen).toEqual(expected);
		const sent = await game(page, (g) => g.bus.log.filter((e) => e.type === 'quality:changed').map((e) => [e.payload.level, e.payload.pixelRatio, e.payload.shadows]));
		expect(sent).toEqual([
			[1, 1.5, true],
			[2, 1.5, true],
			[3, 1, true],
			[4, 1, true],
			[5, 0.8, false],
			[0, 2, true],
		]);
	});

	test('?quality=auto starts a desktop a step below the sharpest, and knows a fight from a calm room', async ({ page }) => {
		await bootGame(page, 'quality-desktop', 'quality=auto&room=village');
		const q = await game(page, (g) => g.quality);
		// Software GL may already have stepped it down, never up.
		expect(q.level).toBeGreaterThanOrEqual(1);
		expect(q.pixelRatio).toBeLessThanOrEqual(1.5);
		expect((await drawn(page)).ratio).toBe(q.pixelRatio);
		const calm = await game(page, (g) => {
			const now = () => g.quality.calm;
			const before = now();
			g.do('spawnEnemy', 'rusher', 4, 0);
			const fight = now();
			g.do('clearEnemies');
			return { before, fight, after: now() };
		});
		expect(calm).toEqual({ before: true, fight: false, after: true });
	});

	test('telemetry records each change and where the session is left (#460)', async ({ page }) => {
		await bootGame(page, 'quality-telemetry');
		await page.evaluate(() => window.__game!.do('setQuality', 5));
		const quality = await page.evaluate(() => {
			const t = (window.__game as unknown as { telemetry: { sessions: { quality?: unknown }[] } }).telemetry;
			return t.sessions[t.sessions.length - 1]!.quality;
		});
		expect(quality).toMatchObject({ devicePixelRatio: 2, level: 5, pixelRatio: 0.8, shadows: false, changes: [{ level: 5, pixelRatio: 0.8, shadows: false, frameMs: null, sessionRun: 1 }] });
	});

	test('?quality= pins a level from the start', async ({ page }) => {
		await bootGame(page, 'quality-pinned', 'quality=5');
		expect(await game(page, (g) => g.quality)).toMatchObject({ level: 5, shadows: false });
		expect(await drawn(page)).toEqual({ ratio: 0.8, sun: false, buffer: 0.8 });
	});

	test('a page that opens on the last step draws the whole room, though the sun never cast a shadow in it', async ({ page }) => {
		const errors = refused(page);
		await bootGame(page, 'quality-opens-last', 'quality=5');
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		expect.soft(await spread(page)).toBeGreaterThan(40);
		expect(errors).toEqual([]);
	});
});

test.describe('on a phone', () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 });

	test('?quality=auto steps with the phone thresholds', async ({ page }) => {
		await bootGame(page, 'quality-phone', 'quality=auto');
		const q = await game(page, (g) => g.quality);
		expect(q.phone).toBe(true);
		// Software GL may already have stepped it down; whatever the level, the renderer draws what it says.
		const d = await drawn(page);
		expect(d.ratio).toBe(q.pixelRatio);
		expect(d.sun).toBe(q.shadows);
	});
});
