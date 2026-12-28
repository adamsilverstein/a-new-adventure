import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { bootGame, expect, hideGamepads, test, type GameHook } from './game';

// The river seal's break and the troll's gift moment (#285), in the real ruined-bridge and river-seal.

interface LogEntry {
	type: string;
	payload: Record<string, unknown>;
}

type Hook = GameHook & {
	guardian: { state: string; disposition: string; x: number; z: number; kitBody: boolean } | null;
	toll: { open: boolean; gifting: boolean } | null;
	seal: { sealId: string; ready: boolean; broken: boolean; way: { run: number; glow: number } } | null;
	sealShow: { ms: number } | null;
	player: { controllable: boolean; cinematic: string | null };
	story: { shown: { id: string; speaker: string | null; text: string }[] };
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		scene: { getObjectByName(name: string): { visible: boolean; rotation: { y: number }; traverse(fn: (o: { name: string; visible: boolean }) => void): void } | undefined };
		entities: { player: { position: { x: number; z: number }; teleport(p: object): void } };
		bus: { log: LogEntry[]; emit(type: string, payload: unknown): void; on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: {
			update(fn: (s: { guardians: Record<string, unknown>; generation: number; history: unknown[] }) => void): void;
			room(id: string): { stateId: string; changedInGeneration: number };
		};
	};
};

