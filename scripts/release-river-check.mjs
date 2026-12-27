/**
 * Plays the release build (`npm run build`, no test flags) to the river (#289): the forest
 * seal, the unsealed door, willow-gate, a deflected bolt. The Playwright suite runs a build
 * with the test flags on, so this is the check that the build itch gets opens the river too.
 *
 *   npm run build && node scripts/release-river-check.mjs [screenshot.png]
 *
 * Headless and muted. Exits 1 if any step fails. Like the smoke tests it jumps between rooms
 * with `enterRoom` and brings the stag low with emitted blows; the seal, the door and the
 * walk through it are the real ones.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const root = new URL('..', import.meta.url).pathname;
const shot = process.argv[2];
if (!existsSync(`${root}dist/index.html`)) {
	console.error('No dist/: run `npm run build` first.');
	process.exit(1);
}
const port = 4991;
const server = spawn('npx', ['vite', 'preview', '--outDir', 'dist', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 4000));
const gpu = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [];
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output', ...gpu] });
try {
	const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	// The test flags are in the URL on purpose: a release build must ignore them.
	await page.goto(`http://localhost:${port}/?skipIntro=1&room=willow-gate&renderer=none`);
	await page.getByRole('button', { name: /^Set out/ }).click({ timeout: 60000 });
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'), undefined, { timeout: 60000 });
	const start = await page.evaluate(() => ({ room: window.__game.currentRoom, renderer: window.__game.renderer }));
	const out = await page.evaluate(() => {
		const g = window.__game;
		const log = {};
		g.do('enterRoom', 'seal-stone', 'south');
		log.before = g.world.doors.find((d) => d.id === 'river');
		g.do('enterRoom', 'guardian-glade');
		for (let i = 0; i < 2400 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian;
			if (state === 'recover' || state === 'dazed') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
		log.stag = g.guardian?.state;
		g.do('enterRoom', 'seal-stone', 'south');
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
		for (let i = 0; i < 1800 && g.cinematic; i++) g.step(1);
		log.seal = g.kingdom.seals['seal-stone'];
		log.after = g.world.doors.find((d) => d.id === 'river');
		log.waystones = g.kingdom.waystones;
		// On foot through the river door (west wall, offset -0.5).
		g.ctx.entities.player.teleport({ x: -6.5, y: 0, z: -0.5 });
		g.step(2);
		g.move(-1, 0);
		for (let i = 0; i < 180 && g.currentRoom === 'seal-stone'; i++) g.step(1);
		g.move(0, 0);
		g.step(1);
		log.room = g.currentRoom;
		log.riverKit = g.world.riverKit;
		return log;
	});
	await page.waitForTimeout(2500);
	if (shot) await page.screenshot({ path: shot });
	// A bolt deflected in the release build.
	const deflect = await page.evaluate(() => {
		const g = window.__game;
		g.do('enterRoom', 'reed-shallows');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
		g.do('spawnPerched', 4, 0);
		for (let i = 0; i < 600; i++) {
			const heir = g.playerPosition;
			const bolt = g.projectiles.find((p) => !p.deflected);
			if (bolt && Math.hypot(bolt.x - heir.x, bolt.z - heir.z) < 1.4) break;
			g.ctx.entities.player.facing.set(1, 0, 0);
			g.step(1);
		}
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		g.step(2);
		return g.events.includes('projectile:deflected');
	});
	console.log(JSON.stringify({ start, out, deflect, errors }, null, 1));
	const ok =
		start.room === 'village' &&
		start.renderer === 'webgl' &&
		out.before.sealed &&
		out.seal?.broken &&
		!out.after.sealed &&
		!out.after.blocked &&
		out.waystones['village-square']?.lit &&
		out.waystones['seal-stone']?.lit &&
		out.room === 'willow-gate' &&
		out.riverKit &&
		deflect &&
		errors.length === 0;
	console.log(ok ? 'PASS: the release build opens the river' : 'FAIL');
	process.exitCode = ok ? 0 : 1;
} finally {
	await browser.close();
	server.kill();
}
