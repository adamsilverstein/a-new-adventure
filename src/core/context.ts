import type { CompileAhead } from './compile-ahead';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { EventBus } from './bus';
import type { Debug } from './debug';
import type { Entities, RunState } from './entities';
import type { GameEvents } from './events';
import type { Input } from './input/input';
import type { KingdomStore } from './kingdom';
import type { GameTime } from './loop';
import type { GameOptions } from './options';
import type { Rng } from './rng';
import type { SettingsStore } from './settings';

export type Rapier = typeof RAPIER;

/** Everything a system may touch. Systems talk to each other only through this. */
export interface GameContext {
	scene: Scene;
	/** The one camera. camera/ moves it; nobody else should. */
	camera: PerspectiveCamera;
	/** Null with ?renderer=none. */
	renderer: WebGLRenderer | null;
	/** Queue here whatever first shows mid-game, and world/ builds its shaders while nothing is happening. See src/art/README.md. */
	shaders?: CompileAhead | null;
	physics: { rapier: Rapier; world: RAPIER.World };
	bus: EventBus<GameEvents>;
	/** Persistent kingdom world-state (the save). */
	kingdom: KingdomStore;
	/** Per-run state, mutated in place. Don't cache its fields across frames. */
	run: RunState;
	input: Input;
	settings: SettingsStore;
	time: GameTime;
	entities: Entities;
	/** Seeded root RNG. Call `ctx.rng.fork('<system id>')` once in init and keep your own stream. */
	rng: Rng;
	options: GameOptions;
	debug: Debug;
	/** DOM overlay above the canvas for HUD and menus. Each system adds its own child element. */
	overlay: HTMLElement;
}

/**
 * A feature system. One per folder under src/systems/, registered once in
 * src/systems/index.ts. Update order is the list order there.
 */
export interface GameSystem {
	readonly id: string;
	/** Subscribe to events, build scene objects, register entities. May be async (asset loads). */
	init(ctx: GameContext): void | Promise<void>;
	/** Fixed-step simulation, `dt` in scaled seconds. Not called during hit-stop. */
	update?(dt: number): void;
	/** Once per rendered frame, after the fixed steps. `realDt` is unscaled seconds, still runs in hit-stop. */
	frame?(alpha: number, realDt: number): void;
	/** Draw this frame's whole picture in place of the game's, and return true. The first system that does wins. */
	draw?(realDt: number): boolean;
	/** Paint over the game's own picture, once it is on the canvas. Not called while `draw` or a set piece has the screen. */
	overdraw?(): void;
	dispose?(): void;
}
