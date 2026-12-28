import type { Page } from '@playwright/test';
import { bootGame, expect, gotoGame, test, type GameHook } from './game';

// The M3a HUD (#286): the troll's bar and toll, the deflect hint, dash charges, the river's turn on the card.

type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	projectiles: { id: string; x: number; z: number; deflected: boolean }[];
	hud: {
		interact: string | null;
		guardian: { state: string; share: number; form: string };
		teach: { mode: string; text: string | null; tried: string[]; held: boolean; left: number };
		dash: { left: number; max: number };
		note: string | null;
		noteLeft: number;
		turn: string | null;
		pouchShort: string | null;
	};
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } };
		bus: { log: { type: string; payload: Record<string, unknown> }[]; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: {
			update(fn: (s: { generation: number; seals: Record<string, unknown> }) => void): void;
			slice<T>(id: string, init: () => T): T;
		};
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

/** A letter of 20 words, the longest the game shows (#634). */
const LETTER = 'I fell on the stepping stones. In the woodcutter camp, fire drove the woodcutters out. Their path is still open.';
/** The founder's note, as the first heir's chest gives it. */
const FOUNDER_NOTE = 'These gauntlets sealed the treasure. Smash whatever stands in your way, and bring the coins home.';

/** What the family knows about deflecting, from hud/'s saved slice. */
const lessons = (page: Page) =>
	page.evaluate(() => ({ ...(window.__game as Hook).ctx.kingdom.slice<{ deflect: { shown: number; deflected: boolean; generation?: number } }>('hud', () => ({ deflect: { shown: 0, deflected: false } })).deflect }));

/** The note's box now, and which top corner pieces it stands over. */
const noteStands = (page: Page) =>
	page.evaluate(() => {
		const note = document.querySelector<HTMLElement>('.hud-note')!;
		// Where it is laid out, not where its rise has it.
		for (const a of note.getAnimations()) a.finish();
		const n = note.getBoundingClientRect();
		const over = ['.hud-hearts', '.hud-coins', '.hud-dash', '.hud-tr'].filter((sel) => {
			const b = document.querySelector(sel)!.getBoundingClientRect();
			return b.width > 0 && n.left < b.right && b.left < n.right && n.top < b.bottom && b.top < n.bottom;
		});
		return { up: n.height > 0 && getComputedStyle(note).visibility === 'visible', top: n.top, bottom: n.bottom, over };
	});

const showNote = (page: Page, text: string) => page.evaluate((t) => (window.__game as Hook).emit('note:shown', { text: t, author: 'Bryn' }), text);

/** Try all four first-run controls, so the panel ticks them off and goes. Use counts on the village bank box (#449). */
async function learnControls(page: Page): Promise<void> {
	await expect(page.locator('.hud-teach')).toBeVisible();
	await page.evaluate(() => {
		const g = window.__game as unknown as { ctx: { entities: { player: { teleport(p: object): void } } } };
		g.ctx.entities.player.teleport({ x: -5.4, y: 0, z: -2.2 });
	});
	await expect.poll(async () => (await hud(page)).interact).not.toBeNull();
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(1, 0);
		for (const a of ['attack', 'dash', 'interact']) g.press(a);
	});
	await expect.poll(async () => (await hud(page)).teach.tried.length).toBe(4);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		g.move(0, 0);
		for (const a of ['attack', 'dash', 'interact']) g.press(a, false);
	});
	await expect.poll(async () => (await hud(page)).teach.mode).toBe('none');
}

