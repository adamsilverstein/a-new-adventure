import type { GameSystem } from '@core/context';

/**
 * guardian/ (#65 / #71): stub registered by #50 so the system order is fixed up
 * front. See README.md for the contract.
 */
export function createGuardianSystem(): GameSystem {
	return {
		id: 'guardian',
		init() {},
	};
}
