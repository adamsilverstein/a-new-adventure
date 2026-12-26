import { describe, expect, it } from 'vitest';
import { DANGER } from '@core/danger';
import { DEFAULT_BREAKABLE_LOOT, enemyLoot } from '../src/systems/loot/tuning';
import { ROOMS } from '../src/systems/world/rooms';
import { dangerSpawns } from '../src/systems/world/rooms/danger';
import type { SpawnDef } from '../src/systems/world/rooms';

/** A run's coins against the danger level (#569). A swarm that leaves its size to the region counts as seven. */
const paid = (spawns: SpawnDef[], added: boolean) => spawns.reduce((n, s) => n + (s.kind === 'guardian' ? 0 : enemyLoot(s.kind, added) * (s.kind === 'swarm' ? (s.count ?? 7) : 1)), 0);
const BREAKABLE = new Set(['pot', 'crate', 'barrel', 'bramble', 'rotten-log']);

describe('coins and rising danger (#569)', () => {
	// Chests are left out: a family opens each once, and a kingdom this dangerous has opened many.
	it('brings home under 25% more at the top level from either region, even for an heir who breaks only half the pots', () => {
		for (const area of ['forest', 'river']) {
			const rooms = Object.values(ROOMS).filter((r) => r.area === area);
			const fights = rooms.reduce((n, r) => n + paid(r.states.base.spawns, false), 0);
			const pots = rooms.reduce((n, r) => n + r.states.base.props.filter((p) => BREAKABLE.has(p.kind)).reduce((m, p) => m + (p.loot ?? DEFAULT_BREAKABLE_LOOT), 0), 0);
			for (let seed = 1; seed <= 10; seed++) {
				const added = rooms.reduce((n, r) => n + paid(dangerSpawns(r, 'base', DANGER.max, seed), true), 0);
				expect(added / (fights + pots / 2), `${area} seed ${seed}`).toBeLessThan(0.25);
			}
		}
	});
});
