import { expect, test, type Page } from '@playwright/test';
import { bootGame, type GameHook } from './game';

// The M3a HUD (#286): the troll's bar and toll, the deflect hint, dash charges, the river's turn on the card.

type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	projectiles: { id: string; x: number; z: number; deflected: boolean }[];
	hud: {
		interact: string | null;
		guardian: { state: string; share: number; form: string };
		teach: { mode: string; text: string | null };
		dash: { left: number; max: number };
		note: string | null;
		notePage: { page: number; pages: number; text: string } | null;
		turn: string | null;
		pouchShort: string | null;
	};
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
		bus: { log: { type: string; payload: Record<string, unknown> }[]; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: { update(fn: (s: { generation: number; seals: Record<string, unknown> }) => void): void };
	};
};

const hud = (page: Page) => page.evaluate(() => (window.__game as Hook).hud);

/** The south bank beside the toll post (-3.6, 11.9): in the post's reach, out of the troll's talk reach. */
const AT_POST = { x: -3, y: 0, z: 12.6 };
/** On the deck, inside the troll's arena. */
const ON_DECK = { x: 0, y: 0, z: 8.5 };
const OFF_DECK = { x: 0, y: 0, z: 11.5 };

const MODS = { attackDamage: 0, smashRadius: 1, smashDamage: 0, dashDistance: 1, magnetRadius: 1, maxHearts: 0, glow: [] };

