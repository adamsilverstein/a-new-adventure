import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, noPixels, test } from './game';

test.beforeEach(({ page }) => noPixels(page));

type HudState = {
	barks: string[];
	chronicle: string | null;
	spell: { state: string; left: number };
	guardian: { state: string; share: number };
};
type Hook = NonNullable<Window['__game']> & {
	hud: HudState;
	emit(type: string, payload: unknown): void;
	ctx: {
		entities: {
			currentRoomId: string;
			damageables: { add(d: object): () => void; get(id: string): { health: number } | undefined };
			player: { position: { x: number; y: number; z: number } };
		};
	};
};

/** Run `fn` against window.__game in the page. */
const g = <T>(page: Page, fn: (g: Hook) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

const MODS = { attackDamage: 0, smashRadius: 1, smashDamage: 0, dashDistance: 1, magnetRadius: 1, maxHearts: 0, glow: [] };

test.describe('hud M2', () => {
	test('a bark bubbles over the speaker, a place line is a caption, and both go', async ({ page }) => {
		await bootGame(page, 'hud-bark');
		await g(page, (h) => {
			const p = h.ctx.entities.player.position;
			h.emit('bark:show', { id: 'test.elder', text: 'Your grandmother mended that well.', speaker: 'Elder', position: { x: p.x + 1, y: 2.2, z: p.z }, durationMs: 4000, channel: 'bark' });
			// Like story/'s place lines: the room spawn as position, but no speaker.
			h.emit('bark:show', { id: 'test.place', text: 'The square is quieter than it was.', speaker: null, position: { x: p.x, y: 0, z: p.z }, durationMs: 4000, channel: 'bark' });
		});
		const bubble = page.locator('.hud-bark[data-anchor="world"]', { hasText: 'Your grandmother' });
		await expect(bubble).toBeVisible();
		await expect(bubble).toContainText('Elder');
		await expect(bubble).toContainText('Your grandmother mended that well.');
		// story/ may say its own place line on entry too; look for ours.
		const caption = page.locator('.hud-bark[data-anchor="caption"]', { hasText: 'The square is quieter' });
		await expect(caption).toBeVisible();
		await expect(page.locator('.hud-live')).toContainText('The square is quieter');
		await expect(bubble).toHaveCount(0, { timeout: 10_000 });
		await expect(caption).toHaveCount(0);
	});

	test('the spell glyph shows its cooldown ring after a cast, then comes back', async ({ page }) => {
		await bootGame(page, 'hud-spell');
		const spell = page.locator('.hud-spell');
		await expect(spell).toBeHidden();
		await page.evaluate((mods) => {
			const h = window.__game as unknown as Hook;
			h.emit('magic:changed', { items: ['ember-charm'], stacks: { 'ember-charm': 1 }, mods: { ...mods, spell: { id: 'ember', damage: 2, radius: 0.6, cooldownMs: 1200 } } });
		}, MODS);
		await expect(spell).toHaveAttribute('data-state', 'ready');
		await expect(spell).toHaveAttribute('aria-label', 'Ember ready');
		await expect(spell.locator('.hud-spell-key')).toHaveText('Q');
		await g(page, (h) => h.emit('spell:cast', { spellId: 'ember', origin: { x: 0, y: 1, z: 0 }, direction: { x: 1, y: 0, z: 0 }, cooldownMs: 3000 }));
		await expect(spell).toHaveAttribute('data-state', 'cooling');
		// The state changes with the cast, the time left on the next frame.
		await expect.poll(async () => (await g(page, (h) => h.hud.spell)).left).toBeGreaterThan(0);
		await expect(spell).toHaveAttribute('data-state', 'ready', { timeout: 20_000 });
	});

	test('the guardian bar shows the yield state at 20%, then the outcome', async ({ page }) => {
		await bootGame(page, 'hud-guardian');
		await g(page, (h) => {
			const room = h.ctx.entities.currentRoomId;
			h.ctx.entities.damageables.add({
				id: `${room}:old-stag`, team: 'enemy', kind: 'enemy', subkind: 'old-stag', roomId: room,
				radius: 1, maxHealth: 20, health: 20, position: () => ({ x: 0, y: 1, z: -6 }),
			});
			h.emit('guardian:encountered', { guardianId: 'old-stag', roomId: room, disposition: 'wary', generation: 1 });
		});
		const bar = page.locator('.hud-guardian');
		await expect(bar).toHaveAttribute('data-state', 'fight');
		// guardian/ (#65) registers the name; until it merges hud prettifies the form.
		await expect(bar).toContainText(/old stag/i);
		await expect(bar.locator('.hud-guardian-yield')).toBeHidden();
		await g(page, (h) => {
			h.ctx.entities.damageables.get(`${h.ctx.entities.currentRoomId}:old-stag`)!.health = 4;
			h.emit('guardian:yielded', { guardianId: 'old-stag', roomId: h.ctx.entities.currentRoomId, position: { x: 0, y: 0, z: -6 } });
		});
		await expect(bar).toHaveAttribute('data-state', 'yield');
		await expect(bar.locator('.hud-guardian-yield')).toBeVisible();
		await expect(bar.locator('[data-choice="spare"]')).toHaveText('Leave the glade to spare');
		await expect(bar.locator('[data-choice="slay"]')).toHaveText('Strike to slay');
		await expect(bar.locator('.hud-guardian-bar')).toHaveAttribute('aria-valuenow', '20');
		await g(page, (h) => h.emit('guardian:resolved', { guardianId: 'old-stag', roomId: h.ctx.entities.currentRoomId, outcome: 'spared', generation: 1 }));
		await expect(bar).toHaveAttribute('data-state', 'resolved');
		await expect(bar).toContainText(/old stag spared/i);
		await expect(bar).toBeHidden({ timeout: 20_000 });
	});

	test('the death veil dims the guardian bar with the rest of the HUD (#480)', async ({ page }) => {
		await bootGame(page, 'hud-guardian-veil');
		await g(page, (h) => {
			const room = h.ctx.entities.currentRoomId;
			h.ctx.entities.damageables.add({
				id: `${room}:old-stag`, team: 'enemy', kind: 'enemy', subkind: 'old-stag', roomId: room,
				radius: 1, maxHealth: 20, health: 20, position: () => ({ x: 0, y: 1, z: -6 }),
			});
			h.emit('guardian:encountered', { guardianId: 'old-stag', roomId: room, disposition: 'wary', generation: 1 });
		});
		const bar = page.locator('.hud-guardian');
		await expect(bar).toHaveAttribute('data-state', 'fight');
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await expect(page.locator('.hud-veil[data-mode="death"]')).toBeVisible();
		await expect(bar).toBeVisible();
		// The veil takes no pointer, so paint order is read from the page: with no z-index anywhere in the HUD,
		// whatever comes after the veil is drawn over it. The bar should sit before it, as the hearts do.
		const underVeil = await page.evaluate(() => {
			const veil = document.querySelector('.hud-veil')!;
			return ['.hud-guardian', '.hud-hearts'].map((sel) => {
				const el = document.querySelector(sel)!;
				return Boolean(veil.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) && getComputedStyle(el).zIndex === 'auto';
			});
		});
		expect(underVeil).toEqual([true, true]);
	});

	test('the slain stag\'s fawn is named by its form, not the guardian id', async ({ page }) => {
		await bootGame(page, 'hud-fawn');
		await g(page, (h) => {
			const room = h.ctx.entities.currentRoomId;
			// guardian/ keeps the id 'old-stag' for the seat; the damageable's subkind is the form.
			h.ctx.entities.damageables.add({
				id: `${room}:old-stag`, team: 'enemy', kind: 'enemy', subkind: 'fawn', roomId: room,
				radius: 0.8, maxHealth: 14, health: 14, position: () => ({ x: 0, y: 1, z: -6 }),
			});
			h.emit('guardian:encountered', { guardianId: 'old-stag', roomId: room, disposition: 'hostile', generation: 3 });
		});
		const bar = page.locator('.hud-guardian');
		await expect(bar).toHaveAttribute('data-state', 'fight');
		await expect(bar.locator('.hud-guardian-name')).toHaveText(/fawn/i);
	});

	test('item toasts carry the stack count', async ({ page }) => {
		await bootGame(page, 'hud-stack');
		await g(page, (h) => h.emit('item:granted', { itemId: 'fleet-feather', source: 'shrine', stack: 2 }));
		await expect(page.locator('.hud-item')).toContainText(/Fleet feather x2/i);
		// An inherited-chest grant has no stack: magic/'s count, sent just before, fills it in. Two real
		// copies first, since the merged magic/ re-sends its own count on the chest grant (#106).
		await g(page, (h) => {
			h.emit('item:granted', { itemId: 'founders-gauntlets', source: 'shrine' });
			h.emit('item:granted', { itemId: 'founders-gauntlets', source: 'stash' });
			h.emit('item:granted', { itemId: 'founders-gauntlets', source: 'inherited-chest' });
		});
		await expect(page.locator('.hud-item')).toContainText(/gauntlets x2/i);
	});

	test('item toasts say what the item does (#215)', async ({ page }) => {
		await bootGame(page, 'hud-item-desc');
		await g(page, (h) => h.emit('item:granted', { itemId: 'lodestone', source: 'shrine', stack: 1 }));
		await expect(page.locator('.hud-item-name')).toHaveText('Lodestone');
		await expect(page.locator('.hud-item-desc')).toHaveText('Coins fly to you from further away.');
		// An item with no line shows the name alone.
		await g(page, (h) => h.emit('item:granted', { itemId: 'mystery-thing', source: 'shrine', stack: 1 }));
		await expect(page.locator('.hud-item-desc')).toBeHidden();
	});

	test('a fractional max heart draws a part container', async ({ page }) => {
		await bootGame(page, 'hud-acorn');
		await g(page, (h) => {
			const run = (h.ctx as unknown as { run: { hearts: number; maxHearts: number } }).run;
			run.maxHearts = 3.5;
			run.hearts = 3.5;
		});
		await expect(page.locator('.hud-heart')).toHaveCount(4);
		await expect(page.locator('.hud-heart[data-cap="part"]')).toHaveCount(1);
		await expect(page.locator('.hud-hearts')).toHaveAttribute('aria-label', '3.5 of 3.5 hearts');
	});

	test('the chronicle line shows on the card and stays under the Continue prompt', async ({ page }) => {
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-chronicle&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction(() => window.__game!.generation === 2);
		const chronicle = page.locator('.hud-chronicle');
		await expect(chronicle).toBeVisible();
		expect((await chronicle.textContent())?.length).toBeGreaterThan(10);
		const prompt = page.getByRole('button', { name: /^Continue as / });
		await expect(prompt).toBeVisible({ timeout: 8000 });
		await expect(chronicle).toBeVisible();
		await prompt.click();
		await expect(chronicle).toBeHidden();
	});
});
