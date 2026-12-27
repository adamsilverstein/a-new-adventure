import { withAir } from '@art/look/atmosphere';
import { Group, Mesh, type MeshStandardMaterial } from 'three';
import type * as RiverKit from '@art/kit/river/index';
import { type Side, trollFallAt } from './fall';
import type { TrollState } from './troll';
import { createLids, lidGeometry, type LidShape } from './lids';
import { OUTLINE, ease, type TrollBody } from './troll-body';

// The river kit's troll as guardian/ wears it. Loaded with the kit's chunk (troll-body.ts
// `loadTrollKit`), never imported statically, so none of it is in the first load.

type Module = typeof RiverKit;

/** Which kit pose a state holds, how far into it, and how fast it gets there. */
export function kitPose(state: TrollState, tell: number | null): { name: RiverKit.TrollPose; t: number; rate: number } {
	// Wind-ups reach their pose early in the tell and hold it, so the pose reads before the blow.
	const wind = Math.min(1, (tell ?? 1) * 2.5);
	switch (state) {
		case 'slam-tell':
			return { name: 'heave', t: wind, rate: 12 };
		case 'slam':
			return { name: 'slam', t: 1, rate: 30 };
		case 'recover':
			return { name: 'slam', t: 1, rate: 9 };
		case 'stuck':
			return { name: 'stuck', t: 1, rate: 9 };
		case 'lob-tell':
			return { name: 'lob', t: wind, rate: 12 };
		case 'lob-recover':
			return { name: 'slam', t: 0.35, rate: 12 };
		case 'sweep-tell':
			return { name: 'sweep', t: wind, rate: 14 };
		case 'sweep':
			return { name: 'sweep', t: 1, rate: 30 };
		case 'stagger':
			return { name: 'heave', t: 0.2, rate: 14 };
		case 'kneel':
			return { name: 'sit', t: 1, rate: 5 };
		case 'fallen':
			return { name: 'fall', t: 1, rate: 4 };
		default:
			return { name: 'idle', t: 1, rate: 8 };
	}
}

/** Its head once it lies: rolled to one side, and sunk back between the shoulders it stooped out of. */
const HEAD_LIES = { turn: [-0.2, 1.05, 0.1], at: [0.12, 1.62, 0.02] } as const;

/** Over the whole socket. */
const LIDS: LidShape = { at: [0.189, 0.328, 0.362], size: [0.112, 0.095, 0.092], color: 0x3e4a34, top: 0x6e7e5c };

