import { bootGame, expect, test, type GameHook } from './game';

type SpringHook = GameHook & {
	enemies: { state: string; x: number; z: number }[];
	ctx: {
		time: { speed: number };
		kingdom: { update(fn: (s: { seals: Record<string, object> }) => void): void };
		entities: { player: { teleport(p: object): void; facing: { set(x: number, y: number, z: number): void }; position: { x: number; z: number } } };
	};
};

/** One rusher, and attack pressed every `every` steps of real time, hit pauses included: the states it went through. */
for (const [who, every, springs] of [['a hammered button', 6, true], ['a blow every quarter second', 15, false]] as const)
	test(`${who} ${springs ? 'makes a rusher spring back' : 'does not'} once a seal is broken (#645)`, async ({ page }) => {
		await bootGame(page, `spring-${every}`);
		const states = await page.evaluate((every) => {
			const g = window.__game as unknown as SpringHook;
			const heir = g.ctx.entities.player;
			g.ctx.kingdom.update((s) => void (s.seals['seal-stone'] = { broken: true, generation: 1, heirName: 'A', outcome: 'spared' }));
			g.do('enterRoom', 'woodcutter-camp');
			g.ctx.time.speed = 0;
			g.step(60);
			g.do('clearEnemies');
			heir.teleport({ x: -3, y: 0, z: 1 });
			g.do('spawnEnemy', 'rusher', -0.6, 0.2);
			g.step(50);
			const seen: string[] = [];
			for (let i = 0; i < 240 && g.enemies.length; i++) {
				const e = g.enemies[0]!;
				if (seen.at(-1) !== e.state) seen.push(e.state);
				const d = Math.hypot(e.x - heir.position.x, e.z - heir.position.z) || 1;
				heir.facing.set((e.x - heir.position.x) / d, 0, (e.z - heir.position.z) / d);
				g.press('attack', i % every < 3);
				g.step(1);
			}
			return seen;
		}, every);
		expect(states).toContain('stagger');
		if (springs) expect(states.join()).toContain('spring,telegraph,lunge');
		else expect(states).not.toContain('spring');
	});
