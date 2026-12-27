import { Group, Mesh } from 'three';
import { materials } from '../../../materials';
import { Parts } from '../../parts';
import { board, frond, limb } from '../joinery';
import { fishShape } from './fish';

/** What the wave left on the bank: planks of the wreck, weed, and one fish that didn't make it back. No bigger than a step, so nobody trips on them. */
export function leavings(spots: readonly { x: number; z: number }[], seed: number): Group {
	const p = new Parts(seed);
	const rng = p.rng;
	const WOOD = [0x4a3324, 0x5b402c, 0x644a34];
	for (const { x, z } of spots) {
		const lie = rng.range(-0.5, 0.5);
		for (let i = 0; i < 3; i++) {
			const across = i === 1 ? rng.range(0.7, 1.2) : rng.range(-0.2, 0.2);
			p.add(board(rng, rng.range(0.8, 1.5), 0.06, rng.range(0.16, 0.24), 0.3), {
				color: WOOD[i]!,
				top: i % 2 ? 0x8d7052 : 0x7c6148,
				at: [x + rng.range(-0.35, 0.35), 0.05 + i * 0.05, z + rng.range(-0.2, 0.25)],
				rot: [rng.range(-0.05, 0.05), lie + across, rng.range(-0.07, 0.07)],
			});
		}
		p.add(limb([[x - 0.5, 0.05, z + 0.3], [x - 0.15, 0.22, z + 0.2], [x + 0.25, 0.1, z + 0.34]], 0.06, 0.03, 5, 5), { color: 0x4a3626, top: 0x9a7e5e });
		for (let i = 0; i < 6; i++) {
			const a = rng.range(0, 6.3);
			const [u, v] = [x + rng.range(-0.6, 0.6), z + rng.range(-0.35, 0.4)];
			const [dx, dz] = [Math.cos(a) * 0.3, Math.sin(a) * 0.3];
			p.add(frond([[u, 0.05, v], [u + dx, 0.13, v + dz], [u + dx * 2, 0.04, v + dz * 1.6]], [0.05, 0.07, 0], [-dz, 0, dx], [0, 1, 0]), { color: 0x2c4a26, top: i % 2 ? 0x7f9a3e : 0x5a7c34, tint: 0.15 });
		}
	}
	const group = new Group();
	group.name = 'ebb:leavings';
	group.add(p.build('ebb:leavings:wood', materials.vertex));
	const last = spots[spots.length - 1];
	if (last) {
		const fish = new Mesh(fishShape(), materials.vertex);
		fish.name = 'ebb:leavings:fish';
		fish.scale.setScalar(1.35);
		fish.position.set(last.x + 0.75, 0.08, last.z + 0.35);
		fish.rotation.y = 0.9;
		fish.castShadow = true;
		group.add(fish);
	}
	return group;
}
