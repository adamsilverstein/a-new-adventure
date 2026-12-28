import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, noPixels, test, type GameHook } from './game';

test.beforeEach(({ page }) => noPixels(page));

interface LootState {
	coins: number;
	looseValue: number;
	relics: string[];
	labelled: string[];
	bankSpot: { x: number; y: number; z: number } | null;
}

type Hook = GameHook & {
	loot: LootState;
	kingdom: { bank: number; relics: { id: string; roomId: string; position: { x: number; z: number }; coins: number; generation: number }[] };
	ctx: {
		entities: {
			player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } };
			damageables: { all(): { id: string; kind: string; subkind: string; position(): { x: number; z: number } }[] };
		};
	};
};

const game = (page: Page) =>
	page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		return { events: g.events, loot: g.loot, kingdom: g.kingdom, bank: g.bank, pouch: g.pouch };
	});
const teleport = (page: Page, x: number, z: number) =>
	page.evaluate(([x, z]) => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x, y: 0, z }), [x, z]);

/** Drop coins at the heir's feet and wait for the magnet to bring them in. */
async function fillPouch(page: Page, value: number): Promise<void> {
	await page.evaluate((v) => window.__game!.do('dropLoot', v), value);
	await page.waitForFunction((v) => window.__game?.pouch === v, value);
}

test('a smashed pot sprays coins that fly into the pouch', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'loot-spray');
	const pot = await page.evaluate(() => {
		const p = (window.__game as unknown as Hook).ctx.entities.damageables.all().find((d) => d.subkind === 'pot')!;
		return p.position();
	});
	await teleport(page, pot.x - 1, pot.z);
	await page.evaluate(() => (window.__game as unknown as Hook).ctx.entities.player.facing.set(1, 0, 0));
	await page.keyboard.press('KeyJ');

	// Polling can miss the coins on the floor on a slow runner, so the event order shows they landed first.
	await page.waitForFunction(() => (window.__game?.pouch ?? 0) > 0);
	// A coin thrown far along the swing can land outside the magnet: step over to sweep it up.
	await teleport(page, pot.x + 1.5, pot.z);
	await page.waitForFunction(() => (window.__game as unknown as Hook).loot.coins === 0);
	const events = (await game(page)).events;
	expect(events.indexOf('loot:dropped')).toBeLessThan(events.indexOf('loot:picked'));
	// Not instant: the first coin reaches the pouch only after the spray has settled (0.32 s of game time).
	const gap = await page.evaluate(() => {
		const log = (window.__game!.ctx as { bus: { log: { type: string; t: number }[] } }).bus.log;
		return log.find((e) => e.type === 'loot:picked')!.t - log.find((e) => e.type === 'loot:dropped')!.t;
	});
	expect(gap).toBeGreaterThanOrEqual(300);
	expect(errors).toEqual([]);
});

test('a hit that spills coins says so (#215)', async ({ page }) => {
	await bootGame(page, 'loot-spill-cue', 'renderer=none');
	await fillPouch(page, 20);
	await page.evaluate(() => window.__game!.do('damagePlayer', 1));
	await expect(page.locator('.loot-float')).toContainText(/Dropped \d+ coins - grab them!/);
});

test('a spill of one coin says coin, not coins (#235)', async ({ page }) => {
	await bootGame(page, 'loot-spill-one', 'renderer=none');
	await fillPouch(page, 2);
	await page.evaluate(() => window.__game!.do('damagePlayer', 1));
	await expect(page.locator('.loot-float')).toContainText('Dropped 1 coin - grab it!');
});

test('two hits leave one line over the heir, about the second (#709)', async ({ page }) => {
	await bootGame(page, 'loot-spill-twice', 'renderer=none');
	await fillPouch(page, 40);
	const lines = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook & { ctx: { run: { pouch: number } } };
		const texts = () => [...document.querySelectorAll('.loot-float > div')].map((e) => e.textContent);
		g.do('damagePlayer', 0.5);
		const first = texts();
		g.step(90);
		g.ctx.run.pouch = 20;
		g.do('damagePlayer', 0.5);
		return { first, second: texts() };
	});
	expect(lines.first).toEqual(['Dropped 6 coins - grab them!']);
	expect(lines.second).toEqual(['Dropped 3 coins - grab them!']);
});

