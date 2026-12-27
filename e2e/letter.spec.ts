import type { Page } from '@playwright/test';
import { expect, gotoGame, test, type GameHook } from './game';

/** #634: the ancestor's letter in play is a glance: short, soon gone, and never over the heir or an enemy. */

type Box = { left: number; top: number; right: number; bottom: number };
type Hook = GameHook & {
	do(action: string, ...args: unknown[]): unknown;
	emit(type: string, payload: unknown): void;
	step(n: number): void;
	generation: number;
	hud: { note: string | null; item: string | null; noteLeft: number };
	kingdom: { inheritedChest: { note: { text: string; short: string; author: string } } };
	ctx: { input: { device: string }; camera: { updateMatrixWorld(): void }; entities: { player: { controllable: boolean; position: { x: number; z: number }; teleport(p: object): void } } };
};
/** 20 words, the longest a letter runs to. */
const LETTER = 'I fell on the stepping stones. In the woodcutter camp, fire drove the woodcutters out. Their path is still open.';
const PHONES = [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
];

test.beforeEach(() => test.slow());

async function boot(page: Page, kingdom: string, scale = 1, room = 'village'): Promise<void> {
	await page.addInitScript((scale) => localStorage.setItem('ana:settings', JSON.stringify({ textScale: scale })), scale);
	await gotoGame(page, `/?seed=1&skipIntro=1&fresh=1&renderer=none&room=${room}&kingdom=${kingdom}`);
	await page.waitForFunction(() => window.__game?.ready === true && (window.__game as unknown as Hook).ctx.entities.player?.controllable);
}
const show = (page: Page, text: string) => page.evaluate((text) => (window.__game as unknown as Hook).emit('note:shown', { text, author: 'Bryn' }), text);
const note = (page: Page) => page.locator('#hud-note');

test('is gone after five seconds, and at once when the heir leaves the room', async ({ page }) => {
	await boot(page, 'letter-time');
	await show(page, LETTER);
	await expect(note(page)).toBeVisible();
	const { noteLeft } = await page.evaluate(() => (window.__game as unknown as Hook).hud);
	expect(noteLeft).toBeLessThanOrEqual(5);
	expect(noteLeft).toBeGreaterThan(3);
	await expect(note(page)).toBeHidden({ timeout: 8000 });

	await show(page, LETTER);
	const left = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const before = g.hud.note;
		g.do('enterRoom', 'pot-corridor');
		return { before, after: g.hud.note };
	});
	expect(left).toEqual({ before: LETTER, after: null });
});

for (const [view, scale] of [[{ width: 844, height: 390 }, 1], [{ width: 1280, height: 720 }, 2]] as const) {
	test(`with a keyboard at ${view.width}x${view.height} and ${scale * 100}% text a place line waits for it`, async ({ page }) => {
		await page.setViewportSize(view);
		await boot(page, `letter-keyboard-${view.width}`, scale);
		// Read in one go: the letter is up for five seconds, which a slow machine can spend between two calls.
		const up = await page.evaluate(async (text) => {
			const g = window.__game as unknown as Hook;
			const look = async () => {
				await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
				return { device: g.ctx.input.device, letter: g.hud.note !== null, line: document.querySelector('.hud-captions')!.getBoundingClientRect().height > 0 };
			};
			g.emit('bark:show', { id: 'place-test', text: 'The old waystone hums.', speaker: null, position: null, durationMs: 9000, channel: 'bark' });
			const before = await look();
			g.emit('note:shown', { text, author: 'Bryn' });
			return { before, during: await look() };
		}, LETTER);
		expect(up).toEqual({ before: { device: 'keyboard', letter: false, line: true }, during: { device: 'keyboard', letter: true, line: false } });
		// Its time was untouched, so it is still there to be read afterwards.
		await expect(page.locator('.hud-captions')).toBeVisible({ timeout: 10_000 });
	});
}

