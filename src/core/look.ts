import { buildPortrait, LOOKS, PixelLook, type PixelLookSettings, type PortraitStage } from '@art/look/index';
import { lookFor } from '@art/index';
import type { GameContext } from './context';

/**
 * Look-dev spike (#168): with `?look=amiga`, every frame goes through src/art's
 * PixelLook instead of straight to the canvas. Play uses the Amiga palette;
 * camera cinematics (the chest) and the generation card switch to the warm
 * painted look, and the card shows a painted portrait of the new heir. Without
 * the flag (always, in release builds) this returns null and nothing changes.
 */
export function createLook(ctx: GameContext): { render(): void; dispose(): void } | null {
	if (ctx.options.look !== 'amiga' || !ctx.renderer) return null;
	const renderer = ctx.renderer;
	const pixel = new PixelLook(renderer, LOOKS.play);
	let play: PixelLookSettings = { ...LOOKS.play };
	let painted: PixelLookSettings = { ...LOOKS.painted };
	let cinematic = false;
	let card = false;
	let portrait: PortraitStage | null = null;
	let portraitGeneration = -1;

	const off = [
		ctx.bus.on('cinematic:started', () => (cinematic = true)),
		ctx.bus.on('cinematic:ended', () => (cinematic = false)),
		ctx.bus.on('generation:started', () => (card = !ctx.options.skipIntro)),
		ctx.bus.on('intro:finished', () => (card = false)),
		ctx.bus.on('run:continue', () => (card = false)),
	];

	document.documentElement.dataset.look = 'amiga';
	const style = document.createElement('style');
	// The card's veil lets the painted portrait show, darkening only under the text at the bottom,
	// with the title above the chronicle line as on the shipped card.
	style.textContent = `
		[data-look='amiga'] .hud-veil[data-mode='card'] { background: linear-gradient(to bottom, transparent 50%, #0b0a0dd9 80%); align-content: end; padding-block-end: 13vh; }
		[data-look='amiga'] .hud-chronicle { inset-block-end: 4vh; }
		[data-look='amiga'] .hud-card-heir, [data-look='amiga'] .hud-card-gen { text-shadow: 2px 2px 0 #110d11; }
	`;
	document.head.appendChild(style);

	function portraitFor(): PortraitStage {
		const save = ctx.kingdom.get();
		if (!portrait || portraitGeneration !== save.generation) {
			portrait?.dispose();
			portrait = buildPortrait(save.heir.look ?? lookFor(save.seed, save.generation, 'young'));
			portraitGeneration = save.generation;
		}
		portrait.camera.aspect = ctx.camera.aspect;
		portrait.camera.updateProjectionMatrix();
		return portrait;
	}

	ctx.debug.expose('look', () => ({ mode: card ? 'card' : cinematic ? 'painted' : 'play', play, painted }));
	/** Change the play or painted settings at run time, for captures: `do('setLook', { width: 320 }, 'play')`. */
	ctx.debug.action('setLook', ((patch: Partial<PixelLookSettings>, which: 'play' | 'painted' = 'play') => {
		if (which === 'play') play = { ...play, ...patch };
		else painted = { ...painted, ...patch };
	}) as never);
	ctx.debug.action('showCard', ((on: boolean) => (card = on)) as never);

	const look = {
		render() {
			if (card) {
				const stage = portraitFor();
				pixel.settings = painted;
				pixel.render(stage.scene, stage.camera);
				return;
			}
			pixel.settings = cinematic ? painted : play;
			pixel.render(ctx.scene, ctx.camera);
		},
		dispose() {
			for (const unsubscribe of off) unsubscribe();
			pixel.dispose();
			portrait?.dispose();
			style.remove();
			delete document.documentElement.dataset.look;
		},
	};
	ctx.debug.expose('lookRender', () => look.render);
	return look;
}
