import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test } from './game';

type Hook = NonNullable<Window['__game']> & { paused: boolean; ctx: { time: { speed: number }; run: { pouch: number } } };
/** Menu tests are DOM-only; skipping WebGL keeps them fast on software-rendered CI runners. */
const MENU_ONLY = 'renderer=none';

/** A death handoff as generation/ runs it: run:ended, then generation:started, with run:started held for run:continue. */
const handoff = (page: Page) =>
	page.evaluate(() => {
		const hook = window.__game as unknown as { emit(type: string, payload: unknown): void; generation: number; heir: string };
		hook.emit('run:ended', { runId: 'test', cause: 'died', durationMs: 1 });
		hook.emit('generation:started', { generation: hook.generation, heirName: hook.heir, changedRooms: [] });
	});

/** Run `fn` against window.__game in the page. */
const g = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

test.describe('hud', () => {
	test('draws half hearts after a half-heart hit', async ({ page }) => {
		await bootGame(page, 'hud-hearts');
		const hearts = page.locator('.hud-hearts');
		await expect(hearts.locator('.hud-heart')).toHaveCount(3);
		await page.evaluate(() => window.__game!.do('damagePlayer', 0.5));
		await expect(hearts).toHaveAttribute('aria-label', '2.5 of 3 hearts');
		await expect(hearts.locator('.hud-heart[data-fill="part"]')).toHaveCount(1);
		await expect(hearts.locator('.hud-heart[data-fill="full"]')).toHaveCount(2);
	});

	test('a fat pouch grows and strains, and banking shows in the bank', async ({ page }) => {
		await bootGame(page, 'hud-pouch');
		const pouch = page.locator('.hud-pouch');
		await expect(pouch).toHaveAttribute('data-tier', '0');
		// Dulled, not see-through: its dark edge has to hold on white water (#828).
		await expect(pouch.locator('.hud-bag')).toHaveCSS('opacity', '1');
		await expect(pouch.locator('.hud-pouch-count')).toHaveCSS('opacity', '1');
		await page.evaluate(() => ((window.__game!.ctx as { run: { pouch: number } }).run.pouch = 5));
		await expect(pouch).toHaveAttribute('data-tier', '1');
		await expect(pouch).toHaveAttribute('data-risk', 'false');
		await page.evaluate(() => ((window.__game!.ctx as { run: { pouch: number } }).run.pouch = 40));
		await expect(pouch).toHaveAttribute('data-tier', '3');
		await expect(pouch).toHaveAttribute('data-risk', 'true');
		await expect(pouch).toHaveAttribute('aria-label', '40 coins carried, at risk');
		await expect(page.locator('.hud-tr')).toHaveAttribute('aria-label', /Generation 1, \w+/);
	});

	test('shows the interact key over a chest in reach', async ({ page }) => {
		await bootGame(page, 'hud-interact');
		const bubble = page.locator('#hud-interact');
		await expect(bubble).toBeHidden();
		await page.evaluate(() => {
			type Ctx = { entities: { player: { position: { x: number; z: number } }; interactables: { add(i: unknown): () => void } } };
			const ctx = window.__game!.ctx as Ctx;
			const at = ctx.entities.player.position;
			(window as unknown as { off: () => void }).off = ctx.entities.interactables.add({
				id: 'test-chest',
				roomId: 'village',
				position: () => ({ x: at.x + 0.5, y: 0, z: at.z }),
				radius: 1.5,
				prompt: 'prompt.open',
				enabled: () => true,
				interact: () => {},
			});
		});
		await expect(bubble).toBeVisible();
		await expect(bubble).toContainText('E');
		// Wordless on screen; the verb is for screen readers.
		await expect(page.locator('.hud-interact-key')).toHaveText('E');
		await expect(bubble).toContainText('Open');
		// Follows a remap.
		await page.evaluate(() => {
			const s = window.__game!.settings as { bindings: { keyboard: Record<string, string[]> } };
			window.__game!.do('setSettings', { bindings: { ...s.bindings, keyboard: { ...s.bindings.keyboard, interact: ['KeyF'] } } });
		});
		await expect(page.locator('.hud-interact-key')).toHaveText('F');
		await page.evaluate(() => (window as unknown as { off: () => void }).off());
		await expect(bubble).toBeHidden();
	});

	test('shows the inherited item and the ancestor note', async ({ page }) => {
		await bootGame(page, 'hud-inherit');
		await page.evaluate(() => {
			const hook = window.__game as unknown as { emit(type: string, payload: unknown): void };
			hook.emit('item:granted', { itemId: 'iron-ring', source: 'inherited-chest' });
			hook.emit('note:shown', { text: 'Mind the cellar.', author: 'Aldric' });
		});
		await expect(page.locator('.hud-item')).toBeVisible();
		await expect(page.locator('.hud-item')).toContainText('Iron ring');
		await expect(page.locator('.hud-note')).toContainText('Mind the cellar.');
		await expect(page.locator('.hud-note')).toContainText('Aldric');
	});

	test('at 200% text the ancestor note stays clear of the spell glyph (#127)', async ({ page }) => {
		await bootGame(page, 'hud-note-200', 'renderer=none');
		const { note, spell, seen } = await page.evaluate(async () => {
			const hook = window.__game as unknown as { emit(type: string, payload: unknown): void; do(a: string, ...args: unknown[]): unknown };
			hook.do('setSettings', { textScale: 2 });
			const ember = { id: 'ember', damage: 1, radius: 0.5, cooldownMs: 1200 };
			const mods = { attackDamage: 0, smashRadius: 1, smashDamage: 0, dashDistance: 1, magnetRadius: 1, maxHearts: 0, spell: ember, glow: [] };
			hook.emit('magic:changed', { items: ['ember-charm'], stacks: { 'ember-charm': 1 }, mods });
			hook.emit('note:shown', { text: 'I fell on the stepping stones. In the woodcutter camp, fire drove the woodcutters out. Their path is still open.', author: 'Bryn' });
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
			// Both read at once: the note is up for five seconds (#634), and a slow machine can spend that between two calls.
			const box = (sel: string) => {
				const { x, y, width, height } = document.querySelector(sel)!.getBoundingClientRect();
				return { x, y, width, height };
			};
			return { note: box('.hud-note'), spell: box('.hud-spell'), seen: getComputedStyle(document.querySelector('.hud-note')!).visibility };
		});
		// Out of sight it still has a box (#634), and one that nobody sees proves nothing.
		expect(seen, 'the note is in sight').toBe('visible');
		expect(note.height, 'the note is up').toBeGreaterThan(0);
		expect(spell.height, 'the glyph is up').toBeGreaterThan(0);
		const overlap = note.x < spell.x + spell.width && spell.x < note.x + note.width && note.y < spell.y + spell.height && spell.y < note.y + note.height;
		expect(overlap).toBe(false);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	test('the first generation card shows, then the first run starts with no prompt', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-first-card');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		// The card may already be gone on a slow runner, so check that it was shown, not that it still is.
		await expect.poll(() => g(page, (h) => (h as unknown as { hud: { cardsShown: number } }).hud.cardsShown)).toBe(1);
		await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
		await expect(page.locator('#generation-card')).toBeHidden();
		// generation/ starts the first run itself: no prompt, and the heir can already move.
		await expect(page.locator('.hud-veil')).toBeHidden();
		await expect(page.locator('#hud-continue')).toBeHidden();
		expect(await g(page, (h) => (h.ctx as unknown as { entities: { player: { controllable: boolean } } }).entities.player.controllable)).toBe(true);
	});

	// #407 L2: the painted card leaves its top half clear, and a place caption showed through it under the heir's name.
	test('a place caption waits out of sight under the generation card', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-card-caption&renderer=none');
		await expect(page.locator('#generation-card')).toBeVisible();
		await page.evaluate(() => {
			const hook = window.__game as unknown as { emit(type: string, payload: unknown): void };
			hook.emit('bark:show', { id: 'place-test', text: 'Flowers on the doorstep.', speaker: null, position: null, durationMs: 60_000, channel: 'bark' });
		});
		const caption = page.locator('.hud-captions .hud-bark', { hasText: 'Flowers on the doorstep.' });
		await expect(caption).toHaveCount(1);
		await expect(caption).toBeHidden();
		await page.waitForFunction(() => window.__game!.events.includes('intro:finished'), undefined, { timeout: 30_000 });
		await expect(caption).toBeVisible();
	});

	// #484 review: with the column hidden under the card, a place line sent at load ran most of its time unseen.
	test('a place line sent under the card on a reload is on screen for its time after the card and the letter', async ({ page }) => {
		test.slow();
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-card-reload&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'), undefined, { timeout: 60_000 });
		// A real fall and the real Continue button: generation 2.
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.locator('#hud-continue').click({ timeout: 30_000 });
		await page.waitForFunction(() => window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'), undefined, { timeout: 30_000 });

		// Every returning player's first screen: the card, with the doorstep's line sent under it.
		await gotoGame(page, '/?seed=1&kingdom=hud-card-reload&renderer=none');
		await expect(page.locator('#generation-card')).toBeVisible({ timeout: 30_000 });
		const caption = page.locator('.hud-captions .hud-bark', { hasText: 'flowers on the doorstep' });
		await page.waitForFunction(() => window.__game!.events.includes('bark:show'));
		await expect(caption).toBeHidden();
		const ms = await page.evaluate(() => {
			const shown = (window.__game as unknown as { bus: { log: { type: string; payload: { text?: string; durationMs?: number } }[] } }).bus.log.find((e) => e.type === 'bark:show' && e.payload.text?.includes('flowers on the doorstep'));
			return shown!.payload.durationMs!;
		});
		await page.waitForFunction(() => window.__game!.events.includes('intro:finished'), undefined, { timeout: 30_000 });
		// It lets the ancestor's letter go first (#726).
		await page.evaluate(() => (window.__game as unknown as { emit(type: string, payload: unknown): void }).emit('chest:opened', { chestId: 'inherited-chest', kind: 'inherited', roomId: 'village', position: { x: -11.6, y: 0, z: -3.5 } }));
		await expect(page.locator('.hud-note')).toBeVisible();
		await expect(caption).toBeHidden();
		await expect(caption).toBeVisible({ timeout: 15_000 });
		// Timed in the page from its first showing: up for all but its last fraction of a second.
		const seen = await page.evaluate(
			() =>
				new Promise<number>((done) => {
					const start = performance.now();
					const look = () => (document.querySelector('.hud-captions .hud-bark') ? requestAnimationFrame(look) : done(performance.now() - start));
					look();
				}),
		);
		expect(seen).toBeGreaterThan(ms - 1000);
	});

	test('death veil and the next heir fit the 10 s budget', async ({ page }) => {
		// No renderer: the budget is hud/ and generation/ timing, and CI's software GL ran under 10 fps, which
		// stretched the card to 10.07-10.25 s of game time (#159). #169 keeps the card to real time on slow
		// frames now, and the at-4-fps test covers that; this one stays on hud/ and generation/ alone.
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-death&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));

		// The 10 s design budget is game time: a loaded runner's wall clock also counts its own stalls (#98).
		await page.evaluate(() => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; ctx: { time: { elapsed: number } }; budget?: { died?: number; ready?: number } };
			const budget: { died?: number; ready?: number } = (hook.budget = {});
			hook.bus.on('player:died', () => (budget.died ??= hook.ctx.time.elapsed));
			hook.bus.on('intro:finished', () => {
				if (budget.died !== undefined) budget.ready ??= hook.ctx.time.elapsed;
			});
		});
		await page.evaluate(() => {
			// loot/ drops the relic inside its player:died handler, so hud hears relic:dropped first.
			const hook = window.__game as unknown as { emit(type: string, payload: unknown): void };
			hook.emit('relic:dropped', { relicId: 'relic-test', roomId: 'village', position: { x: 0, y: 0, z: 0 }, coins: 12 });
			window.__game!.do('damagePlayer', 10);
		});
		await expect(page.locator('.hud-death')).toBeVisible();
		// A place line still up would read as part of the death (#580). Read while it is up: one that has run out is hidden too.
		const line = await page.evaluate(async () => {
			(window.__game as unknown as { emit(type: string, payload: unknown): void }).emit('bark:show', { id: 'place', text: 'The market street.', speaker: null, position: null, durationMs: 20_000, channel: 'bark' });
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
			const bark = document.querySelector('.hud-captions .hud-bark');
			return bark && { text: bark.textContent, visibility: getComputedStyle(bark).visibility, veil: document.querySelector<HTMLElement>('.hud-veil')!.dataset.mode };
		});
		expect(line).toEqual({ text: expect.stringContaining('The market street.'), visibility: 'hidden', veil: 'death' });
		await expect(page.locator('.hud-death-relic')).toContainText('12 left where they fell');
		await expect(page.locator('.hud-death')).toContainText('has fallen');
		await page.waitForFunction(() => window.__game!.generation === 2);
		await expect.poll(() => g(page, (h) => (h as unknown as { hud: { cardsShown: number } }).hud.cardsShown)).toBe(2);
		await page.waitForFunction(() => window.__game!.events.filter((e) => e === 'intro:finished').length === 2);
		// The budget is death to the next heir's card and prompt; time spent on the prompt is the player's.
		const budget = await page.evaluate(() => (window.__game as unknown as { budget: { died: number; ready: number } }).budget);
		expect((budget.ready - budget.died) * 1000).toBeLessThan(10_000);
		// With generation/ gating the handoff the prompt is up; the scaffold stub starts the run itself.
		const prompt = page.getByRole('button', { name: /^Continue as / });
		if (await prompt.isVisible()) await prompt.click();
		await page.waitForFunction(() => window.__game!.events.filter((e) => e === 'run:started').length === 2);
		await expect(page.locator('.hud-veil')).toBeHidden();
	});

	test('at about 4 fps the death still hands off to the next heir within 10 s of wall clock', async ({ page }) => {
		test.setTimeout(90_000);
		// A slow laptop: every frame takes 240 ms. The card used to count only 0.1 s of each, so it ran 2.4x long (#169).
		await page.addInitScript(() => {
			window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 240);
			window.cancelAnimationFrame = (id) => window.clearTimeout(id);
		});
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-slow&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await page.evaluate(() => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; wall?: { died?: number; ready?: number } };
			const wall: { died?: number; ready?: number } = (hook.wall = {});
			hook.bus.on('player:died', () => (wall.died ??= performance.now()));
			hook.bus.on('intro:finished', () => {
				if (wall.died !== undefined) wall.ready ??= performance.now();
			});
			window.__game!.do('damagePlayer', 10);
		});
		await page.waitForFunction(() => window.__game!.events.filter((e) => e === 'intro:finished').length === 2);
		const wall = await page.evaluate(() => (window.__game as unknown as { wall: { died: number; ready: number } }).wall);
		expect(wall.ready - wall.died).toBeLessThan(10_000);
		expect(await g(page, (h) => (h as unknown as { hud: { cardsShown: number } }).hud.cardsShown)).toBe(2);
	});

	test('a held confirm press continues only once released', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-continue&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await handoff(page);
		const prompt = page.getByRole('button', { name: /^Continue as / });
		await expect(prompt).toBeFocused({ timeout: 8000 });
		// E is also Interact in play: the press that confirms must not carry into the new run.
		await page.keyboard.down('KeyE');
		await expect(prompt).toBeHidden();
		await page.waitForTimeout(150);
		expect(await page.evaluate(() => window.__game!.events)).not.toContain('run:continue');
		await page.keyboard.up('KeyE');
		await expect.poll(() => page.evaluate(() => window.__game!.events)).toContain('run:continue');
		expect(await page.evaluate(() => window.__game!.events.slice(window.__game!.events.lastIndexOf('run:continue')))).not.toContain('chest:opened');
	});

	/** Runs `at` inside the frame that puts the prompt up, so what it presses is first read by the next frame (#600). */
	const asPromptShows = (page: Page, at: string) =>
		page.evaluate((body) => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void } };
			let done = false;
			hook.bus.on('intro:finished', () => {
				if (done) return;
				done = true;
				new Function('g', body)(window.__game);
			});
		}, at);
	const key = (type: string, code: string, repeat = false) => `window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', key: '${code}', repeat: ${repeat} }));`;
	const continued = (page: Page) => page.evaluate(() => window.__game!.events.includes('run:continue'));

	for (const [name, press] of [
		['a key tapped', key('keydown', 'KeyE') + key('keyup', 'KeyE')],
		['a tap on the touch button', `g.ctx.input.touch.tap('interact');`],
		['a pad button pressed', `const b = window.__pad.buttons; const i = g.settings.bindings.gamepad.interact[0]; b[i].pressed = true; setTimeout(() => (b[i].pressed = false), 200);`],
	] as const) {
		test(`${name} before the prompt's first frame answers it (#600)`, async ({ page }) => {
			await page.addInitScript(() => {
				const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
				(window as unknown as { __pad: typeof pad }).__pad = pad;
				Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
			});
			await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-first-frame&renderer=none');
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
			await asPromptShows(page, press);
			await handoff(page);
			await expect.poll(() => continued(page), { timeout: 10_000 }).toBe(true);
		});
	}

	for (const [name, down, up] of [
		['E', key('keydown', 'KeyE'), key('keyup', 'KeyE')],
		['the touch button', `g.ctx.input.touch.press('interact');`, `g.ctx.input.touch.release('interact');`],
		['a pad button', `window.__pad.buttons[g.settings.bindings.gamepad.interact[0]].pressed = true;`, `window.__pad.buttons[g.settings.bindings.gamepad.interact[0]].pressed = false;`],
	] as const) {
		test(`${name} held from the card does not answer the prompt, and a new press does (#600)`, async ({ page }) => {
			await page.addInitScript(() => {
				const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
				(window as unknown as { __pad: typeof pad }).__pad = pad;
				Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
			});
			const run = (body: string) => page.evaluate((b) => new Function('g', b)(window.__game), body);
			await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-held-card&renderer=none');
			await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
			await handoff(page);
			await expect(page.locator('.hud-veil')).toHaveAttribute('data-mode', 'card');
			await run(down);
			const prompt = page.getByRole('button', { name: /^Continue as / });
			await expect(prompt).toBeVisible({ timeout: 10_000 });
			await page.waitForTimeout(500);
			await expect(prompt).toBeVisible();
			expect(await continued(page)).toBe(false);
			// Let go and pressed again between two frames: `held` never changes, and it is still a new press. A pad is only read once a frame.
			if (name !== 'a pad button') await run(up + down);
			else {
				await run(up);
				await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
				await run(down);
			}
			await expect(prompt).toBeHidden();
			await run(up);
			await expect.poll(() => continued(page)).toBe(true);
		});
	}

	test('Enter held from the card, repeating, does not click the prompt (#600)', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-held-enter&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await handoff(page);
		await expect(page.locator('.hud-veil')).toHaveAttribute('data-mode', 'card');
		await page.keyboard.down('Enter');
		const prompt = page.getByRole('button', { name: /^Continue as / });
		await expect(prompt).toBeFocused({ timeout: 10_000 });
		// A second `down` of a held key is a repeat.
		for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
		await expect(prompt).toBeVisible();
		await page.keyboard.up('Enter');
		await page.keyboard.press('Enter');
		await expect.poll(() => continued(page)).toBe(true);
	});

	for (const [side, z] of [
		['bottom', -4],
		['top', 8],
	] as const) {
		test(`on a phone the words over a fallen heir stand in the middle, at the ${side} of the screen too`, async ({ page }) => {
			await page.setViewportSize({ width: 844, height: 390 });
			// With less motion the camera doesn't close in on the heir, so one by the south door stays low on the screen.
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await bootGame(page, `hud-death-${side}`, 'renderer=none');
			await page.evaluate((z) => {
				(window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void } } } }).ctx.entities.player.teleport({ x: 0, y: 0, z });
				window.__game!.do('damagePlayer', 99);
			}, z);
			// Side and place in one go: the words are up for a moment only.
			const words = await page.waitForFunction(() => {
				const el = document.querySelector<HTMLElement>('.hud-death')!;
				const { left, right, width } = el.getBoundingClientRect();
				if (width === 0 || Number(getComputedStyle(el).opacity) < 0.5) return null;
				return { side: el.dataset.side, left, right: innerWidth - right };
			});
			const at = (await words.jsonValue())!;
			expect(at.side).toBe(side);
			expect(at.left).toBeGreaterThan(20);
			expect(Math.abs(at.left - at.right)).toBeLessThan(2);
		});
	}

	test('mashing Attack or Dash through a death keeps the card and the prompt up (#207)', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-mash&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await page.evaluate(() => {
			// Card length in game time: generation:started to intro:finished.
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; ctx: { time: { elapsed: number } }; cardAt?: { shown?: number; done?: number } };
			const at: { shown?: number; done?: number } = (hook.cardAt = {});
			hook.bus.on('generation:started', () => (at.shown ??= hook.ctx.time.elapsed));
			hook.bus.on('intro:finished', () => {
				if (at.shown !== undefined) at.done ??= hook.ctx.time.elapsed;
			});
			window.__game!.do('damagePlayer', 10);
		});
		await expect(page.locator('.hud-death')).toBeVisible();
		// A losing fight's mashing: J (attack) and Space (dash) all the way through the death veil and the card.
		const prompt = page.getByRole('button', { name: /^Continue as / });
		for (let i = 0; i < 80 && !(await prompt.isVisible()); i++) {
			await page.keyboard.press(i % 2 ? 'Space' : 'KeyJ');
			await page.waitForTimeout(100);
		}
		await expect(prompt).toBeVisible();
		// The card ran its full 2 s: mashing didn't skip it.
		const cardAt = await page.evaluate(() => (window.__game as unknown as { cardAt: { shown: number; done: number } }).cardAt);
		expect(cardAt.done - cardAt.shown).toBeGreaterThanOrEqual(1.9);
		for (let i = 0; i < 10; i++) {
			await page.keyboard.press(i % 2 ? 'Space' : 'KeyJ');
			await page.waitForTimeout(100);
		}
		await expect(prompt).toBeVisible();
		expect(await page.evaluate(() => window.__game!.events)).not.toContain('run:continue');
		// Interact still confirms.
		await page.keyboard.press('KeyE');
		await expect.poll(() => page.evaluate(() => window.__game!.events)).toContain('run:continue');
	});

	test('pad A mashed through the card does not skip it, and a fresh A confirms the prompt (#207)', async ({ page }) => {
		await page.addInitScript(() => {
			const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
			(window as unknown as { __pad: typeof pad }).__pad = pad;
			Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
		});
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-pad-a&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await page.evaluate(() => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; ctx: { time: { elapsed: number } }; cardAt?: { shown?: number; done?: number } };
			const at: { shown?: number; done?: number; promptWall?: number } = (hook.cardAt = {});
			hook.bus.on('generation:started', () => (at.shown ??= hook.ctx.time.elapsed));
			hook.bus.on('intro:finished', () => {
				if (at.shown === undefined) return;
				at.done ??= hook.ctx.time.elapsed;
				// hud/ shows the prompt in the same call that emits intro:finished.
				at.promptWall ??= performance.now();
			});
		});
		// Two frames down and two up, so every poll sees each edge however slow the frames are.
		const tapA = async () => {
			for (const pressed of [true, false]) {
				await page.evaluate(
					(p) =>
						new Promise((done) => {
							const w = window as unknown as { __pad: { buttons: { pressed: boolean }[] }; tapDone?: number };
							w.__pad.buttons[0]!.pressed = p;
							requestAnimationFrame(() =>
								requestAnimationFrame(() => {
									w.tapDone = performance.now();
									done(undefined);
								}),
							);
						}),
					pressed,
				);
			}
		};
		// A real death: `handoff` leaves the old heir up and playing, and they dash with every A (#775).
		await page.evaluate(() => window.__game!.do('damagePlayer', 99));
		await page.waitForFunction(() => window.__game!.events.includes('generation:started'));
		const prompt = page.getByRole('button', { name: /^Continue as / });
		for (let i = 0; i < 60 && !(await prompt.isVisible()); i++) await tapA();
		await expect(prompt).toBeVisible();
		const cardAt = await page.evaluate(() => (window.__game as unknown as { cardAt: { shown: number; done: number } }).cardAt);
		expect(cardAt.done - cardAt.shown).toBeGreaterThanOrEqual(1.9);
		expect(await page.evaluate(() => window.__game!.events)).not.toContain('run:continue');
		// Inside the 0.3 s lockout a fresh A is ignored. Timed in the page from when the prompt showed, and
		// only checked when the whole tap fit inside the lockout on this runner.
		await tapA();
		const tapMs = await page.evaluate(() => {
			const w = window as unknown as { tapDone: number; __game: { cardAt: { promptWall: number } } };
			return w.tapDone - w.__game.cardAt.promptWall;
		});
		if (tapMs < 250) {
			await page.waitForTimeout(100);
			expect(await page.evaluate(() => window.__game!.events)).not.toContain('run:continue');
			await expect(prompt).toBeVisible();
		}
		// Past the lockout, a fresh A confirms; run:continue waits for its release.
		// On a slow frame the tap above can come past it too and confirm. Another would then be the next heir's own dash.
		await page.waitForTimeout(400);
		if (!(await page.evaluate(() => window.__game!.events.includes('run:continue')))) await tapA();
		await expect.poll(() => page.evaluate(() => window.__game!.events)).toContain('run:continue');
		// The next heir can act from here on. A press that got through to them would be a dash on their first step.
		const later = await page.evaluate(async () => {
			for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame);
			return window.__game!.events.slice(window.__game!.events.lastIndexOf('run:continue'));
		});
		expect(later).toContain('run:started');
		expect(later).not.toContain('player:dash');
	});

	test('Interact skips the card only after its 0.5 s lockout', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-lockout&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished'));
		await page.evaluate(() => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void }; ctx: { time: { elapsed: number } }; cardAt?: { shown?: number; done?: number } };
			const at: { shown?: number; done?: number } = (hook.cardAt = {});
			hook.bus.on('generation:started', () => (at.shown ??= hook.ctx.time.elapsed));
			hook.bus.on('intro:finished', () => {
				if (at.shown !== undefined) at.done ??= hook.ctx.time.elapsed;
			});
		});
		await handoff(page);
		// Mash E from the first frame of the card: the early presses are locked out, a later one skips it.
		const card = page.locator('#generation-card');
		for (let i = 0; i < 40 && (await card.isVisible()); i++) {
			await page.keyboard.press('KeyE');
			await page.waitForTimeout(50);
		}
		const cardAt = await page.evaluate(() => (window.__game as unknown as { cardAt: { shown: number; done: number } }).cardAt);
		// One 60 fps frame of slack: the lockout boundary measured 0.4999 s.
		expect(cardAt.done - cardAt.shown).toBeGreaterThanOrEqual(0.5 - 1 / 60);
		expect(cardAt.done - cardAt.shown).toBeLessThan(1.9);
	});

	test('skipIntro continues a handoff without a prompt', async ({ page }) => {
		await bootGame(page, 'hud-skip', 'renderer=none');
		expect(await page.evaluate(() => window.__game!.events)).not.toContain('run:continue');
		await handoff(page);
		await expect.poll(() => page.evaluate(() => window.__game!.events)).toContain('run:continue');
		await expect(page.locator('#hud-continue')).toBeHidden();
		await expect(page.locator('.hud-veil')).toBeHidden();
	});
});

