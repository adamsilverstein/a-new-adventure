import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** #460: the quality step. The stepping itself is unit-tested (src/core/quality.test.ts); this checks it reaches the renderer. */
type Snapshot = { level: number; pixelRatio: number; shadows: boolean; frameMs: number | null; phone: boolean };
type Hook = {
	quality: Snapshot;
	do(action: string, ...args: unknown[]): unknown;
	bus: { log: { type: string; payload: Record<string, unknown> }[] };
	ctx: {
		renderer: { getPixelRatio(): number; shadowMap: { enabled: boolean }; domElement: HTMLCanvasElement };
		scene: { getObjectByName(name: string): { castShadow: boolean } | undefined };
	};
};
const game = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
const drawn = (page: Page) =>
	game(page, (g) => ({
		ratio: g.ctx.renderer.getPixelRatio(),
		shadowMap: g.ctx.renderer.shadowMap.enabled,
		sun: g.ctx.scene.getObjectByName('sun')!.castShadow,
		buffer: g.ctx.renderer.domElement.width / g.ctx.renderer.domElement.clientWidth,
	}));

test.describe('on a 2x screen', () => {
	test.use({ deviceScaleFactor: 2 });

	test('the Playwright build holds full quality: pixel ratio 2 and the sun casting shadows', async ({ page }) => {
		await bootGame(page, 'quality-full');
		expect(await game(page, (g) => g.quality)).toMatchObject({ level: 0, pixelRatio: 2, shadows: true, phone: false });
		expect(await drawn(page)).toEqual({ ratio: 2, shadowMap: true, sun: true, buffer: 2 });
	});

	test('each level reaches the renderer, and says so with quality:changed', async ({ page }) => {
		await bootGame(page, 'quality-levels');
		const expected = [
			{ ratio: 1.5, shadowMap: true, sun: true, buffer: 1.5 },
			{ ratio: 1.5, shadowMap: true, sun: true, buffer: 1.5 },
			{ ratio: 1, shadowMap: true, sun: true, buffer: 1 },
			{ ratio: 1, shadowMap: true, sun: true, buffer: 1 },
			{ ratio: 1, shadowMap: false, sun: false, buffer: 1 },
			{ ratio: 2, shadowMap: true, sun: true, buffer: 2 },
		];
		// In one call: between calls a machine without a GPU spends seconds on each frame.
		const seen = await game(page, (g) =>
			[1, 2, 3, 4, 5, 0].map((level) => {
				g.do('setQuality', level);
				const { renderer, scene } = g.ctx;
				const canvas = renderer.domElement;
				return { ratio: renderer.getPixelRatio(), shadowMap: renderer.shadowMap.enabled, sun: scene.getObjectByName('sun')!.castShadow, buffer: canvas.width / canvas.clientWidth };
			}),
		);
		expect(seen).toEqual(expected);
		const sent = await game(page, (g) => g.bus.log.filter((e) => e.type === 'quality:changed').map((e) => [e.payload.level, e.payload.pixelRatio, e.payload.shadows]));
		expect(sent).toEqual([
			[1, 1.5, true],
			[2, 1.5, true],
			[3, 1, true],
			[4, 1, true],
			[5, 1, false],
			[0, 2, true],
		]);
	});

	test('telemetry records each change and where the session is left (#460)', async ({ page }) => {
		await bootGame(page, 'quality-telemetry');
		await page.evaluate(() => window.__game!.do('setQuality', 5));
		const quality = await page.evaluate(() => {
			const t = (window.__game as unknown as { telemetry: { sessions: { quality?: unknown }[] } }).telemetry;
			return t.sessions[t.sessions.length - 1]!.quality;
		});
		expect(quality).toMatchObject({ devicePixelRatio: 2, level: 5, pixelRatio: 1, shadows: false, changes: [{ level: 5, pixelRatio: 1, shadows: false, frameMs: null, sessionRun: 1 }] });
	});

	test('?quality= pins a level from the start', async ({ page }) => {
		await bootGame(page, 'quality-pinned', 'quality=5');
		expect(await game(page, (g) => g.quality)).toMatchObject({ level: 5, shadows: false });
		expect(await drawn(page)).toEqual({ ratio: 1, shadowMap: false, sun: false, buffer: 1 });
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
		expect(d.shadowMap).toBe(q.shadows);
	});
});
