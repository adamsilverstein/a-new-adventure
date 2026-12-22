import { BoxGeometry, CylinderGeometry, Euler, type Group, Matrix4, type Mesh, OctahedronGeometry, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tapered } from '../../creatures/shapes';
import { PALETTE } from '../../palette';
import type { Parts } from '../parts';
import { parts, RIVER, wrap } from './common';
import { block, board, frond, lashing, pebble, turned } from './joinery';
import { trollClub } from './troll-parts';

/** A tuft of grass at the foot of something. */
function addTuft(p: Parts, x: number, z: number, h: number): void {
	for (let i = 0; i < 4; i++) {
		const a = i * 1.7 + p.rng.next();
		const s = Math.sin(a);
		const c = Math.cos(a);
		p.add(frond([[x, 0, z], [x + s * h * 0.25, h * 0.65, z + c * h * 0.25], [x + s * h * 0.6, h, z + c * h * 0.6]], [0.03, 0.024, 0], [c, 0, -s], [s, 0, c]), { color: PALETTE.leafDark, top: PALETTE.meadow });
	}
}

/** The troll's toll post: a hewn post with a sign of three coins, an iron-bound coin box and a bell. Front faces +z. */
export function tollPost({ seed = 1 }: { seed?: number } = {}): Group {
	const p = parts(seed);
	p.add(block(p.rng, 0.26, 1.92, 0.26, 0.07), { color: PALETTE.timberDark, top: PALETTE.timber });
	for (const y of [0.55, 1.28]) p.add(lashing(0.185, 0.07), { color: RIVER.rope, top: 0x9a7a4a, at: [0, y, 0], rot: [0, 0.5, 0.05] });
	// The sign: two split boards on a batten, nailed through, three coins across the join.
	for (const [y, tilt, len] of [[1.67, -0.02, 0.98], [1.43, -0.06, 0.88]] as const) {
		p.add(board(p.rng, len, 0.05, 0.23, 0.09), { color: 0x7a5a3a, top: RIVER.deckTop, at: [0.31, y, 0.2], rot: [Math.PI / 2, 0, tilt] });
		for (const x of [0.02, 0.62]) p.add(new OctahedronGeometry(0.022, 0), { color: PALETTE.iron, at: [x, y + 0.06 - x * 0.05, 0.205] });
	}
	p.add(new BoxGeometry(0.07, 0.46, 0.05), { color: PALETTE.timberDark, at: [0.66, 1.54, 0.125] });
	for (let i = 0; i < 3; i++) {
		const x = 0.07 + i * 0.24;
		const y = 1.56 - i * 0.012;
		p.add(turned([[0, -0.02], [0.105, -0.02], [0.105, 0.015], [0.085, 0.022], [0.078, 0.008], [0, 0.008]], 9), { color: 0xb8862e, top: 0xf0c858, at: [x, y, 0.215], rot: [Math.PI / 2, 0, 0] });
		p.add(new OctahedronGeometry(0.034, 0), { color: 0xffdf80, at: [x, y, 0.226], scale: [1, 1, 0.5] });
	}
	// The coin box on a braced shelf.
	p.add(board(p.rng, 0.54, 0.06, 0.42, 0.02), { color: PALETTE.timberDark, top: PALETTE.timber, at: [0, 0.98, 0.22] });
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.05, 0.36, 0.05), { color: PALETTE.timberDark, at: [sx * 0.15, 0.8, 0.22], rot: [0.75, 0, 0] });
	p.add(new BoxGeometry(0.36, 0.2, 0.28), { color: 0x5a3a22, top: PALETTE.timber, at: [0, 1.08, 0.25] });
	p.add(block(p.rng, 0.42, 0.09, 0.34, 0.035), { color: PALETTE.timber, top: 0x9a6a40, at: [0, 1.18, 0.25] });
	for (const sx of [-1, 1]) p.add(new BoxGeometry(0.045, 0.3, 0.36), { color: 0x35302f, top: 0x6a6466, at: [sx * 0.12, 1.135, 0.25] });
	p.add(new BoxGeometry(0.13, 0.02, 0.035), { color: 0x14100c, at: [0, 1.272, 0.25] });
	p.add(new BoxGeometry(0.09, 0.11, 0.03), { color: 0xb8862e, top: PALETTE.gold, at: [0, 1.12, 0.41] });
	p.add(new BoxGeometry(0.02, 0.05, 0.02), { color: 0x14100c, at: [0, 1.11, 0.42] });
	// The bell on its bracket.
	p.add(new BoxGeometry(0.58, 0.09, 0.09), { color: PALETTE.timberDark, top: PALETTE.timber, at: [-0.33, 1.8, 0] });
	p.add(new BoxGeometry(0.4, 0.06, 0.06), { color: PALETTE.timberDark, at: [-0.24, 1.62, 0], rot: [0, 0, -0.8] });
	p.add(turned([[0.115, 0], [0.12, 0.03], [0.078, 0.09], [0.066, 0.16], [0.03, 0.2], [0, 0.205]], 8), { color: 0x9a7428, top: 0xf0c858, at: [-0.5, 1.5, 0] });
	p.add(new TorusGeometry(0.03, 0.01, 3, 6), { color: PALETTE.iron, at: [-0.5, 1.73, 0] });
	p.add(tapered([[-0.5, 1.56, 0], [-0.5, 1.4, 0.01], [-0.47, 1.2, 0.03]], 0.014, 0.012, 2, 3), { color: 0x9a7a4a, top: RIVER.rope });
	p.add(new OctahedronGeometry(0.035, 0), { color: RIVER.rope, at: [-0.47, 1.19, 0.03] });
	for (let i = 0; i < 6; i++) {
		const a = i * 1.05 + p.rng.next() * 0.3;
		const r = 0.1 + p.rng.next() * 0.06;
		p.add(pebble(p.rng, r, r * 1.1, 6), { color: PALETTE.stoneDark, top: i % 3 ? PALETTE.stone : PALETTE.moss, at: [Math.sin(a) * 0.22, -0.02, Math.cos(a) * 0.22] });
	}
	addTuft(p, 0.28, 0.16, 0.24);
	addTuft(p, -0.26, 0.2, 0.2);
	return wrap('kit:toll-post', p);
}

