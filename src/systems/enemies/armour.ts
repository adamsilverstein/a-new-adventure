import type { Brain } from './ai';

/**
 * Armour a dash strike breaks open (the tank, #570). While it is on, other hits cost a sliver and
 * change nothing. Knocked off, the enemy is helpless until it hauls the armour back on, sooner if it
 * is hurt enough. Then it holds the armour shut until it has answered with an attack or `steady` runs
 * out, the same rule as every enemy's shrug, so dash strikes can't be mashed either.
 */
const breaks = (b: Brain, dashStrike: boolean): boolean => b.armoured && dashStrike && b.steady <= 0 && b.state !== 'dead';

/** What a hit of `amount` costs it. Ask before `strikeArmour`, which may knock the armour off. */
export function soak(b: Brain, amount: number, dashStrike: boolean): number {
	return b.armoured && !breaks(b, dashStrike) ? amount * b.tuning.armour!.chip : amount;
}

/** A hit that cost `amount` landed on an enemy with armour, on or off. */
export function strikeArmour(b: Brain, amount: number, dashStrike: boolean): 'shrugged' | 'broke' | 'open' {
	const a = b.tuning.armour!;
	b.calm = 0;
	if (!b.armoured) {
		b.nerve -= amount;
		if (b.nerve <= 0) b.timer = Math.min(b.timer, a.close);
		return 'open';
	}
	if (!breaks(b, dashStrike)) {
		// A spell from out of its sight gets it up, or it would be killed asleep.
		if (b.state === 'idle') b.state = 'chase';
		else if (b.state === 'spawning') b.roused = true;
		return 'shrugged';
	}
	b.armoured = false;
	b.breaks++;
	b.nerve = a.nerve;
	b.state = 'open';
	b.timer = a.open;
	return 'broke';
}
