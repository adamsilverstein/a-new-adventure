import { describe, expect, it } from 'vitest';
import { leanedOn } from '../src/systems/hud/model';
import { DEFAULT_TUNING } from '../src/systems/player/tuning';

describe('the Cut key (#741)', () => {
	it('names a hedge the swing cuts, also when it stays with one that is no longer the nearest', () => {
		const radius = 0.45;
		const hedge = [-0.9, 0, 0.9].map((x) => ({ radius, position: () => ({ x, z: 0 }) }));
		let kept = 0;
		for (const was of hedge) {
			for (let x = -1.2; x <= 1.2; x += 0.05) {
				for (let turn = -1.2; turn <= 1.2; turn += 0.1) {
					const [heir, way] = [{ x, z: 0.8 }, { x: Math.sin(turn), y: -Math.cos(turn) }];
					const on = leanedOn(hedge, heir, way, was);
					if (!on) continue;
					if (on !== leanedOn(hedge, heir, way)) kept++;
					const blow = { x: heir.x + way.x * DEFAULT_TUNING.attackReach, z: heir.z + way.y * DEFAULT_TUNING.attackReach };
					const gap = Math.hypot(on.position().x - blow.x, on.position().z - blow.z);
					expect(gap, `${x.toFixed(2)} ${turn.toFixed(1)}`).toBeLessThan(DEFAULT_TUNING.attackRadius[0]! + radius);
				}
			}
		}
		expect(kept).toBeGreaterThan(0);
	});
});
