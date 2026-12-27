import type { Locator, Page } from '@playwright/test';
import { twoRegions } from '../src/systems/settings/fixtures';
import { expect, gotoGame, test, type GameHook } from './game';

/**
 * The large-text fixes from M3a integration (#289): the painted generation card and the Map and Family panel.
 * `PR_MEDIA=before` or `PR_MEDIA=after` also shoots them into docs/pr-media/289/; `before` (run on the
 * code as it was) only shoots, since the checks are what the fix made true.
 */
type Hook = GameHook & { emit(type: string, payload: object): void };

const scale = (page: Page, textScale: number) => page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
const shot = async (page: Page, name: string) => {
	if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/289/${name}-${process.env.PR_MEDIA}.png` });
};
const BEFORE = process.env.PR_MEDIA === 'before';
/** The menu is DOM only, so its tests run without WebGL unless they are shooting (as in screens.spec.ts). */
const RENDERER = process.env.PR_MEDIA ? '' : '&renderer=none';
const box = async (locator: Locator) => (await locator.boundingBox())!;

test.beforeEach(async ({ page }) => {
	// Software GL on a shared machine: the menu and the card take a while to come up.
	test.slow();
	await page.setViewportSize({ width: 1280, height: 720 });
});

test('on the painted card the chronicle line sits under the heir name at 100% and 200% text', async ({ page }) => {
	// Where the words stand on the painted card is measured, not the picture, so it is drawn at the lowest quality unless it is shot.
	await gotoGame(page, `/?seed=1&fresh=1&kingdom=m3a-fixes-card${process.env.PR_MEDIA ? '' : '&quality=5'}`);
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	// The card is up for a few seconds, so each text size gets a card of its own, measured in the page as it opens.
	const card = async (textScale: number) => {
		const next = (await page.evaluate(() => window.__game!.generation)) + 1;
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction((n) => window.__game!.generation === n && document.querySelector('.hud-veil')?.getAttribute('data-mode') === 'card', next);
		await page.waitForFunction(() => document.documentElement.dataset.setpiece === 'card');
		return page.evaluate((s) => {
			const g = window.__game as Hook;
			const text = 'Bryn fell in the reed shallows. Then the river rose, and the mill race went under water.';
			g.do('setSettings', { textScale: s });
			g.emit('bark:show', { id: 'test.chronicle', text, speaker: null, position: null, durationMs: 4000, channel: 'chronicle' });
			g.emit('region:event', { area: 'river', kind: 'flood', generation: g.generation, rooms: ['reed-shallows'] });
			// Layout boxes within the veil: where things rest, whatever their rise animations are doing.
			const at = (sel: string) => {
				const e = document.querySelector<HTMLElement>(sel)!;
				return { top: e.offsetTop, bottom: e.offsetTop + e.offsetHeight, shown: !e.hidden };
			};
			return { name: at('.hud-card-heir'), gen: at('.hud-card-gen'), line: at('.hud-chronicle'), turn: at('.hud-turn'), screen: document.querySelector<HTMLElement>('.hud-veil')!.offsetHeight };
		}, textScale);
	};
	const onCard = () => page.evaluate(() => document.querySelector('.hud-veil')?.getAttribute('data-mode') === 'card');
	for (const textScale of [1, 2]) {
		const at = await card(textScale);
		if (process.env.PR_MEDIA) {
			await page.waitForTimeout(700);
			await shot(page, `card-${textScale * 100}`);
			expect(await onCard(), 'the card was still up for the shot').toBe(true);
		}
		await page.getByRole('button', { name: /^Continue as / }).click();
		await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
		if (BEFORE) continue;
		expect(at.screen).toBe(720);
		for (const part of [at.name, at.gen, at.line, at.turn]) expect(part.shown).toBe(true);
		expect(at.name.bottom, `name above the line at ${textScale}`).toBeLessThanOrEqual(at.line.top);
		expect(at.turn.bottom, `the river's turn above the card at ${textScale}`).toBeLessThanOrEqual(at.gen.top);
		// The line ends 4% of the screen off the bottom, where it always has.
		expect(Math.abs(720 - at.line.bottom - 720 * 0.04), `line's foot at ${textScale}`).toBeLessThanOrEqual(1.5);
		// At 100% two lines fit under the name where it stood (13% up); at 200% the name has moved up to make room.
		if (textScale === 1) expect(Math.abs(720 - at.name.bottom - 720 * 0.13)).toBeLessThanOrEqual(1.5);
		else expect(720 - at.name.bottom).toBeGreaterThan(720 * 0.13 + 20);
	}
	await scale(page, 1);
});

