import type { Page } from '@playwright/test';
import { DANGER } from '../src/core/danger';
import { ROOMS } from '../src/systems/world/rooms';
import { bootGame, expect, test } from './game';

/** Rising danger (#569) in the real game: seals and finds fill old rooms, the doorstep says so, telemetry keeps the level. */
interface Hook {
	enemies: { id: string }[];
	danger: { level: number; here: number | null };
	telemetry: { sessions: { runs: { danger: { start: number; end: number } }[] }[] };
	ctx: { bus: { emit(type: string, payload: unknown): void }; kingdom: { update(fn: (s: { seals: Record<string, object> }) => void): void } };
	do(action: string, ...args: unknown[]): unknown;
}

const enter = (page: Page, room: string) =>
	page.evaluate((id) => {
		const g = window.__game as unknown as Hook;
		g.do('enterRoom', id);
		return { ids: g.enemies.map((e) => e.id), danger: g.danger };
	}, room);

test('a stronger family meets more enemies in an old room, and none in a teaching room', async ({ page }) => {
	await bootGame(page, 'danger-grows', 'renderer=none');
	const authored = ROOMS['woodcutter-camp']!.states.base.spawns.length;
	const fresh = await enter(page, 'mushroom-ring');
	expect(fresh.danger).toEqual({ level: 0, here: 0 });
	expect(fresh.ids).toHaveLength(ROOMS['mushroom-ring']!.states.base.spawns.length);

	await page.evaluate((items) => {
		const g = window.__game as unknown as Hook;
		for (const itemId of items) g.ctx.bus.emit('item:granted', { itemId, source: 'chest' });
		g.ctx.kingdom.update((s) => {
			for (const id of ['seal-stone', 'river-seal']) s.seals[id] = { broken: true, generation: 1, heirName: 'Aldric', outcome: 'spared' };
		});
	}, DANGER.majorItems);

	const camp = await enter(page, 'woodcutter-camp');
	expect(camp.danger).toEqual({ level: DANGER.max, here: DANGER.max });
	expect(camp.ids.filter((id) => !id.includes(':danger-'))).toHaveLength(authored);
	expect(camp.ids.filter((id) => id.includes(':danger-')).length).toBeGreaterThanOrEqual(DANGER.max);
	// The ring was met before the seals broke, so this heir finds it as it was.
	expect((await enter(page, 'mushroom-ring')).danger.here).toBe(0);
	expect((await enter(page, 'pot-corridor')).ids).toHaveLength(1);

	await enter(page, 'village');
	const said = await page.evaluate(() => (window.__game as unknown as { story: { shown: { id: string }[] } }).story.shown.map((s) => s.id));
	expect(said).toContain('place.danger-3');
	expect(await page.evaluate(() => (window.__game as unknown as Hook).telemetry.sessions.at(-1)!.runs.at(-1)!.danger)).toEqual({ start: 0, end: DANGER.max });
});
