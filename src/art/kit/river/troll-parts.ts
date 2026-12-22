import { BoxGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, OctahedronGeometry, SphereGeometry, TorusGeometry } from 'three';
import { fern, flower } from '../../creatures/growth';
import { loft, spike } from '../../creatures/loft';
import { bell, Creature, folded, type Point, tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import { lumpy } from '../parts';
import { RIVER } from './common';

// Old Tollan's body, one Creature per pivot of the rig in troll.ts, each in its joint's own frame.

const HIDE = RIVER.trollDark;
const HIDE_TOP = RIVER.trollLight;
const WART = 0x59664a;
const NOSE = 0xa88c70;
const NOSE_TOP = 0xc8a888;
const NAIL = 0x4a3c2c;
const TUSK = 0xc8b088;
const TUSK_TIP = 0xf8f0d8;
const SHADE = 0x161a12;
const EYE = 0xffe08a;
const CLOTH = 0x6a5032;
const STRAP = 0x5a3c28;
const STRAP_TOP = 0x7c5638;

const KILT: [number, number][] = [[0.76, -0.5], [0.71, -0.22], [0.64, 0.16]];

/** Kilt, belly, chest and the great humped back, a riverbank in itself: stones, moss, reeds and somebody's nest. */
export function trollTorso(seed: number): Creature {
	const c = new Creature(seed);
	const rng = c.rng;
	// Laid along +z and stood up, so "up" is his back and "down" his front.
	const trunk = loft([[-0.12, 0, 0.52, 0.44, 0.46], [0.16, -0.04, 0.68, 0.48, 0.6], [0.5, -0.06, 0.78, 0.54, 0.68], [0.84, 0.06, 0.86, 0.66, 0.62], [1.12, 0.12, 0.84, 0.64, 0.54], [1.36, 0.08, 0.62, 0.48, 0.44], [1.54, 0, 0.3, 0.28, 0.26]], 12).rotateX(-Math.PI / 2);
	c.mass(lumpy(trunk, 0.05, seed), { color: HIDE, top: HIDE_TOP });
	// Pot belly, creased under the chest, with a navel.
	c.detail(lumpy(new SphereGeometry(0.6, 10, 7), 0.03, seed + 3), { color: RIVER.trollBelly, top: 0xc8c098, at: [0, 0.5, 0.17], scale: [1.02, 0.86, 1] });
	for (const [y, w, z] of [[0.36, 0.4, 0.72], [0.66, 0.42, 0.715]] as const) c.detail(tapered([[-w, y + 0.07, z - 0.13], [0, y, z + 0.035], [w, y + 0.07, z - 0.13]], 0.022, 0.022, 6, 4), { color: 0x86805e });
	c.detail(new OctahedronGeometry(0.045, 0), { color: 0x5e5a40, at: [0, 0.5, 0.775], scale: [1, 1.3, 0.5] });
	for (const s of [-1, 1]) {
		c.detail(lumpy(new OctahedronGeometry(0.34, 1), 0.05, seed + 5), { color: RIVER.troll, top: HIDE_TOP, at: [s * 0.29, 0.98, 0.42], rot: [0.3, 0, -s * 0.15], scale: [1.05, 0.72, 0.6] });
		c.mass(lumpy(new IcosahedronGeometry(0.37, 1), 0.08, seed + 6 + s), { color: RIVER.troll, top: HIDE_TOP, at: [s * 0.74, 1.14, 0.08], scale: [1, 0.95, 1] });
		// Warts down his sides. The lowest is where he narrows towards the back, so it follows him in.
		for (let i = 0; i < 3; i++) {
			const r = 0.04 + rng.next() * 0.025;
			const out = 0.72 + rng.next() * 0.06;
			const z = -0.05 - rng.next() * 0.25;
			c.detail(new IcosahedronGeometry(r, 0), { color: WART, top: HIDE_TOP, at: [s * (i ? out : 0.72 * Math.sqrt(1 - ((z - 0.05) / 0.54) ** 2)), 0.45 + i * 0.2, z] });
		}
	}

	// Burlap kilt in folds to a torn hem, a darker one beneath, two rough patches.
	c.silhouette(bell([[0.76, -0.34], [0.71, -0.16], [0.65, 0.16]], 0.05, 0.3));
	c.detail(folded(KILT, 9, 0.09, 0.13), { color: CLOTH, top: RIVER.burlap, tint: 0.1 });
	c.detail(folded([[0.66, -0.52], [0.6, 0.0]], 9, 0.06, 0.05), { color: 0x35281c });
	for (const [a, y, tone] of [[0.55, -0.18, 0x8a4a34], [-0.75, -0.24, 0xb89a68], [2.7, -0.2, 0x6e6a4a]] as const) {
		c.detail(new BoxGeometry(0.22, 0.2, 0.03), { color: tone, at: [Math.sin(a) * 0.755, y, Math.cos(a) * 0.755], rot: [-0.18, a, 0.12] });
		for (let i = 0; i < 3; i++) c.detail(new BoxGeometry(0.018, 0.06, 0.02), { color: RIVER.rope, at: [Math.sin(a + (i - 1) * 0.11) * 0.775, y + 0.1, Math.cos(a + (i - 1) * 0.11) * 0.775], rot: [-0.18, a, 0.12] });
	}
	// Two turns of rope for a belt, knotted in front, with the tolls he has taken strung from it.
	for (const y of [0.12, 0.2]) c.detail(new TorusGeometry(0.675, 0.047, 4, 15), { color: RIVER.rope, top: 0xe0cc98, at: [0, y, 0.02], rot: [Math.PI / 2 + 0.03, 0, 0], tint: 0.12 });
	c.detail(lumpy(new IcosahedronGeometry(0.1, 0), 0.1, seed), { color: RIVER.rope, at: [-0.16, 0.14, 0.7] });
	for (const [x, l] of [[-0.2, 0.36], [-0.11, 0.26]] as const) c.detail(tapered([[x, 0.12, 0.72], [x - 0.02, 0.12 - l / 2, 0.8], [x, 0.12 - l, 0.8]], 0.026, 0.03, 3, 5), { color: RIVER.rope });
	for (let i = 0; i < 6; i++) {
		const a = 0.12 + i * 0.13;
		c.detail(new CylinderGeometry(0.075, 0.075, 0.022, 7), { color: PALETTE.gold, top: 0xf4d070, at: [Math.sin(a) * 0.76, 0.05 - Math.sin((i / 5) * Math.PI) * 0.1, Math.cos(a) * 0.76], rot: [Math.PI / 2 - 0.1, 0, -a] });
	}
	// The pouch at his hip, drawn shut.
	c.detail(lumpy(new OctahedronGeometry(0.2, 1), 0.08, seed + 2), { color: STRAP, top: STRAP_TOP, at: [0.68, -0.08, 0.32], scale: [0.9, 1.1, 0.9] });
	c.detail(new CylinderGeometry(0.11, 0.05, 0.1, 6), { color: STRAP_TOP, at: [0.665, 0.15, 0.31] });
	c.detail(new TorusGeometry(0.066, 0.022, 3, 7), { color: RIVER.rope, at: [0.665, 0.105, 0.31], rot: [Math.PI / 2, 0, 0] });

	// Stones along his spine like a ruined wall, mossed at the joints. All that grows on
	// his back and head stays low and forward, or it reaches under his speech bubble at the toll post.
	for (let i = 0; i < 6; i++) {
		const y = 0.3 + i * 0.15;
		const z = [-0.55, -0.63, -0.69, -0.71, -0.68, -0.6][i]!;
		const r = 0.13 + Math.sin(((i + 1) / 7) * Math.PI) * 0.1;
		c.detail(lumpy(new DodecahedronGeometry(r, 0), 0.22, seed + 10 + i), { color: PALETTE.stoneDark, top: 0xb4a89a, tint: 0.12, at: [i % 2 ? 0.07 : -0.07, y, z], rot: [0.5, i, 0.2], scale: [1.15, 1.2, 0.85] });
		if (i % 2) c.detail(lumpy(new DodecahedronGeometry(r * 0.6, 0), 0.25, seed + 30 + i), { color: PALETTE.stoneDark, top: PALETTE.stone, tint: 0.12, at: [(i % 2 ? -1 : 1) * 0.24, y + 0.04, z + 0.06], rot: [0.3, i * 2, 0] });
	}
	// A mantle of moss over the shoulders, hanging in tongues before and behind.
	for (let i = 0; i < 7; i++) {
		const x = -0.84 + i * 0.28;
		const y = 1.4 - Math.abs(x) * 0.2;
		c.detail(lumpy(new SphereGeometry(0.25, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.18, seed + 20 + i), { color: PALETTE.leafDark, top: i % 2 ? PALETTE.moss : 0x84ac44, at: [x, y - 0.03, -0.22], scale: [1.05, 0.62, 1.34] });
		for (let k = 0; k < 3; k++) {
			const dx = (k - 1) * 0.09;
			c.detail(...spike([x + dx, y - 0.07, -0.52], [x * 0.2, -1, -0.45], 0.26 + rng.next() * 0.16, 0.075, PALETTE.moss, PALETTE.leafDark, 0.5));
			if (Math.abs(x) > 0.3) c.detail(...spike([x + dx, y - 0.02, 0.1], [x * 0.2, -1, 0.75], 0.2 + rng.next() * 0.12, 0.07, PALETTE.moss, PALETTE.leafDark, 0.5));
		}
	}
	// The outline goes round the moss as one bolster, not round each clump.
	c.silhouette(loft([[-1.06, 1.18, 0.12, 0.1, 0.06], [-0.86, 1.2, 0.25, 0.17, 0.08], [-0.4, 1.28, 0.31, 0.2, 0.2], [0, 1.34, 0.31, 0.19, 0.2], [0.4, 1.28, 0.31, 0.2, 0.2], [0.86, 1.2, 0.25, 0.17, 0.08], [1.06, 1.18, 0.12, 0.1, 0.06]], 8).rotateY(Math.PI / 2).translate(0, 0, -0.21));
	for (const [x, z, yaw] of [[-0.72, -0.05, -1.3], [-0.45, -0.2, -2], [0.4, -0.3, 2.6]] as const) fern(c, [x, 1.36, z], yaw, 0.36);
	for (const [x, z] of [[-0.55, 0.02], [-0.32, -0.12], [0.24, -0.1], [-0.86, -0.12]] as const) flower(c, [x, 1.5 - Math.abs(x) * 0.14, z]);
	// Reeds and a cattail or two rooted in the hump.
	for (let i = 0; i < 6; i++) c.detail(...spike([0.08 + i * 0.05, 1.32, -0.37], [(i - 2.5) * 0.12, 1, -0.2], 0.24 + (i % 3) * 0.06, 0.028, RIVER.reed, RIVER.reedTop, 0.5));
	for (const [x, h] of [[0.14, 0.16], [0.3, 0.11]] as const) {
		c.detail(tapered([[x, 1.3, -0.38], [x + 0.02, 1.3 + h, -0.44]], 0.013, 0.01, 1, 4), { color: RIVER.reed, top: RIVER.reedTop });
		c.detail(new CylinderGeometry(0.035, 0.035, 0.16, 6), { color: RIVER.cattail, top: 0x8a5a34, at: [x + 0.02, 1.32 + h, -0.45] });
	}
	// A bird has moved in on his left shoulder: a nest of twigs with three eggs.
	c.detail(new CylinderGeometry(0.19, 0.12, 0.1, 8), { color: 0x4a3624, top: 0x8a6a40, at: [0.76, 1.48, 0.0], tint: 0.2 });
	c.detail(new TorusGeometry(0.17, 0.045, 3, 9), { color: 0x6a5030, top: 0xa88450, at: [0.76, 1.53, 0.0], rot: [Math.PI / 2, 0, 0], tint: 0.25 });
	for (let i = 0; i < 6; i++) c.detail(...spike([0.76 + Math.sin(i * 1.05) * 0.16, 1.51, Math.cos(i * 1.05) * 0.16], [Math.cos(i * 1.05) + Math.sin(i), 0.25, -Math.sin(i * 1.05)], 0.17, 0.014, 0x6a5030, 0xa88450));
	for (let i = 0; i < 3; i++) c.detail(new OctahedronGeometry(0.056, 1), { color: 0xa8d0d0, top: 0xe0f4f0, at: [0.76 + Math.sin(i * 2.1) * 0.06, 1.55, Math.cos(i * 2.1) * 0.06], scale: [1, 1.2, 1] });
	return c;
}

/** Low-slung head: a cliff of a brow, a long warm nose, an underbite with two tusks, droopy ears and a mossy fringe. */
export function trollHead(seed: number): Creature {
	const c = new Creature(seed);
	c.mass(lumpy(new IcosahedronGeometry(0.4, 1), 0.04, seed), { color: RIVER.troll, top: HIDE_TOP, at: [0, 0.24, 0.0], scale: [1.1, 0.9, 1] });
	// Jaw thrust forward, with a lip, a chin and the line of the mouth.
	c.mass(lumpy(loft([[-0.12, 0.04, 0.28, 0.14, 0.12], [0.16, 0.02, 0.35, 0.14, 0.15], [0.36, 0.03, 0.3, 0.11, 0.13], [0.45, 0.03, 0.16, 0.07, 0.08]], 10), 0.04, seed + 1), { color: HIDE, top: RIVER.troll });
	c.detail(tapered([[-0.29, 0.1, 0.3], [-0.15, 0.115, 0.43], [0, 0.105, 0.47], [0.15, 0.115, 0.43], [0.29, 0.1, 0.3]], 0.03, 0.03, 6, 5), { color: 0x7a6a54, top: 0x9c886c });
	c.detail(tapered([[-0.28, 0.135, 0.28], [0, 0.145, 0.44], [0.28, 0.135, 0.28]], 0.022, 0.022, 4, 3), { color: SHADE });
	// The nose, bulbous and warm, hanging over the lip. Like the brow, left out of the outline so no line crosses the eyes.
	c.detail(tapered([[0, 0.36, 0.3], [0, 0.32, 0.45], [0, 0.22, 0.58]], 0.09, 0.14, 4, 8), { color: RIVER.troll, top: HIDE_TOP });
	c.detail(lumpy(new IcosahedronGeometry(0.145, 1), 0.06, seed + 2), { color: NOSE, top: NOSE_TOP, at: [0, 0.2, 0.6], scale: [1.08, 0.92, 1] });
	c.detail(new IcosahedronGeometry(0.036, 0), { color: 0x8a6a54, at: [0.07, 0.31, 0.63] });
	for (const s of [-1, 1]) {
		c.detail(lumpy(new IcosahedronGeometry(0.07, 0), 0.05, seed), { color: NOSE, top: NOSE_TOP, at: [s * 0.125, 0.18, 0.55] });
		c.detail(new OctahedronGeometry(0.03, 0), { color: SHADE, at: [s * 0.075, 0.11, 0.68], scale: [1, 0.6, 1] });
		// Eyes deep under the brow, bags below them.
		c.detail(new SphereGeometry(0.1, 7, 4), { color: SHADE, at: [s * 0.19, 0.325, 0.335], scale: [1.05, 0.9, 0.7] });
		c.detail(new OctahedronGeometry(0.068, 1), { color: EYE, tint: 0, at: [s * 0.185, 0.33, 0.385], scale: [1.05, 0.85, 0.6] });
		c.detail(new OctahedronGeometry(0.024, 0), { color: 0x201408, at: [s * 0.175, 0.335, 0.425], scale: [1, 1.4, 0.6] });
		c.detail(tapered([[s * 0.09, 0.245, 0.4], [s * 0.19, 0.225, 0.4], [s * 0.29, 0.26, 0.31]], 0.026, 0.016, 3, 4), { color: RIVER.trollLight, top: HIDE_TOP });
		c.detail(tapered([[0, 0.42, 0.33], [s * 0.14, 0.47, 0.34], [s * 0.29, 0.44, 0.25], [s * 0.37, 0.34, 0.12]], 0.07, 0.035, 4, 5), { color: HIDE, top: RIVER.troll });
		// Bushy eyebrows, swept up and out so they never hide the eyes.
		for (let i = 0; i < 3; i++) c.detail(...spike([s * (0.1 + i * 0.08), 0.49 - i * 0.012, 0.38 - i * 0.035], [s * 1.1, 0.75, 0.5], 0.17, 0.045, PALETTE.leafDark, 0x84ac44, 0.6));
		c.detail(lumpy(new IcosahedronGeometry(0.13, 0), 0.06, seed + 3), { color: RIVER.troll, top: HIDE_TOP, at: [s * 0.25, 0.17, 0.24], scale: [0.9, 0.75, 1] });
		// Tusks curling up over the lip.
		c.detail(tapered([[s * 0.19, 0.08, 0.4], [s * 0.225, 0.16, 0.47], [s * 0.21, 0.29, 0.46]], 0.045, 0.006, 4, 5), { color: TUSK, top: TUSK_TIP });
		// Ears like wet leaves, folded over, the left with a gold ring in it.
		c.mass(tapered([[s * 0.34, 0.27, 0.02], [s * 0.52, 0.31, -0.02], [s * 0.7, 0.2, -0.05], [s * 0.8, 0.04, -0.04]], 0.12, 0.012, 5, 5), { color: RIVER.troll, top: HIDE_TOP });
		c.detail(tapered([[s * 0.38, 0.27, 0.075], [s * 0.54, 0.29, 0.045], [s * 0.69, 0.19, 0.0]], 0.07, 0.01, 4, 4), { color: NOSE, top: NOSE_TOP });
		if (s > 0) c.detail(new TorusGeometry(0.06, 0.018, 4, 8), { color: PALETTE.gold, top: 0xf4d070, at: [0.7, 0.07, -0.02], rot: [0, 0.4, 0] });
	}
	// Moss for hair, hanging in a fringe, and a wisp of it for a beard.
	c.mass(lumpy(new SphereGeometry(0.27, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 4), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0, 0.465, -0.08], scale: [1.15, 0.55, 0.95] });
	for (let i = 0; i < 16; i++) {
		const a = (i / 16) * Math.PI * 2;
		if (Math.cos(a) > 0.3) continue; // the brow stays bare, or he couldn't see out
		c.detail(...spike([Math.sin(a) * 0.3, 0.505, -0.08 + Math.cos(a) * 0.23], [Math.sin(a) * 0.8, -1, Math.cos(a) * 0.8], 0.28 + c.rng.next() * 0.08, 0.07, PALETTE.moss, PALETTE.leafDark, 0.5));
	}
	for (let i = 0; i < 7; i++) c.detail(...spike([(i - 3) * 0.065, -0.04 - Math.abs(i - 3) * -0.012, 0.36 - Math.abs(i - 3) * 0.02], [(i - 3) * 0.06, -1, 0.2], 0.24 - Math.abs(i - 3) * 0.03, 0.045, PALETTE.leafDark, 0x84ac44, 0.6));
	// One yellow flower he hasn't noticed.
	c.detail(tapered([[0.12, 0.6, -0.06], [0.15, 0.74, -0.03]], 0.01, 0.01, 1, 3), { color: PALETTE.leaf });
	for (let i = 0; i < 6; i++) c.detail(...spike([0.15, 0.74, -0.03], [Math.sin(i * 1.047), 0.45, Math.cos(i * 1.047)], 0.075, 0.028, 0xf0c030, 0xf8e070, 0.4));
	c.detail(new OctahedronGeometry(0.026, 0), { color: 0x8a5020, at: [0.15, 0.755, -0.03] });
	return c;
}

/** `s` is 1 for the left. The right hand is closed round the club, the left hangs open: it lifts the boulder and holds out the gift. */
export function trollArm(s: 1 | -1, seed: number): Creature {
	const c = new Creature(seed);
	c.mass(tapered([[0, 0.02, 0], [s * 0.05, -0.32, -0.02], [0, -0.7, 0]], 0.25, 0.19, 4, 8), { color: RIVER.troll, top: HIDE_TOP });
	c.mass(tapered([[0, -0.66, 0], [s * 0.04, -0.94, 0.02], [0, -1.32, 0.03]], 0.22, 0.2, 4, 8), { color: HIDE, top: RIVER.troll });
	c.detail(lumpy(new IcosahedronGeometry(0.18, 0), 0.08, seed), { color: RIVER.troll, top: HIDE_TOP, at: [0, -0.72, -0.1] });
	c.detail(lumpy(new OctahedronGeometry(0.21, 1), 0.06, seed + 1), { color: RIVER.troll, top: HIDE_TOP, at: [s * 0.06, -0.9, 0.06], scale: [1, 1.35, 1] });
	// Mossy tufts and warts down the outside.
	for (let i = 0; i < 6; i++) c.detail(...spike([s * (0.19 + (i % 2) * 0.02), -0.12 - i * 0.12, -0.08 + (i % 3) * 0.06], [s * 0.6, -1, -0.3], 0.2, 0.055, PALETTE.leafDark, PALETTE.moss, 0.6));
	for (let i = 0; i < 2; i++) c.detail(new IcosahedronGeometry(0.045, 0), { color: WART, top: HIDE_TOP, at: [s * 0.21, -0.86 - i * 0.14, 0.1 - i * 0.05] });
	// Rope round the left wrist; an iron cuff, riveted, on the club arm.
	if (s > 0) for (const y of [-1.15, -1.25]) c.detail(new TorusGeometry(0.215, 0.044, 4, 10), { color: RIVER.rope, top: 0xe0cc98, at: [0.01, y, 0.03], rot: [Math.PI / 2 + (y + 1.21), 0.1, 0], tint: 0.12 });
	else {
		c.detail(new CylinderGeometry(0.235, 0.225, 0.2, 9), { color: PALETTE.iron, top: 0x77727a, at: [-0.01, -1.2, 0.03] });
		for (const y of [-1.105, -1.295]) c.detail(new TorusGeometry(0.232, 0.018, 3, 9), { color: 0x68646c, at: [-0.01, y, 0.03], rot: [Math.PI / 2, 0, 0] });
		for (let i = 0; i < 7; i++) {
			const a = (i / 7) * Math.PI * 2;
			c.detail(new OctahedronGeometry(0.026, 0), { color: 0xa8a2a8, at: [-0.01 + Math.sin(a) * 0.236, -1.2, 0.03 + Math.cos(a) * 0.236] });
		}
	}
	// Hand: palm and four fat, jointed digits with dark nails.
	c.mass(lumpy(new IcosahedronGeometry(0.24, 1), 0.06, seed + 2), { color: HIDE, top: RIVER.troll, at: [0, -1.46, 0.05], scale: [0.85, 0.92, 1.1] });
	const digit = (line: Point[], r: number) => {
		c.mass(tapered(line, r, r * 0.82, 3, 6), { color: HIDE, top: RIVER.troll });
		const [a, b] = [line.at(-2)!, line.at(-1)!];
		c.detail(new IcosahedronGeometry(r * 0.88, 0), { color: RIVER.troll, at: b });
		c.detail(...spike(b, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], r * 2, r * 0.7, NAIL, 0x8a7458, 0.7));
	};
	if (s > 0) {
		for (let i = 0; i < 3; i++) digit([[0.02, -1.54, -0.08 + i * 0.14], [0.05, -1.7, -0.07 + i * 0.15], [-0.03, -1.83, -0.02 + i * 0.15]], 0.072);
		digit([[-0.12, -1.42, 0.2], [-0.2, -1.52, 0.31], [-0.17, -1.64, 0.36]], 0.068);
	} else {
		for (let i = 0; i < 3; i++) digit([[-0.13, -1.42, -0.1 + i * 0.145], [-0.23, -1.56, -0.1 + i * 0.145], [-0.08, -1.67, -0.09 + i * 0.145], [0.09, -1.6, -0.08 + i * 0.145]], 0.072);
		digit([[0.13, -1.38, 0.18], [0.17, -1.5, 0.27], [0.03, -1.58, 0.31]], 0.068);
	}
	return c;
}

