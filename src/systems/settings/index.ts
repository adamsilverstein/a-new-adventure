import type { GameSystem } from '@core/context';

/**
 * settings/ (#8): the settings and remapping screens. The store itself lives
 * in core (ctx.settings); this system is UI only.
 * STUB: exposes a debug action to change settings from tests.
 */
export function createSettingsSystem(): GameSystem {
	return {
		id: 'settings',
		init(c) {
			c.debug.action('setSettings', ((patch: Parameters<typeof c.settings.set>[0]) => c.settings.set(patch)) as never);
			// TODO(#8): pause menu with sliders (game speed, damage taken, text scale), colour-safe toggle, remapping.
		},
	};
}