const CLUB_SCALE = 0.7;

/** A cairn of flat river stones, balanced to a point. `troll` lays the troll's club across it among flowers (the `slain` bridge-foot). */
export function cairn({ troll = false, seed = 1 }: { troll?: boolean; seed?: number } = {}): Group {
	const p = parts(seed);
	const k = troll ? 1.4 : 1;
	let y = -0.03;
	for (const [n, ring, r, h] of [[6, 0.3, 0.2, 0.2], [4, 0.2, 0.2, 0.17], [3, 0.11, 0.19, 0.15], [1, 0, 0.23, 0.13], [1, 0.02, 0.16, 0.12], [1, 0.01, 0.1, 0.13]] as const) {
		for (let i = 0; i < n; i++) {
			const a = (i / n) * Math.PI * 2 + y * 9 + p.rng.next() * 0.3;
			const tone = [PALETTE.stone, 0xb0a28c, 0x8a8e90, 0xa89c8e][Math.floor(p.rng.next() * 4)]!;
			const mossy = n > 1 && p.rng.next() < (troll ? 0.4 : 0.2);
			p.add(pebble(p.rng, r * k * (0.92 + p.rng.next() * 0.25), h * k * (0.95 + p.rng.next() * 0.2)), {
				color: 0x5e564f,
				top: mossy ? PALETTE.moss : tone,
				at: [Math.sin(a) * ring * k, y, Math.cos(a) * ring * k],
				rot: [Math.cos(a) * 0.12, p.rng.next() * 6, -Math.sin(a) * 0.12],
			});
		}
		y += h * k * 0.94;
	}
	for (let i = 0; i < 4; i++) {
		const a = i * 1.6 + 0.5;
		addTuft(p, Math.sin(a) * 0.47 * k, Math.cos(a) * 0.45 * k, 0.17 + p.rng.next() * 0.08);
	}
	if (troll) {
		for (let i = 0; i < 9; i++) {
			const a = i * 0.72 + p.rng.next() * 0.3;
			const x = Math.sin(a) * (0.72 + p.rng.next() * 0.1);
			const z = Math.cos(a) * (0.68 + p.rng.next() * 0.1);
			const fh = 0.14 + p.rng.next() * 0.12;
			p.add(new CylinderGeometry(0.01, 0.014, fh, 3, 1, true), { color: PALETTE.leafDark, top: PALETTE.leaf, at: [x, fh / 2, z] });
			p.add(turned([[0, 0], [0.065, 0.025], [0, 0.012]], 5), { color: [0xf4f0e0, 0xf0d050, 0xe87a8a][i % 3]!, at: [x, fh, z], rot: [0.3, 0, 0] });
			p.add(new OctahedronGeometry(0.02, 0), { color: 0xe0a030, at: [x, fh + 0.025, z] });
		}
	}
	const group = wrap(troll ? 'kit:troll-cairn' : 'kit:cairn', p);
	if (troll) layClub(group.children[0] as Mesh, seed);
	return group;
}

/** The troll's own club, lying along the front of its cairn against the stones, as part of the same mesh. Smaller than in its hand, to keep close to the block. */
function layClub(cairnMesh: Mesh, seed: number): void {
	const { body, outline } = trollClub(seed).build('club', 0);
	outline.dispose();
	// Tipped up a little at the head, which is thicker than the grip, so both rest on the ground.
	body.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0, 0.12, Math.PI / 2 - 0.12, 'YXZ')).scale(new Vector3().setScalar(CLUB_SCALE)).setPosition(0.58, 0, 0.755));
	body.computeBoundingBox();
	body.translate(0, -body.boundingBox!.min.y - 0.005, 0);
	const stones = cairnMesh.geometry;
	cairnMesh.geometry = mergeGeometries([stones, body]);
	cairnMesh.geometry.computeBoundingSphere();
	stones.dispose();
	body.dispose();
}
