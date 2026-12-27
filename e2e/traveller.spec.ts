import type { Page } from '@playwright/test';
import { bootGame, expect, test } from './game';

/** The wounded traveller (#588) in the real game: a heart given in one life, a purse in the next. */
interface Hook {
	surprise: { here: { kind: string; at: { x: number; z: number }; rising: number | null } | null; traveller: { helped: boolean; repaid: number | null } };
	ctx: {
		run: { hearts: number; pouch: number };
		kingdom: { update(fn: (s: { generation: number; systems: Record<string, unknown> }) => void): void };
		entities: { player: { teleport(p: object): void } };
	};
	do(action: string, ...args: unknown[]): unknown;
	press(action: string, down: boolean): void;
}

const look = (page: Page) =>
	page.evaluate(() => {
		const { surprise, ctx } = window.__game as unknown as Hook;
		return { kind: surprise.here?.kind, ...surprise.traveller, hearts: ctx.run.hearts, pouch: ctx.run.pouch };
	});

/** Stand the heir this far from the traveller. */
const standBy = (page: Page, dx: number, dz: number) =>
	page.evaluate(
		([x, z]) => {
			const g = window.__game as unknown as Hook;
			const { at } = g.surprise.here!;
			g.ctx.entities.player.teleport({ x: at.x + x!, y: 0, z: at.z + z! });
		},
		[dx, dz],
	);

test('a heart given to a traveller comes back as a purse in the next life', async ({ page }) => {
	await bootGame(page, 'traveller', 'renderer=none');
	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', 'mushroom-ring');
		g.do('clearEnemies');
		g.do('seatTraveller');
	});
	const before = await look(page);
	expect(before).toMatchObject({ kind: 'hurt', helped: false });
	await standBy(page, 1, 0.9);
	const prompt = page.locator('.hud-interact');
	await expect(prompt).toContainText('Help: 1 heart');
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', true));
	await expect.poll(async () => (await look(page)).helped).toBe(true);
	await page.evaluate(() => (window.__game as unknown as Hook).press('interact', false));
	expect((await look(page)).hearts).toBe(before.hearts - 1);
	await expect(page.getByText('Bless you').first()).toBeVisible();

	await page.evaluate(() => {
		const g = window.__game as unknown as Hook;
		g.ctx.kingdom.update((s) => void s.generation++);
		g.do('enterRoom', 'village');
	});
	expect((await look(page)).kind).toBe('home');
	await standBy(page, 1.2, -0.6);
	await expect.poll(async () => (await look(page)).pouch).toBeGreaterThan(before.pouch);
});