const game = <T>(page: Page, fn: (g: Hook) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;
/** What Old Tollan has said so far, oldest first. */
const said = (page: Page) => page.evaluate(() => (window.__game as Hook).story.shown.filter((l) => l.speaker === 'Old Tollan').map((l) => l.text));
const GIFT_LINE = "Here. Iron off my bridge. Your family's earned it, twice over.";
const log = (page: Page, type: string) => page.evaluate((t) => (window.__game as Hook).ctx.bus.log.filter((e) => e.type === t).map((e) => e.payload), type);

/** A third heir on the mended bridge: the troll was spared, a heir was let past, and its gift is due. */
async function giftDue(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=village${query ? `&${query}` : ''}`);
	await game(page, (g) => {
		g.ctx.kingdom.update((s) => {
			s.generation = 3;
			s.guardians.troll = { met: [1, 2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'passed', disposition: 'friendly', deeds: [] };
		});
		const bridge = g.ctx.kingdom.room('ruined-bridge');
		bridge.stateId = 'mended';
		bridge.changedInGeneration = 2;
		g.do('setSettings', { damageTaken: 0 });
		g.do('enterRoom', 'ruined-bridge');
		// The south bank, out of the gift's reach.
		g.ctx.entities.player.teleport({ x: 2.2, y: 0, z: 12.4 });
	});
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
}

/** A heir who paid the toll, standing in front of the river seal. */
async function atRiverSeal(page: Page, kingdom: string, query = 'renderer=none'): Promise<void> {
	await bootGame(page, kingdom, `room=ruined-bridge${query ? `&${query}` : ''}`);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
	await game(page, (g) => {
		// The family's river so far, for the lines at the break.
		g.ctx.kingdom.update((s) => {
			s.generation = 3;
			s.history.push(
				{ generation: 1, heirName: 'Aldric', cause: 'died', roomId: 'mill-race', coinsBanked: 0, coinsLost: 0, changes: [{ roomId: 'mill-race', from: 'base', to: 'cleared', reason: 'fought' }] },
				{ generation: 2, heirName: 'Maren', cause: 'returned', roomId: 'village', coinsBanked: 40, coinsLost: 0, changes: [{ roomId: 'ruined-bridge', from: 'base', to: 'mended', reason: 'paid' }] },
			);
		});
		g.ctx.run.pouch = 45;
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 12.6 });
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	});
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
	await game(page, (g) => {
		g.do('enterRoom', 'river-seal', 'south');
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -0.6 });
		g.step(2);
	});
}

test('Old Tollan wears the river kit troll, outlined while it guards', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await bootGame(page, 'seal-gift-kit', 'room=ruined-bridge&renderer=none');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.kitBody === true);
	const seen = await game(page, (g) => {
		g.step(2);
		const troll = g.ctx.scene.getObjectByName('guardian:troll')!;
		let kit = 0;
		let outlines = 0;
		let standIn = 0;
		troll.traverse((o) => {
			if (o.name.startsWith('kit:troll:')) kit++;
			if (o.name === 'guardian:troll:outline' && o.visible) outlines++;
			if (o.name === 'guardian:troll:stand-in') standIn++;
		});
		return { kit, outlines, standIn };
	});
	// Seven merged meshes on the kit's rig, each with its outline hull; nothing left of the stand-in.
	expect(seen).toEqual({ kit: 7, outlines: 7, standIn: 0 });
	expect(errors).toEqual([]);
});

test('the gift moment: the troll turns to the heir, holds the iron out, and it is theirs when it lands', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await giftDue(page, 'seal-gift-gift');
	expect(await log(page, 'cinematic:request')).toEqual([]);
	// Walk up to it.
	const start = await game(page, (g) => {
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 2.4, y: 0, z: z + 2.4 });
		g.step(2);
		return { gifting: g.toll?.gifting ?? null, player: g.player, granted: g.ctx.bus.log.some((e) => e.type === 'item:granted') };
	});
	expect((await log(page, 'cinematic:request')).at(-1)).toMatchObject({ id: 'troll-gift' });
	// The shot holds the heir still, and nothing is theirs yet.
	expect(start.granted).toBe(false);
	expect(start.player).toMatchObject({ cinematic: 'troll-gift' });

	// It faces the heir with the iron in its hand.
	const held = await game(page, (g) => {
		g.step(60);
		const troll = g.ctx.scene.getObjectByName('guardian:troll')!;
		const heir = g.ctx.entities.player.position;
		const to = Math.atan2(heir.x - g.guardian!.x, heir.z - g.guardian!.z);
		return { turn: Math.abs(troll.rotation.y - to), iron: g.ctx.scene.getObjectByName('guardian:troll:gift')!.visible, granted: g.ctx.bus.log.some((e) => e.type === 'item:granted') };
	});
	expect(held.turn).toBeLessThan(0.05);
	expect(held).toMatchObject({ iron: true, granted: false });

	// It lands: the item, hud/'s card, and the iron is gone from its hand.
	const landed = await game(page, (g) => {
		g.step(100);
		return { iron: g.ctx.scene.getObjectByName('guardian:troll:gift')!.visible, grants: g.ctx.bus.log.filter((e) => e.type === 'item:granted').map((e) => e.payload) };
	});
	expect(landed).toEqual({ iron: false, grants: [expect.objectContaining({ itemId: 'bridge-iron', source: 'gift' })] });
	await expect(page.locator('.hud-item')).toContainText('Bridge iron');

	// The shot ends and the heir has control back; the troll talks again.
	await game(page, (g) => g.step(200));
	expect((await log(page, 'cinematic:ended')).at(-1)).toMatchObject({ id: 'troll-gift' });
	expect(await game(page, (g) => ({ player: g.player, gifting: g.toll?.gifting ?? null }))).toMatchObject({ player: { controllable: true, cinematic: null } });
	expect(await log(page, 'item:granted')).toHaveLength(1);
	expect(errors).toEqual([]);
});

test('the south door\'s label is away while the troll gives its gift, and for an heir who just came through it', async ({ page }) => {
	await giftDue(page, 'seal-gift-label');
	await game(page, (g) => {
		g.ctx.kingdom.room('bridge-foot').stateId = 'garden';
		g.do('enterRoom', 'ruined-bridge', 'south');
	});
	const frames = () => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
	const label = () =>
		game(page, (g) => {
			const seen: string[] = [];
			g.ctx.scene.getObjectByName('door:south')!.traverse((o) => {
				if (/^tell-(caption|icon-anchor)$/.test(o.name) && o.visible) seen.push(o.name);
			});
			return seen.sort();
		});
	await frames();
	expect(await label(), 'on arrival').toEqual([]);

	// Up the deck, past the troll, and back to the door: now the label has something to say.
	await game(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: -9 }));
	await frames();
	await game(page, (g) => g.ctx.entities.player.teleport({ x: 0, y: 0, z: 11.6 }));
	// The caption shows once all of it is in the picture, and the camera takes a moment to come back down the deck.
	await expect.poll(label, { message: 'on the way back' }).toEqual(['tell-caption', 'tell-icon-anchor']);

	await game(page, (g) => {
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 1.2, y: 0, z: z + 3 });
		g.step(2);
	});
	expect((await log(page, 'cinematic:request')).at(-1)).toMatchObject({ id: 'troll-gift' });
	await frames();
	expect(await label(), 'in the gift scene').toEqual([]);
});

test('the troll says its gift line as the iron lands, and never again on a plain talk', async ({ page }) => {
	await giftDue(page, 'seal-gift-line');
	// The hand is out and nothing has landed: it has not spoken. Read in the same call as the steps: the game
	// runs on between calls, and on a slow runner the iron lands (2.5 s in) before a second call gets there.
	const held = await game(page, (g) => {
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 2.4, y: 0, z: z + 2.4 });
		g.step(120);
		return { gifting: g.toll?.gifting, granted: g.ctx.bus.log.some((e) => e.type === 'item:granted'), said: g.story.shown.filter((l) => l.speaker === 'Old Tollan').length };
	});
	expect(held).toEqual({ gifting: true, granted: false, said: 0 });
	// The landing: the one line of the moment is the gift's.
	await game(page, (g) => g.step(60));
	expect(await log(page, 'item:granted')).toHaveLength(1);
	expect(await said(page)).toEqual([GIFT_LINE]);
	// After the shot, a plain talk gets something else.
	await game(page, (g) => {
		g.step(200);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	});
	const lines = await said(page);
	expect(lines).toHaveLength(2);
	expect(lines[1]).not.toBe(GIFT_LINE);
});

test('a skipped gift is still given', async ({ page }) => {
	await giftDue(page, 'seal-gift-skip');
	await game(page, (g) => {
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x: x + 2.4, y: 0, z: z + 2.4 });
		// Past skipAfterMs (1.2 s), before the iron lands (2.5 s).
		g.step(90);
		g.press('attack');
		g.step(2);
		g.press('attack', false);
		g.step(60);
	});
	expect((await log(page, 'cinematic:ended')).at(-1)).toMatchObject({ id: 'troll-gift' });
	expect(await log(page, 'item:granted')).toEqual([expect.objectContaining({ itemId: 'bridge-iron', source: 'gift' })]);
	expect(await said(page)).toEqual([GIFT_LINE]);
});

test('the heir kneels in front of the seal stone, not in its base', async ({ page }) => {
	await atRiverSeal(page, 'seal-gift-stand');
	const dist = await game(page, (g) => {
		// As close as the stone lets them walk.
		g.ctx.entities.player.teleport({ x: 0, y: 0, z: -1.2 });
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(60);
		const p = g.ctx.entities.player.position;
		return { cinematic: g.player.cinematic, x: p.x, out: p.z + 2 };
	});
	expect(dist.cinematic).toBe('seal-break:kneel');
	expect(dist.x).toBeCloseTo(0, 1);
	expect(dist.out).toBeCloseTo(1.6, 1);
});

test('the river seal breaks and names what changed, then light runs to the portcullis and the caption points at the castle gate', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await atRiverSeal(page, 'seal-gift-seal');
	expect(await game(page, (g) => g.seal)).toEqual({ sealId: 'river-seal', ready: true, broken: false, way: { run: 0, glow: 0 } });
	// Still up from the bridge: the way to a seal that is about to break.
	const wayOpen = page.locator('.hud-guardian-outcome');
	await game(page, (g) => {
		g.ctx.bus.emit('guardian:encountered', { guardianId: 'troll', roomId: 'ruined-bridge', disposition: 'hostile' });
		g.ctx.bus.emit('guardian:resolved', { guardianId: 'troll', roomId: 'ruined-bridge', outcome: 'spared', seal: { id: 'river-seal', broken: false } });
	});
	await expect(wayOpen).toBeVisible();
	await game(page, (g) => {
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(60);
	});
	expect((await log(page, 'seal:broken')).at(-1)).toMatchObject({ sealId: 'river-seal', outcome: 'paid' });
	expect((await log(page, 'cinematic:request')).at(-1)).toMatchObject({ id: 'seal-break:kneel' });
	expect(await game(page, (g) => g.player)).toMatchObject({ cinematic: 'seal-break:kneel' });
	// The light reaches the gate while the lines are up.
	const mid = await game(page, (g) => {
		g.step(180);
		let bars = 0;
		g.ctx.scene.getObjectByName('guardian:seal-way')!.traverse((o) => void (o.name === 'guardian:seal-way:bar' && o.visible && bars++));
		return { way: g.seal!.way, bars, show: g.sealShow !== null };
	});
	expect(mid.way).toEqual({ run: 1, glow: 1 });
	expect(mid.bars).toBeGreaterThan(4);
	expect(mid.show).toBe(true);
	// What the family changed, one line at a time.
	await expect(page.locator('.guardian-caption')).toHaveText(/, since Aldric$/);
	await game(page, (g) => g.step(90));
	await expect(page.locator('.guardian-caption')).toHaveText(/, since Maren$/);

	// The shot ends: control back, the caption, and the gate still lit.
	await game(page, (g) => g.step(210));
	expect((await log(page, 'cinematic:ended')).at(-1)).toMatchObject({ id: 'seal-break:kneel' });
	expect(await game(page, (g) => ({ player: g.player, way: g.seal!.way }))).toMatchObject({ player: { controllable: true, cinematic: null }, way: { run: 1, glow: 1 } });
	await expect(page.locator('.hud-captions')).toContainText('The castle past the gate is still to come.');
	await expect(page.locator('.guardian-caption')).toBeHidden();
	await expect(wayOpen).toBeHidden();
	// It fades once the caption has gone.
	await game(page, (g) => g.step(540));
	expect(await game(page, (g) => g.seal!.way.glow)).toBe(0);
	expect(errors).toEqual([]);
});

/** Record `run` at 960x540 and write it to docs/pr-media/285 as a gif and an mp4. */
async function record(browser: Browser, baseURL: string, name: string, run: (page: Page) => Promise<void>): Promise<void> {
	const dir = mkdtempSync(join(tmpdir(), 'ana-285-'));
	// eslint-disable-next-line no-restricted-syntax -- it records video, which the fixture's context does not; the stub is added below.
	const context = await browser.newContext({ baseURL, viewport: { width: 960, height: 540 }, recordVideo: { dir, size: { width: 960, height: 540 } } });
	await hideGamepads(context);
	const page = await context.newPage();
	const started = Date.now();
	let from = 0;
	// The take starts when `run` calls this; everything before it (boot, setup) is cut.
	(page as Page & { mark?: () => void }).mark = () => void (from = (Date.now() - started) / 1000);
	await run(page);
	const length = (Date.now() - started) / 1000 - from;
	await context.close();
	const video = await page.video()!.path();
	const out = 'docs/pr-media/285';
	mkdirSync(out, { recursive: true });
	const cut = ['-y', '-loglevel', 'error', '-ss', from.toFixed(2), '-t', length.toFixed(2), '-i', video];
	execFileSync('ffmpeg', [...cut, '-an', '-vf', 'fps=30', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/${name}.mp4`]);
	execFileSync('ffmpeg', [...cut, '-vf', 'fps=10,scale=600:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4', `${out}/${name}.gif`]);
	rmSync(dir, { recursive: true, force: true });
}

