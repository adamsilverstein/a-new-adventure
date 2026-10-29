import type { GameContext, GameSystem } from '@core/context';
import type { Vec3 } from '@core/types';

export interface RunRecord {
	runId: string;
	generation: number;
	startedAt: string;
	durationMs: number | null;
	cause: string | null;
	deathSpot: { roomId: string; position: Vec3 } | null;
	coinsPicked: number;
	coinsBanked: number;
	/** Unbanked coins carried when the run ended (lost to a relic on death). */
	coinsCarriedAtEnd: number;
	roomsVisited: string[];
	/** Index of this run within the browser session; 2+ means "run 2 started". */
	sessionRun: number;
}

/**
 * telemetry/ (#9): per-run records, stored locally and exportable as JSON.
 * STUB: records runs in memory and exposes them on window.__game.telemetry.
 */
export function createTelemetrySystem(): GameSystem {
	let ctx: GameContext;
	const runs: RunRecord[] = [];
	const current = () => runs[runs.length - 1];

	return {
		id: 'telemetry',
		init(c) {
			ctx = c;
			c.bus.on('run:started', ({ runId, generation }) => {
				runs.push({ runId, generation, startedAt: new Date().toISOString(), durationMs: null, cause: null, deathSpot: null, coinsPicked: 0, coinsBanked: 0, coinsCarriedAtEnd: 0, roomsVisited: [], sessionRun: ctx.run.runsThisSession });
			});
			c.bus.on('loot:picked', ({ value }) => {
				const r = current();
				if (r) r.coinsPicked += value;
			});
			c.bus.on('loot:banked', ({ amount }) => {
				const r = current();
				if (r) r.coinsBanked += amount;
			});
			c.bus.on('player:died', ({ roomId, position }) => {
				const r = current();
				if (!r) return;
				r.deathSpot = { roomId, position };
				r.coinsCarriedAtEnd = ctx.run.pouch;
			});
			c.bus.on('run:ended', ({ durationMs, cause }) => {
				const r = current();
				if (!r) return;
				r.durationMs = durationMs;
				r.cause = cause;
				r.roomsVisited = [...ctx.run.roomsVisited];
			});
			c.debug.expose('telemetry', () => runs);
			// TODO(#9): persist to localStorage and add a download/export action.
		},
	};
}
