import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

interface JuiceState {
	trauma: number;
	shakeOffset: { x: number; y: number; z: number };
	debris: number;
	sparks: number;
	scuffs: number;
	hitStops: number;
	sfx: Record<string, number>;
}

const juice = (page: Page) => page.evaluate(() => (window.__game as unknown as { juice: JuiceState }).juice);

/** Stand left of pot-1 (3, 0) facing it. */
async function faceFirstPot(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } } };
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
	});
}

test('a smash lands the whole juice stack within a few frames of the key press', async ({ page }) => {
	await bootGame(page, 'juice-smash');
	await faceFirstPot(page);
	// Time from keydown to the first rendered frame that shows the hit-stop and debris.
	await page.evaluate(() => {
		const w = window as unknown as { juiceLatency: Promise<{ ms: number; frames: number; j: JuiceState }> };
		w.juiceLatency = new Promise<{ ms: number; frames: number; j: JuiceState }>((resolve) => {
			let t0 = 0;
			let frames = 0;
			addEventListener('keydown', () => (t0 = performance.now()), { once: true, capture: true });
			const check = () => {
				const j = (window.__game as unknown as { juice: JuiceState }).juice;
				if (t0) frames++;
				if (t0 && j.debris > 0) resolve({ ms: performance.now() - t0, frames, j: structuredClone(j) });
				else requestAnimationFrame(check);
			};
			requestAnimationFrame(check);
		});
	});
	await page.keyboard.press('KeyJ');
	const latency = page.evaluate(() => (window as unknown as { juiceLatency: Promise<{ ms: number; frames: number; j: JuiceState }> }).juiceLatency);
	const { ms, frames, j } = await latency;
	console.log(`smash input-to-juice latency: ${ms.toFixed(1)} ms, ${frames} frames`);
	// Frames, not ms: headless rAF timing is too noisy for the 50 ms budget, but 3 frames at 60 fps is that budget.
	expect(frames).toBeLessThanOrEqual(3);

	// Snapshot from that same frame: on a loaded machine one slow frame can outlive the sparks.
	expect(j.hitStops).toBeGreaterThan(0);
	expect(j.sparks).toBeGreaterThan(0);
	expect(j.sfx['smash-pot']).toBe(1);
	expect(j.scuffs).toBe(1);
	await page.waitForFunction(() => (window.__game as unknown as { juice: JuiceState }).juice.trauma === 0);
	await page.waitForFunction(() => (window.__game as unknown as { juice: JuiceState }).juice.debris === 0);
});

test('scuff marks persist in the kingdom save across a reload', async ({ page }) => {
	await bootGame(page, 'juice-scuffs');
	await faceFirstPot(page);
	await page.keyboard.press('KeyJ');
	await page.waitForFunction(() => (window.__game as unknown as { juice: JuiceState }).juice.scuffs === 1);
	await page.evaluate(() => (window.__game!.ctx as { kingdom: { save(): void } }).kingdom.save());

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=juice-scuffs');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await page.evaluate(() => {
		const g = window.__game as unknown as { juice: JuiceState; kingdom: { rooms: Record<string, { scuffs: unknown[] }> } };
		return { drawn: g.juice.scuffs, saved: g.kingdom.rooms.village?.scuffs.length };
	});
	expect(after).toEqual({ drawn: 1, saved: 1 });
});

test('screen shake respects the shake setting', async ({ page }) => {
	await bootGame(page, 'juice-shake');
	await page.evaluate(() => window.__game!.do('setSettings', { screenShake: 0 }));
	await page.evaluate(() => (window.__game as unknown as { emit(t: string, p: object): void }).emit('fx:shake', { strength: 1, durationMs: 10_000 }));
	await page.waitForTimeout(100);
	const off = await juice(page);
	expect(off.trauma).toBeGreaterThan(0);
	expect(off.shakeOffset).toEqual({ x: 0, y: 0, z: 0 });

	await page.evaluate(() => window.__game!.do('setSettings', { screenShake: 1 }));
	await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
	const on = await juice(page);
	expect(Math.hypot(on.shakeOffset.x, on.shakeOffset.y, on.shakeOffset.z)).toBeGreaterThan(0);
});

test('an attack pressed and let go inside a hit pause still swings', async ({ page }) => {
	await bootGame(page, 'juice-pause-input');
	const seen = await page.evaluate(() => {
		const g = window.__game as unknown as {
			press(a: string, on: boolean): void;
			step(n: number): void;
			emit(t: string, p: object): void;
			bus: { log: { type: string }[] };
			ctx: { time: { inHitStop: boolean } };
		};
		const swings = () => g.bus.log.filter((e) => e.type === 'player:attack').length;
		g.step(1);
		const before = swings();
		// As long as the longest pause there is.
		g.emit('fx:hitstop', { frames: 10 });
		g.step(2);
		g.press('attack', true);
		g.step(2);
		g.press('attack', false);
		g.step(2);
		const paused = { still: g.ctx.time.inHitStop, swings: swings() - before };
		g.step(8);
		return { paused, after: swings() - before };
	});
	expect(seen).toEqual({ paused: { still: true, swings: 0 }, after: 1 });
});
