import { type BufferGeometry, ConeGeometry, CylinderGeometry, Euler, IcosahedronGeometry, LatheGeometry, Matrix4, OctahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { type Point, tapered } from '../creatures/shapes';
import { lumpy, type PartOptions, Parts } from '../kit/parts';
import { vertexColourMaterial } from '../materials';

/** A part's colours, without a place: `Figure`'s helpers place it. */
export type Paint = Pick<PartOptions, 'color' | 'top' | 'tint'>;

/** A face, in the villager's own colours. */
export interface Face {
	/** Centre of the head, metres. */
	at: Point;
	/** Head radius, metres. The chin is about one below `at`, the crown just over one above. */
	r: number;
	/** Nod (+ is down), turn and lean, radians. */
	rot?: Point;
	skin: number;
	brow: number;
	/** Eye size, 1 for a grown-up. Children's are bigger. */
	eyes?: number;
	/** Jaw width, 1 for a grown-up. */
	jaw?: number;
	/** Hair, hat and beard, drawn in head radii round the head's centre, facing +z. */
	wear: () => void;
}

export interface ArmPose {
	shoulder: Point;
	elbow: Point;
	/** Where the hand holds on or hangs from: the end of the sleeve. */
	wrist: Point;
	/** Sleeve radius at the shoulder. */
	r: number;
	sleeve: Paint;
	skin: number;
	/** Sleeve rolled to the elbow, with the forearm bare. */
	rolled?: boolean;
	cuff?: number;
}

const EYE = 0x1c1410;
const GLINT = 0xfff6e4;
const LIP = 0x9a4a3c;
const BLUSH = 0xe08a70;
const UP = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

const vec = (p: Point): Vector3 => new Vector3(...p);
const point = (v: Vector3): Point => [v.x, v.y, v.z];

/** Axes with `y` kept and `z` as near `toward` as it can be, at `at`. */
function basis(at: Point, y: Vector3, toward: Vector3): Matrix4 {
	const up = y.clone().normalize();
	const z = toward.clone().addScaledVector(up, -toward.dot(up)).normalize();
	return new Matrix4().makeBasis(new Vector3().crossVectors(up, z), up, z).setPosition(...at);
}

/**
 * A villager in the making: primitives merged into one vertex-coloured mesh, plus the body parts
 * they all share. Feet at y = 0, facing +z, so their right hand is at -x.
 */
export class Figure {
	private readonly parts: Parts;
	private frame = new Matrix4();

	constructor(seed: number) {
		this.parts = new Parts(seed);
	}

	add(geo: BufferGeometry, o: PartOptions): this {
		const own = new Matrix4().compose(vec(o.at ?? [0, 0, 0]), new Quaternion().setFromEuler(new Euler(...(o.rot ?? [0, 0, 0]), 'YXZ')), vec(o.scale ?? [1, 1, 1]));
		geo.applyMatrix4(own.premultiply(this.frame));
		this.parts.add(geo, { color: o.color, top: o.top, tint: o.tint });
		return this;
	}

	/** Draw in a frame of its own: a head, a held thing. */
	within(at: Point, rot: Point, scale: number, draw: () => void): this {
		return this.inside(new Matrix4().compose(vec(at), new Quaternion().setFromEuler(new Euler(...rot, 'YXZ')), new Vector3(scale, scale, scale)), draw);
	}

	private inside(local: Matrix4, draw: () => void): this {
		const outer = this.frame;
		this.frame = outer.clone().multiply(local);
		draw();
		this.frame = outer;
		return this;
	}

	/** A straight shaft from `a` to `b`. */
	rod(a: Point, b: Point, from: number, to: number, paint: Paint, sides = 6): this {
		const dir = vec(b).sub(vec(a));
		const geo = new CylinderGeometry(to, from, dir.length(), sides);
		geo.applyQuaternion(new Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
		return this.add(geo, { ...paint, at: point(vec(a).addScaledVector(dir, 0.5)) });
	}

	limb(points: Point[], from: number, to: number, paint: Paint, segments = 4, sides = 6): this {
		return this.add(tapered(points, from, to, segments, sides), paint);
	}

	/** A ring round `dir`: cuffs, hoops, lashings. */
	ring(at: Point, dir: Point, r: number, tube: number, paint: Paint, sides = 8): this {
		const geo = new TorusGeometry(r, tube, 4, sides);
		geo.applyQuaternion(new Quaternion().setFromUnitVectors(Z, vec(dir).normalize()));
		return this.add(geo, { ...paint, at });
	}

	/** A small rounded lump: knots, buttons, fruit. */
	bead(at: Point, scale: Point, paint: Paint, rot?: Point): this {
		return this.add(new OctahedronGeometry(1, 1), { ...paint, at, scale, ...(rot ? { rot } : {}) });
	}

	/** The smallest mark: a freckle, a spot on cloth, a toe. */
	dot(at: Point, scale: Point, paint: Paint, rot?: Point): this {
		return this.add(new OctahedronGeometry(1), { ...paint, at, scale, ...(rot ? { rot } : {}) });
	}

	/** Round body or clothing from [radius, y] points, bottom to top. `flat` squashes it front to back. */
	turned(profile: [number, number][], paint: Paint, flat = 0.78, sides = 12): this {
		return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides), { ...paint, scale: [1, 1, flat] });
	}

	/** Part of a round: an apron, a coat with its front open. Centred on `middle` radians from the front, `width` round. */
	panel(profile: [number, number][], width: number, paint: Paint, flat = 0.78, middle = 0, sides = 6): this {
		return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), sides, middle - width / 2, width), { ...paint, scale: [1, 1, flat] });
	}

	/**
	 * A band of trim following the folds of `folded` cloth with this profile, from `y0` to `y1` in its
	 * lowest stretch. `proud` holds it off the cloth.
	 */
	trim(profile: [number, number][], folds: number, depth: number, y0: number, y1: number, paint: Paint, flat = 1, proud = 0.007): this {
		const [r0, b] = profile[0]!;
		const [r1, t] = profile[1]!;
		const geo = new LatheGeometry([new Vector2(1, y0), new Vector2(1, y1)], folds * 4);
		const pos = geo.getAttribute('position');
		for (let i = 0; i < pos.count; i++) {
			const up = (pos.getY(i) - b) / (t - b);
			const fold = Math.cos((Math.floor(i / 2) / 4) * Math.PI * 2);
			const low = r0 * (1 + fold * depth);
			const high = r1 * (1 + fold * depth * (1 - 1 / (profile.length - 1)));
			const r = low + (high - low) * up + proud;
			pos.setXYZ(i, pos.getX(i) * r, pos.getY(i), pos.getZ(i) * r * flat);
		}
		return this.add(geo, paint);
	}

	/** Threads hanging from the hem of `folded` cloth, two to a fold. */
	fringe([r, y]: [number, number], folds: number, depth: number, color: number, flat: number): this {
		for (let i = 0; i < folds * 2; i++) {
			const a = (i / (folds * 2)) * Math.PI * 2;
			const out = r * (1 + (i % 2 ? -depth : depth));
			this.add(new ConeGeometry(0.014, 0.065, 4), { color, at: [Math.sin(a) * out, y - 0.02, Math.cos(a) * out * flat], rot: [Math.PI, 0, 0] });
		}
		return this;
	}

	/** A belt round the body, squashed like it. */
	belt(y: number, r: number, tube: number, paint: Paint, flat = 0.78, tubeSides = 4): this {
		return this.add(new TorusGeometry(r, tube, tubeSides, 13).rotateX(Math.PI / 2).scale(1, 1.5, flat), { ...paint, at: [0, y, 0] });
	}

	head(f: Face): this {
		const e = f.eyes ?? 1;
		const jaw = f.jaw ?? 1;
		return this.within(f.at, f.rot ?? [0, 0, 0], f.r, () => {
			this.add(new IcosahedronGeometry(1, 2), { color: f.skin, tint: 0.03, scale: [0.93, 1.04, 0.97] });
			this.add(new IcosahedronGeometry(1, 1), { color: f.skin, tint: 0.03, at: [0, -0.5, 0.2], scale: [0.66 * jaw, 0.56, 0.68] });
			this.bead([0, -0.14, 1.02], [0.15, 0.17, 0.2], { color: f.skin, top: f.skin });
			this.limb([[-0.24, -0.44, 0.87], [0, -0.54, 0.93], [0.24, -0.44, 0.87]], 0.035, 0.035, { color: LIP }, 3, 4);
			for (const s of [-1, 1]) {
				this.bead([s * 0.94, -0.08, -0.04], [0.13, 0.25, 0.18], { color: f.skin });
				this.bead([s * 0.35, 0.08, 0.87], [0.105 * e, 0.15 * e, 0.09], { color: EYE, tint: 0 });
				this.add(new OctahedronGeometry(0.04 * e), { color: GLINT, tint: 0, at: [s * 0.35 + 0.035, 0.08 + 0.055 * e, 0.955] });
				this.limb([[s * 0.17, 0.33, 0.93], [s * 0.36, 0.4, 0.88], [s * 0.54, 0.32, 0.79]], 0.06, 0.035, { color: f.brow }, 2, 4);
				this.bead([s * 0.55, -0.24, 0.72], [0.17, 0.12, 0.08], { color: BLUSH, tint: 0 }, [0, s * 0.6, 0]);
			}
			f.wear();
		});
	}

	/** Hair over the skull, from the brow to the nape. `cover` is how far down it comes, `tilt` how far back it sits. */
	hair(color: number, top: number, cover = 1.6, tilt = -0.45, seed = 3): this {
		return this.add(lumpy(new SphereGeometry(1.1, 11, 5, 0, Math.PI * 2, 0, cover), 0.05, seed), { color, top, rot: [tilt, 0, 0], scale: [0.95, 1.04, 1.02] });
	}

	arm(a: ArmPose): this {
		const { shoulder, elbow, wrist, r, sleeve } = a;
		this.add(new SphereGeometry(r * 1.06, 8, 5), { ...sleeve, at: shoulder });
		if (a.rolled) {
			this.limb([shoulder, elbow], r, r * 0.86, sleeve, 2, 7);
			this.ring(elbow, point(vec(elbow).sub(vec(shoulder))), r * 0.84, r * 0.24, { color: a.cuff ?? sleeve.top ?? sleeve.color });
			this.bead(elbow, [r * 0.74, r * 0.74, r * 0.74], { color: a.skin });
			return this.limb([elbow, wrist], r * 0.7, r * 0.52, { color: a.skin }, 1, 7);
		}
		this.limb([shoulder, elbow, wrist], r, r * 0.74, sleeve, 5, 7);
		return this.ring(wrist, point(vec(wrist).sub(vec(elbow))), r * 0.68, r * 0.2, { color: a.cuff ?? sleeve.top ?? sleeve.color });
	}

	/** A hand closed round a shaft running along `axis` through `at`. Returns the wrist, on the side `from` is. */
	fist(at: Point, axis: Point, from: Point, skin: number, size = 1): Point {
		const local = basis(at, vec(axis), vec(at).sub(vec(from))).scale(new Vector3(size, size, size));
		this.inside(local, () => {
			this.bead([0, 0, -0.034], [0.042, 0.052, 0.032], { color: skin });
			for (let i = 0; i < 4; i++) {
				const y = (i - 1.5) * 0.024;
				this.limb([[-0.03, y, -0.03], [-0.036, y, 0.012], [-0.006, y, 0.036], [0.026, y, 0.022]], 0.015, 0.011, { color: skin }, 3, 4);
			}
			this.limb([[0.03, 0.01, -0.035], [0.036, 0.034, 0], [0.008, 0.04, 0.036]], 0.017, 0.012, { color: skin }, 2, 4);
		});
		return point(new Vector3(0, 0, -0.06).applyMatrix4(local));
	}

	/** An open hand: fingers along `dir` from the wrist, back of the hand to `back`, thumb on the `thumb` side (-1 or 1). */
	hand(wrist: Point, dir: Point, back: Point, thumb: number, skin: number, size = 1): this {
		return this.inside(basis(wrist, vec(back), vec(dir)).scale(new Vector3(size, size, size)), () => {
			this.bead([0, 0, 0.042], [0.047, 0.023, 0.056], { color: skin });
			for (let i = 0; i < 4; i++) {
				const x = (i - 1.5) * 0.024;
				const reach = i === 1 || i === 2 ? 0.145 : 0.13;
				this.limb([[x * 0.9, 0, 0.07], [x * 1.15, 0.003, 0.11], [x * 1.3, -0.014, reach]], 0.014, 0.008, { color: skin }, 2, 4);
			}
			this.limb([[thumb * 0.03, 0, 0.02], [thumb * 0.062, 0, 0.052], [thumb * 0.066, -0.01, 0.088]], 0.018, 0.01, { color: skin }, 2, 4);
		});
	}

	/** A shoe or boot on the ground: sole, upper and toe, with the ankle at `x`, turned out a little. */
	shoe(x: number, z: number, size: number, leather: Paint, sole: number, turn = 0.22): this {
		return this.within([x, 0, z], [0, Math.sign(x) * turn, 0], size, () => {
			this.add(new CylinderGeometry(1, 1.04, 0.024, 9), { color: sole, at: [0, 0.012, 0.045], scale: [0.056, 1, 0.118] });
			this.bead([0, 0.05, 0.07], [0.054, 0.04, 0.088], leather);
			this.bead([0, 0.065, -0.01], [0.052, 0.058, 0.06], leather);
		});
	}

	/** One merged mesh: one draw call. Double-sided, for open cloth and hat brims. */
	build(name: string): BufferGeometry {
		return this.parts.build(name, vertexColourMaterial(false, true)).geometry;
	}
}
