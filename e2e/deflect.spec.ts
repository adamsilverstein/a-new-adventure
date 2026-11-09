import { expect, test } from '@playwright/test';
import { bootGame, type GameHook } from './game';

type DeflectHook = GameHook & {
	enemies: { id: string; state: string; health: number; perch: boolean; x: number; z: number }[];
	projectiles: { id: string; x: number; z: number; deflected: boolean }[];
	ctx: { entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void } } } };
};

test('a bolt deflected back staggers its perched caster', async ({ page }) => {
	await bootGame(page, 'deflect', 'renderer=none');
	// A river stub: river casters have one more hit, so the returned bolt staggers rather than kills.
	await page.evaluate(() => window.__game!.do('enterRoom', 'reed-shallows'));
	const result = await page.evaluate(() => {
		const g = window.__game as DeflectHook;
		g.do('clearEnemies');
		g.ctx.entities.player.teleport({ x: -3, y: 0, z: 0 });
		g.ctx.entities.player.facing.set(1, 0, 0);
		const casterId = g.do('spawnPerched', 4, 0) as string;
		// Step the game by hand until the bolt is about 0.1 s from the heir, then swing.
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
		const deflected = g.events.includes('projectile:deflected');
		let caster = g.enemies.find((e) => e.id === casterId);
		for (let i = 0; i < 120 && caster?.state !== 'stagger'; i++) {
			g.step(1);
			caster = g.enemies.find((e) => e.id === casterId);
		}
		return { deflected, caster, hearts: g.hearts.hearts, events: g.events };
	});
	expect(result.deflected).toBe(true);
	expect(result.caster).toMatchObject({ state: 'stagger', health: 1, perch: true });
	expect(result.hearts).toBe(3);
	expect(result.events.indexOf('projectile:deflected')).toBeLessThan(result.events.indexOf('deflect:attack'));
	expect(result.events).toContain('enemy:hit');
});
