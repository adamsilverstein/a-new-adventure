import { bootGame, expect, test, type GameHook } from './game';

type Hook = GameHook & {
	enemies: { id: string; kind: string; x: number; z: number }[];
	emit(type: string, payload: unknown): void;
	ctx: {
		time: { speed: number };
		entities: { player: { teleport(p: object): void }; damageables: { all(): { id: string; subkind: string; position(): { x: number; z: number } }[] } };
	};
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
		g.ctx.time.speed = 1;
		return { inHedge, crossed };
	});
	expect(out.crossed).toBe(true);
	// 1.5 m of hedge at full chase speed (3.4 m/s) takes about 26 steps; slowed, well over twice that.
	expect(out.inHedge).toBeGreaterThan(55);
});

test('a hedge broken earlier in the run no longer slows anyone after the heir comes back', async ({ page }) => {
	await bootGame(page, 'brambles-broken');
	const out = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', 'bramble-path');
		g.do('clearEnemies');
		g.ctx.time.speed = 0;
		// Break every divider bramble through combat/, as swings would.
		for (const d of g.ctx.entities.damageables.all().filter((d) => d.subkind === 'bramble' && d.id.includes('divider'))) {
			const p = d.position();
			g.emit('player:attack', { origin: { x: p.x, y: 0.5, z: p.z }, direction: { x: 0, y: 0, z: 1 }, radius: 0.3, damage: 5, knockback: 6 });
		}
		const left = g.ctx.entities.damageables.all().filter((d) => d.subkind === 'bramble' && d.id.includes('divider')).length;
		// Leave and come back: world/ keeps them broken for the run; enemies/ must too.
		g.do('enterRoom', 'forest-edge');
		g.do('enterRoom', 'bramble-path');
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: 2, y: 0, z: 3 });
		g.do('spawnEnemy', 'rusher', 2, -3.2);
		let inHedge = 0;
		let crossed = false;
		for (let i = 0; i < 600 && !crossed; i++) {
			g.step(1);
			const r = g.enemies[0]!;
			if (Math.abs(r.z + 1) < 0.75) inHedge++;
			crossed = r.z > 0;
		}
		// Unfreeze before the page closes: left frozen after the smashes, it hung the browser and the next test's page load.
		g.ctx.time.speed = 1;
		return { left, inHedge, crossed };
	});
	expect(out.left).toBe(0);
	expect(out.crossed).toBe(true);
	expect(out.inHedge).toBeLessThan(40);
});

test('an heir held up by a bramble is told to cut it, until the family has cut one (#665)', async ({ page }) => {
	await bootGame(page, 'brambles-cut');
	type Hud = Hook & { hud: { interact: string | null }; move(x: number, y: number): void };
	const hint = () => page.evaluate(() => (window.__game as unknown as Hud).hud.interact);
	/** Walk up the lane to Ember hollow's north way out, as far as the brambles let the heir. */
	const upTheLane = () =>
		page.evaluate(() => {
			const g = window.__game as unknown as Hud;
			g.do('enterRoom', 'ember-hollow');
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: 0.1, y: 0, z: -4.8 });
			g.move(0, -1);
			g.step(1);
			// Read before the page is let go: a slow round trip could outlast the half second.
			return g.hud.interact;
		});
	expect(await upTheLane()).toBeNull();
	await expect.poll(hint).toBe('J Cut');
	await expect(page.locator('.hud-interact-verb')).toHaveText('Cut');
	await page.keyboard.press('KeyJ');
	await expect.poll(() => page.evaluate(() => window.__game!.events.includes('breakable:smashed'))).toBe(true);
	await expect.poll(hint).toBeNull();

	// The next heir meets fresh brambles, and the family knows.
	await page.evaluate(() => window.__game!.do('nextGeneration'));
	await page.waitForFunction(() => window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('run:ended'));
	await upTheLane();
	await page.waitForFunction(() => window.__game!.playerPosition!.z < -5.4);
	await page.waitForTimeout(1200);
	expect(await hint()).toBeNull();
});
