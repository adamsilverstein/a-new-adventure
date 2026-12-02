import type { GameContext } from '@core/context';
import type { ItemSource, RoomArea, Vec3 } from '@core/types';
import { ROOMS } from '../world/rooms';
import type { PlayOptions } from './engine';
import { panFor } from './spatial';

/** The chime waits for the lid's creak and sparkle before it starts. */
const CHIME_AFTER_CHEST = 0.35;

/** The fallen phrase waits for the hurt sting; room-clear for the last crunch. */
const FALLEN_AFTER_HURT = 0.35;
/** The music hands its drums over to room-clear at the same moment (music/index.ts CLEAR_HANDOVER). */
const CLEAR_AFTER_CRUNCH = 0.5;
/** The card's phrase lands just after the card starts to show. */
const NEW_HEIR_DELAY = 0.2;

/** The found item's phrase waits for the lid and its sparkle. */
const ITEM_AFTER_LID = 0.6;
/** Finds an ancestor left, which the heirloom chime already marks. */
const HEIRLOOM_SOURCES: ReadonlySet<ItemSource> = new Set(['inherited-chest', 'stash', 'relic']);

/** Dropped coins glint about this often (seconds) while one is within range (metres) of the heir. */
export const GLINT_EVERY = 2.8;
export const GLINT_RANGE = 7;

/** Metres between footfalls: half of the heir's walk cycle (player/visual.ts). */
export const STEP_LENGTH = 1.7;
/** Slower than this (metres a second) is a shove or a drift, not a run. */
export const STEP_MIN_SPEED = 2;
/** Footsteps play far under the cue as designed, which has to pass the catalogue's loudness floor. */
export const STEP_GAIN = 0.15;
/** The ground of each area. Rooms carry no finer surface data. */
const SURFACES: Record<RoomArea, string> = { village: 'step-earth', forest: 'step-leaf', river: 'step-gravel', castle: 'step-stone' };

/** Which tell each enemy kind winds up with. Swarms send their own `swarm-buzz` per group. */
const TELLS: Record<string, string> = { rusher: 'rusher-tell', caster: 'caster-tell' };

/**
 * Moments audio/ hears for itself, for sounds that are not a juice/ feel
 * recipe: the sword, tells, doors, chests, found items, the bank, the heirloom chime,
 * Ember, the guardian, menus, Continue and the run's story beats (#219). Emitters never send `fx:sound` for these, or
 * they would play twice. Returns the unsubscribers.
 */
export function listenForCues(c: GameContext, play: (cue: string, o?: PlayOptions) => void): (() => void)[] {
	const { bus } = c;
	const at = (position: Vec3 | null | undefined): PlayOptions => ({ pan: panFor(position ?? undefined, c.entities.player?.position) });
	const kinds = new Map<string, string>();
	/** The room's fight is the guardian's, which has its own ending cues. */
	let guardianRoom = false;
	const chime = (o: PlayOptions = {}) => play('heirloom-chime', o);

	return [
		bus.on('player:attack', ({ origin }) => play('swing', at(origin))),
		bus.on('spell:cast', ({ origin }) => play('ember-cast', at(origin))),
		bus.on('spell:attack', ({ origin, burns }) => {
			if (burns) play('ember-burn', at(origin));
		}),

		bus.on('enemy:spawned', ({ id, kind }) => kinds.set(id, kind)),
		// The last enemy in the room down: the room is won.
		bus.on('enemy:died', ({ id }) => {
			if (kinds.delete(id) && kinds.size === 0 && !guardianRoom) play('room-clear', { delay: CLEAR_AFTER_CRUNCH });
		}),
		bus.on('room:exited', () => {
			kinds.clear();
			guardianRoom = false;
		}),
		bus.on('enemy:telegraph', ({ id, position }) => {
			const cue = TELLS[kinds.get(id) ?? ''];
			if (cue) play(cue, at(position));
		}),
		bus.on('enemy:projectile', ({ origin }) => play('caster-shot', at(origin))),

		bus.on('door:opened', () => play('door')),
		bus.on('chest:opened', ({ kind, position }) => {
			play('chest-open', at(position));
			if (kind === 'inherited' || kind === 'stash') chime({ delay: CHIME_AFTER_CHEST });
		}),
		// Each has a cue's minGap, so a chest that also shows a note chimes once.
		bus.on('stash:opened', () => chime({ delay: CHIME_AFTER_CHEST })),
		bus.on('relic:recovered', () => chime()),
		bus.on('note:shown', () => chime()),
		bus.on('loot:banked', () => play('bank')),
		// A chest and a shrine open with a lid; the troll's gift has none.
		bus.on('item:granted', ({ source }) => {
			if (!HEIRLOOM_SOURCES.has(source)) play('item-found', { delay: source === 'gift' ? 0 : ITEM_AFTER_LID });
		}),

		// guardian/ sends its own fight and seal cues (kneel, fall, seal-crack, seal-break) on their beats.
		bus.on('guardian:encountered', () => {
			guardianRoom = true;
			play('guardian-call');
		}),

		bus.on('player:healed', () => play('heal')),
		bus.on('player:died', () => play('fallen', { delay: FALLEN_AFTER_HURT })),
		bus.on('generation:started', () => play('new-heir', { delay: NEW_HEIR_DELAY })),

		bus.on('run:continue', () => play('continue')),

		bus.on('game:paused', () => play('ui-open')),
		bus.on('game:resumed', () => play('ui-close')),
		bus.on('screen:opened', () => play('ui-open')),
		bus.on('screen:closed', () => play('ui-close')),
	];
}

