import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// #419, from the pre-check QA sweep (#407): the interact key cap sat on Old Tollan's words and on his name, and a line flew in from the top left corner.

type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	story: { witnesses: { id: string; role: string; x: number; z: number }[] };
	hud: { interact: string | null; barks: string[] };
	emit(type: string, payload: unknown): void;
	ctx: {
		run: { pouch: number };
		entities: {
			player: { teleport(p: object): void; controllable: boolean };
			interactables: { all(): { id: string; enabled?: () => boolean; position(): Vec }[]; add(i: object): () => void };
		};
		bus: { on(type: string, fn: (p: Record<string, unknown>) => void): () => void };
		kingdom: { update(fn: (s: { guardians: Record<string, unknown> }) => void): void };
	};
};
type Box = { left: number; top: number; right: number; bottom: number };
type View = { width: number; height: number };
type Device = 'keyboard' | 'gamepad';

const VIEWS: View[] = [
	{ width: 1280, height: 720 },
	{ width: 960, height: 540 },
];
const SCALES = [1, 2];
const DEVICES: Device[] = ['keyboard', 'gamepad'];
/** The south bank beside the toll post: in the post's reach, out of the troll's talk reach. */
const AT_POST = { x: -3, y: 0, z: 12.6 };

/** By more than a pixel: boxes placed edge to edge from whole-pixel sizes can share a fraction of one. */
const overlaps = (a: Box, b: Box) => a.left + 1 < b.right && b.left + 1 < a.right && a.top + 1 < b.bottom && b.top + 1 < a.bottom;
const onScreen = (r: Box, view: View) => r.left >= 0 && r.top >= 0 && r.right <= view.width && r.bottom <= view.height;

/** PR media: `PR_MEDIA=after npx playwright test e2e/troll-key-caps.spec.ts` (or `before`, on main) shoots each finding at 1280x720, 100% text, keys. */
const media = (view: View, textScale: number, device: Device) => !!process.env.PR_MEDIA && view.width === 1280 && textScale === 1 && device === 'keyboard';
const shoot = (page: Page, name: string) => page.screenshot({ path: `docs/pr-media/419/${name}-${process.env.PR_MEDIA}.png` });

// Drawing every frame in software GL is slow on a busy machine.
test.beforeEach(() => {
	if (process.env.PR_MEDIA) test.setTimeout(300_000);
});

interface Seen {
	/** The interact key cap's bubble, or null when no prompt is up. */
	cap: Box | null;
	/** `keyboard` or `gamepad`, from the cap's shape. */
	device: string | null;
	/** Speech bubbles over or beside a speaker. */
	bubbles: { text: string; box: Box; side: string }[];
	/** The guardian's name, round its letters. */
	name: Box | null;
	/** Everything the guardian shows at top centre: name, bar, choices, outcome. */
	guardian: { part: string; box: Box }[];
}

/** What is on screen, read in one go once the frame after the last step is drawn and nothing is mid rise-in. */
async function seen(page: Page): Promise<Seen> {
	await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
	const handle = await page.waitForFunction(() => {
		const box = (r: DOMRect) => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
		const up = (e: HTMLElement) => !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
		const rising = (e: HTMLElement) => e.getAnimations().some((a) => 'animationName' in a);
		const cap = document.querySelector<HTMLElement>('.hud-interact')!;
		const bubbles = [...document.querySelectorAll<HTMLElement>('.hud-bark[data-anchor="world"]')].filter(up);
		const guardian = [...document.querySelectorAll<HTMLElement>('.hud-guardian > *')].filter(up);
		if ((up(cap) && rising(cap)) || bubbles.some(rising) || guardian.some(rising)) return null;
		const name = document.querySelector<HTMLElement>('.hud-guardian-name')!;
		const letters = document.createRange();
		letters.selectNodeContents(name);
		return {
			cap: up(cap) ? box(cap.getBoundingClientRect()) : null,
			device: up(cap) ? (cap.querySelector<HTMLElement>('.hud-interact-key')!.dataset.device ?? null) : null,
			bubbles: bubbles.map((e) => ({ text: e.textContent ?? '', box: box(e.getBoundingClientRect()), side: e.dataset.side ?? '' })),
			name: up(name) ? box(letters.getBoundingClientRect()) : null,
			guardian: guardian.map((e) => ({ part: e.className, box: box(e.getBoundingClientRect()) })),
		};
	});
	return (await handle.jsonValue()) as Seen;
}