test.describe('settings menu', () => {
	test('Esc pauses and resumes the simulation', async ({ page }) => {
		await bootGame(page, 'menu-pause', MENU_ONLY);
		await page.keyboard.press('Escape');
		const menu = page.getByRole('dialog', { name: 'Paused' });
		await expect(menu).toBeVisible();
		await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
		const tick = await g(page, (h) => h.ctx.time.speed);
		expect(tick).toBe(0);
		const before = await page.evaluate(() => (window.__game as unknown as { tick: number }).tick);
		await page.waitForTimeout(300);
		expect(await page.evaluate(() => (window.__game as unknown as { tick: number }).tick)).toBe(before);
		expect((await page.evaluate(() => window.__game!.events))).toContain('game:paused');

		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect.poll(() => g(page, (h) => [h.paused, h.ctx.time.speed])).toEqual([false, 1]);
		expect((await page.evaluate(() => window.__game!.events))).toContain('game:resumed');
	});

	test("the openMenu hook throws when the menu is already up on another tab (#456)", async ({ page }) => {
		await bootGame(page, 'menu-open-loud', MENU_ONLY);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
		await expect(page.evaluate(() => window.__game!.do('openMenu', 'family'))).rejects.toThrow("openMenu('family') left the settings tab");
		// The tab it is already on is no error.
		await page.evaluate(() => window.__game!.do('openMenu', 'settings'));
	});

	test('assist sliders persist and stay paused while changed', async ({ page }) => {
		await bootGame(page, 'menu-sliders', MENU_ONLY);
		await page.keyboard.press('Escape');
		const speed = page.getByRole('slider', { name: 'Game speed' });
		await speed.focus();
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.press('ArrowLeft');
		expect(await g(page, (h) => [h.settings.gameSpeed, h.ctx.time.speed])).toEqual([0.9, 0]);
		await expect(speed).toHaveAttribute('aria-valuetext', '90%');
		await page.getByRole('slider', { name: 'Damage taken' }).fill('0.5');
		await page.getByRole('switch', { name: 'Colour-safe palette' }).check();
		expect(await page.evaluate(() => document.documentElement.dataset.colourSafe)).toBe('true');
		await page.getByRole('switch', { name: 'Screen shake' }).uncheck();
		await expect(page.getByRole('slider', { name: 'Shake strength' })).toBeHidden();
		await page.getByRole('button', { name: 'Resume' }).click();
		// Resume waits a frame or two for the click to be released.
		await expect.poll(() => g(page, (h) => h.ctx.time.speed)).toBeCloseTo(0.9);

		await page.reload();
		await page.waitForFunction(() => window.__game?.ready === true);
		expect(await g(page, (h) => [h.settings.gameSpeed, h.settings.damageTaken, h.settings.screenShake, h.settings.colourSafe])).toEqual([0.9, 0.5, 0, true]);
		await page.evaluate(() => window.__game!.do('setSettings', { gameSpeed: 1, damageTaken: 1, screenShake: 1, colourSafe: false }));
	});

	test('text scaling grows the HUD', async ({ page }) => {
		await bootGame(page, 'menu-text', MENU_ONLY);
		const heart = page.locator('.hud-heart').first();
		const small = (await heart.boundingBox())!.width;
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await expect.poll(async () => (await heart.boundingBox())!.width).toBeCloseTo(small * 2, 0);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	test('a place caption stacks above the ancestor note instead of covering it (#142)', async ({ page }) => {
		await bootGame(page, 'hud-caption-note', 'renderer=none');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		const { caption, note } = await page.evaluate(async () => {
			const hook = window.__game as unknown as { emit(type: string, payload: unknown): void };
			hook.emit('bark:show', { id: 'place-test', text: "Once upon a time, Aldric set out to find the founder's treasure.", speaker: null, position: null, durationMs: 8000, channel: 'bark' });
			hook.emit('note:shown', { text: 'I fell in the bramble path. The hedges burned down to stumps. Walk through.', author: 'Bryn' });
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
			// Both read at once: the note is up for five seconds (#634), and a slow machine can spend that between two calls.
			const box = (sel: string) => {
				const e = document.querySelector(sel)!;
				// Where it is laid out, not where its rise has it.
				for (const a of e.getAnimations()) a.finish();
				const { top, bottom, height } = e.getBoundingClientRect();
				return { top, bottom, height, visibility: getComputedStyle(e).visibility };
			};
			return { caption: box('.hud-captions .hud-bark'), note: box('.hud-note') };
		});
		for (const [name, box] of Object.entries({ caption, note })) {
			expect(box.height, `the ${name} is up`).toBeGreaterThan(0);
			expect(box.visibility, `the ${name} can be seen`).toBe('visible');
		}
		expect(caption.bottom).toBeLessThanOrEqual(note.top);
	});

	test('remaps keys and moves duplicates', async ({ page }) => {
		await bootGame(page, 'menu-remap', MENU_ONLY);
		await page.keyboard.press('Escape');
		const addAttack = page.getByRole('button', { name: 'Add a Keyboard and mouse input for Attack' });

		await addAttack.click();
		await expect(page.locator('#settings-status')).toContainText('Press a key');
		await page.keyboard.press('KeyQ');
		let bindings = await g(page, (h) => h.settings.bindings as { keyboard: Record<string, string[]> });
		expect(bindings.keyboard.attack).toContain('KeyQ');

		await addAttack.click();
		await page.keyboard.press('Space');
		bindings = await g(page, (h) => h.settings.bindings as { keyboard: Record<string, string[]> });
		expect(bindings.keyboard.attack).toContain('Space');
		expect(bindings.keyboard.dash).not.toContain('Space');
		await expect(page.locator('#settings-status')).toContainText('moved from Dash to Attack');
	});

	test('refuses to strand an action, cancels with Esc and resets', async ({ page }) => {
		await bootGame(page, 'menu-strand', MENU_ONLY);
		await page.keyboard.press('Escape');
		const addAttack = page.getByRole('button', { name: 'Add a Keyboard and mouse input for Attack' });
		let bindings = await g(page, (h) => h.settings.bindings as { keyboard: Record<string, string[]> });

		// Strip Move up to one key, then try to steal it.
		const moveUp = bindings.keyboard.moveUp;
		for (const code of moveUp.slice(1)) {
			await page.locator(`#bind-keyboard-moveUp-${code}`).click();
		}
		await addAttack.click();
		await page.keyboard.press(moveUp[0]!);
		bindings = await g(page, (h) => h.settings.bindings as { keyboard: Record<string, string[]> });
		expect(bindings.keyboard.moveUp).toEqual([moveUp[0]]);
		expect(bindings.keyboard.attack).not.toContain(moveUp[0]);
		await expect(page.locator('#settings-status')).toContainText('only input for Move up');

		// Esc cancels a capture without closing the menu.
		await addAttack.click();
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog', { name: 'Paused' })).toBeVisible();
		await expect(page.locator('#settings-status')).toContainText('No change');

		await page.getByRole('button', { name: 'Reset controls' }).click();
		bindings = await g(page, (h) => h.settings.bindings as { keyboard: Record<string, string[]> });
		expect(bindings.keyboard.moveUp).toEqual(moveUp);
	});

	test('Enter on Resume does not reach the heir as interact', async ({ page }) => {
		await bootGame(page, 'menu-enter', MENU_ONLY);
		// player/ binds Enter to interact; the press that clicks Resume must not interact too.
		await page.evaluate(() => {
			const s = (window.__game!.settings as { bindings: { keyboard: Record<string, string[]> } }).bindings;
			const keyboard = { ...s.keyboard, interact: [...s.keyboard.interact!.filter((c) => c !== 'Enter'), 'Enter'] };
			window.__game!.do('setSettings', { bindings: { ...s, keyboard } });
		});
		await page.evaluate(() => {
			const hook = window.__game as unknown as { bus: { on(type: string, fn: () => void): void } };
			(window as unknown as { interacts: number }).interacts = 0;
			hook.bus.on('player:interact', () => (window as unknown as { interacts: number }).interacts++);
		});
		await page.keyboard.press('Escape');
		await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
		await page.keyboard.down('Enter');
		await expect(page.getByRole('dialog', { name: 'Paused' })).toBeHidden();
		// Still frozen while Enter is held.
		await page.waitForTimeout(150);
		expect(await g(page, (h) => [h.paused, h.ctx.time.speed])).toEqual([true, 0]);
		await page.keyboard.up('Enter');
		await expect.poll(() => g(page, (h) => h.paused)).toBe(false);
		await page.waitForTimeout(200);
		expect(await page.evaluate(() => (window as unknown as { interacts: number }).interacts)).toBe(0);
	});

	test('the playtest buttons ask telemetry for an export', async ({ page }) => {
		await bootGame(page, 'menu-telemetry', MENU_ONLY);
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: 'Copy telemetry' }).click();
		expect(await page.evaluate(() => window.__game!.events)).toContain('telemetry:export');
	});

	test('a menu key press does not leak into the game on resume', async ({ page }) => {
		await bootGame(page, 'menu-leak', MENU_ONLY);
		await page.keyboard.press('Escape');
		await page.getByRole('switch', { name: 'Controller rumble' }).focus();
		await page.keyboard.press('Space');
		await page.keyboard.press('Escape');
		// step() bypasses the time scale, so only step once the game has really resumed.
		await expect.poll(() => g(page, (h) => h.paused)).toBe(false);
		await page.evaluate(() => window.__game!.step(2));
		expect((await page.evaluate(() => window.__game!.events)).slice(-5)).not.toContain('player:dash');
		await page.evaluate(() => window.__game!.do('setSettings', { rumble: true }));
	});
});

