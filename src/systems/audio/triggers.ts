import type { GameContext } from '@core/context';
import type { Vec3 } from '@core/types';
import type { PlayOptions } from './engine';
import { panFor } from './spatial';

/** The chime waits for the lid's creak and sparkle before it starts. */
const CHIME_AFTER_CHEST = 0.35;

/** Which tell each enemy kind winds up with. Swarms send their own `swarm-buzz` per group. */
const TELLS: Record<string, string> = { rusher: 'rusher-tell', caster: 'caster-tell' };

/**
 * Moments audio/ hears for itself, for sounds that are not a juice/ feel
 * recipe: the sword, tells, doors, chests, the bank, the heirloom chime,
 * Ember, the guardian and menus. Emitters never send `fx:sound` for these, or
 * they would play twice. Returns the unsubscribers.
 */
export function listenForCues(c: GameContext, play: (cue: string, o?: PlayOptions) => void): (() => void)[] {
	const { bus } = c;
	const at = (position: Vec3 | null | undefined): PlayOptions => ({ pan: panFor(position ?? undefined, c.entities.player?.position) });
	const kinds = new Map<string, string>();
	const chime = (o: PlayOptions = {}) => play('heirloom-chime', o);

	return [
		bus.on('player:attack', ({ origin }) => play('swing', at(origin))),
		bus.on('spell:cast', ({ origin }) => play('ember-cast', at(origin))),
		bus.on('spell:attack', ({ origin, burns }) => {
			if (burns) play('ember-burn', at(origin));
		}),

		bus.on('enemy:spawned', ({ id, kind }) => kinds.set(id, kind)),
		bus.on('enemy:died', ({ id }) => kinds.delete(id)),
		bus.on('room:exited', () => kinds.clear()),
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

		bus.on('guardian:encountered', () => play('guardian-call')),
		bus.on('guardian:yielded', ({ position }) => play('guardian-yield', at(position))),
		bus.on('seal:broken', () => play('seal-break')),

		bus.on('game:paused', () => play('ui-open')),
		bus.on('game:resumed', () => play('ui-close')),
		bus.on('screen:opened', () => play('ui-open')),
		bus.on('screen:closed', () => play('ui-close')),
	];
}
