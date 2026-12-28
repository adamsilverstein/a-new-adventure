import type { HeirLook } from '@core/types';
import type { Camera, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { buildHearth, buildTelling, type TellingStage, type TellingPeople, type HearthPeople, type HearthStage } from './hearth';
import { LOOKS, PixelLook } from './pixel-look';
import { buildPortrait, type PortraitStage } from './portrait';

/**
 * The card veil clears over the painted portrait and darkens only under the
 * text at the bottom. Scoped to `data-setpiece='card'` on <html>, which core
 * sets only while the painted card is on screen. The chronicle line fills the
 * 9vh between the name and its own 4vh off the bottom; a taller line (200%
 * text) pushes the name up instead of climbing over it. On a short screen, where
 * hud/ stacks the card in a column (#429), the column sits at the foot the same way.
 * An heir who follows another has the Continue button under the words, its place kept from the start (#667).
 */
const CARD_CSS = `
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) { background: linear-gradient(to bottom, transparent 50%, #0b0a0dd9 80%); align-content: end; padding-block-end: 13vh; }
	[data-setpiece='card'] .hud-chronicle { inset-block-end: 4vh; }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) .hud-chronicle:not([hidden]) { position: static; display: grid; align-content: end; min-block-size: 9vh; margin-block-end: -9vh; }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])) { row-gap: 1.5vh; padding-block-end: 4vh; }
	[data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']):has(> .hud-continue:not([hidden])) .hud-chronicle:not([hidden]) { min-block-size: 0; margin-block-end: 0; }
	[data-setpiece='card'] .hud-card-heir, [data-setpiece='card'] .hud-card-gen { text-shadow: 2px 2px 0 #110d11; }
	@container hud (max-height: 30em) { [data-setpiece='card'] .hud-veil:is([data-mode='card'], [data-mode='prompt']) { justify-content: safe flex-end; } }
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

	const fit = (camera: PerspectiveCamera, aspect: number) => {
		if (camera.aspect === aspect) return;
		camera.aspect = aspect;
		camera.updateProjectionMatrix();
	};

	return {
		card(look, key, aspect) {
			pixel.settings = LOOKS.painted;
			if (!portrait || portraitKey !== key) {
				portrait?.dispose();
				portrait = buildPortrait(look);
				portraitKey = key;
			}
			fit(portrait.camera, aspect);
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
