import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// A guardian's body is solid to the heir: walking into it stops at its edge, and its yield
// never sits on the heir (#518).

type Hook = GameHook & {
	guardian: { form: string; state: string; x: number; z: number } | null;
	emit(type: string, payload: unknown): void;
	ctx: { run: { pouch: number }; entities: { player: { teleport(p: object): void } } };
};

/** Heir radius plus the guardian's (tuning.ts: the troll 1.3, the stag 1.1), less a little slack for the step it closes in. */
const HEIR = 0.45;
const SLACK = 0.1;

/**
 * Hold a move towards the guardian for `steps`, healed so the heir outlasts its blows, and
 * return the closest the heir's centre came to its body's centre outside a charge.
 */
async function pressInto(page: Page, steps: number): Promise<number> {
	return page.evaluate((n) => {
		const g = window.__game as Hook;
		let closest = Infinity;
		for (let i = 0; i < n; i++) {
			const p = g.playerPosition!;
			const b = g.guardian!;
			const d = Math.hypot(b.x - p.x, b.z - p.z);
			if (d > 1e-6) g.move((b.x - p.x) / d, (b.z - p.z) / d);
			g.do('healPlayer', 3);
			g.step(1);
			const q = g.playerPosition!;
			const c = g.guardian!;
			if (!['charge', 'bound', 'rush'].includes(c.state)) closest = Math.min(closest, Math.hypot(c.x - q.x, c.z - q.z));
		}
		g.move(0, 0);
		g.step(1);
		return closest;
	}, steps);
}

test('holding forward into the troll stops at its body', async ({ page }) => {
	await bootGame(page, 'guardian-body-troll', 'room=bridge-foot&renderer=none');
	// QA held W from the deck foot (L4): through the door, let go, then hold it at the troll.
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.move(0, 0);
		g.step(30);
	});
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).toBe('guard');
	const closest = await pressInto(page, 240);
	expect(closest).toBeGreaterThan(HEIR + 1.3 - SLACK);
});

test('leaning on the troll for a few seconds never shoves it along the deck', async ({ page }) => {
	await bootGame(page, 'guardian-body-lean', 'room=bridge-foot&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.move(0, 0);
		g.step(30);
	});
	// Straight in, then slanted so the heir slides round its body: it stands its ground, only
	// turning to swing, and the heir stays outside the 0.1 m keepOffHeir allows (#535).
	const leaned = await page.evaluate(() => {
		const g = window.__game as Hook;
		const start = { x: g.guardian!.x, z: g.guardian!.z };
		let drift = 0;
		let closest = Infinity;
		for (const slant of [0, 0.6, -0.6]) {
			const c = Math.cos(slant);
			const s = Math.sin(slant);
			for (let i = 0; i < 240; i++) {
				const p = g.playerPosition!;
				const b = g.guardian!;
				const d = Math.hypot(b.x - p.x, b.z - p.z);
				const ux = (b.x - p.x) / d;
				const uz = (b.z - p.z) / d;
				g.move(ux * c - uz * s, ux * s + uz * c);
				g.do('healPlayer', 3);
				g.step(1);
				const q = g.playerPosition!;
				const k = g.guardian!;
				drift = Math.max(drift, Math.hypot(k.x - start.x, k.z - start.z));
				closest = Math.min(closest, Math.hypot(k.x - q.x, k.z - q.z));
			}
		}
		g.move(0, 0);
		g.step(1);
		return { drift, closest };
	});
	expect(leaned.drift).toBeLessThan(1e-3);
	expect(leaned.closest).toBeGreaterThan(HEIR + 1.3 - SLACK);
});

test('holding forward into the stag stops at its body', async ({ page }) => {
	await bootGame(page, 'guardian-body-stag', 'room=guardian-glade&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('spawnGuardian', 'old-stag', 0, 0);
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: 4 });
	});
	const closest = await pressInto(page, 240);
	expect(closest).toBeGreaterThan(HEIR + 1.1 - SLACK);
});