/** PR media: `PR_MEDIA=1 npx playwright test seal-gift -g media --workers=1` records both moments and shoots stills. */
test('media: the gift moment and the river seal break', async ({ browser, baseURL }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(240_000);
	const mark = (page: Page) => (page as Page & { mark?: () => void }).mark!();
	const shot = (page: Page, name: string) => page.screenshot({ path: `docs/pr-media/285/${name}.png` });

	await record(browser, baseURL!, 'gift', async (page) => {
		await giftDue(page, 'seal-gift-media-gift', '');
		await page.waitForFunction(() => (window.__game as Hook).guardian?.kitBody === true);
		await page.waitForTimeout(1500);
		mark(page);
		await page.waitForTimeout(600);
		// Walk up the bank towards it.
		await game(page, (g) => g.move(-0.45, -1));
		await page.waitForFunction(() => (window.__game as Hook).toll?.gifting === true);
		await game(page, (g) => g.move(0, 0));
		await page.waitForTimeout(1500);
		await shot(page, 'gift-held');
		await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'item:granted'));
		await page.waitForTimeout(250);
		await shot(page, 'gift-landed');
		await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'cinematic:ended'));
		await page.waitForTimeout(1500);
	});

	await record(browser, baseURL!, 'river-seal', async (page) => {
		await atRiverSeal(page, 'seal-gift-media-seal', '');
		await page.waitForTimeout(1500);
		await shot(page, 'seal-ready');
		mark(page);
		await page.waitForTimeout(600);
		await page.keyboard.press('KeyE');
		await page.waitForFunction(() => ((window.__game as Hook).sealShow?.ms ?? 0) >= 2000);
		await shot(page, 'seal-light');
		await page.waitForFunction(() => ((window.__game as Hook).sealShow?.ms ?? 0) >= 4600);
		await shot(page, 'seal-lines');
		await page.waitForFunction(() => (window.__game as Hook).ctx.bus.log.some((e) => e.type === 'cinematic:ended'));
		await page.waitForTimeout(1200);
		await shot(page, 'seal-after');
		await page.waitForTimeout(2500);
	});
});