test('a spill with nobody about takes the place of the words by the pouch (#709)', async ({ page }) => {
	await bootGame(page, 'loot-spill-after-foe', 'renderer=none');
	const seen = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook & { ctx: { run: { pouch: number }; entities: { foeUp(): boolean; player: { position: { x: number; z: number } } } } };
		const said = () => [...document.querySelectorAll<HTMLElement>('.hud-spilled, .hud-pouch-short, .loot-float > div')].filter((e) => !e.hidden).map((e) => e.innerText);
		const { x, z } = g.ctx.entities.player.position;
		g.do('clearEnemies');
		g.do('spawnEnemy', 'rusher', x + 3, z);
		for (let n = 0; n < 300 && !g.ctx.entities.foeUp(); n++) g.step(1);
		g.ctx.run.pouch = 40;
		g.do('damagePlayer', 0.5);
		const near = said();
		g.do('clearEnemies');
		g.step(90);
		g.ctx.run.pouch = 40;
		g.do('damagePlayer', 0.5);
		return { near, alone: said() };
	});
	expect(seen).toEqual({ near: ['-6', 'Grab the coins!'], alone: ['Dropped 6 coins - grab them!'] });
});

test('the words by the pouch stay behind when the heir leaves the room, as the coins do not (#709)', async ({ page }) => {
	await bootGame(page, 'loot-spill-leave', 'room=forest-edge&renderer=none');
	const seen = await page.evaluate(async () => {
		const g = window.__game as unknown as Hook & { ctx: { run: { pouch: number }; entities: { foeUp(): boolean; player: { position: { x: number; z: number } } } } };
		const said = () => [...document.querySelectorAll<HTMLElement>('.hud-spilled, .hud-pouch-short')].filter((e) => !e.hidden).map((e) => e.innerText);
		const { x, z } = g.ctx.entities.player.position;
		g.do('clearEnemies');
		g.do('spawnEnemy', 'rusher', x + 3, z);
		for (let n = 0; n < 300 && !g.ctx.entities.foeUp(); n++) g.step(1);
		g.ctx.run.pouch = 40;
		g.do('damagePlayer', 0.5);
		const near = said();
		g.do('enterRoom', 'village');
		return { near, after: said(), pouch: g.ctx.run.pouch };
	});
	expect(seen).toEqual({ near: ['-6', 'Grab the coins!'], after: [], pouch: 40 });
});

for (const [width, height, scale] of [
	[844, 390, 1],
	[568, 320, 1],
	[568, 320, 2],
] as const) {
	test(`with an enemy up, a spill is said by the pouch, the first two with what to do about it, at ${width}x${height} and ${scale * 100}% text (#709)`, async ({ page }) => {
		await page.setViewportSize({ width, height });
		await page.addInitScript((s) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: s })), scale);
		await bootGame(page, `loot-spill-foe-${width}-${scale}`, 'renderer=none');
		const hits = await page.evaluate(async () => {
			const g = window.__game as unknown as Hook & { ctx: { run: { pouch: number }; entities: { foeUp(): boolean; player: { position: { x: number; z: number } } } } };
			const seen = [];
			for (let i = 0; i < 3; i++) {
				g.do('clearEnemies');
				const { x, z } = g.ctx.entities.player.position;
				g.do('spawnEnemy', 'rusher', x + 3, z);
				for (let n = 0; n < 300 && !g.ctx.entities.foeUp(); n++) g.step(1);
				g.ctx.run.pouch = 40;
				g.do('healPlayer', 9);
				g.do('damagePlayer', 0.5);
				await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
				for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
				const grab = document.querySelector<HTMLElement>('.hud-pouch-short')!;
				const box = grab.getBoundingClientRect();
				const heir = document.querySelector('.hud-tr')!.getBoundingClientRect();
				seen.push({ pouch: document.querySelector<HTMLElement>('.hud-spilled')!.innerText, grab: grab.hidden ? null : grab.innerText, clear: grab.hidden || (box.left >= 0 && box.right < heir.left), over: document.querySelector('.loot-float')!.textContent });
				// The next is a new line, not more of this one.
				g.do('clearEnemies');
				while (!grab.hidden) await new Promise((done) => requestAnimationFrame(done));
			}
			return seen;
		});
		const line = { pouch: '-6', clear: true, over: '' };
		expect(hits).toEqual([{ ...line, grab: 'Grab the coins!' }, { ...line, grab: 'Grab the coins!' }, { ...line, grab: null }]);
	});
}

