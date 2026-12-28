import type { HeirLook } from '@core/types';
import type { Camera, Scene, WebGLRenderer } from 'three';
import { buildHearth, buildTelling, type TellingStage, type TellingPeople, type HearthPeople, type HearthStage } from './hearth';
import { LOOKS, PixelLook } from './pixel-look';
import { buildPortrait, CARD_WORDS, type PortraitStage } from './portrait';

/**
 * The words of the card stand in the left part of the screen, off the heir, who has the right (`CARD_WORDS`, #800).
 * It darkens only behind them. Scoped to `data-setpiece='card'` on <html>, which core sets only while the painted card
 * is on screen. The words sit low, clear of the castle, and climb as they grow. An heir who follows another has the
 * Continue button under the words, its place kept from the start (#667).
 */
const CARD_CSS = `
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) {
		padding-inline: max(var(--safe-left), 3vw) ${100 - CARD_WORDS * 100}vw;
		padding-block: max(var(--safe-top), 2vh) 12vh;
		align-content: end;
		background: radial-gradient(ellipse 52% 78% at 22% 82%, #0b0a0de0 35%, transparent), linear-gradient(to bottom, transparent 60%, #0b0a0d99);
	}
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) .hud-chronicle:not([hidden]) { position: static; inline-size: auto; max-inline-size: 100%; }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])) { row-gap: 1.5vh; padding-block-end: 9vh; }
	[data-setpiece='card'] .hud-card-heir { font-size: 5em; }
	/* The card says whose turn it is; the hearts and the coins are for play. */
	[data-setpiece='card'] :is(.hud-tl, .hud-tr) { visibility: hidden; }
	[data-setpiece='card'] .hud-card-heir, [data-setpiece='card'] .hud-card-gen { text-shadow: 2px 2px 0 #110d11; }
	@container hud (max-height: 30em) {
		[data-setpiece='card'] .hud-card-heir { font-size: 3em; }
		[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])) { padding-block-end: 5vh; }
		[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) { justify-content: safe flex-end; background: linear-gradient(to right, #0b0a0de0 ${CARD_WORDS * 55}%, transparent ${CARD_WORDS * 108}%); }
	}
	/* hud/ measures the card (fitCard) and sets data-room where it is too tall. The space goes first, */
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):where([data-room]), [data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])):where([data-room]) { gap: 0.4em; padding-block: max(var(--safe-top), 2px) max(var(--safe-bottom), 2px); }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):where([data-room]) .hud-chronicle:not([hidden]) { line-height: 1.25; padding-inline: 0; }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):where([data-room]) .hud-continue { margin-block-start: calc(0.45em + 6px); }
	[data-setpiece='card'] .hud-veil:where([data-room]) .hud-card-heir { font-size: 2.4em; }
	/* and last, after the river's mark, the picture: the words take most of its width. */
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):where([data-room='wide']), [data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])):where([data-room='wide']) { padding-inline-end: max(var(--safe-right), 3vw); background: linear-gradient(to right, #0b0a0de0 60%, #0b0a0d99); }
	/* The smallest phones at 200% text: the line keeps 150% of its usual size there, and it and the button fit the column. */
	@container hud (max-height: 14em) {
		[data-setpiece='card'] .hud-card-heir { font-size: 1.8em; }
		[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) .hud-chronicle:not([hidden]) { font-size: 0.79em; line-height: 1.25; padding-inline: 0; }
		[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) .hud-continue { font-size: 0.79em; padding-inline: 0.8em; }
	}
`;

/** Draws the painted set pieces (D41, option A): the generation card portrait and the chest close-up. */
export interface SetPiecePainter {
	/** The new heir's painted portrait, at `aspect`. Rebuilt when `key` (the generation) changes. */
	card(look: HeirLook, key: number, aspect: number): void;
	/** The old heir's last evening by the fire (#589), `share` of the way through, 0 to 1. Rebuilt when `people` is another object. */
	hearth(people: HearthPeople, share: number, aspect: number): void;
	/** The family told of the river seal (#803), `seconds` in. */
	telling(people: TellingPeople, seconds: number, aspect: number): void;
	/** The game's own frame through the painted palette. */
	scene(scene: Scene, camera: Camera): void;
	dispose(): void;
}

export function createSetPiecePainter(renderer: WebGLRenderer): SetPiecePainter {
	const pixel = new PixelLook(renderer, LOOKS.painted);
	let portrait: PortraitStage | null = null;
	let hearth: HearthStage | null = null;
	let hearthPeople: HearthPeople | null = null;
	let telling: TellingStage | null = null;
	let tellingPeople: TellingPeople | null = null;
	let portraitKey = Number.NaN;
	const style = document.createElement('style');
	style.textContent = CARD_CSS;
	document.head.appendChild(style);

	return {
		card(look, key, aspect) {
			pixel.settings = LOOKS.painted;
			if (!portrait || portraitKey !== key) {
				portrait?.dispose();
				portrait = buildPortrait(look);
				portraitKey = key;
			}
			portrait.fit(aspect);
			pixel.render(portrait.scene, portrait.camera);
		},
		hearth(people, share, aspect) {
			pixel.settings = LOOKS.painted;
			if (!hearth || hearthPeople !== people) {
				hearth?.dispose();
				hearth = buildHearth(people);
				hearthPeople = people;
			}
			hearth.pose(share, aspect);
			pixel.render(hearth.scene, hearth.camera);
		},
		telling(people, seconds, aspect) {
			pixel.settings = LOOKS.painted;
			if (!telling || tellingPeople !== people) {
				telling?.dispose();
				telling = buildTelling(people);
				tellingPeople = people;
			}
			telling.pose(seconds, aspect);
			pixel.render(telling.scene, telling.camera);
		},
		scene(scene, camera) {
			pixel.settings = LOOKS.chest;
			pixel.render(scene, camera);
		},
		dispose() {
			pixel.dispose();
			portrait?.dispose();
			hearth?.dispose();
			telling?.dispose();
			style.remove();
		},
	};
}