export function kitBody(module: Module): TrollBody {
	const piece = module.riverKit.troll();
	const root = new Group();
	root.name = 'guardian:troll:kit';
	root.add(piece.group);
	const meshes: Mesh[] = [];
	piece.group.traverse((o) => void (o instanceof Mesh && meshes.push(o)));
	// Its own copy of the shared vertex material, so the tell and the flash tint only the troll.
	const skin = withAir((meshes[0]!.material as MeshStandardMaterial).clone(), 'figure');
	const hulls: Mesh[] = [];
	for (const m of meshes) m.material = skin;
	for (const [joint, geometry] of Object.entries(piece.outlines)) {
		const o = new Mesh(geometry, OUTLINE);
		o.name = 'guardian:troll:outline';
		// After every body, so on a faded guardian it stays a rim and doesn't show through.
		o.renderOrder = 1;
		o.userData.cutawayRim = true;
		piece.rig[joint as keyof typeof piece.rig].add(o);
		hulls.push(o);
	}
	// In front of the heir it fades as one: a faded torso inside a solid arm or outline would still hide them.
	root.userData.cutawayWhole = true;
	const stone = module.riverKit.boulder();
	stone.scale.setScalar(0.9);
	stone.position.set(0, -1.85, 0.1);
	stone.visible = false;
	piece.rig.armL.add(stone);

	const lidGeo = lidGeometry(LIDS);
	const lids = createLids(piece.rig.head, lidGeo, LIDS, skin);

	type Joint = keyof typeof piece.rig;
	const joints = Object.keys(piece.rig) as Joint[];
	const now = new Map<Joint, [number, number, number]>(joints.map((j) => [j, [piece.rig[j].rotation.x, piece.rig[j].rotation.y, piece.rig[j].rotation.z]]));
	let lift = 0;

	const stoops = piece.rig.head.position.clone();
	const lies = stoops.clone().set(...HEAD_LIES.at);

	/** Over from sitting: timed to the fall, and not eased. */
	function goDown(t: number, side: Side): void {
		const { slump, over, arms, head, lids: shut } = trollFallAt(t);
		lids.shut(shut);
		piece.pose('sit');
		const sat = new Map(joints.map((j) => [j, piece.rig[j].rotation.toArray().slice(0, 3) as number[]]));
		const low = piece.rig.body.position.y;
		piece.pose('fall');
		for (const j of joints) {
			const r = piece.rig[j].rotation;
			const u = j === 'armL' || j === 'armR' ? arms : j === 'head' ? head : over;
			if (j === 'club') continue;
			const a = sat.get(j)!;
			if (j === 'head') r.set(HEAD_LIES.turn[0], HEAD_LIES.turn[1] * side, HEAD_LIES.turn[2] * side);
			r.set(a[0]! + (r.x - a[0]!) * u, a[1]! + (r.y - a[1]!) * u, a[2]! + (r.z - a[2]!) * u);
		}
		piece.rig.body.position.y = low + (piece.rig.body.position.y - low) * over;
		lies.x = HEAD_LIES.at[0] * side;
		piece.rig.head.position.copy(stoops).lerp(lies, 0.35 * Math.max(0, over) + 0.65 * head);
		piece.rig.torso.rotation.x += 0.35 * slump;
		piece.rig.head.rotation.x += 0.45 * slump;
		// They trail behind as it goes, then drop.
		const trail = Math.max(0, over) * (1 - arms);
		piece.rig.armL.rotation.x -= 1.5 * trail;
		piece.rig.armR.rotation.x -= 1.5 * trail;
		stone.visible = false;
	}

	return {
		root,
		pose({ realDt, clock, state, tell, speed, reach, fallen, side = 1 }) {
			if (fallen !== undefined) return goDown(fallen, side);
			const { name, t, rate } = kitPose(state, tell);
			// The kit writes the pose's target; the rig then eases towards it from where it was.
			piece.pose(name, t);
			const { torso, head, armL, armR } = piece.rig;
			if (state === 'sweep') {
				// The swing through: the club arm comes round from where the wind-up held it.
				torso.rotation.y = 0.7;
				head.rotation.y = -0.3;
				armR.rotation.z = 0.5;
			} else if (state === 'stuck') {
				// Hauling on the club wedged in the boards.
				torso.rotation.x += Math.sin(clock * 9) * 0.05;
				armR.rotation.x += Math.sin(clock * 9) * 0.04;
			}
			if (reach > 0) {
				armL.rotation.set(armL.rotation.x + (-1.3 - armL.rotation.x) * reach, 0, armL.rotation.z + (-0.12 - armL.rotation.z) * reach);
				torso.rotation.x += 0.18 * reach;
				head.rotation.x += 0.12 * reach;
			}
			for (const j of joints) {
				const r = piece.rig[j].rotation;
				const c = now.get(j)!;
				c[0] = ease(c[0], r.x, rate, realDt);
				c[1] = ease(c[1], r.y, rate, realDt);
				c[2] = ease(c[2], r.z, rate, realDt);
				r.set(c[0], c[1], c[2]);
			}
			lift = ease(lift, piece.rig.body.position.y, rate, realDt);
			piece.rig.body.position.y = lift;
			// A lumbering walk, laid over whatever the legs hold.
			if (speed > 0.2 && state !== 'kneel' && state !== 'fallen') {
				const stride = Math.sin(clock * 5) * 0.32;
				piece.rig.legL.rotation.x += stride;
				piece.rig.legR.rotation.x -= stride;
				piece.rig.body.position.y += Math.abs(Math.cos(clock * 5)) * 0.05;
			}
			stone.visible = state === 'lob-tell';
		},
		tint(hex, intensity) {
			skin.emissive.setHex(intensity > 0 ? hex : 0x000000);
			// The whole body shares this skin (the stand-in tints only its hide), so it takes less.
			skin.emissiveIntensity = intensity * 0.55;
		},
		outline(visible) {
			for (const o of hulls) o.visible = visible;
		},
		hand: (out) => piece.rig.armL.localToWorld(out.set(0, -1.75, 0.28)),
		boulder: () => module.riverKit.boulder(),
		dispose() {
			skin.dispose();
			lidGeo.dispose();
			for (const o of hulls) o.geometry.dispose();
			// The troll is built fresh each call (not cached), so its geometry is ours; the boulder's is the cache's.
			for (const m of meshes) m.geometry.dispose();
		},
	};
}
