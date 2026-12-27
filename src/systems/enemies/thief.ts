import { labelSprite } from '@art/caption';
import type { Grudge } from '@core/kingdom';
import { t } from '@core/strings';
import type { Group, Sprite } from 'three';

/** How near the heir comes before the name shows, metres, and how long it takes to come and go. */
const NEAR = 9;
const FADE = 0.25;
const HEIGHT = { rusher: 2.4, caster: 3 } as const;

export const THIEF_STRINGS: Record<string, string> = {
	'thief.cape': "It has {heir}'s cape",
};

/**
 * The name over the enemy that has a fallen heir's cape (#638). It goes for good at the first wind-up or the first
 * blow, so nothing hangs over the fight.
 */
export class ThiefName {
	private readonly sprite: Sprite | null;
	private over = false;

	constructor(grudge: Pick<Grudge, 'name' | 'heirName' | 'kind'>, body: Group) {
		this.sprite = labelSprite([grudge.name, t('thief.cape', { heir: grudge.heirName })]);
		if (!this.sprite) return;
		this.sprite.name = 'enemy:thief-name';
		// Bigger than a pile's caption: it is read in passing, on a phone too.
		this.sprite.scale.multiplyScalar(1.5);
		this.sprite.position.y = HEIGHT[grudge.kind];
		this.sprite.material.opacity = 0;
		this.sprite.visible = false;
		body.add(this.sprite);
	}

	/** The fight has started. */
	hide(): void {
		this.over = true;
	}

	/** `away`: metres to the heir, or null when there is none to read it. */
	frame(realDt: number, away: number | null): void {
		if (!this.sprite) return;
		const { material } = this.sprite;
		const shown = !this.over && away !== null && away < NEAR;
		material.opacity = Math.min(1, Math.max(0, material.opacity + (shown ? realDt : -realDt) / FADE));
		this.sprite.visible = material.opacity > 0;
	}

	dispose(): void {
		if (!this.sprite) return;
		this.sprite.removeFromParent();
		this.sprite.material.map?.dispose();
		this.sprite.material.dispose();
	}
}
