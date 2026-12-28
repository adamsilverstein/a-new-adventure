import type { SetPiecePainter } from '@art/look/index';
import { withPlainLight } from '@art/look/sky';
import { lookFor } from '@art/index';
import type { GameContext } from './context';
import type { GameEvents } from './events';

/** Which set piece is on screen, if any. */
export type SetPieceMode = 'card' | 'chest' | 'hearth' | null;

/** The chest close-ups: generation/'s stash cinematics (opening the grandfather's chest, hiding one). */
const isChestShot = (id: string) => id.startsWith('stash-');

/**
 * The painted set pieces (D41, option A): the generation card and the chest
 * close-up and the fireside scene render through src/art/look's painted pixel look; play never does.
 * The painter loads in its own chunk after boot, and until it arrives the
 * set pieces draw as before. Without a renderer this returns null.
 */
export function createSetPieces(ctx: GameContext): { render(): boolean; dispose(): void } | null {
	const renderer = ctx.renderer;
	if (!renderer) return null;
	let card = false;
	/** The card follows a life that ended, so hud/ asks to continue after it: the portrait stays up for that (#667). */
	let handoff = false;
	const chest = new Set<string>();
	let fire: (GameEvents['home:fire'] & { startedAt: number }) | null = null;
	let telling: (GameEvents['home:telling'] & { startedAt: number }) | null = null;
	let painter: SetPiecePainter | null = null;
	let disposed = false;
	const root = document.documentElement;

	import('@art/look/index')
		.then((m) => {
			if (!disposed) painter = m.createSetPiecePainter(renderer);
		})
		// A chunk that fails to load leaves the set pieces as they were.
		.catch((error: unknown) => console.warn('Painted set pieces unavailable:', error));

	const off = [
		ctx.bus.on('generation:started', () => (card = !ctx.options.skipIntro)),
		ctx.bus.on('run:ended', () => (handoff = true)),
		ctx.bus.on('intro:finished', () => (card = card && handoff)),
		// A reload mid-handoff starts the run itself, with its card still up and nothing to ask.
		ctx.bus.on('run:started', () => (handoff = false)),
		ctx.bus.on('run:continue', () => (card = false)),
		ctx.bus.on('cinematic:started', ({ id }) => void (isChestShot(id) && chest.add(id))),
		ctx.bus.on('cinematic:ended', ({ id }) => void chest.delete(id)),
		// The old heir's last evening (#589): generation/ says when, and ends it.
		ctx.bus.on('home:fire', (scene) => void (fire = { ...scene, startedAt: ctx.time.elapsed })),
		ctx.bus.on('cinematic:ended', ({ id }) => void (id === 'home-fire' && (fire = null))),
		// The family is told of the river seal (#803). A jump ahead keeps the people, so nobody is built twice.
		ctx.bus.on('home:telling', (scene) => {
			const startedAt = ctx.time.elapsed - scene.at;
			telling = telling ? Object.assign(telling, { startedAt }) : { ...scene, startedAt };
		}),
		ctx.bus.on('cinematic:ended', ({ id }) => void (id === 'home-telling' && (telling = null))),
		// A chest shot cut short by a death or reload never sends its end.
		ctx.bus.on('run:started', () => chest.clear()),
	];

	const mode = (): SetPieceMode => (card ? 'card' : fire || telling ? 'hearth' : chest.size > 0 ? 'chest' : null);
	ctx.debug.expose('setPiece', () => ({ mode: mode(), loaded: painter !== null, painted: painter !== null && mode() !== null }));

	return {
		/** Draw this frame's set piece and return true, or return false for the game's own render. */
		render() {
			const m = painter ? mode() : null;
			if ((root.dataset.setpiece ?? null) !== m) {
				if (m) root.dataset.setpiece = m;
				else delete root.dataset.setpiece;
			}
			if (!painter || !m) return false;
			if (m === 'card') {
				const save = ctx.kingdom.get();
				painter.card(save.heir.look ?? lookFor(save.seed, save.generation, 'young'), save.generation, ctx.camera.aspect);
			} else if (m === 'hearth' && telling) painter.telling(telling, ctx.time.elapsed - telling.startedAt, ctx.camera.aspect);
			else if (m === 'hearth' && fire) painter.hearth(fire, (ctx.time.elapsed - fire.startedAt) / fire.seconds, ctx.camera.aspect);
			else withPlainLight(ctx.scene, () => painter!.scene(ctx.scene, ctx.camera), ['beyond', 'rain']);
			return true;
		},
		dispose() {
			disposed = true;
			for (const unsubscribe of off) unsubscribe();
			painter?.dispose();
			delete root.dataset.setpiece;
		},
	};
}