/** The key cap covers no bubble and nothing of the guardian's, and each is whole on screen. */
function expectClear(s: Seen, view: View, where: string): void {
	if (s.cap) expect.soft(onScreen(s.cap, view), `${where}: the key cap ${JSON.stringify(s.cap)} is whole on screen`).toBe(true);
	for (const b of s.bubbles) {
		expect.soft(onScreen(b.box, view), `${where}: the bubble ${JSON.stringify(b.box)} is whole on screen`).toBe(true);
		if (s.cap) expect.soft(overlaps(s.cap, b.box), `${where}: the key cap ${JSON.stringify(s.cap)} over "${b.text}" ${JSON.stringify(b.box)}`).toBe(false);
		for (const g of s.guardian) expect.soft(overlaps(b.box, g.box), `${where}: "${b.text}" ${JSON.stringify(b.box)} over ${g.part} ${JSON.stringify(g.box)}`).toBe(false);
	}
	if (s.cap && s.name) expect.soft(overlaps(s.cap, s.name), `${where}: the key cap ${JSON.stringify(s.cap)} over the name ${JSON.stringify(s.name)}`).toBe(false);
	if (s.cap) for (const g of s.guardian) expect.soft(overlaps(s.cap, g.box), `${where}: the key cap ${JSON.stringify(s.cap)} over ${g.part} ${JSON.stringify(g.box)}`).toBe(false);
}

