import type { Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { bootGame, expect, gotoGame, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

type SetPiece = { mode: 'card' | 'chest' | null; loaded: boolean; painted: boolean };
const setPiece = (page: Page) => page.evaluate(() => (window.__game as unknown as { setPiece: SetPiece }).setPiece);
const marker = (page: Page) => page.evaluate(() => document.documentElement.dataset.setpiece ?? null);
const emit = (page: Page, type: string, id: string) =>
	page.evaluate(([t, i]) => (window.__game as unknown as { emit(t: string, p: object): void }).emit(t!, { id: i }), [type, id]);

test('the generation card is painted, and play is not', async ({ page }) => {
	// A fresh boot with the painter's chunk: at 16 workers the card is first painted 30 to 40 s in, and a starved
	// page takes several seconds to answer each poll after the card has gone.
	test.slow();
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=setpiece-card');
	// Read on the frame it is first painted: a stall before a second call could outlast the card.
	const painted = await page.waitForFunction(() => {
		const piece = (window.__game as unknown as { setPiece?: SetPiece } | undefined)?.setPiece;
		return piece?.painted ? { ...piece } : null;
	});
	expect(await painted.jsonValue()).toEqual({ mode: 'card', loaded: true, painted: true });
	await expect.poll(() => marker(page)).toBe('card');
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	await expect.poll(() => setPiece(page), { timeout: 20_000 }).toEqual({ mode: null, loaded: true, painted: false });
	await expect.poll(() => marker(page), { timeout: 20_000 }).toBeNull();
	expect(errors).toEqual([]);
});

test('Continue stands on the new heir\'s portrait, and the fallen one never comes back (#667)', async ({ page }) => {
	test.slow();
	await gotoGame(page, '/?seed=1&fresh=1&title=0&kingdom=setpiece-continue');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished') && (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await page.evaluate(() => window.__game!.do('damagePlayer', 10));
	await page.waitForFunction(() => window.__game!.generation === 2);
	// Every frame from the card to the press: is the portrait what is on screen?
	await page.evaluate(() => {
		const seen: boolean[] = ((window as unknown as { __seen: boolean[] }).__seen = []);
		const look = () => {
			const g = window.__game as unknown as { setPiece: SetPiece; events: string[] };
			if (g.events.includes('run:continue')) return;
			seen.push(g.setPiece.painted);
			requestAnimationFrame(look);
		};
		look();
	});
	const button = page.getByRole('button', { name: /^Continue as / });
	const name = page.locator('.hud-card-heir');
	const under = await name.evaluate((e) => (e as HTMLElement).getBoundingClientRect().top);
	await expect(button).toBeVisible({ timeout: 20_000 });
	// The name is where it was, over the button, with the key that presses it.
	await expect(name).toBeVisible();
	expect(await name.evaluate((e) => (e as HTMLElement).getBoundingClientRect().top)).toBeCloseTo(under, 0);
	await expect(button.locator('kbd')).toHaveText('E');
	expect(await setPiece(page)).toEqual({ mode: 'card', loaded: true, painted: true });
	expect(await marker(page)).toBe('card');
	await button.click();
	await expect.poll(() => setPiece(page), { timeout: 20_000 }).toEqual({ mode: null, loaded: true, painted: false });
	const seen = await page.evaluate(() => (window as unknown as { __seen: boolean[] }).__seen);
	expect(seen.length).toBeGreaterThan(0);
	expect(seen).not.toContain(false);
});

test("the line on Continue stays whole, and the river's mark gives way to it (#667)", async ({ page }) => {
	test.slow();
	await gotoGame(page, '/?seed=1&fresh=1&title=0&kingdom=setpiece-turn');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished') && (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await page.evaluate(() => window.__game!.do('damagePlayer', 10));
	await expect(page.getByRole('button', { name: /^Continue as / })).toBeVisible({ timeout: 20_000 });
	expect(await marker(page)).toBe('card');
	const fits: Record<string, string> = {};
	for (const [width, height] of [[568, 320], [844, 390], [1280, 720]] as const) {
		await page.setViewportSize({ width, height });
		for (const scale of [1, 2]) {
			for (const kind of [null, 'flood', 'silt']) {
				const got = await page.evaluate(
					async ({ scale, kind }) => {
						const g = window.__game as unknown as { do(a: string, b: object): void; emit(t: string, p: object): void; generation: number };
						g.do('setSettings', { textScale: scale });
						// The longest line the river's turn can make.
						g.emit('bark:show', { id: 'x', text: 'Aldric fell in the reed shallows. Then the river rose, and the mill race went under water.', speaker: null, position: null, durationMs: 3000, channel: 'chronicle' });
						const turn = document.querySelector<HTMLElement>('.hud-turn')!;
						if (kind) g.emit('region:event', { area: 'river', kind, generation: g.generation, rooms: ['reed-shallows'] });
						else turn.hidden = true;
						for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
						for (const a of document.getAnimations()) a.finish();
						const line = document.querySelector<HTMLElement>('.hud-chronicle')!;
						const words = document.createRange();
						words.selectNodeContents(line);
						const button = document.querySelector<HTMLElement>('#hud-continue')!;
						const ring = 0.45 * parseFloat(getComputedStyle(button).fontSize);
						const shown = turn.checkVisibility() && turn.dataset.fit !== 'heard' ? [...turn.children].filter((e) => e.checkVisibility()) : [];
						const box = (e: { getBoundingClientRect(): DOMRect }, pad = 0) => ((r) => ({ top: Math.round(r.top) - pad, bottom: Math.round(r.bottom) + pad }))(e.getBoundingClientRect());
						return { fit: turn.dataset.fit, label: turn.textContent, boxes: [...shown.map((e) => box(e)), box(words), box(button, Math.floor(ring))] };
					},
					{ scale, kind },
				);
				const at = `${width}x${height} at ${scale * 100}%, ${kind ?? 'no mark'}`;
				expect(got.boxes[0]!.top, `${at}: on screen`).toBeGreaterThanOrEqual(0);
				expect(got.boxes.at(-1)!.bottom, `${at}: the ring on screen`).toBeLessThanOrEqual(height);
				for (const [i, b] of got.boxes.slice(1).entries()) expect(b.top, `${at}: part ${i + 1} under the one above`).toBeGreaterThanOrEqual(got.boxes[i]!.bottom);
				if (!kind) continue;
				// Its words are there for a screen reader even when they aren't on screen.
				expect(got.label).toBe(`A ${kind} year`);
				fits[`${width}x${height}@${scale}`] = got.fit!;
			}
		}
	}
	expect(fits).toEqual({ '568x320@1': 'full', '568x320@2': 'name', '844x390@1': 'full', '844x390@2': 'full', '1280x720@1': 'full', '1280x720@2': 'full' });
});

test("the card's words keep off the heir, and all of them fit the smallest phone (#800)", async ({ page }) => {
	test.slow();
	await gotoGame(page, '/?seed=1&fresh=1&title=0&kingdom=setpiece-words');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished') && (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await page.evaluate(() => window.__game!.do('damagePlayer', 10));
	await expect(page.getByRole('button', { name: /^Continue as / })).toBeVisible({ timeout: 20_000 });
	for (const [width, height, scale] of [[1280, 720, 1], [844, 390, 1], [568, 320, 2]] as const) {
		await page.setViewportSize({ width, height });
		const got = await page.evaluate(async (scale) => {
			const g = window.__game as unknown as { do(a: string, b: object): void; emit(t: string, p: object): void };
			g.do('setSettings', { textScale: scale });
			// As long as the line gets.
			const spare = 'The guardian glade and 3 other places have changed.';
			g.emit('bark:show', { id: 'x', text: `Kestra was the first of the family to fall by the river, in the woodcutter camp. Gareth will cross it. ${spare}`, spare, speaker: null, position: null, durationMs: 3000, channel: 'chronicle' });
			for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
			for (const a of document.getAnimations()) a.finish();
			const words = document.createRange();
			words.selectNodeContents(document.querySelector('.hud-chronicle')!);
			const boxes = [document.querySelector('.hud-card')!, words, document.querySelector('#hud-continue')!].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
			const seen = (at: string) => document.querySelector(at)!.checkVisibility({ visibilityProperty: true });
			return { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)), right: Math.max(...boxes.map((b) => b.right)), named: seen('.hud-card-heir') || seen('.hud-continue-named'), spare: seen('.hud-chronicle-spare'), hearts: seen('.hud-hearts'), letters: parseFloat(getComputedStyle(document.querySelector('.hud-chronicle')!).fontSize) };
		}, scale);
		const at = `${width}x${height}`;
		expect(got.top, at).toBeGreaterThanOrEqual(0);
		expect(got.bottom, at).toBeLessThanOrEqual(height);
		// The heir stands in the right part, from about here.
		expect(got.right, at).toBeLessThanOrEqual(width * 0.62);
		expect(got, at).toMatchObject({ named: true, spare: width > 600, hearts: false });
		// Who asks for 200% needs large letters: at least 150% of the line's 16.8px on a phone.
		if (scale === 2) expect(got.letters).toBeGreaterThanOrEqual(25.2);
	}
});

