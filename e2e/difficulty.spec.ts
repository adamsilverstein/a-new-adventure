import { expect, test } from '@playwright/test';
import { bootGame, type GameHook } from './game';

type Hook = GameHook & {
	ctx: { time: { speed: number; fixedDt: number }; bus: { on(type: string, fn: (p: unknown) => void): () => void } };
};

/** Game seconds from walking in to the first lost heart and to the heir's death, or null if it didn't come. */
interface Ambush {
	firstHit: number | null;
	died: number | null;
}

/**
 * #213: the first room through each village exit gives a fresh heir a beat before anything charges.
 * The heir walks in from the village for half a second (about 3.5 m, past the doorway) and stops,
 * the way a new player stops to look. Game time is hand-stepped, so a slow page can't change it.
 * Before #213 the market-street rusher landed its first hit 2.85 s in and killed the heir at 6.25 s.
 */
for (const [room, door, mx, my] of [
	['market-street', 'south', 0, -1],
	['well-yard', 'east', -1, 0],
	['pot-corridor', 'west', 1, 0],
] as const) {
	test(`a fresh heir who walks into the ${room} and stops gets a beat before the first hit`, async ({ page }) => {
		await bootGame(page, `difficulty-${room}`, 'renderer=none');
		const out = await page.evaluate(
			([id, doorId, x, y]): Ambush => {
				const g = window.__game as Hook;
				const dt = g.ctx.time.fixedDt;
				g.ctx.time.speed = 0;
				g.do('enterRoom', id, doorId);
				let steps = 0;
				const result: Ambush = { firstHit: null, died: null };
				const offs = [
					g.ctx.bus.on('player:damaged', () => (result.firstHit ??= steps * dt)),
					g.ctx.bus.on('player:died', () => (result.died ??= steps * dt)),
				];
				g.move(x, y);
				const walk = Math.round(0.5 / dt);
				const limit = Math.round(20 / dt);
				while (result.died === null && steps < limit) {
					if (steps === walk) g.move(0, 0);
					g.step(1);
					steps++;
				}
				for (const off of offs) off();
				g.ctx.time.speed = 1;
				return result;
			},
			[room, door, mx, my] as const,
		);
		console.log(`${room}: first hit ${out.firstHit?.toFixed(2) ?? 'none'} s, died ${out.died?.toFixed(2) ?? 'no'} s`);
		if (out.firstHit !== null) expect(out.firstHit).toBeGreaterThanOrEqual(4.5);
	});
}

test('walking home from a trip past the first room refills the hearts, and a hop back does not (#239)', async ({ page }) => {
	await bootGame(page, 'difficulty-home', 'renderer=none');
	const hearts = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('enterRoom', 'market-street', 'south');
		g.do('damagePlayer', 2);
		g.do('enterRoom', 'village', 'north');
		const hop = g.hearts.hearts;
		g.do('enterRoom', 'market-street', 'south');
		g.do('enterRoom', 'back-alley', 'south');
		g.do('enterRoom', 'market-street', 'north');
		g.do('enterRoom', 'village', 'north');
		return { hop, home: g.hearts.hearts, max: g.hearts.max, healed: g.events.includes('player:healed') };
	});
	expect(hearts).toEqual({ hop: 1, home: 3, max: 3, healed: true });
});
