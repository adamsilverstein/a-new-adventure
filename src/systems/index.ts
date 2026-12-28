import type { GameSystem } from '@core/context';
import { createAudioSystem } from './audio';
import { createCameraSystem } from './camera';
import { createCombatSystem } from './combat';
import { createDeepSystem } from './deep';
import { createEbbSystem } from './ebb';
import { createEnemiesSystem } from './enemies';
import { createGenerationSystem } from './generation';
import { createGuardianSystem } from './guardian';
import { createHudSystem } from './hud';
import { createJuiceSystem } from './juice';
import { createLootSystem } from './loot';
import { createMagicSystem } from './magic';
import { createPlayerSystem } from './player';
import { createSettingsSystem } from './settings';
import { createStorySystem } from './story';
import { createSurprisesSystem } from './surprises';
import { createTelemetrySystem } from './telemetry';
import { createTitleSystem } from './title';
import { createTouchSystem } from './touch';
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
 *
 * world leaves the old room in its `run:started` handler, and player forgets the last heir's rooms in its own
 * (#752): in the other order that room would count as one the new heir has been through.
 *
 * M2: magic sits before world, player and combat so the `magic:changed` it
 * emits in its `run:started` handler reaches combat before combat refills
 * hearts. guardian sits with the enemies, story after loot (it reacts to
 * outcomes), audio after juice (juice turns feel into `fx:sound`).
 *
 * ebb (#588) follows player and combat, so the wave meets the heir where this step
 * left them, and comes before loot, which it asks to lay coins down.
 *
 * deep (#779) only looks at the room, after everyone in it has moved.
 *
 * surprises (#588) follows combat, so it counts the living after this step's blows.
 *
 * touch (#424) sits just before hud for draw order only: its controls go
 * under the HUD in the overlay. No event depends on where it is.
 *
 * title (#580) is last: it covers everything, and on game:ready it reads the
 * save after generation has brought it up to date.
 */
export function createSystems(): GameSystem[] {
	return [
		createSettingsSystem(),
		createTelemetrySystem(),
		createGenerationSystem(),
		createMagicSystem(),
		createWorldSystem(),
		createPlayerSystem(),
		createEnemiesSystem(),
		createGuardianSystem(),
		createCombatSystem(),
		createSurprisesSystem(),
		createEbbSystem(),
		createDeepSystem(),
		createLootSystem(),
		createStorySystem(),
		createJuiceSystem(),
		createAudioSystem(),
		createCameraSystem(),
		createTouchSystem(),
		createHudSystem(),
		createTitleSystem(),
	];
}