/** The note stands on screen, clear of the top corners. */
async function expectNoteClear(page: Page): Promise<void> {
	const { up, top, bottom, over } = await noteStands(page);
	// One that has gone stands over nothing.
	expect(up, 'the note is up').toBe(true);
	expect(over, `the note, at ${Math.round(top)} to ${Math.round(bottom)}, stands over`).toEqual([]);
	expect(top).toBeGreaterThanOrEqual(0);
	expect(bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
}

/** A room's lesson arriving under a note. In one go: a note goes when the heir leaves a room (#634), so it has to come after the door. */
const enterUnderNote = (page: Page, room: string, text: string) =>
	page.evaluate(
		([room, text]) => {
			const g = window.__game as Hook;
			g.do('enterRoom', room);
			g.emit('note:shown', { text, author: 'Bryn' });
		},
		[room, text],
	);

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
		await expect(page.locator('.hud-pouch-short')).toBeHidden({ timeout: 20_000 });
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

	// #393: the showing was counted at the caster's spawn, so a hint held under a note could be spent without being seen.
	test('the deflect hint goes with the caster when the heir leaves the room (#709)', async ({ page }) => {
		await bootGame(page, 'hud-deflect-leave', 'renderer=none');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect.poll(async () => (await hud(page)).teach.mode).toBe('deflect');
		await page.evaluate(() => window.__game!.do('enterRoom', 'village'));
		await expect.poll(async () => (await hud(page)).teach.mode).not.toBe('deflect');
	});

	test('a deflect hint that arrives under a note is counted when it is first seen, not at the spawn', async ({ page }) => {
		await bootGame(page, 'hud-deflect-unseen', 'renderer=none');
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await enterUnderNote(page, 'reed-shallows', 'Mind the troll.');
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		expect((await lessons(page)).shown).toBe(0);
		// The note is read (five seconds), the hint comes up, and that is the showing.
		await expect(page.locator('.hud-note')).toBeHidden({ timeout: 12_000 });
		await expect(page.locator('#hud-teach')).toBeVisible();
		await expect.poll(async () => (await lessons(page)).shown).toBe(1);
	});

	test('a heir who falls before the deflect hint is seen has not spent one of its showings', async ({ page }) => {
		await bootGame(page, 'hud-deflect-fallen', 'renderer=none');
		await enterUnderNote(page, 'reed-shallows', LETTER);
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		await page.evaluate(() => window.__game!.do('damagePlayer', 10));
		await page.waitForFunction(() => window.__game!.generation === 2 && window.__game!.events.lastIndexOf('run:started') > window.__game!.events.lastIndexOf('generation:started'));
		expect(await lessons(page)).toEqual({ shown: 0, deflected: false });
		// The next heir sees it, and that is the first of the three.
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect(page.locator('#hud-teach')).toBeVisible();
		await expect.poll(async () => await lessons(page)).toEqual({ shown: 1, deflected: false, generation: 2 });
	});

	// #393: a bolt sent back behind the note ticked the hidden line, which then came back crossed out for 1.5 s.
	test('a bolt sent back while the deflect hint waits under a note drops the hint, not struck through later', async ({ page }) => {
		await bootGame(page, 'hud-deflect-hidden', 'renderer=none');
		await enterUnderNote(page, 'reed-shallows', LETTER);
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		expect(await deflectOne(page)).toBe(true);
		expect((await hud(page)).teach.mode).toBe('none');
		// The family knows all the same, and never spent a showing on it.
		expect(await lessons(page)).toEqual({ shown: 0, deflected: true });
		// A short note in the long one's place: nothing comes back when it has gone.
		await showNote(page, 'Mind the troll.');
		await expect(page.locator('.hud-note')).toBeHidden({ timeout: 12_000 });
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		await expect(page.locator('#hud-teach')).toBeHidden({ timeout: 5_000 });
		await expect(page.locator('.hud-teach-cast')).not.toHaveAttribute('data-done', 'true');
	});

	// The same while a speaker's bubble has the panel out of sight (#395).
	test("a bolt sent back while the deflect hint waits for a speaker's bubble drops the hint too", async ({ page }) => {
		await bootGame(page, 'hud-deflect-bubble', 'renderer=none');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect(page.locator('#hud-teach')).toBeVisible();
		await expect.poll(async () => (await lessons(page)).shown).toBe(1);
		// Someone speaks where the heir will stand to meet the bolt, once the camera has settled there.
		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.do('clearEnemies');
			g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
			g.step(200);
			g.emit('bark:show', { id: 'casters', text: 'Mind the casters on the stones.', speaker: 'Old Maren', position: { x: -3, y: 1.5, z: 0 }, durationMs: 6000, channel: 'bark' });
		});
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		expect(await deflectOne(page)).toBe(true);
		expect((await hud(page)).teach.mode).toBe('none');
		await expect(page.locator('.hud-bark[data-anchor="world"]')).toHaveCount(0, { timeout: 12_000 });
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		await expect(page.locator('#hud-teach')).toBeHidden({ timeout: 5_000 });
		await expect(page.locator('.hud-teach-cast')).not.toHaveAttribute('data-done', 'true');
	});

	// A bubble that comes up on the frame of the bolt has not reached drawTeach yet: the handler reads the hold afresh.
	test('a bolt sent back on the frame a bubble comes up drops the deflect hint, not struck through', async ({ page }) => {
		await bootGame(page, 'hud-deflect-same-frame', 'renderer=none');
		await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
		await expect(page.locator('#hud-teach')).toBeVisible();
		await expect.poll(async () => (await lessons(page)).shown).toBe(1);
		const teach = await page.evaluate(() => {
			const g = window.__game as Hook;
			g.emit('bark:show', { id: 'casters', text: 'Mind the casters on the stones.', speaker: 'Old Maren', position: { ...g.playerPosition!, y: 1.5 }, durationMs: 6000, channel: 'bark' });
			g.emit('projectile:deflected', { id: 'bolt', position: { x: 0, y: 0, z: 0 } });
			return g.hud.teach;
		});
		expect(teach.mode).toBe('none');
		await expect(page.locator('.hud-teach-cast')).not.toHaveAttribute('data-done', 'true');
	});

	// The note hides after drawTeach in a frame, so for one frame the hint is neither held nor yet shown (#401 review).
	test('a bolt sent back on the frame the note goes drops the unseen deflect hint, and spends no showing', async ({ page }) => {
		await bootGame(page, 'hud-deflect-note-frame', 'renderer=none');
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await enterUnderNote(page, 'reed-shallows', 'Mind the troll.');
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		// Wait in the page for the frame the note goes, and send the bolt back before the next one.
		const teach = await page.evaluate(
			() =>
				new Promise<Hook['hud']['teach']>((done) => {
					const g = window.__game as Hook;
					const note = document.querySelector<HTMLElement>('.hud-note')!;
					new MutationObserver((_, watch) => {
						if (!note.hidden) return;
						watch.disconnect();
						g.emit('projectile:deflected', { id: 'bolt', position: { x: 0, y: 0, z: 0 } });
						done(g.hud.teach);
					}).observe(note, { attributes: true, attributeFilter: ['hidden'] });
				}),
		);
		expect(teach.mode).toBe('none');
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		await expect(page.locator('#hud-teach')).toBeHidden({ timeout: 5_000 });
		expect(await lessons(page)).toEqual({ shown: 0, deflected: true });
	});

	test('a second perched caster while the deflect hint waits unseen does not bring it up again', async ({ page }) => {
		await bootGame(page, 'hud-deflect-second', 'renderer=none');
		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.do('setSettings', { damageTaken: 0 });
			// Count each time the hint is read out.
			(window as unknown as { deflectSaid: number }).deflectSaid = 0;
			new MutationObserver(() => {
				if (document.querySelector('.hud-live')!.textContent!.includes('to send it back')) (window as unknown as { deflectSaid: number }).deflectSaid++;
			}).observe(document.querySelector('.hud-live')!, { childList: true, characterData: true, subtree: true });
		});
		await enterUnderNote(page, 'reed-shallows', LETTER);
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		await expect.poll(() => page.evaluate(() => (window as unknown as { deflectSaid: number }).deflectSaid)).toBe(1);
		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.do('spawnPerched', 4, 0);
			g.step(2);
		});
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		expect(await page.evaluate(() => (window as unknown as { deflectSaid: number }).deflectSaid)).toBe(1);
	});

	test('a deflect hint replaced by the Cast line before it was seen spends no showing', async ({ page }) => {
		await bootGame(page, 'hud-deflect-replaced', 'renderer=none');
		await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
		await enterUnderNote(page, 'reed-shallows', 'Mind the troll.');
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'deflect', held: true, text: null });
		// The Cast line, as a first spell found under the note sends it, takes the hint's place.
		await page.evaluate(() => (window.__game as Hook).emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'cast', held: true });
		await expect(page.locator('.hud-note')).toBeHidden({ timeout: 12_000 });
		await expect(page.locator('#hud-teach')).toBeVisible();
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		expect((await lessons(page)).shown).toBe(0);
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
		await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-turn&renderer=none');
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

	test('at 200% text the longest letter and the new pieces stay on screen', async ({ page }) => {
		// Only the layout is checked. Drawn in software, the room behind it cost 3 to 7 s for every call into the page.
		await bootGame(page, 'hud-m3a-200', 'renderer=none');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		await page.evaluate((mods) => {
			const g = window.__game as Hook;
			g.do('setSettings', { textScale: 2 });
			g.emit('magic:changed', { items: ['kingfisher-feather'], stacks: { 'kingfisher-feather': 1 }, mods: { ...mods, dashCharges: 1 } });
		}, MODS);
		await showNote(page, LETTER);
		await expectNoteClear(page);
		await expect(page.locator('.hud-note')).toContainText(LETTER);
		await expect(page.locator('.hud-note')).toContainText('Bryn');
		const view = page.viewportSize()!;
		for (const sel of ['.hud-dash', '.hud-hearts']) {
			const box = (await page.locator(sel).boundingBox())!;
			expect(box.y, `${sel} top`).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width, `${sel} right`).toBeLessThanOrEqual(view.width);
		}
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	// The smallest window at the largest text: with the controls panel under it the note stood over the hearts, the coins
	// and the generation. The panel is what gives way (#379).
	for (const [name, text] of [
		['founder', FOUNDER_NOTE],
		['longest', LETTER],
	] as const) {
		test(`at 960x540 and 200% text the ${name} letter keeps under the top corners, with the controls panel due`, async ({ page }) => {
			await page.setViewportSize({ width: 960, height: 540 });
			await bootGame(page, `hud-m3a-small-${name}`, 'renderer=none');
			await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
			await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
			// A first heir: the panel is up and has most of its time left.
			await expect(page.locator('.hud-teach')).toBeVisible();
			expect((await hud(page)).teach.mode).toBe('controls');
			await showNote(page, text);
			await expect(page.locator('.hud-teach')).toBeHidden();
			expect((await hud(page)).teach).toMatchObject({ mode: 'controls', held: true });
			await expectNoteClear(page);
			await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
		});
	}

	// #394: a window made smaller left the note it had over the hearts, coins and generation.
	test('at 200% text a note up while the window shrinks to 960x540 stays clear of the top corners', async ({ page }) => {
		await page.setViewportSize({ width: 1280, height: 720 });
		await bootGame(page, 'hud-m3a-shrink', 'renderer=none');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		await showNote(page, LETTER);
		await expectNoteClear(page);
		await page.setViewportSize({ width: 960, height: 540 });
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		await expectNoteClear(page);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	test('a hint that arrives under a note already up waits, and does not move the note', async ({ page }) => {
		await bootGame(page, 'hud-m3a-late', 'renderer=none');
		await expect(page.locator('.hud-captions .hud-bark')).toHaveCount(0, { timeout: 15_000 });
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 2 }));
		// Let the first-run panel go, so the note stands alone.
		await learnControls(page);
		await showNote(page, LETTER);
		const settled = async () => {
			await page.locator('.hud-note').evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
			return (await page.locator('.hud-note').boundingBox())!;
		};
		const before = await settled();
		// The Cast line, as a first spell found under the note sends it.
		await page.evaluate(() => (window.__game as Hook).emit('chest:opened', { chestId: 'ember-chest', kind: 'normal', roomId: 'ember-hollow', position: { x: 0, y: 0, z: 0 } }));
		await expect.poll(async () => (await hud(page)).teach).toMatchObject({ mode: 'cast', held: true, text: null });
		await expect(page.locator('.hud-teach')).toBeHidden();
		expect(await settled()).toEqual(before);
		await expectNoteClear(page);
		// Its six seconds start when it can be seen.
		const { left } = (await hud(page)).teach;
		await showNote(page, 'Mind the troll.');
		await page.waitForTimeout(1500);
		expect((await hud(page)).teach.left).toBe(left);
		await expect(page.locator('.hud-note')).toBeHidden({ timeout: 12_000 });
		await expect(page.locator('.hud-teach')).toBeVisible();
		await expect(page.locator('.hud-teach')).toContainText('to cast it');
		expect((await hud(page)).teach.left).toBeGreaterThan(left - 1.5);
		await page.evaluate(() => window.__game!.do('setSettings', { textScale: 1 }));
	});

	test('the controls panel comes back after the note with its time and its ticks as they were', async ({ page }) => {
		await bootGame(page, 'hud-m3a-yield', 'renderer=none');
		await expect(page.locator('.hud-teach')).toBeVisible();
		await showNote(page, 'Mind the troll.');
		await expect(page.locator('.hud-teach')).toBeHidden();
		const held = (await hud(page)).teach;
		expect(held).toMatchObject({ mode: 'controls', held: true, text: null, tried: [] });
		expect(held.left).toBeGreaterThan(15);
		// Past the frame the note took the panel: what the heir does on that frame still ticks (#395), and a
		// starved page can draw no frame between the note and the key going down.
		await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
		// A step taken while the panel is out of sight is not ticked off behind the note.
		await page.keyboard.down('KeyD');
		await page.waitForTimeout(1500);
		await page.keyboard.up('KeyD');
		expect((await hud(page)).teach).toMatchObject({ left: held.left, tried: [] });
		// The note is read (five seconds), and the panel is back with what it had.
		await expect(page.locator('.hud-note')).toBeHidden({ timeout: 12_000 });
		await expect(page.locator('.hud-teach')).toBeVisible();
		const back = (await hud(page)).teach;
		expect(back).toMatchObject({ mode: 'controls', held: false });
		expect(back.text).toContain('Move');
		expect(back.left).toBeGreaterThan(held.left - 1.5);
		await page.keyboard.down('KeyD');
		await expect.poll(async () => (await hud(page)).teach.tried).toEqual(['move']);
		await page.keyboard.up('KeyD');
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
	await gotoGame(page, '/?seed=1&fresh=1&kingdom=hud-m3a-media-turn');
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