for (const [width, height, scale, touch] of [
	[844, 390, 1, true],
	[568, 320, 2, true],
	[1280, 720, 1, false],
] as const) {
	test.describe(`in a boss fight at ${width}x${height} and ${scale * 100}% text`, () => {
		test.use({ viewport: { width, height }, hasTouch: touch });

		test('a spill is said in the row of the coins, not over the boss', async ({ page }) => {
			await page.addInitScript((s) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: s })), scale);
			await bootGame(page, `loot-spill-boss-${width}`, 'renderer=none&room=guardian-glade');
			if (touch) await page.touchscreen.tap(width * 0.5, height * 0.4);
			// In one go: the line is up for 2.4 seconds, which a slow machine can spend between two calls.
			const seen = await page.evaluate(async () => {
				const g = window.__game as unknown as Hook & { emit(type: string, payload: unknown): void; ctx: { run: { pouch: number }; kingdom: { update(fn: (k: { bank: number }) => void): void } } };
				const about = { guardianId: 'old-stag', roomId: 'guardian-glade' };
				const box = (e: Element) => {
					const { left, top, right, bottom } = e.getBoundingClientRect();
					return { left, top, right, bottom };
				};
				g.ctx.run.pouch = 70;
				// Three figures at home take the most room the row is likely to need.
				g.ctx.kingdom.update((k) => void (k.bank = 250));
				g.emit('guardian:fighting', { ...about, on: true });
				window.__game!.do('damagePlayer', 1);
				await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
				const el = document.querySelector('.hud-spilled')!;
				const rises = () => el.getAnimations().filter((a) => a.playState === 'running').length;
				for (const a of el.getAnimations()) a.finish();
				// A second hit while the first number is up plays the rise again.
				const spill = (value: number) => g.emit('loot:dropped', { dropId: 'again', position: { x: 0, y: 0, z: 0 }, value, sourceId: 'pouch' });
				const done = rises();
				spill(7);
				const again = { done, second: rises(), text: el.textContent };
				spill(11);
				for (const a of el.getAnimations()) a.finish();
				const fight = {
					again,
					text: el.textContent,
					box: box(el),
					row: box(document.querySelector('.hud-coins')!),
					others: ['.hud-pouch', '.hud-bank', '.hud-hearts', '.hud-tr', '#touch-controls .touch-button:not([hidden])'].flatMap((s) => [...document.querySelectorAll(s)].map(box)),
					over: document.querySelector('.loot-float')!.textContent,
				};
				g.emit('guardian:fighting', { ...about, on: false });
				return fight;
			});
			expect(seen.text).toBe('-11');
			expect(seen.again).toEqual({ done: 0, second: 1, text: '-7' });
			expect(seen.over, 'nothing is said over the heir').toBe('');
			expect(seen.box.right).toBeGreaterThan(seen.box.left);
			expect(seen.box.top).toBeGreaterThanOrEqual(seen.row.top - 1);
			expect(seen.box.bottom).toBeLessThanOrEqual(seen.row.bottom + 1);
			expect(seen.others.filter((o) => o.left < seen.box.right && seen.box.left < o.right && o.top < seen.box.bottom && seen.box.top < o.bottom)).toEqual([]);
			await expect(page.locator('.hud-spilled')).toBeHidden({ timeout: 20_000 });
		});
	});
}