/**
 * Coins left on the ground glint now and then while the heir is near them
 * (gate finding 15: a spill had no "pick them up" cue). Call `tick()` every
 * frame; game time stops under the pause menu, so they do too.
 */
export class CoinGlints {
	/** Each spill's spot and the coins of it still on the ground (a spill is several coins, picked one by one). */
	private readonly drops = new Map<string, { at: Vec3; left: number }>();
	private last = 0;
	readonly offs: (() => void)[];

	constructor(
		private readonly c: GameContext,
		private readonly play: (cue: string, o?: PlayOptions) => void,
	) {
		const { bus } = c;
		this.offs = [
			bus.on('loot:dropped', ({ dropId, position, value }) => {
				this.drops.set(dropId, { at: position, left: value });
				// The spill has its own sparkle: the first glint waits a full beat.
				this.last = c.time.elapsed;
			}),
			bus.on('loot:picked', ({ dropId, value }) => {
				const drop = this.drops.get(dropId);
				if (drop && (drop.left -= value) <= 0) this.drops.delete(dropId);
			}),
			bus.on('room:exited', () => this.drops.clear()),
			// A fallen heir's loose coins go into the relic without a pickup, and the room isn't left until Continue.
			bus.on('player:died', () => this.drops.clear()),
			bus.on('relic:dropped', () => this.drops.clear()),
		];
	}

	tick(): void {
		const now = this.c.time.elapsed;
		const heir = this.c.entities.player?.position;
		if (!heir || this.drops.size === 0 || now - this.last < GLINT_EVERY) return;
		let nearest: Vec3 | null = null;
		let best = GLINT_RANGE;
		for (const { at: p } of this.drops.values()) {
			const d = Math.hypot(p.x - heir.x, p.z - heir.z);
			if (d <= best) [nearest, best] = [p, d];
		}
		if (!nearest) return;
		this.last = now;
		this.play('coin-glint', { pan: panFor(nearest, heir) });
	}
}

/**
 * The heir's footsteps: one per stride while they run, on the ground of the
 * room's area. None while the heir stands, dashes, is out of the player's
 * hands or has fallen. Call `tick()` every frame.
 */
export class Footsteps {
	private surface = SURFACES.village;
	/** Metres run since the last footfall. A run starts mid-stride, so its first step comes soon. */
	private run = STEP_LENGTH / 2;
	private last: number;
	private fallen = false;
	readonly offs: (() => void)[];

	constructor(
		private readonly c: GameContext,
		private readonly play: (cue: string, o?: PlayOptions) => void,
	) {
		const { bus } = c;
		this.last = c.time.elapsed;
		this.offs = [
			bus.on('room:entered', ({ roomId }) => (this.surface = SURFACES[ROOMS[roomId]?.area ?? 'village'])),
			bus.on('player:died', () => (this.fallen = true)),
			bus.on('run:started', () => (this.fallen = false)),
		];
	}

	tick(): void {
		const now = this.c.time.elapsed;
		// A long frame (a background tab) counts as one short one, so steps never play in a burst.
		const dt = Math.min(0.1, now - this.last);
		this.last = now;
		// Game time stands still under the pause menu and in hit-stop.
		if (dt <= 0) return;
		const heir = this.c.entities.player;
		const speed = heir ? Math.hypot(heir.velocity.x, heir.velocity.z) : 0;
		if (!heir || this.fallen || heir.dashing || !heir.controllable || speed < STEP_MIN_SPEED) {
			this.run = STEP_LENGTH / 2;
			return;
		}
		this.run += speed * dt;
		if (this.run < STEP_LENGTH) return;
		this.run %= STEP_LENGTH;
		this.play(this.surface, { gain: STEP_GAIN });
	}
}
