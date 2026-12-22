import { type BufferGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, Mesh, type Object3D, SphereGeometry } from 'three';
import { spike } from '../../creatures/loft';
import type { Creature } from '../../creatures/shapes';
import { materials } from '../../materials';
import { PALETTE } from '../../palette';
import { lumpy, Parts } from '../parts';
import { trollArm, trollClub, trollHead, trollLeg, trollTorso } from './troll-parts';

/** The troll's poses, one per beat of its fight and memory (see the brief's tells table). */
export type TrollPose = 'idle' | 'heave' | 'slam' | 'stuck' | 'lob' | 'sweep' | 'sit' | 'fall';
export const TROLL_POSES: readonly TrollPose[] = ['idle', 'heave', 'slam', 'stuck', 'lob', 'sweep', 'sit', 'fall'];

type Joint = 'body' | 'torso' | 'head' | 'armL' | 'armR' | 'club' | 'legL' | 'legR';
type Rot = [number, number, number];

export interface TrollPiece {
	group: Group;
	/** Pivots, each holding one merged mesh (the club sits in the right hand). */
	rig: Record<Joint, Group>;
	/** An outline hull per mesh, drawn round its big shapes only. The caller's to use and dispose, as the meshes' geometry is. */
	outlines: Partial<Record<Joint, BufferGeometry>>;
	/**
	 * Set a pose, `t` of the way from idle (0..1), so a wind-up can ease in:
	 * `pose('heave', tell)`. `sit` and `fall` drop the club beside it.
	 */
	pose(name: TrollPose, t?: number): void;
	/** Top of the head standing, metres. */
	height: number;
	/** Draw calls: one per pivot mesh. */
	meshes: number;
}

/** Joint rotations per pose; joints left out stay at idle. `lift` lowers or raises the body, `lie` tips it over. */
const POSES: Record<TrollPose, { joints: Partial<Record<Joint, Rot>>; lift?: number; drop?: boolean }> = {
	idle: { joints: { torso: [0.15, 0, 0], head: [-0.15, 0, 0], armL: [0.12, 0, 0.1], armR: [0.12, 0, -0.1], club: [2.0, 0, 0] } },
	// Club raised over the head, leaning back: the 1 s slam wind-up.
	heave: { joints: { torso: [-0.15, 0, 0], head: [0.1, 0, 0], armL: [-2.7, 0, -0.25], armR: [-2.7, 0, 0.25], club: [1.6, 0, 0], legL: [-0.15, 0, 0], legR: [0.1, 0, 0] } },
	// Club down on the deck in front.
	slam: { joints: { torso: [0.75, 0, 0], head: [-0.7, 0, 0], armL: [-0.9, 0, -0.2], armR: [-0.9, 0, 0.2], club: [2.4, 0, 0], legL: [-0.35, 0, 0], legR: [0.25, 0, 0] }, lift: -0.12 },
	// Club stuck in the deck, hauling on it: the opening.
	stuck: { joints: { torso: [0.35, 0, 0], head: [-0.1, 0, 0.2], armL: [-0.8, 0, -0.1], armR: [-0.8, 0, 0.1], club: [2.75, 0, 0], legL: [-0.5, 0, 0], legR: [0.4, 0, 0] } },
	// Left hand lifting a boulder overhead, club kept low.
	lob: { joints: { torso: [-0.1, 0.25, 0], head: [0, 0, 0], armL: [-2.9, 0, -0.35], armR: [0.1, 0, -0.15], club: [2.0, 0, 0], legL: [-0.2, 0, 0] } },
	// Club arm wound back and out: the sweep.
	sweep: { joints: { torso: [0.35, -0.7, 0], head: [-0.3, 0.5, 0], armL: [0.2, 0, 0.5], armR: [0.6, 0, -1.2], club: [1.4, 0, 0], legL: [-0.25, 0, 0], legR: [0.25, 0, 0] } },
	// The yield: sat down heavily, legs out, club dropped.
	sit: { joints: { torso: [0.15, 0, 0], head: [0.25, 0, 0], armL: [-0.35, 0, 0.35], armR: [-0.35, 0, -0.35], legL: [-1.45, 0, 0.15], legR: [-1.45, 0, -0.15] }, lift: -0.62, drop: true },
	// Slain: on its back, arms out.
	fall: { joints: { body: [-1.45, 0, 0], head: [0.3, 0.6, 0], armL: [-0.3, 0, 1.1], armR: [-0.3, 0, -1.1], legL: [-0.15, 0, 0.2], legR: [-0.1, 0, -0.2] }, lift: 0.5, drop: true },
};

const HIP_Y = 1.0;
const HEAD_SCALE = 1.3;
/** Metres the outline stands off the body. */
const OUTLINE_WIDTH = 0.045;

