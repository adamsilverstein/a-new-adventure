import type { GameSystem } from '@core/context';

/**
 * audio/ (#52 / #66 / #67): stub registered by #50 so the system order is fixed up
 * front. See README.md for the contract.
 */
export function createAudioSystem(): GameSystem {
	return {
		id: 'audio',
		init() {},
	};
}