/** Thigh, a stone of a knee, a wrapped shin and a broad foot with four toes. */
export function trollLeg(s: 1 | -1, seed: number): Creature {
	const c = new Creature(seed);
	c.mass(tapered([[0, 0.02, 0], [s * 0.04, -0.26, 0.03], [s * 0.02, -0.52, 0.04]], 0.33, 0.24, 3, 8), { color: HIDE, top: RIVER.troll });
	c.mass(tapered([[s * 0.02, -0.48, 0.03], [s * 0.03, -0.68, -0.01], [s * 0.02, -0.92, 0]], 0.25, 0.2, 3, 8), { color: HIDE, top: RIVER.troll });
	c.detail(lumpy(new DodecahedronGeometry(0.16, 0), 0.14, seed), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [s * 0.02, -0.5, 0.21], scale: [1, 1, 0.6] });
	for (let i = 0; i < 5; i++) c.detail(...spike([s * 0.02 + (i - 2) * 0.07, -0.56, 0.23 - Math.abs(i - 2) * 0.03], [(i - 2) * 0.1, -1, 0.15], 0.15, 0.045, PALETTE.moss, PALETTE.leafDark, 0.5));
	for (const y of [-0.69, -0.77]) c.detail(new TorusGeometry(0.235, 0.034, 3, 10), { color: RIVER.rope, top: 0xe0cc98, at: [s * 0.025, y, 0], rot: [Math.PI / 2 + (y + 0.73) * 3, 0, 0], tint: 0.12 });
	// Foot and toes, turned out a little.
	c.mass(lumpy(loft([[-0.2, -0.88, 0.14, 0.1, 0.11], [-0.04, -0.86, 0.21, 0.16, 0.13], [0.22, -0.9, 0.25, 0.12, 0.09], [0.42, -0.92, 0.23, 0.07, 0.07]], 9), 0.04, seed + 1).rotateY(s * 0.1), { color: HIDE, top: RIVER.troll });
	for (let i = 0; i < 4; i++) {
		const x = s * 0.04 + (i - 1.5) * 0.125;
		const z = 0.47 - Math.abs(i - 1.5) * 0.045;
		c.detail(lumpy(new OctahedronGeometry(0.09, 1), 0.05, seed + i), { color: HIDE, top: HIDE_TOP, at: [x, -0.92, z], scale: [0.85, 0.85, 1.15] });
		c.detail(...spike([x, -0.905, z + 0.06], [0, -0.1, 1], 0.09, 0.05, NAIL, 0x8a7458, 0.6));
	}
	return c;
}

