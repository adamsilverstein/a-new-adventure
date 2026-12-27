import type { Page } from '@playwright/test';
import { bootGame, expect, test, type GameHook } from './game';

// #711: what is said while a guardian fights stands off the guardian, the heir and the warnings on the ground.

type Vec = { x: number; y: number; z: number };
type Hook = GameHook & {
	guardian: { state: string; x: number; z: number } | null;
	emit(type: string, payload: unknown): void;
	ctx: {
		camera: { position: { constructor: new (x: number, y: number, z: number) => { project(c: unknown): Vec } } };
		entities: { player: { position: Vec; teleport(p: object): void }; warnings: () => { x: number; z: number; r: number }[] };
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
			expect(seen.shown).toBeGreaterThan(seen.away * (view.width < 600 && textScale === 2 ? 0.5 : 9));
		});
	}
}
