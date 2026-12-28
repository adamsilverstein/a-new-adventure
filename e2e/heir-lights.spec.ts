import { expect, test } from './game';

/** A light on the drowned orchard for every heir who died (#780). */

interface Hook {
	ctx: {
		entities: { player: { teleport(p: { x: number; y: number; z: number }): void } };
		kingdom: { update(f: (s: { history: unknown[] }) => void): void };
	};
	heirLights: { lights: number; reading: string | null } | null;
	do(action: string, ...args: unknown[]): unknown;
}

test('a first heir finds three without a name, and a later one reads the last heir by the path (#780)', async ({ page }) => {
	await page.goto('/?room=drowned-orchard&skipIntro=1');
	await page.waitForFunction(() => (window as unknown as { __game?: Hook }).__game?.heirLights);
	const seen = () => page.evaluate(() => (window as unknown as { __game: Hook }).__game.heirLights);
	const stand = (x: number, z: number) =>
		page.evaluate(async ([x, z]) => {
			const g = (window as unknown as { __game: Hook }).__game;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: x!, y: 0, z: z! });
			for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done));
		}, [x, z]);
	await stand(1.4, 4.6);
	expect(await seen()).toEqual({ lights: 3, reading: null });
	await page.evaluate(() => {
		const g = (window as unknown as { __game: Hook }).__game;
		const life = (generation: number, heirName: string, cause: string) => ({ generation, heirName, cause, roomId: null, coinsBanked: 0, coinsLost: 0 });
		g.ctx.kingdom.update((s) => void (s.history = [life(1, 'Aldric', 'died'), life(2, 'Maude', 'banked'), life(3, 'Osric', 'died')]));
		g.do('enterRoom', 'drowned-orchard');
	});
	await stand(1.4, 4.6);
	expect(await seen()).toEqual({ lights: 2, reading: 'Osric' });
	await stand(7, 1);
	expect(await seen()).toEqual({ lights: 2, reading: null });
});
