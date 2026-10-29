/**
 * Heir feel constants. Seconds, metres, metres per second. Live-tunable with
 * `__game.do('tunePlayer', { dashSpeed: 22 })` while playtesting.
 */
export const DEFAULT_TUNING = {
	/** Top run speed. */
	runSpeed: 7,
	/** Exponential approach rate to the target velocity; 25 reaches 63% in 40 ms. */
	runResponse: 25,
	/** Run speed multiplier while an attack recovers. */
	attackMoveScale: 0.35,

	dashSpeed: 21,
	dashTime: 0.16,
	/** After a dash ends, before the next may start. */
	dashCooldown: 0.12,
	/** Exit speed as a share of run speed, so a dash flows straight into running. */
	dashExitScale: 1,

	/** A press this early still fires when the action becomes available. */
	buffer: 0.2,

	/** Distance from the heir's centre to the centre of the hit circle. */
	attackReach: 0.85,
	/** Recovery for combo hits 1, 2 and 3. */
	attackRecovery: [0.18, 0.18, 0.3],
	attackRadius: [1, 1, 1.3],
	attackDamage: [1, 1, 2],
	attackKnockback: [6, 6, 10],
	/** Forward step on each swing, so chains carry the heir into the next target. */
	attackLunge: [3, 3, 5],
	/** Next press within this window after a swing continues the combo. */
	comboWindow: 0.45,

	/** Attacking mid-dash: one bigger hit that ends the dash. */
	dashStrikeRadius: 1.4,
	dashStrikeDamage: 2,
	dashStrikeKnockback: 12,
	dashStrikeRecovery: 0.22,

	/** Founder's gauntlets (inherited item): finisher and dash strike radius multiplier and extra damage. */
	heavyRadiusScale: 1.5,
	heavyDamageBonus: 1,

	/** Knockback velocity decay rate. */
	knockbackDecay: 10,
};

export type Tuning = typeof DEFAULT_TUNING;
