import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// The tank (#570), with the heir's own dash, sword and collider: what the unit tests stand in for.

type Hook = GameHook & {
	enemies: { id: string; kind: string; state: string; health: number; x: number; z: number; armoured?: boolean; breaks?: number }[];
	hud: { teach: { mode: string; text: string | null; left: number } };
	ctx: { time: { speed: number }; entities: { player: { teleport(to: { x: number; y: number; z: number }): void; facing: { set(x: number, y: number, z: number): void } } } };
};

/** Stop the clock in the toll house, the heir `off` metres west of its tank, which is up and has turned to them. */
async function meet(page: Page, kingdom: string, off: number): Promise<void> {
	await bootGame(page, kingdom, 'renderer=none');
	await page.evaluate((d) => {
		const g = window.__game as Hook;
		g.ctx.time.speed = 0;
		g.do('enterRoom', 'toll-house');
		g.do('clearEnemies');
		g.do('spawnEnemy', 'tank', 1, 2);
		g.ctx.entities.player.teleport({ x: 1 - d, y: 0, z: 2 });
		g.ctx.entities.player.facing.set(1, 0, 0);
		g.step(50);
	}, off);
}

test('a sword barely marks a tank, and the heir\'s dash strike knocks its boat off', async ({ page }) => {
	await meet(page, 'tank-break', 4);
	const out = await page.evaluate(() => {
		const g = window.__game as Hook;
		const tank = () => ({ ...g.enemies.find((e) => e.kind === 'tank')! });
		const tap = (action: string, steps: number) => {
			g.press(action, true);
			g.step(1);
			g.press(action, false);
			g.step(steps);
		};
		const heir = g.playerPosition!;
		g.ctx.entities.player.teleport({ x: tank().x - 2, y: 0, z: tank().z });
		g.ctx.entities.player.facing.set(1, 0, 0);
		g.step(1);
		const full = tank().health;
		tap('attack', 2);
		const swung = tank();
		g.ctx.entities.player.teleport({ x: tank().x - 3.5, y: 0, z: tank().z });
		g.ctx.entities.player.facing.set(1, 0, 0);
		g.step(20);
		tap('dash', 3);
		tap('attack', 2);
		return { full, swung, struck: tank(), events: g.events, heir };
	});
	expect(out.swung).toMatchObject({ health: out.full - 0.25, armoured: true });
	expect(out.struck).toMatchObject({ health: out.swung.health - 2, armoured: false, breaks: 1, state: 'open' });
	expect(out.events).toContain('enemy:armour-broken');
});

test('a tank stops a walking heir instead of being shoved along, and a dash goes through it', async ({ page }) => {
	await meet(page, 'tank-solid', 3);
	const out = await page.evaluate(() => {
		const g = window.__game as Hook;
		const tank = () => g.enemies.find((e) => e.kind === 'tank')!;
		g.do('healPlayer', 9);
		const from = tank().x;
		g.move(1, 0);
		g.step(40);
		const walked = { gap: tank().x - g.playerPosition!.x, moved: Math.abs(tank().x - from) };
		g.press('dash', true);
		g.step(1);
		g.press('dash', false);
		g.step(12);
		g.move(0, 0);
		return { walked, passed: g.playerPosition!.x - tank().x };
	});
	expect(out.walked.gap).toBeGreaterThan(1.1);
	// Its own steps towards the heir only: a shove would be metres.
	expect(out.walked.moved).toBeLessThan(1.3);
	expect(out.passed).toBeGreaterThan(0.8);
});