/** The club, along +y from its butt, gripped a little above it: a gnarled limb with a river stone lashed in its fork. */
export function trollClub(seed: number): Creature {
	const c = new Creature(seed);
	c.mass(tapered([[0, -0.36, 0], [0.03, 0.1, 0.02], [-0.03, 0.62, -0.03], [0.04, 1.15, 0.02], [0, 1.62, 0]], 0.085, 0.16, 7, 7), { color: PALETTE.barkDark, top: 0x8a6040, tint: 0.14 });
	c.mass(lumpy(new IcosahedronGeometry(0.135, 0), 0.1, seed), { color: PALETTE.barkDark, top: PALETTE.bark, at: [0, -0.36, 0] });
	// Leather round the grip, bark ridges and broken-off boughs above it.
	for (let i = 0; i < 4; i++) c.detail(new TorusGeometry(0.1, 0.028, 3, 8), { color: STRAP, top: STRAP_TOP, at: [0.012, -0.2 + i * 0.09, 0.01], rot: [Math.PI / 2 + (i % 2 ? 0.2 : -0.2), 0, 0], tint: 0.12 });
	for (let i = 0; i < 9; i++) {
		const a = i * 2.2;
		const y = 0.32 + i * 0.11;
		c.detail(...spike([Math.sin(a) * 0.09, y, Math.cos(a) * 0.09], [Math.sin(a) * 0.25, 1, Math.cos(a) * 0.25], 0.36, 0.045, PALETTE.barkDark, PALETTE.bark, 0.7));
	}
	for (const [y, a] of [[0.55, 0.8], [0.9, 3.4], [1.16, 5.2]] as const) {
		c.detail(tapered([[Math.sin(a) * 0.08, y, Math.cos(a) * 0.08], [Math.sin(a) * 0.24, y + 0.11, Math.cos(a) * 0.24]], 0.06, 0.045, 1, 6), { color: PALETTE.barkDark, top: PALETTE.bark });
		c.detail(new CylinderGeometry(0.044, 0.044, 0.012, 6), { color: 0xc09060, at: [Math.sin(a) * 0.243, y + 0.112, Math.cos(a) * 0.243], rot: [0.96, a, 0] });
	}
	// The stone, chipped, with a cross of rope and an iron band below it.
	c.mass(lumpy(new IcosahedronGeometry(0.36, 1), 0.2, 5), { color: PALETTE.stoneDark, top: 0xb4a89a, at: [0, 1.79, 0], tint: 0.14 });
	for (const [x, y, z, r] of [[0.24, 1.9, 0.14, 0.15], [-0.22, 1.7, 0.2, 0.14], [0.02, 1.98, -0.22, 0.16], [-0.26, 1.92, -0.08, 0.13]] as const) c.detail(lumpy(new DodecahedronGeometry(r, 0), 0.2, seed + 9), { color: PALETTE.stoneDark, top: PALETTE.stone, at: [x, y, z], tint: 0.12 });
	for (const turn of [0.75, -0.75]) c.detail(new TorusGeometry(0.375, 0.04, 3, 10), { color: RIVER.rope, top: 0xe0cc98, at: [0, 1.76, 0], rot: [0, turn, 0], scale: [1, 1.02, 1], tint: 0.12 });
	c.detail(new CylinderGeometry(0.2, 0.19, 0.1, 9), { color: PALETTE.iron, top: 0x77727a, at: [0.01, 1.4, 0.005] });
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * Math.PI * 2;
		c.detail(new OctahedronGeometry(0.026, 0), { color: 0xa8a2a8, at: [0.01 + Math.sin(a) * 0.198, 1.4, 0.005 + Math.cos(a) * 0.198] });
	}
	c.detail(lumpy(new SphereGeometry(0.2, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), 0.2, seed + 2), { color: PALETTE.leafDark, top: PALETTE.moss, at: [0.02, 2.06, 0.02], scale: [1.1, 0.5, 1] });
	return c;
}
