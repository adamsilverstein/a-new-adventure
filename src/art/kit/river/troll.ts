import { CylinderGeometry, ConeGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, type Object3D, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../../palette';
import { lumpy, Parts } from '../parts';
import { addClub } from './bridge';
import { RIVER } from './common';

/** The troll's poses, one per beat of its fight and memory (see the brief's tells table). */
export type TrollPose = 'idle' | 'heave' | 'slam' | 'stuck' | 'lob' | 'sweep' | 'sit' | 'fall';
export const TROLL_POSES: readonly TrollPose[] = ['idle', 'heave', 'slam', 'stuck', 'lob', 'sweep', 'sit', 'fall'];

type Joint = 'body' | 'torso' | 'head' | 'armL' | 'armR' | 'club' | 'legL' | 'legR';
type Rot = [number, number, number];

export interface TrollPiece {
	group: Group;
	/** Pivots, each holding one merged mesh (the club sits in the right hand). */
	rig: Record<Joint, Group>;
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

/**
 * Old Tollan, the bridge troll: about 3 m, broad and stooped, mossy grey-green
 * with a big nose, droopy ears, a burlap kilt, a coin pouch and a stone-headed
 * club. Gruff and a bit comic, never monstrous (tone, 04). Feet at the origin,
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
	const fill = (g: Group, p: Parts) => {
		g.add(p.build(`kit:troll:${g.name}`));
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

	// Torso: hips and kilt, pot belly, a great humped back with stones and moss along it.
	const t = new Parts(seed);
	t.add(lumpy(new SphereGeometry(0.5, 8, 5), 0.06, seed), { color: RIVER.trollDark, top: RIVER.troll, at: [0, 0.05, 0], scale: [1.25, 0.8, 1] });
	t.add(new CylinderGeometry(0.58, 0.68, 0.5, 9, 1, true), { color: 0x6a5032, top: RIVER.burlap, at: [0, -0.12, 0], tint: 0.1 });
	for (let i = 0; i < 9; i++) {
		const a = (i / 9) * Math.PI * 2 + 0.2;
		t.add(new ConeGeometry(0.13, 0.22, 3), { color: 0x6a5032, at: [Math.sin(a) * 0.65, -0.42, Math.cos(a) * 0.65], rot: [Math.PI + Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] });
	}
	t.add(new TorusGeometry(0.66, 0.05, 4, 12), { color: RIVER.rope, at: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0] });
	t.add(lumpy(new IcosahedronGeometry(0.2, 1), 0.15, seed + 2), { color: RIVER.burlap, top: 0xd8c8a0, at: [0.5, -0.05, 0.45] });
	t.add(new CylinderGeometry(0.07, 0.07, 0.02, 7), { color: PALETTE.gold, at: [0.52, 0.12, 0.52], rot: [0.6, 0, 0.3] });
	t.add(lumpy(new SphereGeometry(0.6, 8, 6), 0.05, seed + 3), { color: RIVER.trollBelly, top: RIVER.trollLight, at: [0, 0.6, 0.2], scale: [1.05, 1, 0.9] });
	t.add(lumpy(new IcosahedronGeometry(0.7, 1), 0.08, seed + 4), { color: RIVER.trollDark, top: RIVER.troll, at: [0, 0.95, -0.12], scale: [1.3, 0.8, 0.85] });
	for (const sx of [-1, 1]) t.add(lumpy(new SphereGeometry(0.36, 7, 5), 0.08, seed + 5 + sx), { color: RIVER.troll, top: RIVER.trollLight, at: [sx * 0.72, 1.12, 0.1] });
	for (let i = 0; i < 4; i++) {
		t.add(lumpy(new DodecahedronGeometry(0.14 + i * 0.02, 0), 0.25, seed + 10 + i), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [(i % 2 ? 0.12 : -0.1), 0.6 + i * 0.22, -0.78 + i * 0.04] });
	}
	// Moss across the shoulders, with a few white flowers in it.
	for (let i = 0; i < 6; i++) {
		const x = -0.75 + i * 0.3;
		t.add(lumpy(new SphereGeometry(0.22, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 20 + i), { color: PALETTE.leafDark, top: PALETTE.moss, at: [x, 1.28 - Math.abs(x) * 0.12, -0.22], scale: [1.1, 0.5, 1.1] });
	}
	for (let i = 0; i < 4; i++) t.add(new OctahedronGeometry(0.05, 0), { color: 0xf4f0e0, at: [-0.5 + i * 0.35, 1.36 - i * 0.02, -0.12 + (i % 2) * 0.1] });
	fill(torso, t);

	// Head: low-slung, a heavy brow, a long nose, droopy ears, two tusks and a tuft of moss.
	const h = new Parts(seed + 1);
	h.add(lumpy(new IcosahedronGeometry(0.38, 1), 0.08, seed + 30), { color: RIVER.troll, top: RIVER.trollLight, at: [0, 0.22, 0.05], scale: [1.15, 0.95, 1.05] });
	h.add(new CylinderGeometry(0.3, 0.34, 0.24, 7), { color: RIVER.trollDark, top: RIVER.troll, at: [0, 0.02, 0.18], scale: [1.2, 1, 1] });
	h.add(lumpy(new SphereGeometry(0.14, 7, 5), 0.1, seed + 31), { color: RIVER.trollLight, top: 0xb8b890, at: [0, 0.2, 0.5], scale: [0.95, 0.85, 1.6] });
	h.add(new CylinderGeometry(0.05, 0.05, 0.62, 5), { color: RIVER.trollDark, at: [0, 0.37, 0.36], rot: [0, 0, Math.PI / 2], scale: [2.2, 1, 1] });
	for (const sx of [-1, 1]) {
		h.add(new OctahedronGeometry(0.055, 0), { color: 0xfff0c0, at: [sx * 0.15, 0.3, 0.41] });
		h.add(new ConeGeometry(0.13, 0.42, 4), { color: RIVER.troll, top: RIVER.trollLight, at: [sx * 0.46, 0.2, 0.02], rot: [0, 0, -sx * (Math.PI / 2 + 0.45)], scale: [1, 1, 0.45] });
		h.add(new ConeGeometry(0.045, 0.15, 4), { color: 0xf0e8d0, at: [sx * 0.13, 0.16, 0.42], rot: [0.2, 0, -sx * 0.15] });
	}
	h.add(lumpy(new SphereGeometry(0.2, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.25, seed + 32), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0, 0.52, -0.02], scale: [1.3, 0.7, 1.2] });
	h.add(new OctahedronGeometry(0.06, 0), { color: 0xf0d050, at: [0.12, 0.62, 0.05] });
	fill(head, h);
	head.scale.setScalar(1.3);

	// Arms: long, hanging to the knees, with huge forearms and hands.
	for (const [arm, sx] of [
		[armL, 1],
		[armR, -1],
	] as const) {
		const a = new Parts(seed + 2 + sx);
		a.add(lumpy(new CylinderGeometry(0.22, 0.19, 0.72, 7), 0.06, seed + 40), { color: RIVER.troll, top: RIVER.trollLight, at: [0, -0.34, 0] });
		a.add(new SphereGeometry(0.2, 7, 5), { color: RIVER.troll, at: [0, -0.72, 0] });
		a.add(lumpy(new CylinderGeometry(0.25, 0.2, 0.62, 7), 0.06, seed + 41), { color: RIVER.trollDark, top: RIVER.troll, at: [0, -1.04, 0.02] });
		a.add(new TorusGeometry(0.21, 0.04, 4, 10), { color: RIVER.rope, at: [0, -1.28, 0.02], rot: [Math.PI / 2, 0, 0] });
		a.add(lumpy(new IcosahedronGeometry(0.27, 1), 0.1, seed + 42), { color: RIVER.trollDark, top: RIVER.troll, at: [0, -1.46, 0.06], scale: [1, 0.9, 1.1] });
		for (let f = 0; f < 3; f++) a.add(new ConeGeometry(0.08, 0.2, 5), { color: RIVER.trollDark, at: [(f - 1) * 0.11, -1.66, 0.14], rot: [Math.PI - 0.3, 0, 0] });
		a.add(new ConeGeometry(0.08, 0.2, 5), { color: RIVER.trollDark, at: [-sx * 0.2, -1.5, 0.15], rot: [Math.PI / 2, 0, sx * 0.5] });
		fill(arm, a);
	}

	// The club, gripped a little above its butt.
	const c = new Parts(seed + 5);
	addClub(c, [0, -0.3, 0], [0, 0, 0], 1.3);
	fill(club, c);

	// Legs: short and thick, big flat feet with three toes.
	for (const [leg, s] of [
		[legL, 1],
		[legR, -1],
	] as const) {
		const l = new Parts(seed + 6 + s);
		l.add(lumpy(new CylinderGeometry(0.3, 0.26, 0.5, 7), 0.06, seed + 50), { color: RIVER.trollDark, top: RIVER.troll, at: [0, -0.25, 0] });
		l.add(new SphereGeometry(0.24, 7, 5), { color: RIVER.troll, at: [0, -0.55, 0.03] });
		l.add(lumpy(new CylinderGeometry(0.24, 0.2, 0.36, 7), 0.06, seed + 51), { color: RIVER.trollDark, top: RIVER.troll, at: [0, -0.76, 0] });
		l.add(lumpy(new DodecahedronGeometry(0.28, 0), 0.08, seed + 52), { color: RIVER.trollDark, top: RIVER.troll, at: [0, -0.9, 0.14], scale: [1.05, 0.45, 1.45] });
		for (let f = 0; f < 3; f++) l.add(new SphereGeometry(0.08, 6, 4), { color: RIVER.trollDark, at: [(f - 1) * 0.13, -0.94, 0.48] });
		fill(leg, l);
	}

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
	return { group, rig, pose, height: 2.9, meshes };
}

/** The boulder the troll lobs: a rough stone about 0.9 m across. */
export function boulder({ seed = 1 }: { seed?: number } = {}): Group {
	const p = new Parts(seed);
	p.add(lumpy(new DodecahedronGeometry(0.45, 1), 0.18, seed), { color: PALETTE.stoneDark, top: PALETTE.stone });
	p.add(lumpy(new SphereGeometry(0.25, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 1), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0.05, 0.3, 0], scale: [1.2, 0.5, 1] });
	const g = new Group();
	g.name = 'kit:boulder';
	g.add(p.build('kit:boulder:mesh'));
	return g;
}