test('a tank that gets up says what breaks it, for as long as it takes, until the family has done it', async ({ page }) => {
	await bootGame(page, 'tank-hint', 'renderer=none');
	const teach = () => page.evaluate(() => (window.__game as Hook).hud.teach);
	/** Into the toll house with the clock stopped and only its tank there, the heir `x` metres along the room. */
	const enter = (x: number, steps: number) =>
		page.evaluate(
			([at, n]) => {
				const g = window.__game as Hook;
				g.ctx.time.speed = 0;
				g.do('enterRoom', 'toll-house');
				g.do('clearEnemies');
				g.do('spawnEnemy', 'tank', 1.2, 3.6);
				g.ctx.entities.player.teleport({ x: at, y: 0, z: 0 });
				g.step(n);
			},
			[x, steps] as const,
		);
	// Every line read out, and when it was written.
	await page.evaluate(() => {
		const said: { text: string; at: number }[] = ((window as unknown as { said: { text: string; at: number }[] }).said = []);
		new MutationObserver((changes) => {
			for (const c of changes) for (const n of c.addedNodes) said.push({ text: n.textContent ?? '', at: performance.now() });
		}).observe(document.querySelector('.hud-live')!, { childList: true });
	});
	const said = () => page.evaluate(() => (window as unknown as { said: { text: string; at: number }[] }).said);
	await enter(-8, 60);
	// Asleep across the room, it is a wreck like any other.
	expect((await teach()).mode).not.toBe('armour');
	const HINT = 'Press Space, then J as you dash, to knock its boat off.';
	// It gets up, and the heir is hit in the same frame: the hint is still read, and for long enough (#586).
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: -4.5, y: 0, z: 2 });
		g.step(5);
		g.do('damagePlayer', 1);
	});
	await expect.poll(teach).toMatchObject({ mode: 'armour', text: 'Space J Strike out of a dash to knock its boat off.' });
	await expect.poll(async () => (await said()).map((s) => s.text).join(' | '), { timeout: 15_000 }).toMatch(/to knock its boat off\. \| .*2 of 3 hearts/);
	const lines = await said();
	const at = lines.findIndex((s) => s.text === HINT);
	expect(lines[at + 1]!.at - lines[at]!.at).toBeGreaterThan(2000);
	// It doesn't time out: an heir who walks away takes it down, and coming back brings it up again (#611).
	expect((await teach()).left).toBe(Infinity);
	await page.evaluate(() => (window.__game as Hook).do('enterRoom', 'drowned-orchard'));
	expect((await teach()).mode).not.toBe('armour');
	await enter(-4.5, 60);
	await expect.poll(teach).toMatchObject({ mode: 'armour', text: 'Space J Strike out of a dash to knock its boat off.' });
	await page.evaluate(() => {
		const g = window.__game as Hook & { ctx: { bus: { emit(type: string, payload: unknown): void } } };
		const tank = g.enemies.find((e) => e.kind === 'tank')!;
		g.ctx.bus.emit('player:attack', { origin: { x: tank.x, y: 0.5, z: tank.z }, direction: { x: 1, y: 0, z: 0 }, radius: 1, damage: 2, knockback: 5, dashStrike: true });
	});
	await expect(page.locator('.hud-teach-cast')).toHaveAttribute('data-done', 'true');
	await expect.poll(async () => (await teach()).mode, { timeout: 10_000 }).toBe('none');
	await enter(-4.5, 60);
	expect((await teach()).mode).toBe('none');
});

test('a tank can be beaten with the dash and the sword, takes more than one opening, and leaves its coins and nothing else', async ({ page }) => {
	await meet(page, 'tank-beaten', 4);
	const out = await page.evaluate(() => {
		const g = window.__game as Hook;
		const tank = () => g.enemies.find((e) => e.kind === 'tank');
		const tap = (action: string, steps: number) => {
			g.press(action, true);
			g.step(1);
			g.press(action, false);
			g.step(steps);
		};
		const face = (off: number) => {
			const t = tank()!;
			g.ctx.entities.player.teleport({ x: t.x - off, y: 0, z: t.z });
			g.ctx.entities.player.facing.set(1, 0, 0);
		};
		let steps = 0;
		let breaks = 0;
		// Wait out each slam from a distance, then dash in and swing until it shuts.
		while (tank() && steps++ < 400) {
			g.do('healPlayer', 9);
			if (tank()!.state === 'recover' && tank()!.armoured) {
				face(3.5);
				g.step(20);
				tap('dash', 3);
				tap('attack', 2);
			} else if (tank()!.state === 'open') {
				breaks = Math.max(breaks, tank()!.breaks!);
				face(1.7);
				tap('attack', 12);
			} else {
				if (tank()!.state === 'chase') face(2);
				g.step(5);
			}
		}
		g.step(90);
		return { left: g.enemies.length, breaks, events: g.events };
	});
	expect(out.left).toBe(0);
	expect(out.breaks).toBeGreaterThanOrEqual(2);
	expect(out.events).toContain('enemy:died');
	expect(out.events).toContain('loot:dropped');
});

