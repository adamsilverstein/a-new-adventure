/**
 * Captures of the light and air (#573): one frozen frame of each room.
 *   node art-spike/scripts/atmosphere.mjs <outDir> [rooms] [WxH@dpr,...]
 * QUERY adds URL flags (`&quality=4`), REDUCED=1 asks for reduced motion, SAFE=1 for colour-safe,
 * NOFLOAT=1 for a browser without 16-bit render targets, FIGHT=1 lets the room run until an enemy shows its red warning.
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const repo = process.env.REPO ?? fileURLToPath(new URL('../..', import.meta.url));
const [outDir, roomArg = 'village,woodcutter-camp,old-shrine,reed-shallows,ruined-bridge', sizeArg = '1280x720@1'] = process.argv.slice(2);
const port = Number(process.env.ART_GAME_PORT ?? 5373);
const tag = process.env.TAG ?? 'after';
await mkdir(outDir, { recursive: true });
const server = await createServer({ root: repo, configFile: `${repo}/vite.config.ts`, server: { port, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
try {
	for (const size of sizeArg.split(',')) {
		const [wh, dpr] = size.split('@');
		const [width, height] = wh.split('x').map(Number);
		for (const room of roomArg.split(',')) {
			const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: Number(dpr ?? 1), reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' });
			page.on('pageerror', (e) => console.error(room, 'pageerror', e.message));
			page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/AudioContext/.test(m.text()) && console.error(room, m.text().slice(0, 1500)));
			if (process.env.NOFLOAT) {
				await page.addInitScript(() => {
					const get = WebGL2RenderingContext.prototype.getExtension;
					WebGL2RenderingContext.prototype.getExtension = function (name) {
						return /color_buffer/.test(name) ? null : get.call(this, name);
					};
				});
			}
			await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=atm&room=${room}${process.env.QUERY ?? ''}`);
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
			if (process.env.SAFE) await page.evaluate(() => window.__game.ctx.settings.set({ colourSafe: true }));
			if (process.env.FIGHT) {
				await page.evaluate(() => new Promise((done) => {
					const { bus, time } = window.__game.ctx;
					const off = bus.on('enemy:telegraph', ({ durationMs }) => {
						off();
						setTimeout(() => done((time.speed = 0)), durationMs * 0.6);
					});
					setTimeout(done, 20_000);
				}));
			} else await page.waitForTimeout(1800);
			await page.evaluate(() => void (window.__game.ctx.time.speed = 0));
			await page.waitForTimeout(400);
			await page.screenshot({ path: `${outDir}/${room}-${tag}-${wh}.png` });
			console.log(room, tag, wh);
			await page.close();
		}
	}
} finally {
	await browser.close();
	await server.close();
}
