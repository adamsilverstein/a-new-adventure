import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// #711: what is said while a guardian fights stands off the guardian, the heir and the warnings on the ground.

type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { state: string; x: number; z: number; hunt?: object | null } | null;
	emit(type: string, payload: unknown): void;
	ctx: {
		camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): Vec } } };
		entities: { player: { position: Vec; teleport(p: object): void }; warnings: () => { x: number; z: number; r: number }[] };
		input: { move(): { x: number; y: number } };
	};
};
interface Seen {
	/** Frames with a line in sight, without one, and with the line over each thing. */
	shown: number;
	away: number;
	over: Record<string, number>;
	off: number;
	/** The last place it was partly off the screen. */
	where?: string;
	warned: number;
	text: string[];
}

const VIEWS = [
	{ width: 844, height: 390 },
	{ width: 568, height: 320 },
	{ width: 1280, height: 720 },
];

async function fight(page: Page, view: { width: number; height: number }, textScale: number, room: string): Promise<void> {
	await page.setViewportSize(view);
	await bootGame(page, `fight-lines-${room}-${view.width}-${textScale}`, `room=${room}&renderer=none`);
	await page.evaluate((s) => window.__game!.do('setSettings', { textScale: s }), textScale);
	await page.waitForFunction(() => (window.__game as Hook).guardian !== null);
	await page.evaluate(() => {
		const g = window.__game as Hook;
		const { x, z } = g.guardian!;
		g.ctx.entities.player.teleport({ x, y: 0, z: z + 2 });
		g.emit('player:attack', { origin: { x, y: 0.5, z: z + 1 }, direction: { x: 0, y: 0, z: -1 }, radius: 1, damage: 0.1, knockback: 0 });
	});
	await page.waitForFunction(() => !['guard', 'friendly'].includes((window.__game as Hook).guardian!.state));
}

/** Some six hundred frames of it, the heir running round the guardian, and a line said every two hundred. */
const watch = (page: Page) =>
	page.evaluate(async () => {
		const g = window.__game as Hook;
		const V = g.ctx.camera.position.constructor;
		const seen: Seen = { shown: 0, away: 0, over: { guardian: 0, heir: 0, warning: 0 }, off: 0, warned: 0, text: [] };
		const box = (points: [number, number, number][]) => {
			const at = points.map(([x, y, z]) => new V(x, y, z).project(g.ctx.camera));
			const xs = at.map((p) => ((p.x + 1) / 2) * innerWidth);
			const ys = at.map((p) => ((1 - p.y) / 2) * innerHeight);
			return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
		};
		const body = (at: { x: number; z: number }, half: number, height: number) => box([-half, half].flatMap((dx) => [0, height].map((y): [number, number, number] => [at.x + dx, y, at.z])));
		for (let i = 0; i < 600; i++) {
			const t = i / 60;
			g.do('healPlayer', 9);
			// Round him, but never off the bridge.
			const at = g.ctx.entities.player.position;
			const to = { x: Math.max(-2, Math.min(2, g.guardian!.x + 2.5 * Math.sin(t * 1.3))), z: Math.max(-7, Math.min(7, g.guardian!.z + 2.5 * Math.cos(t * 1.3))) };
			const far = Math.hypot(to.x - at.x, to.z - at.z);
			g.move(far > 0.2 ? (to.x - at.x) / far : 0, far > 0.2 ? (to.z - at.z) / far : 0);
			if (i % 200 === 0) {
				g.emit('bark:show', { id: `line-${i}`, text: "Oi. That's my bridge you're stamping on.", speaker: 'Old Tollan', position: { x: g.guardian!.x, y: 3.9, z: g.guardian!.z }, durationMs: 3500, channel: 'bark' });
			}
			await new Promise((r) => requestAnimationFrame(r));
			const el = [...document.querySelectorAll<HTMLElement>('.hud-bark')].at(-1);
			if (!g.guardian) throw new Error(`the troll is gone at ${t.toFixed(1)} s, in ${g.currentRoom}`);
			if (!el) continue;
			const rings = g.ctx.entities.warnings();
			if (rings.length) seen.warned++;
			// Out of sight for want of a place, or while it fades in.
			if (getComputedStyle(el).visibility === 'hidden') {
				seen.away++;
				continue;
			}
			seen.shown++;
			if (!seen.text.includes(el.innerText)) seen.text.push(el.innerText);
			if (el.getAnimations().length) continue;
			const r = el.getBoundingClientRect();
			if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) {
				seen.off++;
				seen.where = `${[r.left, r.top, r.right, r.bottom].map(Math.round)} in ${el.parentElement!.className} ${JSON.stringify(el.parentElement!.dataset)} ${el.parentElement!.getAttribute('style')}`;
			}
			const crosses = (b: { left: number; right: number; top: number; bottom: number }) => r.left < b.right - 2 && b.left < r.right - 2 && r.top < b.bottom - 2 && b.top < r.bottom - 2;
			if (crosses(body(g.guardian, 1.2, 3))) seen.over.guardian!++;
			if (crosses(body(g.ctx.entities.player.position, 0.35, 1.7))) seen.over.heir!++;
			if (rings.some(({ x, z, r: size }) => crosses(box([[x - size, 0, z], [x + size, 0, z], [x, 0, z - size], [x, 0, z + size]])))) seen.over.warning!++;
		}
		g.move(0, 0);
		return seen;
	});

