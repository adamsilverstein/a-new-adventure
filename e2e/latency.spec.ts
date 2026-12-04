import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/**
 * Input latency against the brief's <50 ms target: from the keydown event's
 * timestamp to the end of the first renderer.render() call whose scene shows
 * the response. Opt-in, alone on a quiet machine: `npm run latency`.
 * Parallel load inflates the numbers, so CI skips it.
 */

test.skip(!process.env.LATENCY, 'Set LATENCY=1 (npm run latency) to measure input latency');

/**
 * Measure on the GPU, still headless and muted. Headless Chromium otherwise
 * draws with software GL, far slower than any player's GPU: M2 read 50-52 ms
 * there and about 10 ms on the GPU (#133).
 */
const GPU_ARGS = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-gpu', '--ignore-gpu-blocklist'];
test.use({ headless: true, launchOptions: { args: ['--mute-audio', '--disable-audio-output', ...GPU_ARGS] } });

const SAMPLES = 25;

/** Which visible change counts as the response to each key. */
const CASES = [
	{ name: 'move', key: 'KeyD', response: 'moved' },
	{ name: 'dash', key: 'Space', response: 'moved' },
	{ name: 'attack', key: 'KeyJ', response: 'swung' },
] as const;

/** `total` from the OS event; `game` from when the page's keydown handler ran, excluding browser input delivery. */
interface Sample {
	total: number;
	game: number;
}

async function sample(page: Page, key: string, response: 'moved' | 'swung'): Promise<Sample> {
	await page.evaluate((response) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const renderer = g.ctx.renderer;
		const heir = g.ctx.entities.player.object;
		const startX = heir.position.x;
		const original = renderer.render;
		let t0 = 0;
		let handled = 0;
		(window as unknown as { latency: Promise<Sample> }).latency = new Promise<Sample>((resolve, reject) => {
			window.addEventListener(
				'keydown',
				(e) => {
					t0 = e.timeStamp;
					handled = performance.now();
				},
				{ once: true, capture: true },
			);
			renderer.render = function (...args: unknown[]) {
				original.apply(this, args);
				if (!t0) return;
				const shown = response === 'moved' ? Math.abs(heir.position.x - startX) > 1e-3 : g.player.recovery > 0;
				if (shown || performance.now() - t0 > 500) {
					renderer.render = original;
					if (shown) resolve({ total: performance.now() - t0, game: performance.now() - handled });
					else reject(new Error('no visible response within 500 ms'));
				}
			};
		});
	}, response);
	await page.keyboard.down(key);
	const ms = await page.evaluate(() => (window as unknown as { latency: Promise<Sample> }).latency);
	await page.keyboard.up(key);
	return ms;
}

const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;

for (const { name, key, response } of CASES) {
	test(`input latency: ${name}`, async ({ page }) => {
		test.setTimeout(90_000);
		await bootGame(page, `latency-${name}`);
		await page.waitForTimeout(500);
		// Name the GL backend in the report, so a software fallback shows up next to the numbers.
		const gl = await page.evaluate(() => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const ctx = (window.__game as any).ctx.renderer.getContext() as WebGLRenderingContext;
			const info = ctx.getExtension('WEBGL_debug_renderer_info');
			return info ? String(ctx.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
		});
		const samples: Sample[] = [];
		for (let i = 0; i < SAMPLES; i++) {
			// Open floor far from props, facing east, idle and out of any combo.
			await page.evaluate(() => {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				const p = (window.__game as any).ctx.entities.player;
				p.teleport({ x: 200, y: 0, z: 200 });
				p.facing.set(1, 0, 0);
			});
			await page.waitForFunction(() => {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				const pl = (window.__game as any).player;
				return !pl.dashing && pl.recovery <= 0;
			});
			// Random phase against the fixed step and the frame.
			await page.waitForTimeout(150 + Math.random() * 50);
			samples.push(await sample(page, key, response));
		}
		const ms = samples.map((s) => s.total).sort((a, b) => a - b);
		const game = samples.map((s) => s.game).sort((a, b) => a - b);
		const median = percentile(ms, 50);
		const p95 = percentile(ms, 95);
		const summary =
			`${name}: median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms, max ${ms.at(-1)!.toFixed(1)} (n=${ms.length}); ` +
			`after the handler: median ${percentile(game, 50).toFixed(1)}, p95 ${percentile(game, 95).toFixed(1)}; GL: ${gl}`;
		console.log(summary);
		test.info().annotations.push({ type: 'latency', description: summary });
		expect(median).toBeLessThan(50);
	});
}
