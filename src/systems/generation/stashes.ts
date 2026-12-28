import type { GameContext } from '@core/context';
import type { Stash } from '@core/kingdom';
import { t } from '@core/strings';
import type { RoomId, RoomStateId, Vec3 } from '@core/types';
import { ROOMS, type PropDef, type RoomDef } from '../world/rooms';
import { createStashLight, StashScene } from './stash-scene';
import { HIDE_TIMING, OPEN_TIMING, STAGE, chestToRoom, findStash, kneelFacing, newStash, stashProps, stashStatus } from './stash';

/** How close the first heir walks before kneeling to leave the blade. */
export const HIDE_RADIUS = 2.4;

export const STASH_STRINGS: Record<string, string> = {
	'prompt.stash.locked': 'Crest-locked',
	'stash.hide': 'I will leave the blade here. The crest will open for my grandchild.',
	'stash.locked': 'The crest stays dark. It waits for {name}\'s grandchild.',
};

interface Playing {
	kind: 'hide' | 'open';
	stashId: string;
	startedAt: number;
	granted: boolean;
}

/**
 * The grandfather's chest in play (#70): registers the stash chest's
 * interactable, has the first heir leave the blade, and stages the
 * grandchild's opening. `pendingGrants` (in generation/'s slice) keeps a
 * reload mid-cinematic from losing the blade.
 */