for (const view of VIEWS) {
	for (const textScale of [1, 2]) {
		test(`a line said in the troll's fight keeps off him, the heir and his next blow, at ${view.width}x${view.height} and ${textScale * 100}% text`, async ({ page }) => {
			test.slow();
			await fight(page, view, textScale, 'ruined-bridge');
			const seen = await watch(page);
			expect(seen.warned).toBeGreaterThan(20);
			// A frame of the camera's or the guardian's step is allowed.
			for (const [what, frames] of Object.entries(seen.over)) expect(frames, `over the ${what}`).toBeLessThanOrEqual(seen.shown * 0.02);
			expect(seen.off, seen.where).toBe(0);
			// On the smallest screen at twice the size there is no room beside the bridge for much of the fight: the line waits.
			expect(seen.shown).toBeGreaterThan(seen.away * (view.width < 600 && textScale === 2 ? 0.5 : 4));
		});
	}
}

test.describe('on a phone', () => {
	test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

	test('a drag begun on a line in the corner over the stick still moves the heir', async ({ page }) => {
		test.slow();
		await fight(page, { width: 844, height: 390 }, 1, 'ruined-bridge');
		await page.touchscreen.tap(560, 120);
		// Warnings over every other place, so the line takes the corner.
		await page.evaluate(() => {
			const g = window.__game as Hook;
			const { x, z } = g.guardian!;
			g.ctx.entities.player.teleport({ x, y: 0, z: z + 3 });
			g.do('setSettings', { damageTaken: 0 });
			g.emit('bark:show', { id: 'corner', text: "Oi. That's my bridge you're stamping on.", speaker: 'Old Tollan', position: { x, y: 3.9, z }, durationMs: 60_000, channel: 'bark' });
		});
		const corner = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const V = g.ctx.camera.position.constructor as unknown as new (x: number, y: number, z: number) => { unproject(c: unknown): Vec };
			// The ground under a point of the screen.
			const under = (px: number, py: number) => {
				const [a, b] = [-0.5, 0.5].map((depth) => new V((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, depth).unproject(g.ctx.camera)) as [Vec, Vec];
				const t = a.y / (a.y - b.y);
				return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, r: 0.2 };
			};
			const taken = [[440, 320], [420, 40], [150, 195], [700, 195], [150, 130], [600, 60], [600, 130]] as const;
			g.ctx.entities.warnings = () => taken.map(([x, y]) => under(x, y));
			for (let i = 0; i < 300; i++) {
				await new Promise((done) => requestAnimationFrame(done));
				const el = [...document.querySelectorAll<HTMLElement>('.hud-captions .hud-bark')].at(-1);
				const b = el?.getBoundingClientRect();
				if (b && !el!.getAnimations().length && getComputedStyle(el!).visibility === 'visible' && b.left < 30 && b.bottom > innerHeight - 80) return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
			}
			return null;
		});
		expect(corner, 'the line is in the corner').not.toBeNull();
		const from = { x: Math.round(corner!.left + 60), y: Math.round((corner!.top + corner!.bottom) / 2) };
		const cdp = await page.context().newCDPSession(page);
		const start = await page.evaluate(() => ({ ...(window.__game as Hook).ctx.entities.player.position }));
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...from }] });
		for (const dx of [20, 40, 60]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + dx, y: from.y }] });
		const moved = await page.evaluate(async () => {
			const g = window.__game as Hook;
			for (let i = 0; i < 20; i++) await new Promise((done) => requestAnimationFrame(done));
			return { move: g.ctx.input.move(), at: { ...g.ctx.entities.player.position } };
		});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		expect(moved.move.x).toBeGreaterThan(0.9);
		expect(moved.at.x).toBeGreaterThan(start.x + 0.2);
	});
});