/** A pad the page can see from its first frame; `usePad` makes it the device in use. */
async function plugPad(page: Page): Promise<void> {
	await page.addInitScript(() => {
		const pad = { id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
		(window as unknown as { __pad: typeof pad }).__pad = pad;
		Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
	});
}

/** A press of the pad's left stick button, bound to nothing, so the prompts turn to pad glyphs. */
async function usePad(page: Page): Promise<void> {
	for (const pressed of [true, false]) {
		await page.evaluate(
			(p) =>
				new Promise((done) => {
					(window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad.buttons[10]!.pressed = p;
					requestAnimationFrame(() => requestAnimationFrame(done));
				}),
			pressed,
		);
	}
}

async function boot(page: Page, kingdom: string, view: View, textScale: number, device: Device, query: string): Promise<void> {
	await page.setViewportSize(view);
	await plugPad(page);
	await bootGame(page, kingdom, query);
	await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
	if (device === 'gamepad') await usePad(page);
	// The first screenshot of a WebGL page can take seconds, long enough for a line to end: take a throwaway one first.
	if (process.env.PR_MEDIA) await page.screenshot();
}

/** Stand at `at` until the camera has caught up, then press Interact. */
async function talkFrom(page: Page, at: { x: number; z: number } | null): Promise<void> {
	await page.evaluate((p) => {
		const g = window.__game as Hook;
		if (p) g.ctx.entities.player.teleport({ x: p.x, y: 0, z: p.z });
		g.step(90);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	}, at);
}

/** Pay Old Tollan's toll at the post; loot/'s answer is stood in for, as in troll-memory.spec.ts. */
async function payToll(page: Page): Promise<void> {
	await page.evaluate((post) => {
		const g = window.__game as Hook;
		g.ctx.run.pouch = 45;
		g.ctx.bus.on('pouch:spend', (p) =>
			queueMicrotask(() => {
				g.ctx.run.pouch -= p.coins as number;
				g.emit('pouch:spent', { ...p, pouch: g.ctx.run.pouch });
			}),
		);
		g.ctx.entities.player.teleport(post);
		g.step(2);
		g.press('interact');
		g.step(2);
		g.press('interact', false);
		g.step(2);
	}, AT_POST);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
}

for (const view of VIEWS) {
	for (const textScale of SCALES) {
		for (const device of DEVICES) {
			const at = `at ${view.width}x${view.height}, ${textScale * 100}% text, ${device}`;
			const id = `${view.width}-${textScale}-${device}`;
			const shots = media(view, textScale, device);
			const query = (room: string) => `room=${room}${shots ? '' : '&renderer=none'}`;

			test(`M2: the Talk key cap keeps off Old Tollan's name while he guards, ${at}`, async ({ page }) => {
				await boot(page, `caps-m2-${id}`, view, textScale, device, query('ruined-bridge'));
				await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
				// On arrival, stopped at the foot of the deck.
				await page.evaluate(() => (window.__game as Hook).step(90));
				let s = await seen(page);
				if (shots) await shoot(page, 'm2-guard-name');
				expect(s.cap, 'the Talk prompt is up on arrival').not.toBeNull();
				expect(s.device).toBe(device);
				expect(s.name, "Old Tollan's name is up").not.toBeNull();
				expectClear(s, view, 'on arrival');

				await talkFrom(page, null);
				s = await seen(page);
				expect(s.bubbles.map((b) => b.text).join()).toContain('Old Tollan');
				expect(s.cap, 'the Talk prompt stays up while he talks').not.toBeNull();
				expectClear(s, view, 'talking to him while he guards');
			});

			test(`M1: the key cap keeps off Old Tollan's words when he stands aside, ${at}`, async ({ page }) => {
				await boot(page, `caps-m1-${id}`, view, textScale, device, query('ruined-bridge'));
				await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
				await payToll(page);
				// Straight onto the deck, while "takes the toll and steps aside" is still up at top centre.
				await page.evaluate(() => {
					const g = window.__game as Hook;
					g.ctx.entities.player.teleport({ x: 0, y: 0, z: 10 });
					g.step(90);
				});
				let s = await seen(page);
				expect(s.cap, 'the Talk prompt is up on the deck').not.toBeNull();
				expect(s.guardian.map((g) => g.part), 'the outcome is still up').toContain('hud-guardian-outcome');
				expectClear(s, view, 'on the deck with the outcome up');

				// The QA's case: the outcome has gone, and nothing holds his bubble down off the key cap.
				await expect(page.locator('.hud-guardian')).toBeHidden({ timeout: 15_000 });
				// From the deck's south end, mid-deck and right beside him: the camera follows the heir, so each puts him elsewhere on screen.
				for (const z of [10, 8, 4]) {
					await talkFrom(page, { x: 0, z });
					s = await seen(page);
					if (shots && z === 10) await shoot(page, 'm1-aside-talk');
					expect(s.bubbles.map((b) => b.text).join(), `a line from z ${z}`).toContain('Old Tollan');
					expect(s.cap, `the Talk prompt is up at z ${z}`).not.toBeNull();
					expect(s.device).toBe(device);
					expectClear(s, view, `talking from z ${z}`);
				}
			});

			test(`M1: the key cap keeps off the gift line, ${at}`, async ({ page }) => {
				await boot(page, `caps-gift-${id}`, view, textScale, device, query('village'));
				await page.evaluate(() => {
					const g = window.__game as Hook;
					g.ctx.kingdom.update((k) => {
						k.guardians.troll = { met: [1, 2], fought: 1, spared: 1, slain: 0, paid: 0, gifted: false, lastOutcome: 'passed', disposition: 'friendly', deeds: [] };
					});
					g.do('enterRoom', 'ruined-bridge');
				});
				await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'friendly');
				// Up to him, and through the hand-over: the line outlasts the close-up, and the prompt comes back under it.
				await page.evaluate(() => {
					const g = window.__game as Hook;
					const { x, z } = g.guardian!;
					g.ctx.entities.player.teleport({ x: x + 2, y: 0, z: z + 2 });
					for (let i = 0; i < 1200 && !(g.hud.barks.some((b) => b.includes('Iron')) && g.hud.interact); i += 10) g.step(10);
					g.step(90);
				});
				const s = await seen(page);
				if (shots) await shoot(page, 'm1-gift-line');
				expect(s.bubbles.map((b) => b.text).join()).toContain('Iron');
				expect(s.cap, 'the Talk prompt is back under the gift line').not.toBeNull();
				expectClear(s, view, 'the gift line');
			});
		}
	}
}

for (const view of VIEWS) {
	for (const textScale of SCALES) {
		const at = `at ${view.width}x${view.height} and ${textScale * 100}% text`;

		test(`the key cap keeps off a villager's words, and off them when the heir turns to something else, ${at}`, async ({ page }) => {
			await boot(page, `caps-village-${view.width}-${textScale}`, view, textScale, 'keyboard', 'renderer=none');
			const { witnesses, others } = await page.evaluate(() => {
				const g = window.__game as Hook;
				return {
					witnesses: g.story.witnesses,
					others: g.ctx.entities.interactables
						.all()
						.filter((i) => !i.id.includes(':npc:') && (i.enabled?.() ?? true))
						.map((i) => ({ id: i.id, ...i.position() })),
				};
			});
			expect(witnesses.length).toBeGreaterThan(0);
			for (const npc of witnesses) {
				for (const [dx, dz, side] of [
					[0, 1.1, 'south'],
					[0, -1.1, 'north'],
					[1.1, 0, 'east'],
					[-1.1, 0, 'west'],
				] as const) {
					await talkFrom(page, { x: npc.x + dx, z: npc.z + dz });
					const s = await seen(page);
					expect(s.bubbles.length, `${npc.id} answers from the ${side}`).toBeGreaterThan(0);
					expect(s.cap, `the prompt is up by ${npc.id}`).not.toBeNull();
					expectClear(s, view, `${npc.id} from the ${side}`);
				}
				// Their line is still up when the heir walks to the chest, the bank or a waystone close by.
				for (const other of others.filter((o) => Math.hypot(o.x - npc.x, o.z - npc.z) < 6)) {
					await talkFrom(page, { x: npc.x, z: npc.z + 1.1 });
					await page.evaluate((o) => {
						const g = window.__game as Hook;
						g.ctx.entities.player.teleport({ x: o.x, y: 0, z: o.z + 0.9 });
						g.step(90);
					}, other);
					const s = await seen(page);
					expectClear(s, view, `${npc.id} talking, the heir at ${other.id}`);
				}
			}
		});

		test(`the key cap keeps off the heir's own line at the stash chest, ${at}`, async ({ page }) => {
			await boot(page, `caps-stash-${view.width}-${textScale}`, view, textScale, 'keyboard', 'renderer=none');
			// Hide the blade: the heir says a line over the chest, and it is still up when the prompt comes back.
			await page.evaluate(() => {
				const g = window.__game as Hook;
				g.do('enterRoom', 'old-shrine');
				const { x, z } = g.ctx.entities.interactables.all().find((i) => i.id === 'old-shrine:stash-chest')!.position();
				g.ctx.entities.player.teleport({ x: x - 0.9, y: 0, z: z + 0.9 });
				g.step(90);
				g.press('interact');
				g.step(2);
				g.press('interact', false);
				for (let i = 0; i < 1200 && !g.hud.interact; i += 10) g.step(10);
				g.step(90);
			});
			const s = await seen(page);
			expect(s.bubbles.length, 'the line is still up').toBe(1);
			expect(s.cap, 'the prompt is back at the chest').not.toBeNull();
			expectClear(s, view, 'at the stash chest');
		});

		// Nothing in the glade can be used while the stag fights, so a stand-in as tall and as far up the screen as the troll.
		test(`a prompt high on the screen keeps under the stag's name and bar, ${at}`, async ({ page }) => {
			await boot(page, `caps-glade-${view.width}-${textScale}`, view, textScale, 'keyboard', 'room=guardian-glade&renderer=none');
			await page.evaluate(() => window.__game!.do('setSettings', { damageTaken: 0 }));
			await expect(page.locator('.hud-guardian-bar')).toBeVisible();
			for (const north of [4, 6, 8]) {
				await page.evaluate((dz) => {
					const g = window.__game as Hook;
					const { x, z } = g.playerPosition!;
					(window as unknown as { __drop?: () => void }).__drop?.();
					(window as unknown as { __drop?: () => void }).__drop = g.ctx.entities.interactables.add({ id: 'guardian-glade:npc:test', roomId: 'guardian-glade', position: () => ({ x, y: 3, z: z - dz }), radius: 12, prompt: 'prompt.open', enabled: () => true, interact: () => {} });
					g.step(2);
				}, north);
				const s = await seen(page);
				expect(s.cap, 'the prompt is up').not.toBeNull();
				expect(s.guardian.map((g) => g.part)).toEqual(expect.arrayContaining(['hud-guardian-name', 'hud-guardian-bar']));
				expectClear(s, view, `a prompt ${north} m north of the heir`);
			}
		});
	}
}

for (const textScale of SCALES) {
	test(`the key cap keeps off Old Tollan's words and name while the window is resized, at ${textScale * 100}% text`, async ({ page }) => {
		await boot(page, `caps-resize-${textScale}`, VIEWS[0]!, textScale, 'keyboard', 'room=ruined-bridge&renderer=none');
		await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
		await page.evaluate(() => (window.__game as Hook).step(90));
		await talkFrom(page, null);
		// Through the sizes in turn while his line is up, and back to where it started.
		for (const view of [VIEWS[1]!, { width: 1100, height: 600 }, VIEWS[0]!]) {
			await page.setViewportSize(view);
			await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [view.width, view.height]);
			await page.evaluate(() => (window.__game as Hook).step(2));
			const s = await seen(page);
			const where = `resized to ${view.width}x${view.height}`;
			expect(s.bubbles.map((b) => b.text).join(), where).toContain('Old Tollan');
			expect(s.cap, `the Talk prompt is up, ${where}`).not.toBeNull();
			expectClear(s, view, where);
		}
	});
}

