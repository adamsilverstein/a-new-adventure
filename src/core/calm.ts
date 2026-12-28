import type { EventBus } from './bus';
import type { Entities } from './entities';
import type { GameEvents } from './events';

/**
 * Whether nothing is going on that a change of picture would disturb (#573): no living enemy in the room, awake or
 * not, no guardian fighting or kneeling, no surprise on its way or under way, no cutscene or generation card, and an heir who can move.
 */
export function watchCalm(bus: EventBus<GameEvents>, entities: Entities, skipIntro = false): () => boolean {
	const shots = new Set<string>();
	let guardian = false;
	let card = false;
	let surprise = false;
	bus.on('cinematic:started', ({ id }) => void shots.add(id));
	bus.on('cinematic:ended', ({ id }) => void shots.delete(id));
	// Stays on while a guardian kneels, until the heir has settled it.
	bus.on('guardian:fighting', ({ on }) => void (guardian = on));
	// From the first sign, before anyone has come. Leaving the room ends it too.
	bus.on('surprise:warned', () => void (surprise = true));
	// A runaway breaks out unannounced, and is no enemy.
	bus.on('surprise:started', ({ event }) => void (surprise ||= event === 'runaway'));
	bus.on('surprise:called-off', () => void (surprise = false));
	bus.on('surprise:ended', () => void (surprise = false));
	bus.on('room:exited', () => void (surprise = false));
	bus.on('generation:started', () => void (card = !skipIntro));
	bus.on('intro:finished', () => void (card = false));
	bus.on('run:continue', () => void (card = false));
	// A shot cut short by a death or a reload never sends its end.
	bus.on('run:started', () => {
		shots.clear();
		surprise = false;
	});
	const foe = () => entities.damageables.all().some((d) => d.kind === 'enemy' && d.health > 0 && d.roomId === entities.currentRoomId);
	return () => !card && !guardian && !surprise && shots.size === 0 && (entities.player?.controllable ?? false) && !foe();
}