for (const tab of ['settings', 'family', 'map'] as const) {
	test(`the ${tab} tab keeps a usable panel at every text size on 720p, the hints moving into it from 150%`, async ({ page }) => {
		const save = twoRegions(`m3a-fixes-${tab}`);
		await page.addInitScript(([k, s]) => localStorage.setItem(`ana:kingdom:${k}`, s!), [save.kingdomId, JSON.stringify(save)]);
		await gotoGame(page, `/?seed=1&skipIntro=1&kingdom=${save.kingdomId}${RENDERER}`);
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		const panel = page.locator(`#panel-${tab}`);
		const hints = page.locator('.ana-foot-hints');
		// 720p is 36 em tall at 125% and 30 em at 150%: either side of the 32 em switch.
		for (const textScale of [1, 1.25, 1.5, 2]) {
			const compact = textScale >= 1.5;
			const shooting = textScale === 1 || textScale === 2;
			await scale(page, textScale);
			await page.evaluate((id) => window.__game!.do('openMenu', id), tab);
			await expect(panel).toBeVisible();
			if (shooting && process.env.PR_MEDIA) {
				await page.waitForTimeout(300);
				await shot(page, `${tab}-${textScale * 100}`);
			}
			if (BEFORE) {
				await page.evaluate(() => window.__game!.do('closeMenu'));
				await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
				continue;
			}
			const [p, m] = [await box(panel), await box(page.locator('.ana-menu'))];
			expect(m.y, `menu top at ${textScale}`).toBeGreaterThanOrEqual(0);
			expect(m.y + m.height, `menu bottom at ${textScale}`).toBeLessThanOrEqual(720);
			// About half the screen for the tab itself, not a slit between the header and the footer. 125% is the
			// tightest size that keeps the footer whole (355 px).
			expect(p.height, `panel height at ${textScale}`).toBeGreaterThanOrEqual(textScale === 1.25 ? 340 : 380);
			// The controls and menu keys are in the footer up to 125%, and scroll with the panel from 150%.
			expect(await hints.evaluate((e) => e.parentElement!.className), `hints at ${textScale}`).toBe(compact ? 'ana-menu-body' : 'ana-menu-foot');
			if (compact) expect(await hints.evaluate((e) => e.parentElement!.id)).toBe(`panel-${tab}`);
			expect(await page.locator('.ana-menu').evaluate((e) => e.hasAttribute('data-compact'))).toBe(compact);
			// The map gives the play controls' room to its rows on a full-size panel (#580); Settings and Family have them.
			const rows = tab === 'map' && !compact ? ['#pause-nav'] : ['#pause-controls', '#pause-nav'];
			for (const id of rows) {
				const r = await page.locator(id).evaluate((e) => {
					e.scrollIntoView({ block: 'end' });
					const { top, bottom, height } = e.getBoundingClientRect();
					return { top, bottom, height };
				});
				expect(r.height, id).toBeGreaterThan(0);
				expect(r.top, id).toBeGreaterThanOrEqual(0);
				expect(r.bottom, id).toBeLessThanOrEqual(720);
			}
			if (textScale === 2) await shot(page, `${tab}-200-end`);
			await page.evaluate(() => window.__game!.do('closeMenu'));
			await page.waitForFunction(() => !(window.__game as unknown as { paused: boolean }).paused);
		}
	});
}