for (const view of VIEWS) {
	test(`a line keeps off the strip the Old Stag will charge along, at ${view.width}x${view.height}`, async ({ page }) => {
		test.slow();
		await page.setViewportSize(view);
		await bootGame(page, `fight-lines-strip-${view.width}`, 'room=stag-approach&renderer=none');
		await page.evaluate(() => {
			const g = window.__game as Hook;
			g.do('enterRoom', 'guardian-glade');
			g.do('healPlayer', 3);
			g.ctx.entities.player.teleport({ x: 0, y: 0, z: 6 });
			for (let i = 0; i < 200 && !g.guardian!.hunt; i++) g.do('hurtGuardian', 1);
		});
		await page.waitForFunction(() => (window.__game as Hook).guardian?.state === 'lurk-tell', undefined, { polling: 'raf', timeout: 60_000 });
		const seen = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const V = g.ctx.camera.position.constructor;
			const { x, z } = g.guardian!;
			g.emit('bark:show', { id: 'strip', text: 'The old wood is angry, and it remembers every one of you.', speaker: 'The Old Stag', position: { x, y: 3, z }, durationMs: 9000, channel: 'bark' });
			const out = { strip: 0, shown: 0, over: 0 };
			while (g.guardian?.state === 'lurk-tell') {
				await new Promise((done) => requestAnimationFrame(done));
				const el = [...document.querySelectorAll<HTMLElement>('.hud-bark')].at(-1);
				const rings = g.ctx.entities.warnings();
				if (!el || !rings.length) continue;
				out.strip++;
				if (getComputedStyle(el).visibility === 'hidden') continue;
				out.shown++;
				const b = el.getBoundingClientRect();
				if (rings.some((c) => {
					const p = new V(c.x, 0, c.z).project(g.ctx.camera);
					const [px, py] = [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight];
					return px > b.left && px < b.right && py > b.top && py < b.bottom;
				})) out.over++;
			}
			return out;
		});
		expect(seen.strip).toBeGreaterThan(5);
		expect(seen.over).toBeLessThanOrEqual(1);
		if (view.width > 600) expect(seen.shown).toBeGreaterThan(0);
	});
}

for (const textScale of [1, 2]) {
	test(`a line in the next room stands where place lines do after leaving a fight mid-line, at 568x320 and ${textScale * 100}% text`, async ({ page }) => {
		await fight(page, { width: 568, height: 320 }, textScale, 'ruined-bridge');
		const seen = await page.evaluate(async () => {
			const g = window.__game as Hook;
			const frame = () => new Promise((done) => requestAnimationFrame(done));
			const captions = document.querySelector<HTMLElement>('.hud-captions')!;
			const { x, z } = g.guardian!;
			g.emit('bark:show', { id: 'fight', text: "Oi. That's my bridge you're stamping on.", speaker: 'Old Tollan', position: { x, y: 3.9, z }, durationMs: 9000, channel: 'bark' });
			for (let i = 0; i < 5; i++) await frame();
			const fought = captions.dataset.said === 'true';
			g.do('enterRoom', 'bridge-foot');
			// story/ says its line as the room comes up, before the next frame.
			g.emit('bark:show', { id: 'place', text: 'The river is loud here.', speaker: null, position: null, durationMs: 9000, channel: 'bark' });
			const out = { fought, said: 0, shown: 0, text: '' };
			for (let i = 0; i < 120; i++) {
				await frame();
				if (captions.dataset.said || !captions.closest('.hud-toasts')) out.said++;
				const el = captions.querySelector<HTMLElement>('.hud-bark');
				if (el?.checkVisibility({ visibilityProperty: true })) out.shown++;
				out.text ||= el?.innerText ?? '';
			}
			return out;
		});
		expect(seen.fought).toBe(true);
		expect(seen.said).toBe(0);
		expect(seen.text).toContain('The river is loud here.');
		expect(seen.shown).toBeGreaterThan(60);
	});
}

