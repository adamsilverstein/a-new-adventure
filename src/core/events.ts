import type { RoomId, RoomStateId, Team, Vec3 } from './types';
import type { Settings } from './settings';

/**
 * The shared event catalogue. Every cross-system message is declared here, up
 * front, so feature agents can emit and subscribe without editing this file.
 *
 * Need a new event? Prefer reusing one below. If you must add one, add it in
 * its own line at the end of the right section to keep merges trivial.
 */
export interface GameEvents {
	// Run and generation lifecycle (owner: generation/)
	'run:started': { runId: string; generation: number; heirName: string };
	'run:ended': { runId: string; cause: 'died' | 'banked' | 'quit'; durationMs: number };
	'generation:started': { generation: number; heirName: string; changedRooms: RoomId[] };
	'intro:finished': { generation: number };
	// The player chose "Continue as <heir>" after a death; run:started follows (emitted by generation/ on hud/'s prompt)
	'run:continue': { generation: number };

	// Player (owner: player/; damage events owner: combat/)
	'player:spawned': { position: Vec3; roomId: RoomId };
	'player:attack': { origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number };
	'player:dash': { from: Vec3; direction: Vec3 };
	'player:dash-ended': { position: Vec3 };
	'player:interact': { position: Vec3; targetId: string | null };
	'player:damaged': { amount: number; hearts: number; maxHearts: number; sourceId: string; position: Vec3 };
	'player:healed': { amount: number; hearts: number; maxHearts: number };
	'player:died': { position: Vec3; roomId: RoomId; sourceId: string };

	// Enemies (owner: enemies/; hit and death events owner: combat/)
	'enemy:spawned': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	'enemy:telegraph': { id: string; position: Vec3; durationMs: number };
	'enemy:attack': { id: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number };
	'enemy:projectile': { id: string; ownerId: string; origin: Vec3; velocity: Vec3; damage: number };
	'enemy:hit': { id: string; kind: string; amount: number; remaining: number; position: Vec3; direction: Vec3 };
	'enemy:died': { id: string; kind: string; roomId: RoomId; position: Vec3 };

	// Breakables, chests, doors (owner: world/; breakable:smashed owner: combat/)
	'breakable:smashed': { id: string; kind: string; roomId: RoomId; position: Vec3; direction: Vec3 };
	'chest:opened': { chestId: string; kind: 'normal' | 'hidden' | 'inherited'; roomId: RoomId; position: Vec3 };
	'door:opened': { doorId: string; roomId: RoomId; to: RoomId };
	'wall:broken': { id: string; roomId: RoomId; position: Vec3 };

	// Rooms (owner: world/)
	'room:entered': { roomId: RoomId; stateId: RoomStateId; fromRoomId: RoomId | null; doorId: string | null; spawn: Vec3 };
	'room:exited': { roomId: RoomId };

	// Loot, bank, relics (owner: loot/)
	'loot:dropped': { dropId: string; position: Vec3; value: number; sourceId: string };
	'loot:picked': { dropId: string; value: number; pouch: number; position: Vec3 };
	'loot:banked': { amount: number; bankTotal: number };
	'relic:dropped': { relicId: string; roomId: RoomId; position: Vec3; coins: number };
	'relic:recovered': { relicId: string; roomId: RoomId; coins: number; fromGeneration: number };

	// Inheritance (owner: generation/)
	'item:granted': { itemId: string; source: 'inherited-chest' | 'chest' | 'relic' };
	'note:shown': { text: string; author: string };

	// Feel requests any system may emit; juice/ listens (owner: juice/)
	'fx:impact': { position: Vec3; strength: number; kind: 'hit' | 'smash' | 'dash' | 'land' | 'death' };
	'fx:shake': { strength: number; durationMs: number };
	'fx:rumble': { strong: number; weak: number; durationMs: number };
	'fx:hitstop': { frames: number };

	// Combat bookkeeping (owner: combat/)
	'combat:hit': { attackerId: string; targetId: string; team: Team; amount: number; position: Vec3 };

	// Settings and input (owner: core settings store / core input)
	'settings:changed': { settings: Settings; changed: (keyof Settings)[] };
	'input:device': { device: 'keyboard' | 'gamepad' };

	// Game shell (owner: core)
	'game:ready': { seed: number };
	'game:paused': Record<string, never>;
	'game:resumed': Record<string, never>;
	'kingdom:saved': { kingdomId: string; generation: number };
	'kingdom:reset': { kingdomId: string };

	// Telemetry (owner: telemetry/; settings/ emits export requests from the pause menu)
	'telemetry:export': { format: 'download' | 'clipboard' };
}

export type GameEventName = keyof GameEvents;
