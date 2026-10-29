import type { GameContext, GameSystem } from '@core/context';
import type { ItemSource, RoomId } from '@core/types';
import { registerStrings } from '@core/strings';
import { addsCopy, backfillFinds, modsFor, shrineOffer, stacksFrom } from './rules';

const STRINGS: Record<string, string> = {
	'item.founders-gauntlets': 'Founder\'s gauntlets',
	'item.ember-charm': 'Ember charm',
	'item.fleet-feather': 'Fleet feather',
	'item.lodestone': 'Lodestone',
	'item.heartwood-acorn': 'Heartwood acorn',
	'item.ancestor-blade': 'Ancestor\'s blade',
};

/** Persisted in `kingdom.systems.magic`. */
interface MagicSlice {
	/** The shrine's item per generation, fixed the first time that generation starts. */
	offers: Record<number, string>;
}

/**
 * magic/ (#56): the family's items and what they add up to. Records every
 * `item:granted` in `kingdom.items` and `.finds` (the only writer of both) and
 * announces the combined `HeirMods` on `magic:changed`.
 */
export function createMagicSystem(): GameSystem {
	let ctx: GameContext;
	let slice: MagicSlice;
	let roomId: RoomId | null = null;

	const stacks = () => stacksFrom(ctx.kingdom.get().finds);

	function announce(): void {
		const current = stacks();
		ctx.bus.emit('magic:changed', { items: [...ctx.kingdom.get().items], stacks: current, mods: modsFor(current) });
	}

	function backfill(): void {
		const missing = backfillFinds(ctx.kingdom.get());
		if (missing.length === 0) return;
		ctx.kingdom.update((s) => {
			s.finds.push(...missing);
		});
	}

	function offerFor(generation: number): string {
		let offer = slice.offers[generation];
		if (!offer) {
			offer = shrineOffer(ctx.kingdom.get().seed, generation, stacks());
			slice.offers[generation] = offer;
		}
		return offer;
	}

	function record(itemId: string, source: ItemSource): void {
		ctx.kingdom.update((s) => {
			if (!s.items.includes(itemId)) s.items.push(itemId);
			if (addsCopy(itemId, source, s.finds)) {
				s.finds.push({ itemId, generation: s.generation, heirName: s.heir.name, roomId, source });
			}
		});
		ctx.kingdom.save();
		announce();
	}

	return {
		id: 'magic',
		init(c) {
			ctx = c;
			registerStrings(STRINGS);
			slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice<MagicSlice>('magic', () => ({ offers: {} }));
				roomId = null;
			});

			// Before world, player and combat in the system order, so they all see the mods before the run begins.
			c.bus.on('run:started', ({ generation }) => {
				backfill();
				offerFor(generation);
				ctx.kingdom.save();
				announce();
			});
			c.bus.on('room:entered', (e) => {
				roomId = e.roomId;
			});
			c.bus.on('item:granted', ({ itemId, source }) => record(itemId, source));

			c.debug.expose('magic', () => {
				const current = stacks();
				return { items: c.kingdom.get().items, stacks: current, mods: modsFor(current), offer: slice.offers[c.kingdom.get().generation] ?? null };
			});
		},
	};
}
