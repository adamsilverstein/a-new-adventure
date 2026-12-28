import { buildShaders, expect, test } from './game';

/** The river breaks beside the bridge as Tollan's club sticks, and goes when he yields (#778). */

interface Hook {
	ctx: { time: { elapsed: number }; entities: { player: { teleport(p: { x: number; y: number; z: number }): void } }; renderer: { info: { programs: unknown[] } } };
	guardian: { state: string; x: number; z: number } | null;
	surge: { warm: boolean; t: number | null; great: boolean } | null;
	emit(type: string, payload: unknown): void;
	do(action: string, ...args: unknown[]): unknown;
}

test.setTimeout(120_000);

test('the river rises with each stuck club, great and then low, and is gone when he yields (#778)', async ({ page }) => {
	await page.goto('/?room=ruined-bridge&skipIntro=1');
	await page.waitForFunction(() => (window as unknown as { __game?: Hook }).__game?.surge?.warm);
	await buildShaders(page);
	const seen = await page.evaluate(async () => {
		const g = (window as unknown as { __game: Hook }).__game;
		const frame = () => new Promise((done) => requestAnimationFrame(done));
		const heir = g.ctx.entities.player;
		/** Stand at club length and step aside late, until the club sticks. */
		const stick = async () => {
			let since: number | null = null;
			for (let i = 0; i < 2500; i++) {
				await frame();
				g.do('healPlayer', 9);
				const { state, x, z } = g.guardian!;
				since = state === 'slam-tell' ? (since ?? g.ctx.time.elapsed) : null;
				if (state === 'stalk') heir.teleport({ x: Math.max(-2, Math.min(2, x)), y: 0, z: Math.min(10, z + 4.4) });
				if (since !== null && g.ctx.time.elapsed - since > 0.65) heir.teleport({ x: x > 0 ? -1.9 : 1.9, y: 0, z: z + 2.3 });
				if (state === 'stuck') return;
			}
			throw new Error('the club never stuck');
		};
		const { x, z } = g.guardian!;
		heir.teleport({ x, y: 0, z: z + 2 });
		g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 0.1, knockback: 0 });
		const programs = g.ctx.renderer.info.programs.length;
		await stick();
		const first = { up: g.surge!.t !== null, great: g.surge!.great };
		// The wave is shorter than the opening (surge.test.ts), so it is over in time if it never falls behind the fight.
		const stuck = g.ctx.time.elapsed;
		let behind = 0;
		while (g.guardian!.state === 'stuck') {
			if (g.surge!.t !== null) behind = Math.max(behind, g.ctx.time.elapsed - stuck - g.surge!.t);
			await frame();
		}
		await frame();
		const after = g.surge!.t;
		await stick();
		await frame();
		const second = { up: g.surge!.t !== null, great: g.surge!.great };
		for (let n = 0; n < 200 && g.guardian!.state === 'stuck'; n++) g.do('hurtGuardian', 100);
		await frame();
		// It sinks: still there as he goes down, and soon gone.
		const sinking = g.surge!.t !== null;
		const down = g.ctx.time.elapsed;
		while (g.surge!.t !== null && g.ctx.time.elapsed - down < 2) await frame();
		return { sinking, first, behind, after, second, state: g.guardian!.state, yielded: g.surge!.t, built: g.ctx.renderer.info.programs.length - programs };
	});
	expect(seen.first).toEqual({ up: true, great: true });
	expect(seen.behind).toBeLessThan(0.05);
	expect(seen.after).toBeNull();
	expect(seen.second).toEqual({ up: true, great: false });
	expect(seen.state).not.toBe('stuck');
	expect(seen.sinking).toBe(true);
	expect(seen.yielded).toBeNull();
	expect(seen.built).toBe(0);
});
