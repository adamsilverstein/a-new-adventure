import { expect, test } from './game';

/** Something swims under the jetty once, before the family has met Old Tollan (#779). */

interface Hook {
	ctx: { entities: { player: { teleport(p: { x: number; y: number; z: number }): void } }; renderer: { info: { programs: unknown[] } } };
	deep: { ready: boolean; t: number | null; seen: number | null };
	do(action: string, ...args: unknown[]): unknown;
}

for (const [room, x] of [['ferry-landing', 1], ['stepping-stones', -7]] as const) {
	test(`a shape passes the heir once in a quiet room, with no shader built for it, at ${room} (#779)`, async ({ page }) => {
		await page.goto(`/?room=${room}&skipIntro=1`);
		await page.waitForFunction(() => (window as unknown as { __game?: Hook }).__game?.deep?.ready);
		// The first-run keys are words too, and would hold it back.
		await page.addStyleTag({ content: '.hud-teach { display: none !important }' });
		await page.evaluate((x) => {
			const g = (window as unknown as { __game: Hook }).__game;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x, y: 0, z: 0 });
		}, x);
		// What later rooms need is being got ready meanwhile, and would be counted too.
		await page.waitForFunction(() => (window as unknown as { __game: { shadersWaiting: number } }).__game.shadersWaiting === 0);
		const programs = await page.evaluate(() => (window as unknown as { __game: Hook }).__game.ctx.renderer.info.programs.length);
		await page.waitForFunction(() => ((window as unknown as { __game: Hook }).__game.deep.t ?? 0) > 1);
		expect(await page.evaluate(() => (window as unknown as { __game: Hook }).__game.ctx.renderer.info.programs.length)).toBeLessThanOrEqual(programs);
		await page.waitForFunction(() => (window as unknown as { __game: Hook }).__game.deep.seen !== null);
		await page.evaluate((room) => (window as unknown as { __game: Hook }).__game.do('enterRoom', room), room);
		expect(await page.evaluate(() => (window as unknown as { __game: Hook }).__game.deep)).toMatchObject({ ready: false, t: null });
	});
}
