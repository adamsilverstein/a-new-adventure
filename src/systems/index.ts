import type { GameSystem } from '@core/context';
import { createCameraSystem } from './camera';
import { createCombatSystem } from './combat';
import { createEnemiesSystem } from './enemies';
import { createGenerationSystem } from './generation';
import { createHudSystem } from './hud';
import { createJuiceSystem } from './juice';
import { createLootSystem } from './loot';
import { createPlayerSystem } from './player';
import { createSettingsSystem } from './settings';
import { createTelemetrySystem } from './telemetry';
import { createWorldSystem } from './world';

/**
 * Every system, in init and update order. Event handlers also run in this
 * order. This is the only shared file that lists systems: add yours once,
 * never reorder others' without saying so in your PR.
 *
 * Order rationale: settings first (others read it), telemetry early so it
 * sees state before others mutate it on the same event, then simulation
 * (generation drives the run, world builds rooms, player, enemies, combat
 * resolves, loot reacts), then presentation (juice, camera, hud).
 */
export function createSystems(): GameSystem[] {
	return [
		createSettingsSystem(),
		createTelemetrySystem(),
		createGenerationSystem(),
		createWorldSystem(),
		createPlayerSystem(),
		createEnemiesSystem(),
		createCombatSystem(),
		createLootSystem(),
		createJuiceSystem(),
		createCameraSystem(),
		createHudSystem(),
	];
}
