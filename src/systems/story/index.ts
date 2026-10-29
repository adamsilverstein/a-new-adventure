import type { GameContext, GameSystem } from '@core/context';
import { Rng } from '@core/rng';
import { registerStrings, t } from '@core/strings';
import type { RoomId, Vec3 } from '@core/types';
import { ROOMS } from '../world/rooms';
import { STORYLETS, STORY_STRINGS } from './content';
import { buildFacts, lineVars } from './facts';
import { pick, placeholders, type Facts, type FactValue, type FiredRecord, type StoryChannel, type Storylet } from './storylets';

/** How long the chronicle line holds; hud/ may keep it for the whole card. */
export const CHRONICLE_MS = 4000;

/** Reading time for a bark: a base plus a little per character, within bounds. */
export const barkMs = (text: string): number => Math.min(7000, Math.max(2500, 1500 + 60 * text.length));

export interface StorySlice {
	fired: Record<string, FiredRecord>;
	/** This generation's chronicle line, so a reload shows the same one instead of firing another. */
	chronicle: { generation: number; storyletId: string } | null;
}

export const newStorySlice = (): StorySlice => ({ fired: {}, chronicle: null });

interface Shown {
	id: string;
	channel: StoryChannel;
	text: string;
}

/**
 * story/ (#58): salience storylets. On each trigger it builds the world-state
 * facts, fires the most specific matching storylet and shows its line through
 * `bark:show`. Fired state lives in the `story` kingdom slice.
 */
export function createStorySystem(storylets: readonly Storylet[] = STORYLETS): GameSystem {
	let ctx: GameContext;
	let slice: StorySlice;
	/** Recent lines, newest last, for tests and the debug hook. */
	const shown: Shown[] = [];

	const facts = (extra: Record<string, FactValue> = {}): Facts => ({ ...buildFacts(ctx.kingdom.get(), ROOMS, ctx.run), ...extra });

	function show(s: Storylet, f: Facts, position: Vec3 | null): void {
		const text = t(s.line, lineVars(f));
		const channel = s.channel === 'chronicle' ? 'chronicle' : 'bark';
		ctx.bus.emit('bark:show', {
			id: s.id,
			text,
			speaker: s.speaker ? t(s.speaker) : null,
			position,
			durationMs: channel === 'chronicle' ? CHRONICLE_MS : barkMs(text),
			channel,
		});
		shown.push({ id: s.id, channel: s.channel, text });
		if (shown.length > 20) shown.shift();
	}

	/** Fire the best storylet on `channel` for the current world plus `extra` facts. The caller saves. */
	function tell(channel: StoryChannel, extra: Record<string, FactValue> = {}, roomId: RoomId | null = null, position: Vec3 | null = null): Storylet | null {
		const save = ctx.kingdom.get();
		const f = facts(extra);
		// Seeded by how many lines have fired, so a reload replays the same draw.
		const fires = Object.values(slice.fired).reduce((sum, r) => sum + r.count, 0);
		const rng = new Rng(save.seed).fork(`story:${save.generation}:${channel}:${fires}`);
		// A line whose placeholder has no fact (say, a death with no room) would show a raw `{name}`: skip it.
		const vars = lineVars(f);
		const sayable = (x: Storylet) => placeholders(t(x.line)).every((name) => name in vars);
		const s = pick(storylets, channel, f, slice.fired, save.generation, rng, sayable);
		if (!s) return null;
		const rec = (slice.fired[s.id] ??= { count: 0, lastGeneration: save.generation });
		rec.count++;
		rec.lastGeneration = save.generation;
		ctx.bus.emit('storylet:fired', { storyletId: s.id, channel, roomId });
		show(s, f, position);
		return s;
	}

	function chronicle(generation: number): void {
		const told = slice.chronicle;
		const again = told?.generation === generation ? storylets.find((s) => s.id === told.storyletId) : undefined;
		if (again) return show(again, facts(), null);
		const s = tell('chronicle');
		slice.chronicle = s ? { generation, storyletId: s.id } : null;
		if (s) ctx.kingdom.save();
	}

	return {
		id: 'story',
		init(c) {
			ctx = c;
			registerStrings(STORY_STRINGS);
			slice = c.kingdom.slice('story', newStorySlice);
			c.bus.on('kingdom:reset', () => {
				slice = c.kingdom.slice('story', newStorySlice);
				shown.length = 0;
			});

			c.bus.on('generation:started', ({ generation }) => chronicle(generation));
			c.bus.on('room:entered', ({ roomId, stateId, fromRoomId, spawn }) => {
				const rec = c.kingdom.get().rooms[roomId];
				const extra: Record<string, FactValue> = { here: roomId, hereState: stateId };
				if (fromRoomId) extra.cameFrom = fromRoomId;
				if (rec && rec.stateId !== 'base' && rec.changedInGeneration === c.kingdom.get().generation) extra.hereChangedNow = true;
				// world/ saves right after room:entered, which keeps what fired here.
				tell('place', extra, roomId, spawn);
			});

			c.debug.expose('story', () => ({ fired: slice.fired, chronicle: slice.chronicle, shown }));
			c.debug.action('storyFacts', (() => facts()) as never);
			c.debug.action('tell', ((channel: StoryChannel, extra?: Record<string, FactValue>) => tell(channel, extra)?.id ?? null) as never);
		},
	};
}