/**
 * Old Tollan, the bridge troll: about 3 m, broad and stooped, mossy grey-green
 * with a big nose, droopy ears, a burlap kilt, a string of toll coins and a
 * stone-headed club, all built in troll-parts.ts. Gruff and a bit comic, never monstrous (tone, 04). Feet at the origin,
 * facing +z. Seven merged meshes on a rig of pivots, posed by `pose()`;
 * guardian/ adds its outline, tell ring and flash on top, as for the stag.
 */
export function troll({ seed = 1 }: { seed?: number } = {}): TrollPiece {
	const group = new Group();
	group.name = 'kit:troll';
	const pivot = (name: Joint, parent: Object3D, x: number, y: number, z: number): Group => {
		const g = new Group();
		g.name = name;
		g.position.set(x, y, z);
		parent.add(g);
		return g;
	};
	let meshes = 0;
	const outlines: TrollPiece['outlines'] = {};
	const fill = (g: Group, c: Creature) => {
		const { body: geometry, outline } = c.build(`kit:troll:${g.name}`, OUTLINE_WIDTH / (g.name === 'head' ? HEAD_SCALE : 1));
		const mesh = new Mesh(geometry, materials.vertex);
		mesh.name = `kit:troll:${g.name}`;
		mesh.castShadow = mesh.receiveShadow = true;
		g.add(mesh);
		outlines[g.name as Joint] = outline;
		meshes++;
	};

	const body = pivot('body', group, 0, 0, 0);
	const torso = pivot('torso', body, 0, HIP_Y, 0);
	const head = pivot('head', torso, 0, 1.5, 0.62);
	const armL = pivot('armL', torso, 0.78, 1.12, 0.12);
	const armR = pivot('armR', torso, -0.78, 1.12, 0.12);
	const hand = new Group();
	hand.name = 'hand';
	hand.position.set(0, -1.45, 0.06);
	armR.add(hand);
	const club = pivot('club', hand, 0, 0, 0);
	const legL = pivot('legL', body, 0.36, HIP_Y, 0);
	const legR = pivot('legR', body, -0.36, HIP_Y, 0);

	fill(torso, trollTorso(seed));
	fill(head, trollHead(seed + 1));
	head.scale.setScalar(HEAD_SCALE);
	fill(armL, trollArm(1, seed + 2));
	fill(armR, trollArm(-1, seed + 3));
	fill(club, trollClub(seed + 5));
	fill(legL, trollLeg(1, seed + 6));
	fill(legR, trollLeg(-1, seed + 7));

	const rig: Record<Joint, Group> = { body, torso, head, armL, armR, club, legL, legR };
	const rest = club.parent!;

	const pose = (name: TrollPose, k = 1): void => {
		const idle = POSES.idle;
		const target = POSES[name];
		const u = Math.min(1, Math.max(0, k));
		for (const j of Object.keys(rig) as Joint[]) {
			const a = idle.joints[j] ?? [0, 0, 0];
			const b = target.joints[j] ?? a;
			rig[j].rotation.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
		}
		const lift = (target.lift ?? 0) * u;
		body.position.y = lift;
		// The dropped club lies on the ground at its right side.
		if (target.drop && u > 0.5) {
			if (club.parent !== group) group.add(club);
			club.position.set(-1.25, 0.2, 0.55);
			club.rotation.set(0.15, 0.3, Math.PI / 2);
		} else if (club.parent !== rest) {
			rest.add(club);
			club.position.set(0, 0, 0);
		}
	};
	pose('idle');
	return { group, rig, outlines, pose, height: 2.9, meshes };
}

/** The boulder the troll lobs: a rough stone about 0.9 m across, chipped, cracked and mossy on top. */
export function boulder({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(lumpy(new IcosahedronGeometry(0.42, 1), 0.2, seed), { color: PALETTE.stoneDark, top: 0xb0a598, tint: 0.14 });
	// Slabs split off its sides.
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2 + p.rng.next() * 0.6;
		const y = (p.rng.next() - 0.5) * 0.4;
		p.add(lumpy(new DodecahedronGeometry(0.17 + p.rng.next() * 0.06, 0), 0.22, seed + 3 + i), { color: PALETTE.stoneDark, top: PALETTE.stone, tint: 0.12, at: [Math.sin(a) * 0.28, y, Math.cos(a) * 0.28], rot: [y * 2, a, 0], scale: [1.1, 0.9, 0.7] });
	}
	p.add(lumpy(new SphereGeometry(0.26, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 1), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0.04, 0.3, 0], scale: [1.2, 0.5, 1.05] });
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * Math.PI * 2;
		p.add(...spike([0.04 + Math.sin(a) * 0.25, 0.35, Math.cos(a) * 0.23], [Math.sin(a) * 0.7, -1, Math.cos(a) * 0.7], 0.14 + p.rng.next() * 0.1, 0.06, PALETTE.moss, PALETTE.leafDark, 0.5));
	}
	const g = new Group();
	g.name = 'kit:boulder';
	g.add(p.build('kit:boulder:mesh'));
	return g;
}