test.describe('on a phone', () => {
	test.use({ hasTouch: true });

	for (const view of PHONES) {
		for (const scale of [1, 2]) {
			test(`at ${view.width}x${view.height} and ${scale * 100}% text it is never over the heir, an enemy, the corners or the buttons, wherever they stand`, async ({ page }) => {
				await page.setViewportSize(view);
				await boot(page, `letter-clear-${view.width}-${scale}`, scale, 'forest-edge');
				await page.touchscreen.tap(view.width * 0.6, view.height * 0.3);
				const seen = await page.evaluate(async (text) => {
					const g = window.__game as unknown as Hook;
					const el = document.querySelector<HTMLElement>('#hud-note')!;
					const frame = () => new Promise((done) => requestAnimationFrame(done));
					g.do('clearEnemies');
					g.do('setSettings', { damageTaken: 0 });
					const spots: { at: string; shown: boolean; over: string[] }[] = [];
					const look = (at: string) => {
						for (const a of el.getAnimations()) a.finish();
						const n = el.getBoundingClientRect();
						const shown = !el.hidden && getComputedStyle(el).visibility !== 'hidden';
						const corners = [...document.querySelectorAll('.hud-hearts, .hud-coins, .hud-tr, #touch-controls .touch-button:not([hidden])')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
						const boxes: Box[] = [...(g as unknown as { hud: { bodies: Box[] } }).hud.bodies, ...corners];
						spots.push({ at: `${at}, ${el.dataset.at}`, shown, over: shown ? boxes.filter((b) => n.left < b.right && b.left < n.right && n.top < b.bottom && b.top < n.bottom).map((b) => JSON.stringify(b)) : [] });
					};
					for (const z of [-6, -3, 0, 3, 6]) {
						for (const x of [-6, 0, 6]) {
							g.ctx.entities.player.teleport({ x, y: 0, z });
							await frame();
							g.emit('note:shown', { text, author: 'Bryn' });
							await frame();
							await frame();
							look(`heir at ${x}, ${z}`);
						}
					}
					// An enemy under it, and then one at each end of the screen.
					g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
					g.emit('note:shown', { text, author: 'Bryn' });
					for (const z of [2, 4, 6, -4, -6]) {
						g.do('spawnEnemy', 'rusher', 0, z);
						await frame();
						await frame();
						look(`enemy at 0, ${z}`);
					}
					return spots;
				}, LETTER);
				expect(seen.flatMap((s) => s.over.map((o) => `${s.at}: ${o}`))).toEqual([]);
				expect(seen.filter((s) => s.shown).length, 'and it is still there to be read in most places').toBeGreaterThan(seen.length / 2);
			});
		}
	}

	test('on the smallest phone at 200% text there is room for it under a heir who stands at mid-screen', async ({ page }) => {
		await page.setViewportSize(PHONES[1]!);
		await boot(page, 'letter-mid', 2, 'forest-edge');
		await page.touchscreen.tap(300, 100);
		await page.evaluate(() => {
			const g = window.__game as unknown as Hook;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: 0, y: 0, z: 0 });
		});
		// The camera comes to rest on the heir.
		await page.waitForTimeout(2000);
		await show(page, LETTER);
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		await expect(note(page)).toHaveAttribute('data-at', 'foot');
		expect(await note(page).evaluate((e) => getComputedStyle(e).visibility)).toBe('visible');
	});

	test('the second heir gets the letter alone: no gauntlets, no place line over it, said once, and the whole of it on the Family tab', async ({ page }) => {
		await page.setViewportSize(PHONES[1]!);
		await boot(page, 'letter-second', 1, 'pot-corridor');
		await page.touchscreen.tap(300, 100);
		await page.evaluate(() => window.__game!.do('damagePlayer', 99));
		await page.waitForFunction(() => (window.__game as unknown as Hook).generation === 2 && (window.__game as unknown as Hook).ctx.entities.player?.controllable && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('player:died'));
		await page.evaluate(() => {
			const w = window as unknown as { said: string[] };
			w.said = [];
			const live = document.querySelector('.hud-live')!;
			new MutationObserver(() => live.textContent && w.said.push(live.textContent)).observe(live, { childList: true });
			const g = window.__game as unknown as Hook;
			g.emit('bark:show', { id: 'place-test', text: 'The old waystone hums.', speaker: null, position: null, durationMs: 9000, channel: 'bark' });
			g.emit('chest:opened', { chestId: 'x', kind: 'inherited', roomId: window.__game!.currentRoom, position: { x: 0, y: 0, z: 0 }, contents: [] });
		});
		await expect(note(page)).toBeVisible();
		const { text, short } = await page.evaluate(() => (window.__game as unknown as Hook).kingdom.inheritedChest.note);
		expect(short.split(/\s+/).length).toBeLessThanOrEqual(20);
		await expect(note(page)).toContainText(short);
		await expect(page.locator('.hud-item')).toBeHidden();
		await expect(page.locator('.hud-captions')).toBeHidden();
		await expect(note(page)).toBeHidden({ timeout: 10_000 });
		await expect(page.locator('.hud-captions')).toBeVisible();
		expect((await page.evaluate(() => (window as unknown as { said: string[] }).said)).filter((line) => line.includes(short))).toHaveLength(1);
		await page.evaluate(() => window.__game!.do('openMenu', 'family'));
		await expect(page.locator('#family-1 .family-letter')).toContainText(text);
	});
});