/** The troll's poses on the kit body, for the PR: `PR_MEDIA=1 npx playwright test seal-gift -g poses`. */
test('media: poses of the kit troll in the fight', async ({ page }) => {
	test.skip(!process.env.PR_MEDIA, 'PR media only');
	test.setTimeout(180_000);
	await page.setViewportSize({ width: 1280, height: 720 });
	await bootGame(page, 'seal-gift-media-poses', 'room=ruined-bridge');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.kitBody === true);
	await game(page, (g) => g.do('setSettings', { damageTaken: 0 }));
	await page.waitForTimeout(1200);
	await page.screenshot({ path: 'docs/pr-media/285/troll-guard.png' });
	// Draw it up the deck, then stand off on the south bank: it turns to the camera and lifts a boulder.
	await game(page, (g) => g.ctx.entities.player.teleport({ x: 0.6, y: 0, z: -1 }));
	await page.waitForFunction(() => ((window.__game as Hook).guardian?.z ?? 9) < 4.6, undefined, { timeout: 40_000 });
	// Quarter speed while a pose is shot, so a 0.6 s wind-up is still up when the frame is taken.
	const shoot = async (state: string, stand: (g: Hook) => void) => {
		await game(page, stand);
		await page.waitForFunction(
			(s) => {
				const g = window.__game as Hook;
				if (g.guardian?.state !== s) return false;
				g.do('setSettings', { gameSpeed: 0.25 });
				return true;
			},
			state,
			{ timeout: 40_000 },
		);
		await page.waitForTimeout(state.endsWith('tell') ? 1300 : 900);
		await page.screenshot({ path: `docs/pr-media/285/troll-${state}.png` });
		await game(page, (g) => g.do('setSettings', { gameSpeed: 1 }));
	};
	await shoot('lob-tell', (g) => g.ctx.entities.player.teleport({ x: 2.2, y: 0, z: 12 }));
	// At club length: the slam. Hugging it: the club lands past the heir and sticks, then the sweep.
	await shoot('slam-tell', (g) => g.ctx.entities.player.teleport({ x: 0.4, y: 0, z: g.guardian!.z + 4.4 }));
	await shoot('stuck', (g) => g.ctx.entities.player.teleport({ x: 0.9, y: 0, z: g.guardian!.z + 2.3 }));
	await shoot('sweep-tell', () => {});
	// Bring it low and shoot it sitting.
	await game(page, (g) => {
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
	await page.waitForTimeout(1200);
	await page.screenshot({ path: 'docs/pr-media/285/troll-sit.png' });
});
