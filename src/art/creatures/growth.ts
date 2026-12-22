import { OctahedronGeometry } from 'three';
import { spike } from './loft';
import { type Creature, type Point, tapered } from './shapes';

// What grows on the old guardians: the stag's back and the troll's.

export const FERN = 0x3f7a34;
export const FERN_TIP = 0x8cc04a;

/** An arching frond with leaflets down both sides, rooted at `at`. */
export function fern(c: Creature, at: Point, yaw: number, length: number): void {
	const sx = Math.sin(yaw);
	const sz = Math.cos(yaw);
	const p = (t: number): Point => [at[0] + sx * length * t, at[1] + length * (0.95 * t - 0.75 * t * t), at[2] + sz * length * t];
	c.detail(tapered([p(0), p(0.5), p(1)], 0.012, 0.004, 4, 3), { color: FERN });
	for (let i = 1; i <= 5; i++) {
		const t = i / 6;
		for (const s of [-1, 1]) c.detail(...spike(p(t), [sz * s + sx * 0.6, 0.15, -sx * s + sz * 0.6], length * 0.38 * (1.15 - t), 0.03, FERN, FERN_TIP, 0.35));
	}
}

/** A small white flower lying open. */
export function flower(c: Creature, at: Point): void {
	c.detail(new OctahedronGeometry(0.032, 0), { color: 0xf8f4e8, at, scale: [1.3, 0.6, 1.3] });
	c.detail(new OctahedronGeometry(0.015, 0), { color: 0xf0c040, at: [at[0], at[1] + 0.018, at[2]] });
}