export function createStashes(ctx: GameContext, pendingGrants: () => string[], rooms: Record<RoomId, RoomDef> = ROOMS) {
	let here: { roomId: RoomId; prop: PropDef; scene: StashScene | null; unregister: () => void } | null = null;
	let playing: Playing | null = null;
	const light = ctx.scene ? createStashLight(ctx.scene) : null;
	let seconds = 0;

	const stashes = () => ctx.kingdom.get().stashes;
	const current = (): Stash | undefined => (here ? findStash(stashes(), here.roomId, here.prop.id) : undefined);
	const status = () => stashStatus(current(), ctx.kingdom.get().generation);
	const chestAt = (prop: PropDef, y = 0): Vec3 => ({ x: prop.x, y, z: prop.z });

	function leave(): void {
		// Leaving mid-opening (a reset, say) still hands the blade over now rather than at the next boot.
		if (playing?.kind === 'open' && !playing.granted) grant(playing.stashId, false);
		if (!here) return;
		here.unregister();
		here.scene?.dispose();
		here = null;
		playing = null;
	}

	function enter(roomId: RoomId, stateId: RoomStateId): void {
		leave();
		const prop = stashProps(rooms[roomId]?.states[stateId])[0];
		if (!prop) return;
		const scene = light ? new StashScene(ctx.scene, prop, light) : null;
		const unregister = ctx.entities.interactables.add({
			id: `${roomId}:${prop.id}`,
			roomId,
			radius: 1.8,
			get prompt() {
				return status() === 'ready' ? 'prompt.open' : 'prompt.stash.locked';
			},
			get statement() {
				return status() !== 'ready';
			},
			position: () => chestAt(prop),
			enabled: () => !playing && (status() === 'locked' || status() === 'ready'),
			interact: () => interact(),
		});
		here = { roomId, prop, scene, unregister };
		if (scene) {
			scene.status = status();
			if (scene.status === 'opened') scene.settle();
		}
	}

	/** Kneel the heir at the chest, turned to it, and push the camera in. */
	function stage(id: string, distance: number, focus: Vec3, pushMs: number, holdMs: number, skipAfterMs?: number): void {
		const player = ctx.entities.player;
		const { prop } = here!;
		if (player) {
			player.teleport(chestToRoom(prop, STAGE.kneel));
			const f = kneelFacing(prop);
			player.facing.set(f.x, 0, f.z);
		}
		ctx.bus.emit('cinematic:request', { id, focus, distance, pushMs, holdMs, ...(skipAfterMs === undefined ? {} : { skipAfterMs }) });
	}

	function hide(): void {
		const { roomId, prop } = here!;
		const save = ctx.kingdom.get();
		const stash = newStash(save, roomId, prop);
		ctx.kingdom.update((s) => void s.stashes.push(stash));
		ctx.kingdom.save();
		playing = { kind: 'hide', stashId: stash.id, startedAt: ctx.time.elapsed, granted: true };
		stage('stash-hide:kneel', 5, chestToRoom(prop, { x: -0.5, y: 0.8, z: 0.2 }), HIDE_TIMING.pushMs, HIDE_TIMING.holdMs);
		ctx.bus.emit('bark:show', {
			id: 'stash-hide',
			text: t('stash.hide'),
			speaker: save.heir.name,
			position: chestAt(prop, 2),
			durationMs: HIDE_TIMING.end,
			channel: 'bark',
		});
	}

	function interact(): void {
		if (!here || playing) return;
		const stash = current();
		if (!stash) return;
		const { prop } = here;
		if (status() === 'locked') {
			here.scene?.refuse();
			ctx.bus.emit('bark:show', {
				id: 'stash-locked',
				text: t('stash.locked', { name: stash.hiddenBy.name }),
				speaker: null,
				position: chestAt(prop, 2),
				durationMs: 2500,
				channel: 'bark',
			});
			return;
		}
		if (status() !== 'ready') return;
		ctx.kingdom.update((s) => {
			const saved = s.stashes.find((x) => x.id === stash.id)!;
			saved.opened = true;
		});
		pendingGrants().push(stash.id);
		ctx.kingdom.save();
		playing = { kind: 'open', stashId: stash.id, startedAt: ctx.time.elapsed, granted: false };
		stage('stash-open:kneel', STAGE.distance, chestToRoom(prop, STAGE.focus), OPEN_TIMING.pushMs, OPEN_TIMING.holdMs, OPEN_TIMING.skipAfterMs);
	}

	/**
	 * The blade reaches the heir's hands: magic/ records it. `chest:opened` waits
	 * for this flare too, so audio/'s chime (on both it and `stash:opened`) lands
	 * once, here, not at the press as well.
	 */
	function grant(stashId: string, withMoment: boolean): void {
		const stash = stashes().find((s) => s.id === stashId);
		const pending = pendingGrants();
		const i = pending.indexOf(stashId);
		if (i >= 0) pending.splice(i, 1);
		if (!stash) return;
		if (withMoment) {
			const { name, generation, look } = stash.hiddenBy;
			ctx.bus.emit('chest:opened', { chestId: stash.propId, kind: 'stash', roomId: stash.roomId, position: { ...stash.position } });
			ctx.bus.emit('stash:opened', { stashId, roomId: stash.roomId, itemId: stash.itemId, position: { ...stash.position, y: 1 }, hiddenBy: { name, generation, look } });
		}
		ctx.bus.emit('item:granted', { itemId: stash.itemId, source: 'stash' });
		ctx.kingdom.save();
	}

	// Skipped: hand the blade over now and leave the chest open, while the camera eases back.
	ctx.bus.on('cinematic:ended', ({ id }) => {
		if (playing?.kind !== 'open' || id !== 'stash-open:kneel') return;
		if (!playing.granted) grant(playing.stashId, true);
		playing = null;
		if (here?.scene) {
			here.scene.settle();
			here.scene.status = 'opened';
		}
	});

	return {
		enter,
		leave,
		/** A reload between the press and the flare still hands the blade over. */
		resume(): void {
			for (const id of [...pendingGrants()]) grant(id, false);
		},
		/** @param running The heir is alive and in control (not mid-handoff). */
		update(running: boolean): void {
			if (playing && here) {
				const ms = (ctx.time.elapsed - playing.startedAt) * 1000;
				const stash = current();
				if (playing.kind === 'hide') {
					here.scene?.hide(ms);
					if (ms >= HIDE_TIMING.end) {
						playing = null;
						if (here.scene) here.scene.status = status();
					}
				} else {
					if (stash) here.scene?.open(ms, stash.hiddenBy.look);
					if (!playing.granted && ms >= OPEN_TIMING.glow) {
						playing.granted = true;
						grant(playing.stashId, true);
					}
					if (ms >= OPEN_TIMING.end) {
						playing = null;
						here.scene?.settle();
						if (here.scene) here.scene.status = 'opened';
					}
				}
				return;
			}
			const player = ctx.entities.player;
			if (!here || !running || !player || status() !== 'unclaimed') return;
			if (Math.hypot(player.position.x - here.prop.x, player.position.z - here.prop.z) <= HIDE_RADIUS) hide();
		},
		frame(realDt: number): void {
			seconds += realDt;
			if (here?.scene && !playing) here.scene.idle(seconds, realDt);
		},
		get playing(): Playing['kind'] | null {
			return playing?.kind ?? null;
		},
	};
}