test('L1: a line comes up at its speaker, not from the top left corner', async ({ page }) => {
	await boot(page, 'caps-l1', VIEWS[0]!, 1, 'keyboard', `room=ruined-bridge${process.env.PR_MEDIA ? '' : '&renderer=none'}`);
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
	await page.evaluate(() => (window.__game as Hook).step(90));
	// Every frame drawn from here on: where each bubble is and how solid.
	await page.evaluate(() => {
		const frames: { x: number; y: number; opacity: number }[] = [];
		(window as unknown as { __frames: typeof frames }).__frames = frames;
		const sample = () => {
			for (const e of document.querySelectorAll<HTMLElement>('.hud-bark[data-anchor="world"]')) {
				const style = getComputedStyle(e);
				if (e.hidden || style.visibility === 'hidden') continue;
				const r = e.getBoundingClientRect();
				frames.push({ x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, opacity: Number(style.opacity) });
			}
			requestAnimationFrame(sample);
		};
		requestAnimationFrame(sample);
	});
	// One step onto the deck starts the fight, and he says so.
	await page.evaluate(() => (window.__game as Hook).ctx.entities.player.teleport({ x: 0, y: 0, z: 10.6 }));
	await page.waitForFunction(() => (window.__game as Hook).hud.barks.some((b) => b.startsWith('Old Tollan')));
	if (process.env.PR_MEDIA) {
		// Mid rise-in: the animation is held at 100 ms, where the line is half faded in.
		await page.evaluate(() => {
			for (const a of document.querySelector('.hud-bark[data-anchor="world"]')!.getAnimations()) {
				a.pause();
				a.currentTime = 100;
			}
		});
		await shoot(page, 'l1-fight-line');
		await page.evaluate(() => document.querySelector('.hud-bark[data-anchor="world"]')!.getAnimations().forEach((a) => a.play()));
	}
	// Until it has risen in, however slow the frames, and a few frames more.
	await page.waitForFunction(() => !document.querySelector('.hud-bark[data-anchor="world"]')!.getAnimations().some((a) => 'animationName' in a));
	await page.waitForTimeout(300);
	const frames = await page.evaluate(() => (window as unknown as { __frames: { x: number; y: number; opacity: number }[] }).__frames);
	expect(frames.length).toBeGreaterThan(5);
	const rest = frames.at(-1)!;
	expect(rest.opacity).toBe(1);
	// It rises an em into place, and the camera drifts a little after the step: nothing like the 600 px from the corner.
	const far = frames.filter((f) => f.opacity > 0 && Math.hypot(f.x - rest.x, f.y - rest.y) > 60);
	expect(far, `frames drawn away from where it came to rest (${JSON.stringify(rest)})`).toEqual([]);
});

test('L1: a line is not drawn before it has been placed, with reduced motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await boot(page, 'caps-l1-still', VIEWS[0]!, 1, 'keyboard', 'room=ruined-bridge&renderer=none');
	await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'guard');
	// Outside a frame, as a line sent while the menu is open would be: nothing has placed it yet.
	const drawn = await page.evaluate(() => {
		const g = window.__game as Hook;
		g.emit('bark:show', { id: 'test', text: 'Right. You asked for this.', speaker: 'Old Tollan', position: { x: 0, y: 3.5, z: 5.4 }, durationMs: 4000, channel: 'bark' });
		const el = document.querySelector<HTMLElement>('.hud-bark[data-anchor="world"]')!;
		return { placed: el.style.translate !== '', visible: !el.hidden && getComputedStyle(el).visibility !== 'hidden' };
	});
	expect(drawn.visible && !drawn.placed, `unplaced and drawn: ${JSON.stringify(drawn)}`).toBe(false);
	const s = await seen(page);
	expect(s.bubbles.map((b) => b.text).join()).toContain('You asked for this');
});