test('banking at the family house keeps the coins across a reload', async ({ page }) => {
	await bootGame(page, 'loot-bank');
	await fillPouch(page, 12);
	const spot = (await game(page)).loot.bankSpot!;
	expect(spot).not.toBeNull();
	await teleport(page, spot.x, spot.z + 1.2);
	await page.keyboard.press('KeyE');
	await page.waitForFunction(() => window.__game?.bank === 12 && window.__game.pouch === 0);
	expect((await game(page)).events).toContain('loot:banked');

	await gotoGame(page, '/?seed=1&skipIntro=1&kingdom=loot-bank');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	expect(await page.evaluate(() => window.__game!.bank)).toBe(12);
});

test('death leaves a relic the next heir recovers and must carry home', async ({ page }) => {
	// Drawn in software on CI, this one took 28 to 66 s of its 60, and nothing in it looks at the picture.
	await bootGame(page, 'loot-relic', 'renderer=none');
	await teleport(page, 1, 4);
	await fillPouch(page, 9);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => (window.__game as unknown as Hook).kingdom.relics.length === 1);
	const [relic] = (await game(page)).kingdom.relics;
	expect(relic).toMatchObject({ roomId: 'village', coins: 9, generation: 1 });
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(0);

	// The next heir starts in the village, where the relic waits.
	await page.waitForFunction(() => window.__game?.generation === 2);
	// generation/ may hold run 2 behind a "Continue as <heir>" prompt; accept it when it's up.
	await page.waitForFunction(
		() => {
			const g = window.__game as unknown as GameHook & { awaitingContinue?: number | null };
			if (g.awaitingContinue) g.do('continueRun');
			return g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
		},
		undefined,
		{ timeout: 10_000 },
	);
	await page.waitForFunction((id) => (window.__game as unknown as Hook).loot.relics.includes(id), relic.id);
	await teleport(page, relic.position.x, relic.position.z);
	await page.waitForFunction(() => window.__game?.events.includes('relic:recovered'));
	await page.waitForFunction(() => window.__game?.pouch === 9);
	const after = await game(page);
	expect(after.kingdom.relics).toEqual([]);
	expect(after.bank).toBe(0);
});

// #407 L8: the label over the cairn showed through the death veil, over "has fallen" and under Continue.
test("a fallen heir's relic keeps its label down under the death veil, and shows it to the next heir", async ({ page }) => {
	await bootGame(page, 'loot-relic-veil', 'renderer=none');
	await teleport(page, 1, 4);
	await fillPouch(page, 9);
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(() => (window.__game as unknown as Hook).loot.relics.length === 1);
	await expect(page.locator('.hud-veil[data-mode="death"]')).toBeVisible();
	await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	expect((await game(page)).loot.labelled).toEqual([]);
	const [relic] = (await game(page)).kingdom.relics;

	await page.waitForFunction(
		() => {
			const g = window.__game as unknown as GameHook & { awaitingContinue?: number | null };
			if (g.awaitingContinue) g.do('continueRun');
			return g.generation === 2 && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
		},
		undefined,
		{ timeout: 20_000 },
	);
	await page.waitForFunction((id) => (window.__game as unknown as Hook).loot.relics.includes(id), relic!.id);
	// Near enough to read, not near enough to take it up.
	await teleport(page, relic!.position.x + 3, relic!.position.z);
	await page.waitForFunction((id) => (window.__game as unknown as Hook).loot.labelled.includes(id), relic!.id);
});

test('a spend takes coins from the pouch, all or nothing (#279)', async ({ page }) => {
	await bootGame(page, 'loot-spend', 'renderer=none');
	await fillPouch(page, 40);
	expect(await page.evaluate(() => window.__game!.do('spend', 30, 'toll'))).toBe('pouch:spent');
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(10);
	// Short: nothing is taken, not even the 10.
	expect(await page.evaluate(() => window.__game!.do('spend', 30, 'toll'))).toBe('pouch:refused');
	expect(await page.evaluate(() => window.__game!.pouch)).toBe(10);
	const events = (await game(page)).events;
	expect(events.filter((e) => e === 'pouch:spent' || e === 'pouch:refused')).toEqual(['pouch:spent', 'pouch:refused']);
});
