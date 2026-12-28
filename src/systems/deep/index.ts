import type { GameContext, GameSystem } from '@core/context';
import { prefersReducedMotion } from '@core/motion';
import { ROOMS } from '../world/rooms';
import { DEEP, deepAt, DEEPS, startFor } from './rules';
import { createDeepView, type DeepView } from './view';

interface DeepSlice {
	/** The generation that saw it. It comes once per family. */
	seen: number | null;
}

/** Seconds hud/ keeps a found note up, and a little more. */
const NOTE = 6;

/**
 * deep/ (#779): on the way to the bridge, before the family has met Old Tollan, something as wide
 * as the river swims under the heir with two yellow eyes. Nothing is said about it.
 */
export function createDeepSystem(): GameSystem {
	let ctx: GameContext;
	let view: DeepView | null = null;
	/** The room's water, as it lies in this state. */
	let blocks: Parameters<typeof startFor>[1] = [];
	/** Frames left of drawing it out of sight, so its shader is built with the room. */
	let warming = 0;
	let swim: { x: number; z: number; t: number } | null = null;
	/** Seconds since something cut it short, or null. */
	let fled: number | null = null;
	let quiet = 0;
	/** Game time until which there is something to read, by line. */
	const lines = new Map<string, number>();
	const cinematics = new Set<string>();
	let card = false;
	/** A surprise is on its way or under way: one fright at a time. */
	let surprise = false;

	const slice = () => ctx.kingdom.slice<DeepSlice>('deep', () => ({ seen: null }));
	const met = () => (ctx.kingdom.get().guardians.troll?.met.length ?? 0) > 0;

	/** Nothing else has the heir's eye: no enemy up, no words, no shot. */
	function calm(): boolean {
		const p = ctx.entities.player;
		if (!p?.controllable || card || surprise || cinematics.size || (ctx.entities.damageables.get('player')?.health ?? 0) <= 0) return false;
		if ([...lines.values()].some((until) => until > ctx.time.elapsed)) return false;
		const room = ctx.entities.currentRoomId;
		if (ctx.entities.damageables.all().some((d) => d.kind === 'enemy' && d.roomId === room && d.health > 0 && (d.awake?.() ?? true))) return false;
		// A lesson has no event for its end, so ask the screen.
		return !ctx.overlay?.querySelector('.hud-teach')?.checkVisibility();
	}

	function clear(): void {
		view?.dispose();
		view = swim = fled = null;
		quiet = warming = 0;
	}

	function begin({ x, z }: { x: number; z: number }): void {
		// With reduced motion it lies where it would have passed them.
		swim = { x, z: z - (prefersReducedMotion() ? DEEP.goes / 2 : 0), t: 0 };
		fled = null;
	}

	/** Gone. Cut short before its eyes were open, it is owed still. */
	function finish(): void {
		swim = fled = null;
		quiet = 0;
		if (slice().seen !== null) clear();
	}

	return {
		id: 'deep',
		init(c) {
			ctx = c;
			c.shaders?.add(() => createDeepView(1, 1).mesh);
			c.bus.on('room:entered', ({ roomId, stateId }) => {
				clear();
				const deep = DEEPS[roomId];
				if (!deep || slice().seen !== null || met()) return;
				blocks = (ROOMS[roomId]!.states[stateId] ?? ROOMS[roomId]!.states.base).blocks;
				view = createDeepView(deep.size, deep.glow);
				c.scene.add(view.mesh);
				warming = 3;
			});
			c.bus.on('room:exited', () => {
				clear();
				lines.clear();
				surprise = false;
			});
			c.bus.on('bark:show', ({ id, durationMs }) => void lines.set(id, c.time.elapsed + durationMs / 1000));
			c.bus.on('bark:hide', ({ id }) => void lines.delete(id));
			c.bus.on('note:shown', () => void lines.set('note', c.time.elapsed + NOTE));
			c.bus.on('cinematic:started', ({ id }) => void cinematics.add(id));
			c.bus.on('cinematic:ended', ({ id }) => void cinematics.delete(id));
			// One cut short by a death never sends its end.
			c.bus.on('run:started', () => {
				cinematics.clear();
				surprise = false;
			});
			// From its first sign, while nobody has come yet.
			c.bus.on('surprise:warned', () => (surprise = true));
			// A runaway breaks out unannounced, and is no enemy.
			c.bus.on('surprise:started', ({ event }) => (surprise ||= event === 'runaway'));
			c.bus.on('surprise:called-off', () => (surprise = false));
			c.bus.on('surprise:ended', () => (surprise = false));
			c.bus.on('generation:started', () => (card = !c.options?.skipIntro));
			c.bus.on('intro:finished', () => (card = false));
			c.debug.expose('deep', () => ({ ready: view !== null && warming === 0, t: swim?.t ?? null, x: swim?.x ?? null, z: view?.mesh.position.z ?? null, fled: fled !== null, seen: slice().seen }));
			/** Now, whatever the heir is doing. For specs and captures. */
			c.debug.action('startDeep', (() => {
				const p = c.entities.player?.position;
				const room = c.entities.currentRoomId;
				if (!view || !p || !room) return;
				const start = startFor(room, blocks, p.x, p.z);
				if (start) begin(start);
			}) as never);
		},
		update(dt) {
			if (!view || warming > 0) return;
			const now = calm();
			if (swim) {
				swim.t += dt;
				if (fled !== null) fled += dt;
				else if (!now) fled = 0;
				if (fled === null && slice().seen === null && swim.t >= DEEP.looks) {
					slice().seen = ctx.kingdom.get().generation;
					ctx.kingdom.save();
				}
				if ((fled !== null && fled >= DEEP.flees) || !deepAt(swim.t)) finish();
				return;
			}
			const p = ctx.entities.player?.position;
			const start = now && p ? startFor(ctx.entities.currentRoomId!, blocks, p.x, p.z) : null;
			quiet = start ? quiet + dt : 0;
			if (start && quiet >= DEEP.quiet) begin(start);
		},
		frame() {
			if (!view) return;
			if (warming > 0) {
				warming--;
				const p = ctx.entities.player?.position;
				view.pose(p?.x ?? 0, p?.z ?? 0, 0, 0, 0);
				view.mesh.scale.setScalar(1e-4);
				return;
			}
			const at = swim && deepAt(swim.t);
			view.mesh.visible = !!at;
			if (!swim || !at) return;
			const left = fled === null ? 1 : Math.max(0, 1 - fled / DEEP.flees);
			// With reduced motion it lies there, looks, and is gone.
			const still = prefersReducedMotion();
			view.pose(swim.x, swim.z - (still ? 0 : at.gone), at.shown * left, at.eyes * left * left, still ? 0 : swim.t);
		},
		dispose: clear,
	};
}
