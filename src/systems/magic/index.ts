import type { GameSystem } from '@core/context';

/**
 * magic/ (#56 / #64): stub registered by #50 so the system order is fixed up
 * front. See README.md for the contract.
 */
export function createMagicSystem(): GameSystem {
	return {
		id: 'magic',
		init() {},
	};
}