test.describe('on the smallest phone', () => {
	test.use({ hasTouch: true, viewport: { width: 568, height: 320 } });

	for (const scale of [1, 2]) {
		test(`at ${scale * 100}% text what breaks a tank is never written over the heir, however far south they stand (#664)`, async ({ page }) => {
			await page.addInitScript((s) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: s })), scale);
			await bootGame(page, `tank-hint-clear-${scale}`, 'renderer=none&room=otter-holt');
			await page.touchscreen.tap(310, 100);
			await page.evaluate(() => {
				const g = window.__game as Hook;
				g.ctx.time.speed = 0;
				g.do('setSettings', { damageTaken: 0 });
				g.do('clearEnemies');
				g.ctx.entities.player.teleport({ x: 0, y: 0, z: 1 });
				g.do('spawnEnemy', 'tank', 0, -2);
				g.step(60);
			});
			// The room's own line has the column to itself first.
			await expect(page.locator('#hud-teach')).toBeVisible({ timeout: 20_000 });
			const seen = await page.evaluate(async () => {
				const g = window.__game as Hook & { hud: { bodies: { left: number; right: number; top: number; bottom: number }[]; teach: { at: string; shown: boolean } } };
				const el = document.querySelector<HTMLElement>('#hud-teach')!;
				const spots: { z: number; mode: string; at: string; shown: boolean; over: boolean }[] = [];
				for (const z of [1, 3, 5, 6, 7, 7.6]) {
					g.ctx.entities.player.teleport({ x: 0, y: 0, z });
					// The camera comes to rest, and then the hint: its time is the screen's, not the game's.
					g.step(120);
					const from = performance.now();
					for (let i = 0; i < 60 || performance.now() - from < 1000; i++) await new Promise((done) => requestAnimationFrame(done));
					for (const a of el.getAnimations()) a.finish();
					const r = el.getBoundingClientRect();
					const heir = g.hud.bodies[0]!;
					const shown = r.width > 0 && getComputedStyle(el).visibility === 'visible';
					spots.push({ z, mode: g.hud.teach.mode, at: g.hud.teach.at, shown, over: shown && r.left < heir.right && heir.left < r.right && r.top < heir.bottom && heir.top < r.bottom });
				}
				return spots;
			});
			expect(seen.map((s) => s.mode)).toEqual(seen.map(() => 'armour'));
			expect(seen.filter((s) => s.over)).toEqual([]);
			// Still there to be read, at the head of the screen by the south edge.
			expect(seen.at(-1)).toMatchObject({ at: 'head', shown: true });
			expect(seen[0]).toMatchObject({ at: 'foot', shown: true });

			// At the head it stands between the coins and the name, and gives way as the coins' row grows under it.
			const covered = await page.evaluate(async () => {
				const g = window.__game as Hook & { ctx: { run: { pouch: number } }; hud: { teach: { at: string } }; emit(type: string, payload: object): void };
				const el = document.querySelector<HTMLElement>('#hud-teach')!;
				const spots: { coins: string; at: string; shown: boolean; over: string[] }[] = [];
				const look = async (coins: string) => {
					for (let i = 0; i < 4; i++) await new Promise((done) => requestAnimationFrame(done));
					for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
					const r = el.getBoundingClientRect();
					const over = ['.hud-hearts', '.hud-pouch', '.hud-spilled', '.hud-bank', '.hud-tr'].filter((sel) => {
						const c = document.querySelector(sel)!.getBoundingClientRect();
						return c.width > 0 && r.left < c.right && c.left < r.right && r.top < c.bottom && c.top < r.bottom;
					});
					spots.push({ coins, at: g.hud.teach.at, shown: r.width > 0 && getComputedStyle(el).visibility === 'visible', over });
				};
				for (const n of [0, 38, 140]) {
					g.ctx.run.pouch = n;
					await look(String(n));
				}
				g.emit('guardian:fighting', { guardianId: 'old-stag', roomId: g.currentRoom, on: true });
				g.emit('loot:dropped', { kind: 'coin', value: 11, position: { x: 0, y: 0, z: 7 }, sourceId: 'pouch' });
				await look('-11');
				return spots;
			});
			expect(covered).toEqual(['0', '38', '140', '-11'].map((coins) => ({ coins, at: 'head', shown: true, over: [] })));
		});
	}
});
