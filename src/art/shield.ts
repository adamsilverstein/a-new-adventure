import type { GiftTier } from '@core/kingdom';
import { BoxGeometry, CylinderGeometry, type Mesh, SphereGeometry, TorusGeometry } from 'three';
import { Parts } from './kit/parts';
import { PALETTE } from './palette';

export const SHIELD_R = 0.27;

const WOOD: Record<GiftTier, readonly [number, number]> = { 1: [PALETTE.timberDark, PALETTE.timber], 2: [PALETTE.timber, 0x9a6238], 3: [0x7c1f1f, PALETTE.family] };

/**
 * The shield an old heir makes for the next one (#589): a round of planks, facing +Z, its middle at the origin.
 * 1 is bare planks bound with rope, 2 has an iron rim and boss, 3 is painted in the family's red and gold.
 * Each blow it has turned leaves a split in the face, so what is left of it reads on the heir's arm.
 */
export function buildShield(tier: GiftTier, spent = 0): Mesh {
	const p = new Parts(40 + tier);
	const [dark, light] = WOOD[tier];
	// Planks side by side, each cut to the round.
	const planks = 5;
	const w = (SHIELD_R * 2) / planks;
	for (let i = 0; i < planks; i++) {
		const x = -SHIELD_R + w * (i + 0.5);
		const h = 2 * Math.sqrt(Math.max(0.0036, SHIELD_R ** 2 - (Math.abs(x) + w * 0.2) ** 2));
		p.add(new BoxGeometry(w * 0.94, h, 0.028), { color: i % 2 ? dark : light, top: light, tint: 0.12, at: [x, 0, 0] });
	}
	const rim = tier === 1 ? PALETTE.straw : tier === 2 ? PALETTE.iron : PALETTE.familyGold;
	p.add(new TorusGeometry(SHIELD_R, tier === 1 ? 0.017 : 0.022, 5, 20), { color: rim, top: rim, tint: tier === 1 ? 0.25 : 0.08 });
	if (tier === 1) p.add(new CylinderGeometry(0.055, 0.065, 0.035, 7), { color: PALETTE.timberDark, top: PALETTE.bark, at: [0, 0, 0.026], rot: [Math.PI / 2, 0, 0] });
	else p.add(new SphereGeometry(0.075, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), { color: tier === 2 ? PALETTE.iron : PALETTE.gold, top: tier === 2 ? 0x8a8688 : 0xf0d080, at: [0, 0, 0.012], rot: [Math.PI / 2, 0, 0], scale: [1, 0.75, 1] });
	if (tier === 3) for (const [bw, bh] of [[SHIELD_R * 1.9, 0.045], [0.045, SHIELD_R * 1.9]] as const) p.add(new BoxGeometry(bw, bh, 0.008), { color: PALETTE.familyGold, at: [0, 0, 0.018] });
	// Straps at the back.
	p.add(new BoxGeometry(0.05, 0.2, 0.02), { color: 0x4a2c1a, at: [0, 0, -0.03] });
	for (let i = 0; i < Math.min(spent, 2); i++) {
		const side = i ? -1 : 1;
		p.add(new BoxGeometry(0.022, SHIELD_R * 1.05, 0.034), { color: 0x120a08, at: [side * 0.12, side * 0.1, 0.002], rot: [0, 0, side * 0.32] });
		p.add(new BoxGeometry(0.014, SHIELD_R * 0.5, 0.034), { color: 0x120a08, at: [side * 0.06, side * 0.05, 0.003], rot: [0, 0, side * -0.75] });
	}
	return p.build(`shield-${tier}`);
}

/** Where it sits on the left forearm, in that bone's space, facing out from the body. */
export function strapToArm(shield: Mesh): Mesh {
	shield.position.set(0.075, -0.13, 0.02);
	shield.rotation.set(0, Math.PI / 2, 0);
	return shield;
}