test('the line and Continue stay on the screen at every text size, on any phone (#800, #826)', async ({ page }) => {
	test.slow();
	await gotoGame(page, '/?seed=1&fresh=1&title=0&kingdom=setpiece-sizes');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.events.includes('intro:finished') && (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await page.setViewportSize({ width: 640, height: 360 });
	await page.evaluate(() => {
		const g = window.__game as unknown as { do(a: string, b: unknown): void };
		g.do('setSettings', { textScale: 1.25 });
		g.do('damagePlayer', 10);
	});
	await expect(page.getByRole('button', { name: /^Continue as / })).toBeVisible({ timeout: 20_000 });
	// Judged by where its parts come to rest, not while they rise: closer together is enough here.
	expect(await page.evaluate(() => document.querySelector<HTMLElement>('.hud-veil')!.dataset.room)).not.toBe('wide');
	const bad: string[] = [];
	for (const [width, height] of [[568, 300], [568, 320], [640, 340], [640, 360], [667, 375], [740, 360], [812, 375], [736, 414], [844, 390], [932, 430], [390, 844]] as const) {
		await page.setViewportSize({ width, height });
		bad.push(
			...(await page.evaluate(async (at) => {
				const g = window.__game as unknown as { do(a: string, b: object): void; emit(t: string, p: object): void; generation: number };
				const bad: string[] = [];
				const spare = 'The guardian glade and 3 other places have changed.';
				const lines = { ordinary: ['Aldric fell within sight of home.', undefined], river: ['Aldric fell in the reed shallows. Then the river rose, and the mill race went under water.', undefined], longest: [`Kestra was the first of the family to fall by the river, in the woodcutter camp. Gareth will cross it. ${spare}`, spare] } as const;
				const veil = document.querySelector<HTMLElement>('.hud-veil')!;
				const turn = document.querySelector<HTMLElement>('.hud-turn')!;
				const button = document.querySelector<HTMLElement>('#hud-continue')!;
				const key = document.querySelector<HTMLElement>('.hud-continue-key')!;
				for (const scale of [1, 1.25, 1.5, 1.75, 2]) {
					g.do('setSettings', { textScale: scale });
					for (const [name, [text, spare]] of Object.entries(lines)) {
						for (const mark of [false, true]) {
							for (const cap of [true, false]) {
								g.emit('bark:show', { id: 'x', text, spare, speaker: null, position: null, durationMs: 3000, channel: 'chronicle' });
								if (mark) g.emit('region:event', { area: 'river', kind: 'flood', generation: g.generation, rooms: ['reed-shallows'] });
								else turn.hidden = true;
								// On touch the button has no key on it.
								key.style.display = cap ? '' : 'none';
								for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
								for (const a of document.getAnimations()) a.finish();
								button.blur();
								button.focus();
								const words = document.createRange();
								words.selectNodeContents(document.querySelector('.hud-chronicle')!);
								const seen = mark && turn.dataset.fit !== 'heard' ? [...turn.children].filter((e) => e.checkVisibility()) : [];
								const boxes = [...seen, document.querySelector('.hud-card')!, words, button].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
								const top = Math.round(Math.min(...boxes.map((b) => b.top)));
								const over = Math.round(Math.max(...boxes.map((b) => b.bottom))) - innerHeight;
								if (top < -1 || over > 0 || veil.scrollTop > 1) bad.push(`${at} at ${scale * 100}%, ${name}${mark ? ', mark' : ''}${cap ? ', key' : ''} (${veil.dataset.room} ${turn.dataset.fit}): top ${top}, ${over} px past the foot`);
							}
						}
					}
				}
				return bad;
			}, `${width}x${height}`)),
		);
	}
	expect(bad).toEqual([]);
});

test('only the chest cinematics are painted', async ({ page }) => {
	await bootGame(page, 'setpiece-chest');
	// The painter loads in its own chunk after boot; a loaded runner can take a while.
	await page.waitForFunction(() => (window.__game as unknown as { setPiece: SetPiece }).setPiece.loaded);
	await emit(page, 'cinematic:started', 'stash-open:kneel');
	expect(await setPiece(page)).toEqual({ mode: 'chest', loaded: true, painted: true });
	await expect.poll(() => marker(page)).toBe('chest');
	await emit(page, 'cinematic:ended', 'stash-open:kneel');
	expect((await setPiece(page)).mode).toBeNull();
	await expect.poll(() => marker(page)).toBeNull();
	await emit(page, 'cinematic:started', 'seal-break:kneel');
	expect((await setPiece(page)).mode).toBeNull();
	await emit(page, 'cinematic:ended', 'seal-break:kneel');
});

test('without a renderer there are no set pieces to paint', async ({ page }) => {
	await bootGame(page, 'setpiece-none', 'renderer=none');
	expect(await page.evaluate(() => 'setPiece' in (window.__game as object))).toBe(false);
});

test.describe('family tree portraits', () => {
	type Stats = { painted: number; cached: number };
	const stats = (page: Page) => page.evaluate(() => (window.__game as unknown as { familyPortraits: Stats }).familyPortraits);
	const painted = (page: Page) => page.evaluate(() => document.querySelectorAll('.family-portrait-painted').length);
	/** Placeholders not yet swapped for a painted portrait. */
	const waiting = (page: Page) => page.evaluate(() => document.querySelectorAll('svg.family-portrait').length);

	async function heirs(page: Page, count: number, query = ''): Promise<void> {
		await bootGame(page, `setpiece-family-${count}-${query || 'webgl'}`, query);
		for (let generation = 2; generation <= count; generation++) {
			await page.evaluate(() => window.__game!.do('nextGeneration'));
			await page.waitForFunction((n) => window.__game!.generation === n, generation);
			if (await page.evaluate(() => (window.__game as unknown as { awaitingContinue: number | null }).awaitingContinue !== null)) {
				await page.evaluate(() => window.__game!.do('continueRun'));
			}
		}
	}
	const twoHeirs = (page: Page, query = '') => heirs(page, 2, query);

	/** Portraits waiting once the first has painted: the fixture's five heirs, less one. */
	const QUEUED = 4;
	/**
	 * A five-heir family from a save, as a returning player has it. Playing the generations instead cost about
	 * 3 s each under software GL, which with the frames after it ran these tests into the 60 s budget on CI (#378).
	 */
	async function fiveHeirs(page: Page, kingdom: string): Promise<void> {
		await page.addInitScript(([k, save]) => localStorage.setItem(`ana:kingdom:${k}`, save!), [kingdom, JSON.stringify(twoRegions(kingdom))]);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	}

	test('are painted when the tab opens, and cached for the next time', async ({ page }) => {
		await twoHeirs(page);
		expect(await stats(page)).toEqual({ painted: 0, cached: 0 });
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		// The painter's chunk loads and its shaders compile first, which software GL on a slow runner drags out (#378).
		await expect.poll(() => painted(page), { timeout: 30_000 }).toBe(2);
		expect(await stats(page)).toEqual({ painted: 2, cached: 2 });
		const label = await page.evaluate(() => document.querySelector('.family-portrait-painted')!.getAttribute('aria-label'));
		expect(label).toMatch(/^Portrait of /);
		await page.evaluate(() => window.__game!.do('closeMenu'));
		await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
		// Cached portraits swap in as the tab renders, with nothing new painted.
		const reopened = await page.evaluate(() => {
			window.__game!.do('openMenu', 'family');
			return document.querySelectorAll('.family-portrait-painted').length;
		});
		expect(reopened).toBe(2);
		expect(await stats(page)).toEqual({ painted: 2, cached: 2 });
	});

	/**
	 * In the page, open the Family tab and, the moment the first portrait paints, run `action` ('close' or 'map');
	 * returns the count then. Opening and watching share one call: as two, a runner that stalled between them let
	 * the queue paint on before the watch began, and the count came back as 2 or more (#387).
	 */
	const atFirstPaint = (page: Page, action: 'close' | 'map') =>
		page.evaluate(
			(act) =>
				new Promise<number>((done) => {
					const g = window.__game as unknown as { familyPortraits: Stats; do(a: string, tab?: string): void };
					g.do('openMenu', 'family');
					const poll = () => {
						if (g.familyPortraits.painted < 1) return void requestAnimationFrame(poll);
						if (act === 'close') g.do('closeMenu');
						else document.querySelector<HTMLElement>('[role="tab"][aria-controls="panel-map"]')!.click();
						done(g.familyPortraits.painted);
					};
					poll();
				}),
			action,
		);
	const frames = (page: Page, n: number) =>
		page.evaluate(
			(count) =>
				new Promise<void>((done) => {
					let left = count;
					const tick = () => (--left ? requestAnimationFrame(tick) : done());
					requestAnimationFrame(tick);
				}),
			n,
		);

	test('stop painting when the menu closes, so none paint during play', async ({ page }) => {
		await fiveHeirs(page, 'setpiece-family-close');
		expect(await atFirstPaint(page, 'close')).toBe(1);
		await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
		// Frames of play, twice what the queue needs: it would paint one portrait a frame if it were still running.
		await frames(page, QUEUED * 2);
		expect((await stats(page)).painted).toBe(1);
		expect(await waiting(page)).toBe(QUEUED);
	});

	test('stop painting when the menu switches to another tab', async ({ page }) => {
		await fiveHeirs(page, 'setpiece-family-tab');
		expect(await atFirstPaint(page, 'map')).toBe(1);
		expect(await page.evaluate(() => (window.__game as unknown as { menuTab: string }).menuTab)).toBe('map');
		await frames(page, QUEUED * 2);
		expect((await stats(page)).painted).toBe(1);
		expect(await waiting(page)).toBe(QUEUED);
	});

	test('keep the placeholders without a renderer', async ({ page }) => {
		await twoHeirs(page, 'renderer=none');
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		await expect.poll(() => page.evaluate(() => document.querySelectorAll('svg.family-portrait').length)).toBe(2);
		expect(await painted(page)).toBe(0);
	});
});
