import { mkdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { bootGame } from './game';

/**
 * Frame times in the busiest river room and during the troll fight (#289), for the M3a
 * definition of done's 60 fps line. Opt-in, alone on a quiet machine:
 * `PERF=1 npx playwright test e2e/perf.spec --workers=1`. Headless on the GPU, as latency.spec.ts.
 * It says what this machine does; the M1 test machine is still Adam's to measure.
 */
test.skip(!process.env.PERF, 'Set PERF=1 to measure frame times');

const GPU_ARGS = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : ['--enable-gpu', '--ignore-gpu-blocklist'];
test.use({ headless: true, viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--mute-audio', '--disable-audio-output', ...GPU_ARGS] } });

interface Frames {
	fps: number;
	medianMs: number;
	p95Ms: number;
	maxMs: number;
	over20Ms: number;
	frames: number;
	calls: number;
	triangles: number;
	gpu: string;
}

/** Frame intervals for `seconds`, with the renderer's own counts for the last frame. */
const measure = (seconds: number) =>
	new Promise<Frames>((resolve) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const g = window.__game as any;
		const times: number[] = [];
		let last = performance.now();
		const start = last;
		const tick = (now: number) => {
			times.push(now - last);
			last = now;
			if (now - start < seconds * 1000) return void requestAnimationFrame(tick);
			times.shift();
			const sorted = [...times].sort((a, b) => a - b);
			const renderer = g.ctx.renderer;
			const gl = renderer.getContext();
			const ext = gl.getExtension('WEBGL_debug_renderer_info');
			resolve({
				fps: Math.round((times.length / (times.reduce((a, b) => a + b, 0) / 1000)) * 10) / 10,
				medianMs: Math.round(sorted[Math.floor(sorted.length / 2)]! * 10) / 10,
				p95Ms: Math.round(sorted[Math.floor(sorted.length * 0.95)]! * 10) / 10,
				maxMs: Math.round(sorted.at(-1)! * 10) / 10,
				over20Ms: times.filter((t) => t > 20).length,
				frames: times.length,
				calls: renderer.info.render.calls,
				triangles: renderer.info.render.triangles,
				gpu: ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown',
			});
		};
		requestAnimationFrame(tick);
	});

const results: Record<string, Frames> = {};
const save = () => {
	mkdirSync('docs/pr-media/289', { recursive: true });
	writeFileSync('docs/pr-media/289/frame-times.json', `${JSON.stringify(results, null, '\t')}\n`);
};

test.describe.configure({ mode: 'serial' });

for (const room of ['drowned-orchard', 'reed-shallows', 'old-ford']) {
	test(`frame times in ${room}, enemies live`, async ({ page }) => {
		await bootGame(page, `perf-${room}`, `room=${room}`);
		await page.waitForFunction(() => (window.__game as unknown as { riverKitLoaded: boolean }).riverKitLoaded === true);
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		// Past the build and the first frames, then into the middle of the room so everything chases.
		await page.waitForTimeout(1500);
		await page.evaluate(() => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x: 0, y: 0, z: 2 }));
		results[room] = await page.evaluate(measure, 8);
		console.log(room, JSON.stringify(results[room]));
		save();
	});
}

test('frame times in the troll fight', async ({ page }) => {
	await bootGame(page, 'perf-troll', 'room=ruined-bridge');
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { kitBody: boolean } | null }).guardian?.kitBody === true);
	await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
	await page.waitForTimeout(1500);
	// On to the deck at club length: slams, shockwaves, a plank breaking, the stuck club.
	await page.evaluate(() => (window.__game!.ctx as { entities: { player: { teleport(p: object): void } } }).entities.player.teleport({ x: 0, y: 0, z: 1.8 }));
	await page.waitForFunction(() => (window.__game as unknown as { guardian: { state: string } }).guardian.state !== 'guard');
	results['troll-fight'] = await page.evaluate(measure, 15);
	console.log('troll-fight', JSON.stringify(results['troll-fight']), await page.evaluate(() => (window.__game as unknown as { guardian: { slams: number; stuckClubs: number } }).guardian));
	save();
});
