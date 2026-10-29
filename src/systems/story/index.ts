import type { GameSystem } from '@core/context';

/**
 * story/ (#58 / #68): stub registered by #50 so the system order is fixed up
 * front. See README.md for the contract.
 */
export function createStorySystem(): GameSystem {
	return {
		id: 'story',
		init() {},
	};
}