test('the troll sits down beside the heir who brought it low, not on them', async ({ page }) => {
	await bootGame(page, 'guardian-body-sit', 'room=bridge-foot&renderer=none');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.move(0, 0);
		g.step(30);
	});
	// Crowd it until its slam misses and sticks (the hugging heir's opening), then land one big blow.
	const sat = await page.evaluate(() => {
		const g = window.__game as Hook;
		let closest = Infinity;
		for (let i = 0; i < 3000 && g.guardian?.state !== 'kneel'; i++) {
			const p = g.playerPosition!;
			const b = g.guardian!;
			const d = Math.hypot(b.x - p.x, b.z - p.z);
			const dir = d > 1e-6 ? { x: (b.x - p.x) / d, z: (b.z - p.z) / d } : { x: 0, z: -1 };
			if (b.state === 'stuck') {
				g.emit('player:attack', { origin: { x: p.x, y: 0.5, z: p.z }, direction: { x: dir.x, y: 0, z: dir.z }, radius: d + 0.5, damage: 100, knockback: 6, attackerId: 'player' });
			}
			g.move(dir.x, dir.z);
			g.do('healPlayer', 3);
			g.step(1);
		}
		g.move(0, 0);
		for (let i = 0; i < 90; i++) {
			g.step(1);
			const p = g.playerPosition!;
			const b = g.guardian!;
			closest = Math.min(closest, Math.hypot(b.x - p.x, b.z - p.z));
		}
		return { state: g.guardian?.state, closest };
	});
	expect(sat.state).toBe('kneel');
	expect(sat.closest).toBeGreaterThan(HEIR + 1.3 - SLACK);
	// Slain in the middle of its plea, it does not go on asking.
	const plea = page.locator('.hud-bark', { hasText: 'Tollan' });
	await expect(plea).toHaveCount(1);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		for (let i = 0; i < 300 && g.guardian?.state === 'kneel'; i++) {
			const b = g.guardian;
			g.emit('player:attack', { origin: { x: b.x, y: 0.5, z: b.z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.5, damage: 1, knockback: 6, attackerId: 'player' });
			g.step(1);
		}
	});
	expect(await page.evaluate(() => (window.__game as Hook).guardian?.state)).not.toBe('kneel');
	await expect(plea).toHaveCount(0, { timeout: 2500 });
});

/** PR media: `PR_MEDIA=1 npx playwright test e2e/guardian-body.spec.ts -g media` shoots the heir against the troll, its sit, and the stag's yield chip. */
test('media: the heir against the troll, its sit, and the stag yielding', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(120_000);
	const dir = `docs/pr-media/518/${process.env.PR_MEDIA_TAG ?? 'after'}`;
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'guardian-body-media', 'room=bridge-foot');
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(0, -1);
		for (let i = 0; i < 600 && g.currentRoom !== 'ruined-bridge'; i++) g.step(1);
		g.move(0, 0);
		g.step(30);
	});
	await pressInto(page, 50);
	await page.waitForTimeout(400);
	await page.screenshot({ path: `${dir}/troll-pressed.png` });
	await page.evaluate(() => {
		const g = window.__game as Hook;
		for (let i = 0; i < 3000 && g.guardian?.state !== 'kneel'; i++) {
			const p = g.playerPosition!;
			const b = g.guardian!;
			const d = Math.hypot(b.x - p.x, b.z - p.z);
			const dir = d > 1e-6 ? { x: (b.x - p.x) / d, z: (b.z - p.z) / d } : { x: 0, z: -1 };
			if (b.state === 'stuck') g.emit('player:attack', { origin: { x: p.x, y: 0.5, z: p.z }, direction: { x: dir.x, y: 0, z: dir.z }, radius: d + 0.5, damage: 100, knockback: 6 });
			g.move(dir.x, dir.z);
			g.do('healPlayer', 3);
			g.step(1);
		}
		g.move(0, 0);
		g.step(60);
	});
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/troll-sat.png` });

	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('enterRoom', 'guardian-glade');
		g.do('spawnGuardian', 'old-stag', 0, 0);
		for (let i = 0; i < 1200 && g.guardian?.state !== 'kneel'; i++) {
			const { z, state } = g.guardian!;
			if (['recover', 'dazed', 'skid'].includes(state ?? '')) g.emit('player:attack', { origin: { x: g.guardian!.x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x: 5, y: 0, z: 0 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
	await pressInto(page, 40);
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${dir}/stag-yield.png` });
});
