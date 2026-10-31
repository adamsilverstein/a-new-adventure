import { expect, test } from '@playwright/test';
import { bootGame, type GameHook } from './game';

type Hook = GameHook & {
	enemies: { id: string; kind: string; x: number; z: number }[];
	ctx: { time: { speed: number }; entities: { player: { teleport(p: object): void } } };
};

test('a rusher chasing through bramble-path\'s divider hedge pushes through it slowly (#147)', async ({ page }) => {
	await bootGame(page, 'brambles-slow');
	const out = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', 'bramble-path');
		g.do('clearEnemies');
		// Step by hand, so the live loop can't move anything between reads.
		g.ctx.time.speed = 0;
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 3 });
		g.do('spawnEnemy', 'rusher', 2, -3.2);
		// Steps spent inside the divider hedge (z = -1, 0.5 m brambles) on the way to the heir.
		let inHedge = 0;
		let crossed = false;
		for (let i = 0; i < 600 && !crossed; i++) {
			g.step(1);
			const r = g.enemies[0]!;
			if (Math.abs(r.z + 1) < 0.75) inHedge++;
			crossed = r.z > 0;
		}
		return { inHedge, crossed };
	});
	expect(out.crossed).toBe(true);
	// 1.5 m of hedge at full chase speed (3.4 m/s) takes about 26 steps; slowed, well over twice that.
	expect(out.inHedge).toBeGreaterThan(55);
});