test('the menu is fully usable with a gamepad', async ({ page }) => {
	// A fake standard-mapping pad the test drives through window.__pad.
	await page.addInitScript(() => {
		const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
		(window as unknown as { __pad: (i: number, down: boolean) => void }).__pad = (i, down) => {
			buttons[i]!.pressed = down;
			buttons[i]!.value = down ? 1 : 0;
		};
		navigator.getGamepads = () => [pad as unknown as Gamepad];
	});
	await bootGame(page, 'menu-pad', MENU_ONLY);
	// Hold for two animation frames so the menu's per-frame poll sees both edges, however slow the frames.
	const tap = (i: number) =>
		page.evaluate(async (b) => {
			const set = (window as unknown as { __pad: (i: number, d: boolean) => void }).__pad;
			const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
			set(b, true);
			await frames();
			set(b, false);
			await frames();
		}, i);
	const menu = page.getByRole('dialog', { name: 'Paused' });

	await tap(9); // Start
	await expect(menu).toBeVisible();
	await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
	await tap(13); // D-pad down
	await expect(page.getByRole('slider', { name: 'Game speed' })).toBeFocused();
	await tap(14); // D-pad left lowers the slider
	expect(await g(page, (h) => h.settings.gameSpeed)).toBeCloseTo(0.95);

	// Remap gamepad Interact to LT (6, the one free face/shoulder button since LB went to Cast) with A, then the new button.
	await page.getByRole('button', { name: 'Add a Gamepad input for Interact' }).focus();
	await tap(0); // A starts the capture
	await expect(page.locator('#settings-status')).toContainText('Press a gamepad button');
	await tap(6);
	expect(await g(page, (h) => (h.settings.bindings as { gamepad: Record<string, number[]> }).gamepad.interact)).toContain(6);
	await expect(menu).toBeVisible();

	await tap(1); // B closes
	await expect(menu).toBeHidden();
	expect(await g(page, (h) => h.paused)).toBe(false);
	await page.evaluate(() => window.__game!.do('setSettings', { gameSpeed: 1 }));
});
