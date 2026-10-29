import type { GameContext, GameSystem } from '@core/context';
import { t } from '@core/strings';

/**
 * hud/ (#8): hearts, loot pouch, generation number, generation card. DOM overlay.
 * STUB: plain text line and a 3 s generation card.
 */
export function createHudSystem(): GameSystem {
	let ctx: GameContext;
	const root = document.createElement('div');
	root.id = 'hud';
	root.setAttribute('aria-live', 'polite');
	root.style.cssText = 'position:absolute;top:12px;left:12px;font-size:1.1em;text-shadow:0 1px 2px #000;pointer-events:none';
	const card = document.createElement('div');
	card.id = 'generation-card';
	card.style.cssText = 'position:absolute;inset:0;display:none;place-items:center;font-size:2em;background:#000a;pointer-events:none';
	let cardUntil = 0;
	let last = '';

	return {
		id: 'hud',
		init(c) {
			ctx = c;
			c.overlay.append(root, card);
			c.bus.on('generation:started', ({ generation, heirName }) => {
				if (c.options.skipIntro) {
					c.bus.emit('intro:finished', { generation });
					return;
				}
				card.textContent = t('generation.card', { generation, heir: heirName });
				card.style.display = 'grid';
				cardUntil = performance.now() + 3000;
			});
		},
		frame() {
			if (cardUntil && performance.now() >= cardUntil) {
				cardUntil = 0;
				card.style.display = 'none';
				ctx.bus.emit('intro:finished', { generation: ctx.kingdom.get().generation });
			}
			const { hearts, maxHearts, pouch } = ctx.run;
			const text = `${'♥'.repeat(Math.ceil(hearts))}${'♡'.repeat(Math.max(0, maxHearts - Math.ceil(hearts)))}  ·  ${pouch} coins  ·  Gen ${ctx.kingdom.get().generation}`;
			if (text !== last) root.textContent = last = text;
		},
		dispose() {
			root.remove();
			card.remove();
		},
	};
}