/** The real ruined-bridge with a pouch and a wary troll on guard. */
async function atBridge(page: Page, kingdom: string, pouch: number, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=ruined-bridge&${query}`);
	await page.evaluate((coins) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = coins;
	}, pouch);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
}

async function interactAt(page: Page, at: { x: number; y: number; z: number }): Promise<void> {
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
	}, at);
}

/** Bring it to sit through combat/: a big blow whenever its club is stuck or it recovers from a throw. */
async function bringLow(page: Page): Promise<void> {
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('setSettings', { damageTaken: 0 });
		for (let i = 0; i < 4000 && g.guardian?.state !== 'kneel'; i++) {
			const { x, z, state } = g.guardian!;
			if (state === 'stuck' || state === 'lob-recover') g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1.5 }, direction: { x: 0, y: 0, z: -1 }, radius: 1.2, damage: 100, knockback: 6 });
			else {
				g.ctx.entities.player.teleport({ x, y: 0, z: z + 2.4 });
				g.do('healPlayer', 3);
				g.step(1);
			}
		}
	});
}

/** Step until a bolt is about 0.1 s from the heir, then swing at it. Returns whether it went back. */
function deflectOne(page: Page): Promise<boolean> {
	return page.evaluate(() => {
		const g = window.__game as Hook;
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
		g.do('spawnPerched', 4, 0);
		for (let i = 0; i < 600; i++) {
			const heir = g.playerPosition!;
			const bolt = g.projectiles.find((p) => !p.deflected);
			if (bolt && Math.hypot(bolt.x - heir.x, bolt.z - heir.z) < 1.4) break;
			g.ctx.entities.player.facing.set(1, 0, 0);
			g.step(1);
		}
		g.press('attack', true);
		g.step(1);
		g.press('attack', false);
		return g.events.includes('projectile:deflected');
	});
}

/** A five-room flood note, about the longest the game writes (#315). */
const FLOOD_NOTE =
	'I fell in the reed shallows. The river rose over the willow gate and the old road lies under a hand of water. The reed shallows are a lake now, and the casters keep to the high stones. The mill race broke its banks and took the wheel with it. The ferry landing is under water to the mooring posts, so the ferryman waits on the roof. Heron island is half its size and the shrine stands with its feet wet. The weir is drowned and roaring, and nobody crosses there. Brambles have crept over the pot trail at the forest edge. Grandfather hid a chest in the fallen oak, and it is yours to open. Mind the troll, who is fair if you are. The gauntlets are yours now.';

test.describe('hud M3a', () => {
	test('the troll shows only its name while it guards, then its bar, the way to spare it, and where next', async ({ page }) => {
		await atBridge(page, 'hud-troll', 0);
		const bar = page.locator('.hud-guardian');
		await expect(bar).toHaveAttribute('data-state', 'parley');
		await expect(bar.locator('.hud-guardian-name')).toHaveText('Old Tollan');
		await expect(bar.locator('.hud-guardian-bar')).toBeHidden();

		// Stepping onto the deck starts the fight: the bar comes up.
		await page.evaluate((p) => {
			const g = window.__game as Hook;
			g.ctx.entities.player.teleport(p);
			g.step(90);
		}, ON_DECK);
		await expect(bar).toHaveAttribute('data-state', 'fight');
		await expect(bar.locator('.hud-guardian-bar')).toBeVisible();

		await bringLow(page);
		await expect(bar).toHaveAttribute('data-state', 'yield');
		await expect(bar).toHaveAttribute('data-form', 'troll');
		await expect(bar.locator('[data-choice="spare"]')).toHaveText('Step off the bridge to spare');
		await expect(bar.locator('[data-choice="slay"]')).toHaveText('Strike to slay');
		await expect(page.locator('.hud-live')).toContainText('Old Tollan sits down. Step off the bridge to spare it');

		await page.evaluate((p) => {
			const g = window.__game as Hook;
			g.ctx.entities.player.teleport(p);
			g.step(2);
		}, OFF_DECK);
		await expect(bar.locator('.hud-guardian-outcome')).toHaveText('Old Tollan spared. The way to the seal is open.');
	});

	test('a heir who falls while the troll still guards never sees its health bar', async ({ page }) => {
		await atBridge(page, 'hud-troll-fallen', 0);
		const bar = page.locator('.hud-guardian');
		await expect(bar).toHaveAttribute('data-state', 'parley');
		// Let the talk prompt be seen open, then fall: guardian/ closes the prompt, which is no fight.
		await page.evaluate(() => window.__game!.step(5));
		await page.waitForTimeout(200);
		await page.evaluate(() => {
			const g = window.__game as Hook;
			(g.ctx.bus as unknown as { on(type: string, fn: () => void): void }).on('player:died', () => requestAnimationFrame(() => requestAnimationFrame(() => ((window as unknown as { barAtDeath: string }).barAtDeath = g.hud.guardian.state))));
			g.do('damagePlayer', 10);
		});
		await page.waitForFunction(() => (window as unknown as { barAtDeath?: string }).barAtDeath !== undefined);
		expect(await page.evaluate(() => (window as unknown as { barAtDeath: string }).barAtDeath)).toBe('parley');
	});

	test('a short pouch at the toll post says what the heir carries, and a refusal says what was needed', async ({ page }) => {
		await atBridge(page, 'hud-toll-short', 12);
		await page.evaluate((p) => {
			const g = window.__game as Hook;
			g.ctx.entities.player.teleport(p);
			g.step(2);
		}, AT_POST);
		const bubble = page.locator('#hud-interact');
		await expect(bubble).toHaveAttribute('data-short', 'true');
		await expect(bubble).toContainText('Pay 30');
		await expect(bubble.locator('.hud-interact-cost')).toHaveText('You carry 12');
		await expect(page.locator('.hud-live')).toContainText('You carry 12.');

		await interactAt(page, AT_POST);
		await expect(page.locator('.hud-pouch-short')).toHaveText('30 needed');
		await expect(page.locator('.hud-live')).toContainText('Not enough coins. 12 of 30.');
		expect((await hud(page)).guardian.state).toBe('parley');
		await expect(page.locator('.hud-pouch-short')).toBeHidden({ timeout: 6_000 });
	});

	test('a full pouch pays the toll: no shortfall, the pouch drops, and the line points at the seal', async ({ page }) => {
		await atBridge(page, 'hud-toll-paid', 45);
		await page.evaluate((p) => {
			const g = window.__game as Hook;
			g.ctx.entities.player.teleport(p);
			g.step(2);
		}, AT_POST);
		const bubble = page.locator('#hud-interact');
		await expect(bubble).toHaveAttribute('data-short', 'false');
		await expect(bubble.locator('.hud-interact-cost')).toBeHidden();

		await interactAt(page, AT_POST);
		await expect(page.locator('.hud-guardian-outcome')).toHaveText('Old Tollan takes the toll and steps aside. The way to the seal is open.');
		await expect(page.locator('.hud-pouch-count')).toHaveText('15');
		await expect(page.locator('.hud-pouch-short')).toBeHidden();
	});

	test("the where-next line follows the troll's own seal once guardian/ names it (#285)", async ({ page }) => {
		// A river heir: the forest seal is long broken.
		const resolve = async (kingdom: string, seal?: { id: string; broken: boolean }) => {
			await atBridge(page, kingdom, 0);
			await page.evaluate((seal) => {
				const g = window.__game as Hook;
				g.ctx.kingdom.update((s) => void (s.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'Bryn', outcome: 'spared' }));
				g.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'spared', generation: g.generation, ...(seal ? { seal } : {}) });
			}, seal);
		};
		const outcome = page.locator('.hud-guardian-outcome');
		await resolve('hud-seal-stands', { id: 'river-seal', broken: false });
		await expect(outcome).toHaveText('Old Tollan spared. The way to the seal is open.');
		await resolve('hud-seal-broken', { id: 'river-seal', broken: true });
		await expect(outcome).toHaveText('Old Tollan spared.');
		// Without the field (before #285), the M2 rule: any broken seal drops the line.
		await resolve('hud-seal-unnamed');
		await expect(outcome).toHaveText('Old Tollan spared.');
	});

	test('the first perched caster brings up the deflect hint, ticked off by the first bolt sent back', async ({ page }) => {
		await bootGame(page, 'hud-deflect', 'renderer=none');
		expect((await hud(page)).teach.mode).not.toBe('deflect');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', text: 'J Click Swing as a bolt reaches you to send it back.' });
		await expect(page.locator('#hud-teach')).toBeVisible();
		await expect(page.locator('.hud-live')).toContainText('Press J as a bolt reaches you to send it back.');

		expect(await deflectOne(page)).toBe(true);
		await expect(page.locator('.hud-teach-cast')).toHaveAttribute('data-done', 'true');
		await expect.poll(async () => (await hud(page)).teach.mode, { timeout: 10_000 }).toBe('none');

		// The family knows now: the next perched caster says nothing.
		await page.evaluate(() => {
			window.__game!.do('enterRoom', 'village');
			window.__game!.do('enterRoom', 'reed-shallows');
		});
		await page.evaluate(() => window.__game!.step(5));
		expect((await hud(page)).teach.mode).toBe('none');
	});

	test('the deflect hint comes back for the next heir while no bolt has gone back', async ({ page }) => {
		await bootGame(page, 'hud-deflect-again', 'renderer=none');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect.poll(async () => (await hud(page)).teach.mode).toBe('deflect');
		// Death takes the hint down with the rest of the teaching.
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction(() => window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
		expect((await hud(page)).teach.mode).toBe('none');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect.poll(async () => (await hud(page)).teach.mode).toBe('deflect');
	});

	test('dash charges show as wings once the family has the kingfisher feather', async ({ page }) => {
		await bootGame(page, 'hud-dash', 'renderer=none');
		const pips = page.locator('.hud-dash');
		await expect(pips).toBeHidden();
		await page.evaluate((mods) => (window.__game as Hook).emit('magic:changed', { items: ['kingfisher-feather'], stacks: { 'kingfisher-feather': 1 }, mods: { ...mods, dashCharges: 1 } }), MODS);
		await expect(pips).toBeVisible();
		await expect(pips).toHaveAttribute('aria-label', '2 of 2 dashes ready');
		await expect(pips.locator('.hud-dash-pip[data-ready="true"]')).toHaveCount(2);

		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.press('dash');
			g.step(2);
			g.press('dash', false);
		});
		await expect(pips).toHaveAttribute('aria-label', '1 of 2 dashes ready');
		await expect(pips.locator('.hud-dash-pip[data-ready="false"]')).toHaveCount(1);
		// Both come back together once the cooldown has run.
		await page.evaluate(() => window.__game!.step(240));
		await expect(pips).toHaveAttribute('aria-label', '2 of 2 dashes ready');
	});

	test("the river's turn marks the card and stays under the Continue prompt", async ({ page }) => {
		await page.goto('/?seed=1&fresh=1&kingdom=hud-turn&renderer=none');
		await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
		await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
		const turn = page.locator('.hud-turn');
		await expect(turn).toBeHidden();
		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.emit('run:ended', { runId: 'test', cause: 'died', durationMs: 1 });
			g.emit('generation:started', { generation: g.generation, heirName: g.heir, changedRooms: [] });
			// As generation/ sends it: just after generation:started.
			g.emit('region:event', { area: 'river', kind: 'flood', generation: g.generation, rooms: ['reed-shallows'] });
		});
		await expect(turn).toBeVisible();
		await expect(turn).toHaveAttribute('data-kind', 'flood');
		await expect(turn).toHaveText('A flood year');
		const prompt = page.getByRole('button', { name: /^Continue as / });
		await expect(prompt).toBeVisible({ timeout: 8000 });
		await expect(turn).toBeVisible();
		await prompt.click();
		await expect(turn).toBeHidden();
	});

	test('at 200% text a five-room flood note and the new pieces stay on screen', async ({ page }) => {
		await bootGame(page, 'hud-m3a-200');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		await page.evaluate(
			({ mods, text }) => {
				const g = window.__game as Hook;
				g.do('setSettings', { textScale: 2 });
				g.emit('magic:changed', { items: ['kingfisher-feather'], stacks: { 'kingfisher-feather': 1 }, mods: { ...mods, dashCharges: 1 } });
				g.emit('note:shown', { text, author: 'Bryn' });
			},
			{ mods: MODS, text: FLOOD_NOTE },
		);
		// Too long for one sheet at this size: it turns its pages, and the whole note is still the note.
		const state = await hud(page);
		expect(state.note).toBe(FLOOD_NOTE);
		expect(state.notePage!.pages).toBeGreaterThan(1);
		expect(FLOOD_NOTE.startsWith(state.notePage!.text)).toBe(true);
		await expect(page.locator('.hud-note-page')).toHaveText(`1 / ${state.notePage!.pages}`);
		await expect(page.locator('.hud-note')).toContainText('Bryn');
		const view = page.viewportSize()!;
		for (const sel of ['.hud-note', '.hud-dash', '.hud-hearts']) {
			const box = (await page.locator(sel).boundingBox())!;
			expect(box.y, `${sel} top`).toBeGreaterThanOrEqual(0);
			expect(box.y + box.height, `${sel} bottom`).toBeLessThanOrEqual(view.height);
			expect(box.x + box.width, `${sel} right`).toBeLessThanOrEqual(view.width);
		}
		if (process.env.PR_MEDIA) await page.screenshot({ path: 'docs/pr-media/286/note-200.png' });
		// The note never climbs over the hearts, the coins or the dash wings.
		const note = (await page.locator('.hud-note').boundingBox())!;
		for (const sel of ['.hud-hearts', '.hud-coins', '.hud-dash']) {
			const box = (await page.locator(sel).boundingBox())!;
			const overlap = note.x < box.x + box.width && box.x < note.x + note.width && note.y < box.y + box.height && box.y < note.y + note.height;
			expect(overlap, `note over ${sel}`).toBe(false);
		}
		// Each page waits to be read, then the next comes.
		await expect(page.locator('.hud-note-page')).toHaveText(`2 / ${state.notePage!.pages}`, { timeout: 30_000 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	// CI's fallback serif breaks the note's pages differently, and a full page stood over the coins while the controls panel was under it.
	// A shorter window does the same with any font: a page is only as tall as the room it has (#376).
	test('at 200% text in a shorter window the note keeps under the top corner, with the controls panel below it', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 660 });
		await bootGame(page, 'hud-m3a-200-short');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		await page.evaluate(
			({ mods, text }) => {
				const g = window.__game as Hook;
				g.do('setSettings', { textScale: 2 });
				g.emit('magic:changed', { items: ['kingfisher-feather'], stacks: { 'kingfisher-feather': 1 }, mods: { ...mods, dashCharges: 1 } });
				g.emit('note:shown', { text, author: 'Bryn' });
			},
			{ mods: MODS, text: FLOOD_NOTE },
		);
		await expect(page.locator('.hud-teach')).toBeVisible();
		const state = await hud(page);
		expect(state.note).toBe(FLOOD_NOTE);
		expect(FLOOD_NOTE.startsWith(state.notePage!.text)).toBe(true);
		const note = (await page.locator('.hud-note').boundingBox())!;
		if (process.env.PR_MEDIA) await page.screenshot({ path: `docs/pr-media/376/note-200-short-${process.env.PR_MEDIA}.png` });
		expect(note.y, 'note top').toBeGreaterThanOrEqual(0);
		for (const sel of ['.hud-hearts', '.hud-coins', '.hud-dash']) {
			const box = (await page.locator(sel).boundingBox())!;
			const overlap = note.x < box.x + box.width && box.x < note.x + note.width && note.y < box.y + box.height && box.y < note.y + note.height;
			expect(overlap, `note over ${sel}`).toBe(false);
		}
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});
});

/** PR media: `PR_MEDIA=1 npx playwright test hud-m3a -g media` shoots the M3a HUD for #286, at 100% and 200% text. */
test('media: the troll bar, the toll, the deflect hint, dash wings and the river\'s turn', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	const shot = (name: string) => page.screenshot({ path: `docs/pr-media/286/${name}.png` });
	const scale = (textScale: number) => page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
	const feather = () => page.evaluate((mods) => (window.__game as Hook).emit('magic:changed', { items: ['kingfisher-feather'], stacks: { 'kingfisher-feather': 1 }, mods: { ...mods, dashCharges: 1 } }), MODS);

	// The toll with a short pouch, then refused.
	await atBridge(page, 'hud-m3a-media', 12, '');
	await feather();
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.do('setSettings', { damageTaken: 0 });
		g.ctx.entities.player.teleport(p);
	}, AT_POST);
	await page.waitForTimeout(600);
	await shot('toll-short');
	await scale(2);
	await page.waitForTimeout(400);
	await shot('toll-short-200');
	await interactAt(page, AT_POST);
	await page.waitForTimeout(500);
	await shot('toll-refused-200');
	await scale(1);

	// The fight: the bar, then the yield.
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(90);
	}, ON_DECK);
	await page.waitForTimeout(400);
	await shot('troll-bar');
	await bringLow(page);
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 0.8, y: 0, z: 8.5 }));
	await page.waitForTimeout(500);
	await shot('troll-yield');
	await scale(2);
	await page.waitForTimeout(400);
	await shot('troll-yield-200');
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		g.ctx.entities.player.teleport(p);
		g.step(2);
	}, OFF_DECK);
	await page.waitForTimeout(900);
	await shot('troll-spared-200');
	await scale(1);

	// The deflect hint at the first perched casters.
	await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
	await page.waitForTimeout(900);
	await shot('deflect-hint');
	await scale(2);
	await page.waitForTimeout(400);
	await shot('deflect-hint-200');
	await scale(1);

	// The river's turn on a real handoff's card, with the chronicle line story/ sends for it.
	await page.goto('/?seed=1&fresh=1&kingdom=hud-m3a-media-turn');
	await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null);
	await page.waitForFunction(() => window.__game!.events.includes('intro:finished'));
	const card = async (kind: string, text: string) => {
		const next = (await page.evaluate(() => window.__game!.generation)) + 1;
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction((n) => window.__game!.generation === n, next);
		await page.evaluate(
			({ kind, text }) => {
				const g = window.__game as Hook;
				g.emit('bark:show', { id: 'test.chronicle', text, speaker: null, position: null, durationMs: 4000, channel: 'chronicle' });
				g.emit('region:event', { area: 'river', kind, generation: g.generation, rooms: ['reed-shallows'] });
			},
			{ kind, text },
		);
	};
	await card('flood', 'Bryn fell in the reed shallows. Then the river rose, and the mill race went under water.');
	await page.waitForTimeout(900);
	await shot('turn-flood');
	await scale(2);
	await page.waitForTimeout(400);
	await shot('turn-flood-200');
	await scale(1);
	await page.getByRole('button', { name: /^Continue as / }).click();
	await page.waitForFunction(() => window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
	await card('silt', 'Bryn fell in the reed shallows. The river sank back and left silt over the mill race.');
	await page.waitForTimeout(900);
	await shot('turn-silt');
});
