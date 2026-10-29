import type { GameContext, GameSystem } from '@core/context';

/**
 * juice/ (#3): hit-stop, shake, debris, coin spray, sfx, rumble, scuffs.
 * STUB: honours fx:hitstop and fx:rumble requests and adds hit-stop on smashes.
 */
export function createJuiceSystem(): GameSystem {
	let ctx: GameContext;
	return {
		id: 'juice',
		init(c) {
			ctx = c;
			c.bus.on('fx:hitstop', ({ frames }) => ctx.time.hitStop(frames));
			c.bus.on('fx:rumble', ({ strong, weak, durationMs }) => {
				if (ctx.settings.get().rumble) ctx.input.rumble(strong, weak, durationMs);
			});
			c.bus.on('breakable:smashed', () => ctx.time.hitStop(3));
			c.bus.on('enemy:hit', () => ctx.time.hitStop(2));
		},
	};
}