for (const size of [{ width: 568, height: 320 }, { width: 844, height: 390 }]) for (const touch of [true, false]) test.describe(`${size.width}x${size.height}, ${touch ? 'a phone' : 'a window with a mouse (#798)'}`, () => {
	test.use({ hasTouch: touch, viewport: size });

	for (const textScale of [1, 2]) {
		test(`the troll's plea is in sight once he yields, at ${textScale * 100}% text`, async ({ page }) => {
			test.slow();
			await fight(page, size, textScale, 'ruined-bridge');
			const seen = await page.evaluate(async () => {
				const g = window.__game as Hook;
				const pleas: string[] = [];
				(g.ctx as unknown as { bus: { on(type: string, f: (p: { id: string; text: string }) => void): void } }).bus.on('bark:show', ({ id, text }) => void (id.includes('yield') && pleas.push(text)));
				// Stand at club length and step aside late, so the club sticks: the one time a blow goes in. Another line of his is
				// up as it does, and the plea takes its place.
				const heir = g.ctx.entities.player;
				let told = 0;
				for (let i = 0; i < 1500 && !pleas.length; i++) {
					await new Promise((done) => requestAnimationFrame(done));
					g.do('healPlayer', 9);
					const { state, x, z } = g.guardian!;
					told = state === 'slam-tell' ? told + 1 : 0;
					if (state === 'stalk') heir.teleport({ x: Math.max(-2, Math.min(2, x)), y: 0, z: Math.min(10, z + 4.4) });
					if (told === 40) heir.teleport({ x: x > 0 ? -1.9 : 1.9, y: 0, z: z + 2.3 });
					if (state !== 'stuck') continue;
					g.emit('bark:show', { id: 'fight', text: "Oi. That's my bridge you're stamping on.", speaker: 'Old Tollan', position: { x, y: 3.9, z }, durationMs: 9000, channel: 'bark' });
					for (let n = 0; n < 200 && !pleas.length; n++) g.do('hurtGuardian', 100);
				}
				const out = { pleas, shown: 0, off: 0, captioned: 0, lines: 0, overChoice: 0, where: '' };
				for (let i = 0; i < 240; i++) {
					await new Promise((done) => requestAnimationFrame(done));
					const all = [...document.querySelectorAll<HTMLElement>('.hud-bark')];
					out.lines = Math.max(out.lines, all.length);
					const el = all.find((e) => e.innerText.includes(pleas[0]!));
					if (!el?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
					out.shown++;
					if (el.dataset.anchor !== 'world') out.captioned++;
					const r = el.getBoundingClientRect();
					if (!el.getAnimations().length && (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)) out.off++;
					for (const c of document.querySelectorAll<HTMLElement>('.hud-guardian-choice')) {
						const o = c.getBoundingClientRect();
						if (o.width && r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top) {
							out.overChoice++;
							out.where = `line ${JSON.stringify(r)}, choice ${JSON.stringify(o)}, he ${JSON.stringify(g.guardian)}`;
						}
					}
				}
				return out;
			});
			expect(seen.pleas).toHaveLength(1);
			expect(seen.lines).toBe(1);
			expect(seen.captioned).toBe(0);
			expect(seen.off).toBe(0);
			expect(seen.overChoice, seen.where).toBe(0);
			expect(seen.shown).toBeGreaterThan(200);
		});
	}
});
