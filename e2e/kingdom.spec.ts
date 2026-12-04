import { expect, test, type Page } from '@playwright/test';
import { bootGame, gotoGame, type GameHook } from './game';

/** #69: New kingdom in the pause menu, and a reload that keeps the pouch (QA P5). */

interface Relic {
	id: string;
	roomId: string;
	position: { x: number; z: number };
	coins: number;
	generation: number;
	heirName: string;
}

type Hook = GameHook & {
	paused: boolean;
	awaitingContinue: number | null;
	kingdom: { generation: number; bank: number; relics: Relic[]; history: unknown[]; heir: { name: string } };
	loot: { relics: string[]; left: string[]; carried: { position: { x: number } } | null };
	story: { shown: { channel: string; text: string }[] };
	ctx: { entities: { player: { teleport(p: object): void; controllable: boolean } } };
};

const MEDIA = 'docs/pr-media/69';
/** PR screenshots land in tracked docs/pr-media, so only take them when asked: `CAPTURE=1 npx playwright test ...`. */
const capture = (page: Page, path: string) => (process.env.CAPTURE === '1' ? page.screenshot({ path }).then(() => undefined) : Promise.resolve());
/** The menu and the save are what's under test, so skip WebGL unless capturing PR shots (#205). */
const RENDERER = process.env.CAPTURE === '1' ? '' : 'renderer=none';

// Every test boots, plays a generation or reloads at least twice.
test.beforeEach(() => test.slow());
const hook = (page: Page) => page.evaluate(() => {
	const g = window.__game as unknown as Hook;
	return { generation: g.generation, bank: g.bank, pouch: g.pouch, heir: g.heir, room: g.currentRoom, kingdom: g.kingdom, loot: g.loot, paused: g.paused };
});
const saved = (page: Page, kingdom: string) => page.evaluate((k) => localStorage.getItem(`ana:kingdom:${k}`), kingdom);

/** Load the kingdom from its save, as a returning player would (no ?fresh). */
async function returnTo(page: Page, kingdom: string): Promise<void> {
	await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${kingdom}${RENDERER ? `&${RENDERER}` : ''}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
}

async function fillPouch(page: Page, value: number): Promise<void> {
	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.evaluate((v) => window.__game!.do('dropLoot', v), value);
	await page.waitForFunction((v) => window.__game?.pouch === v, value);
}

/** Generation 2 with coins in the bank: a kingdom worth keeping. */
async function playOneGeneration(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, RENDERER);
	await fillPouch(page, 15);
	await page.evaluate(() => window.__game!.do('bank'));
	await page.evaluate(() => window.__game!.do('damagePlayer', 99));
	await page.waitForFunction(
		() => {
			const g = window.__game as unknown as Hook;
			if (g.awaitingContinue) g.do('continueRun');
			return g.generation === 2 && g.events.lastIndexOf('run:started') > g.events.lastIndexOf('player:died');
		},
		undefined,
		{ timeout: 10_000 },
	);
}

test('New kingdom asks first: Keep changes nothing, Erase starts generation 1 on a fresh save', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await playOneGeneration(page, 'reset-new');
	await returnTo(page, 'reset-new');
	const before = await hook(page);
	expect(before).toMatchObject({ generation: 2, bank: 15 });
	const raw = await saved(page, 'reset-new');

	await page.keyboard.press('Escape');
	await expect(page.locator('#settings-menu')).toBeVisible();
	await expect(page.locator('#kingdom-summary')).toHaveText(`Generation 2, ${before.heir}. 15 coins banked.`);
	await page.locator('#kingdom-new').scrollIntoViewIfNeeded();
	await capture(page, `${MEDIA}/1-kingdom-section.png`);

	await page.locator('#kingdom-new').click();
	await expect(page.locator('#kingdom-confirm')).toBeVisible();
	await expect(page.locator('#kingdom-new')).toBeHidden();
	// Keep takes focus, so a second press of Enter or A keeps the kingdom.
	await expect(page.locator('#kingdom-keep')).toBeFocused();
	await page.locator('#kingdom-erase').scrollIntoViewIfNeeded();
	await capture(page, `${MEDIA}/2-confirm.png`);

	await page.keyboard.press('Enter');
	await expect(page.locator('#kingdom-confirm')).toBeHidden();
	await expect(page.locator('#kingdom-new')).toBeFocused();
	expect(await saved(page, 'reset-new')).toBe(raw);
	expect(await hook(page)).toMatchObject({ generation: 2, bank: 15, paused: true });

	// Closing the menu also cancels: it opens on the plain button next time.
	await page.locator('#kingdom-new').click();
	await page.keyboard.press('Escape');
	// Let the close finish before reopening: settings/ stays paused until the next frame resumes the game.
	await expect(page.locator('#settings-menu')).toBeHidden();
	await page.waitForFunction(() => !(window.__game as unknown as Hook).paused);
	await page.keyboard.press('Escape');
	await expect(page.locator('#kingdom-new')).toBeVisible();
	await expect(page.locator('#kingdom-confirm')).toBeHidden();
	expect(await saved(page, 'reset-new')).toBe(raw);

	await page.locator('#kingdom-new').click();
	await page.waitForTimeout(600);
	await Promise.all([page.waitForEvent('load'), page.locator('#kingdom-erase').click()]);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	const after = await hook(page);
	expect(after).toMatchObject({ generation: 1, bank: 0, pouch: 0, paused: false });
	expect(after.kingdom.history).toEqual([]);
	expect(after.kingdom.relics).toEqual([]);
	expect(page.url()).not.toContain('fresh');
	await capture(page, `${MEDIA}/3-new-kingdom.png`);
	expect(errors).toEqual([]);
});

