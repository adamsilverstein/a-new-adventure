import { lumpy, Parts } from '@art/kit/parts';
import { BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Shape, ShapeGeometry } from 'three';

/** Where the high sky hangs: in front of the long clouds, behind the castle. */
export const HIGH_Z = -104;

/** Heights in the high sky are shares of the way from the horizon to the top edge, so it fills any tall window. */
interface Hung {
	u: number;
	v: number;
	/** Shares of the half width it drifts by in a second. */
	drift: number;
}

export interface HighSky {
	group: Group;
	/** Hang it for a view `halfWidth` by `halfHeight` metres at HIGH_Z, with the horizon at `horizon`. */
	fit(halfWidth: number, halfHeight: number, horizon: number): void;
	/** The top of the castle's highest tower, which the rooks circle. */
	roost(x: number, y: number): void;
	update(time: number): void;
}

const flat = () => new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide });

/** A piled cloud, one wide: a ragged foot the low sun has set alight, and heads that have gone to dusk. */
function bank(seed: number, foot: number, body: number, head: number): Mesh {
	const pos: number[] = [];
	const col: number[] = [];
	const low = new Color(foot);
	const mid = new Color(body);
	const high = new Color(head);
	const c = new Color();
	const puffs = 13;
	for (let i = 0; i < puffs; i++) {
		// Two rows, the back one higher and narrower, biggest in the middle.
		const back = i < 5;
		const along = back ? (i / 4) * 0.9 - 0.45 : ((i - 5) / 7) * 1.3 - 0.65;
		const r = (back ? 0.25 : 0.24) * (1.05 - 0.6 * Math.abs(along)) * (1 + 0.12 * Math.sin(i * 4.3 + seed));
		const x = along + 0.03 * Math.sin(i * 2.7 + seed);
		const y = back ? 0.24 + 0.1 * Math.cos(along * 2.4 + seed) : 0.05;
		const rim = 11;
		for (let k = 0; k < rim; k++) {
			// Each front puff hangs to its own depth, so the lit foot is ragged and not one ruled line.
			const floor = back ? -0.04 : -0.05 - 0.075 * (0.5 + 0.5 * Math.sin(i * 2.9 + seed * 1.7)) * (1 - Math.abs(along) * 0.7);
			for (const [a, reach] of [[0, 0], [k, 1], [k + 1, 1]] as const) {
				const angle = (a / rim) * Math.PI * 2 + i;
				const px = x + Math.cos(angle) * r * reach;
				const py = Math.max(floor, y + Math.sin(angle) * r * reach);
				pos.push(px, py, back ? -0.02 : 0);
				const t = Math.min(1, Math.max(0, (py + 0.04) / 0.46));
				if (t < 0.35) c.copy(low).lerp(mid, t / 0.35);
				else c.copy(mid).lerp(high, (t - 0.35) / 0.65);
				// The front row takes a little more of the light, so the heads part from each other.
				if (!back) c.lerp(low, 0.12);
				col.push(c.r, c.g, c.b);
			}
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return new Mesh(geo, flat());
}

/** The first stars, thickest at the top. One mesh, one wide and one high. */
function stars(): Mesh {
	const pos: number[] = [];
	const col: number[] = [];
	const pale = new Color(0xffeedd);
	const night = new Color(0x2a2044);
	const c = new Color();
	for (let i = 0; i < 46; i++) {
		const x = (((i * 0.618034) % 1) * 2 - 1) * 0.98;
		const y = 0.6 + 0.39 * Math.sqrt((i * 0.7548777) % 1);
		const r = 0.0045 + 0.0035 * ((i * 0.37) % 1);
		c.copy(night).lerp(pale, 0.55 + 0.45 * ((i * 0.53) % 1));
		// A diamond: four points, as a star is stitched.
		for (const [dx, dy] of [[-r, 0], [r, 0], [0, r], [-r, 0], [r, 0], [0, -r]] as const) {
			pos.push(x + dx, y + dy * 0.65, 0);
			col.push(c.r, c.g, c.b);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
	geo.setAttribute('color', new Float32BufferAttribute(col, 3));
	return new Mesh(geo, flat());
}

function moon(): Mesh {
	const shape = new Shape();
	shape.absarc(0, 0, 1, -2.2, 1.0, false);
	shape.absarc(-0.42, 0.26, 0.98, 0.58, -1.78, true);
	return new Mesh(new ShapeGeometry(shape, 18), new MeshBasicMaterial({ color: 0xffeebb, fog: false, side: DoubleSide }));
}

/** One bird, wings up: two bent wings that meet at a body. Flapping turns the wings over by scaling the height. */
function bird(material: MeshBasicMaterial): Mesh {
	const geo = new BufferGeometry();
	const wing = (s: number) => [0, 0, 0, s * 0.5, 0.34, 0, s * 0.42, 0.14, 0, s * 0.5, 0.34, 0, s * 1, 0.12, 0, s * 0.42, 0.14, 0];
	geo.setAttribute('position', new Float32BufferAttribute([...wing(1), ...wing(-1), -0.2, -0.06, 0, 0.2, 0.02, 0, 0, 0.1, 0], 3));
	return new Mesh(geo, material);
}

/** How far the castle's foot stands above the valley, in its own metres, over a line of five: at 800x1100, and at 500x900. A longer line or a narrower window lifts it more. */
const LOW_CRAG = 10.9;
const HIGH_CRAG = 18.5;

export interface Crag {
	group: Group;
	/** Sets the ledges down the part that shows above the hills. Returns how much of the sun the rock would cover there, 0 to 1. */
	fit(rise: number): number;
}

/** The rock under the castle, in the castle's own metres: only a tall window lifts it high enough to show. */
export function crag(): Crag {
	const pillar = (p: Parts, x: number, z: number, top: number, r: number, h: number) => {
		p.add(lumpy(new CylinderGeometry(r, r * 1.08, h, 9, 5), 0.1, x + 3), { color: 0x221a2a, top: 0x886655, at: [x, top - h / 2, z] });
		// Turf on every ledge.
		p.add(lumpy(new CylinderGeometry(r * 0.96, r * 1.06, 0.7, 9), 0.08, x), { color: 0x1a2a11, top: 0x55762a, at: [x, top + 0.1, z] });
	};
	const p = new Parts(41);
	for (const [x, z, top, r, h] of [
		[0, 0, 3.6, 6.8, 26],
		[-3.4, 3, 1.4, 3.7, 24],
		[4.6, 2.5, 2.1, 4.2, 24],
		[7.6, 0.5, -2.6, 4, 20],
		[1, 5.5, -1.4, 4, 20],
	] as const) pillar(p, x, z, top, r, h);
	const group = new Group();
	group.name = 'title:crag';
	// Down the side the sun is on, ledge below ledge, each further out: rock, and not a pillar.
	const ledges = ([[-5.6, 1.5, 3.1, -2.8, -5.5, 0.4], [-7.4, 2.5, 3, -6.2, -12, 0.8], [-9.2, 1, 2.8, -19, -19, 0]] as const).map(([x, z, r, low, high, tuck], i) => {
		const part = new Parts(42 + i);
		pillar(part, x, z, 0, r, 40);
		return { mesh: part.build('title:ledge'), low, high, tuck };
	});
	group.add(p.build('title:rock'), ...ledges.map((l) => l.mesh));
	return {
		group,
		fit(rise) {
			const t = Math.min(1, Math.max(0, (rise - LOW_CRAG) / (HIGH_CRAG - LOW_CRAG)));
			// On a low crag they are level with the sun, so they keep in close and leave it to be seen.
			const near = 1 - t * t;
			for (const { mesh, low, high, tuck } of ledges) mesh.position.set(tuck * near, low + (high - low) * t, 0);
			return Math.min(1, Math.max(0, rise / LOW_CRAG)) * near;
		},
	};
}

/** The dusk over a tall window: cloud banks, the first stars, a young moon, and birds going home to the castle. */
export function highSky(): HighSky {
	const group = new Group();
	group.name = 'title:high-sky';
	const night = stars();
	const crescent = moon();
	const banks: { mesh: Mesh; at: Hung; wide: number }[] = [
		{ mesh: bank(1.2, 0xee8844, 0xaa5555, 0x664466), at: { u: -0.62, v: 0.42, drift: 0.0035 }, wide: 0.62 },
		{ mesh: bank(4.1, 0xcc7744, 0x885566, 0x443355), at: { u: 0.06, v: 0.74, drift: 0.0026 }, wide: 0.44 },
		{ mesh: bank(7.7, 0xaa5555, 0x664466, 0x33284d), at: { u: -0.36, v: 0.6, drift: 0.002 }, wide: 0.34 },
	];
	const feather = new MeshBasicMaterial({ color: 0x1a1422, fog: false, side: DoubleSide });
	// A loose skein, one arm longer than the other.
	const skein = Array.from({ length: 9 }, (_, i) => ({ mesh: bird(feather), dx: -Math.ceil(i / 2) * 0.075 - 0.008 * Math.sin(i * 5), dy: (i % 2 ? 0.042 : -0.034) * Math.ceil(i / 2) + 0.004 * Math.sin(i * 3) }));
	const rooks = Array.from({ length: 6 }, (_, i) => ({ mesh: bird(feather), i }));
	group.add(night, crescent, ...banks.map((b) => b.mesh), ...skein.map((b) => b.mesh), ...rooks.map((b) => b.mesh));
	let half = 1;
	let tall = 1;
	let level = 0;
	const perch = { x: 0, y: 0 };
	const flap = (mesh: Mesh, size: number, beat: number) => mesh.scale.set(size, size * (0.25 + 0.95 * Math.sin(beat)), 1);
	return {
		group,
		fit(halfWidth, halfHeight, horizon) {
			half = halfWidth;
			tall = halfHeight;
			level = horizon;
			night.scale.set(half, tall, 1);
			night.position.set(0, level, HIGH_Z - 4);
			crescent.scale.setScalar(half * 0.055);
			crescent.position.set(half * 0.72, level + tall * 0.82, HIGH_Z - 3);
			for (const { mesh, wide } of banks) mesh.scale.set(half * wide, half * wide * 0.9, 1);
		},
		roost(x, y) {
			perch.x = x;
			perch.y = y;
		},
		update(time) {
			for (const { mesh, at, wide } of banks) {
				// Off one side and in again at the other.
				const span = 2 + wide * 2;
				const u = ((((at.u - at.drift * time + 1 + wide) % span) + span) % span) - 1 - wide;
				mesh.position.set(u * half, level + at.v * tall, HIGH_Z);
			}
			const lead = ((time * 0.022 + 0.62) % 2.9) - 1.3;
			skein.forEach(({ mesh, dx, dy }, i) => {
				mesh.position.set((lead + dx) * half, level + 0.52 * tall + (dy + 0.01 * Math.sin(time * 0.7 + i) + lead * 0.05) * half, HIGH_Z + 2);
				flap(mesh, half * 0.042, time * 5.2 + i * 1.7);
			});
			rooks.forEach(({ mesh, i }) => {
				const a = time * (0.42 + 0.05 * (i % 3)) + i * 1.3;
				const r = half * (0.1 + 0.022 * i);
				mesh.position.set(perch.x + Math.cos(a) * r, perch.y + Math.sin(a) * r * 0.3 + half * 0.012 * i, HIGH_Z + 3);
				flap(mesh, half * 0.03, time * (6.4 + i * 0.3) + i * 2.2);
			});
		},
	};
}
