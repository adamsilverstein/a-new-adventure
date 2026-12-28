import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// Old Tollan's fight (#748), with the heir's own ember, sword and collider on the real bridge.

type Hook = GameHook & {
	emit(type: string, payload: unknown): void;
	guardian: { state: string; health: number; x: number; z: number } | null;
	hud: { teach: { mode: string; text: string | null } };
	ctx: {
		time: { speed: number };
		bus: { log: { type: string; payload: Record<string, unknown> }[] };
		entities: { player: { teleport(to: { x: number; y: number; z: number }): void; facing: { set(x: number, y: number, z: number): void } } };
	};
};

/** On the ruined bridge's south bank with the clock stopped. */
async function meet(page: Page, kingdom: string): Promise<void> {
	await bootGame(page, kingdom, 'room=ruined-bridge&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.time.speed = 0;
		g.step(5);
	});
}

test('an ember thrown from behind the low wall flies over it to him', async ({ page }) => {
	await meet(page, 'tollan-ember');
	const out = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.emit('item:granted', { itemId: 'ember-charm', source: 'chest' });
		const full = g.guardian!.health;
		g.ctx.entities.player.teleport({ x: -4.2, y: 0, z: 12.2 });
		const { x, z } = g.guardian!;
		g.ctx.entities.player.facing.set(x + 4.2, 0, z - 12.2);
		g.step(2);
		g.press('cast', true);
		g.step(1);
		g.press('cast', false);
		g.step(60);
		return { full, health: g.guardian!.health, state: g.guardian!.state };
	});
	expect(out.health).toBeLessThan(out.full);
	expect(out.state).not.toBe('guard');
});

test('three turned blows bring the hint once, and he is as hurt when the heir comes back', async ({ page }) => {
	await meet(page, 'tollan-hint');
	const strike = (damage: number) =>
		page.evaluate((d) => {
			const g = window.__game as Hook;
			const { x, z } = g.guardian!;
			g.do('healPlayer', 3);
			g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: d, knockback: 0 });
			// Past the time his hide shrugs off a second blow, with the freeze of the hit itself.
			g.step(60);
		}, damage);
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 6, y: 0, z: 12.2 }));
	await strike(2);
	await strike(2);
	expect(await page.evaluate(() => (window.__game as Hook).hud.teach.mode)).not.toBe('club');
	await strike(2);
	await expect.poll(() => page.evaluate(() => (window.__game as Hook).hud.teach)).toMatchObject({ mode: 'club', text: expect.stringMatching(/Wait for his club to stick, then strike\.$/) });
	await page.waitForTimeout(300);

	const back = await page.evaluate(() => {
		const g = window.__game as Hook;
		const left = g.guardian!.health;
		g.do('enterRoom', 'bridge-foot');
		g.step(2);
		const gone = g.hud.teach.mode;
		g.do('enterRoom', 'ruined-bridge');
		g.step(2);
		return { left, gone, now: g.guardian!.health };
	});
	expect(back.left).toBe(39.25);
	expect(back.now).toBe(back.left);
	expect(back.gone).not.toBe('club');
	await strike(2);
	await strike(2);
	await strike(2);
	expect(await page.evaluate(() => (window.__game as Hook).hud.teach.mode)).not.toBe('club');
});

test('the third turned blow brings the hint even with the controls still up', async ({ page }) => {
	await meet(page, 'tollan-hint-controls');
	// In one go, so the controls can't run out of time between the blows.
	const seen = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport({ x: 6, y: 0, z: 12.2 });
		return [1, 2, 3].map(() => {
			const { x, z } = g.guardian!;
			g.do('healPlayer', 3);
			const before = g.hud.teach.mode;
			g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 2, knockback: 0 });
			g.step(60);
			return [before, g.hud.teach.mode];
		});
	});
	expect(seen).toEqual([['controls', 'controls'], ['controls', 'controls'], ['controls', 'club']]);
	await expect.poll(() => page.evaluate(() => (window.__game as Hook).hud.teach.text)).toMatch(/Wait for his club to stick, then strike\.$/);
});