test('Erase pressed straight after New kingdom (a double press) does nothing', async ({ page }) => {
	await playOneGeneration(page, 'reset-double');
	await page.keyboard.press('Escape');
	const raw = await saved(page, 'reset-double');
	// Both presses in one task, so no machine is slow enough to let the second count.
	await page.evaluate(() => {
		document.getElementById('kingdom-new')!.click();
		document.getElementById('kingdom-erase')!.click();
	});
	await expect(page.locator('#kingdom-confirm')).toBeVisible();
	expect(await saved(page, 'reset-double')).toBe(raw);
	expect(await hook(page)).toMatchObject({ generation: 2, bank: 15 });
});

test('a gamepad reaches New kingdom, and B backs out of the question', async ({ page }) => {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
	await playOneGeneration(page, 'reset-pad');
	// Hold each button for two frames, so the menu's poll sees the press and the release however slow the frames are.
	const tap = async (button: number) => {
		for (const pressed of [true, false]) {
			await page.evaluate(
				([b, p]) =>
					new Promise((done) => {
						(window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[b as number].pressed = p as boolean;
						requestAnimationFrame(() => requestAnimationFrame(done));
					}),
				[button, pressed],
			);
		}
	};
	await tap(9);
	await expect(page.locator('#settings-menu')).toBeVisible();
	// The menu opens on Resume, and up and down skip the tab row, so D-pad up wraps straight to the end:
	// the credits (#474), then New kingdom above them.
	await expect(page.locator('#menu-resume')).toBeFocused();
	await tap(12);
	await expect(page.locator('#settings-credits')).toBeFocused();
	await tap(12);
	await expect(page.locator('#kingdom-new')).toBeFocused();
	await tap(0);
	await expect(page.locator('#kingdom-keep')).toBeFocused();
	// Left and right move between Keep and Erase, and stop at the ends rather than switching tab.
	await tap(15);
	await expect(page.locator('#kingdom-erase')).toBeFocused();
	await tap(15);
	await expect(page.locator('#kingdom-erase')).toBeFocused();
	await expect(page.locator('#kingdom-confirm')).toBeVisible();
	await tap(14);
	await expect(page.locator('#kingdom-keep')).toBeFocused();
	await tap(1);
	await expect(page.locator('#kingdom-confirm')).toBeHidden();
	await expect(page.locator('#kingdom-new')).toBeFocused();
	await expect(page.locator('#settings-menu')).toBeVisible();
	expect(await hook(page)).toMatchObject({ generation: 2, bank: 15 });
});

test('a reload mid-run leaves the pouch as a relic the same heir recovers', async ({ page }) => {
	await bootGame(page, 'reload-pouch', RENDERER);
	// Back in through the save, so the reload below keeps it (?fresh would wipe it).
	await returnTo(page, 'reload-pouch');
	await fillPouch(page, 36);
	// Step off the spawn point, so the reloaded heir doesn't land on the relic and take it at once.
	const spot = await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		const p = g.playerPosition!;
		g.ctx.entities.player.teleport({ x: p.x + 4, y: 0, z: p.z });
		return p.x + 4;
	});
	// loot/ tracks where the pouch is every step; the reload itself saves it on pagehide.
	await page.waitForFunction((x) => Math.abs(((window.__game as unknown as Hook).loot.carried?.position.x ?? -99) - x) < 0.5, spot);
	const before = await hook(page);

	await page.reload();
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	// #417's shot: `CAPTURE=1 MEDIA_417=after npx playwright test e2e/kingdom.spec.ts -g "reload mid-run"`.
	if (process.env.MEDIA_417) {
		await page.locator('.hud-bark-text', { hasText: /just where you left it|left by a fallen heir/ }).waitFor();
		await page.screenshot({ path: `docs/pr-media/417/${process.env.MEDIA_417}-reload-pouch.png` });
	}
	const after = await hook(page);
	expect(after).toMatchObject({ generation: before.generation, heir: before.heir, pouch: 0 });
	const relic = after.kingdom.relics.find((r) => after.loot.left.includes(r.id))!;
	expect(relic).toMatchObject({ roomId: before.room, coins: 36, generation: before.generation, heirName: before.heir });
	await page.waitForFunction((id) => (window.__game as unknown as Hook).loot.relics.includes(id), relic.id);
	// The heir is back in the room with their own pouch. Nobody has fallen, so the line doesn't say one did (#417).
	const lines = await page.evaluate(() => (window.__game as unknown as Hook).story.shown.filter((s) => s.channel === 'place').map((s) => s.text));
	expect(lines).toEqual(['Your pouch waits here, just where you left it.']);

	await page.waitForFunction(() => (window.__game as unknown as Hook).ctx.entities.player.controllable);
	await page.evaluate(([x, z]) => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x: x + 2.5, y: 0, z }), [relic.position.x, relic.position.z]);
	await page.waitForTimeout(300);
	await capture(page, `${MEDIA}/4-reload-relic.png`);
	await page.evaluate(([x, z]) => (window.__game as unknown as Hook).ctx.entities.player.teleport({ x, y: 0, z }), [relic.position.x, relic.position.z]);
	await page.waitForFunction(() => window.__game?.events.includes('relic:recovered'));
	await page.waitForFunction(() => window.__game?.pouch === 36);
	expect((await hook(page)).kingdom.relics).toEqual([]);
});
