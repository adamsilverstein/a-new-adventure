import { BufferGeometry, Color, CustomBlending, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, SrcAlphaFactor, ZeroFactor } from 'three';

/** Moonlit stone from the side in shadow to the side the moon is on, and slate for the roofs. */
const STONE = [0x14264a, 0x24466e, 0x47789c, 0xa4d2e2] as const;
const FAR = [0x1c3058, 0x2a4a76, 0x3f6a92, 0x7fb0ca] as const;
const ROOF = [0x0e1834, 0x182c54, 0x3a6288] as const;
const WINDOW = new Color(0xffb450).multiplyScalar(2.2);
/** How far each part goes towards the colour of the air: the further off, the more, and the foot of it more than the top. The gate keeps its own light. */
const HAZE = { gate: 0.12, tower: 0.36, keep: 0.42, wall: 0.5, window: 0 } as const;
const FOOT_HAZE = 0.18;
const FOOT_HEIGHT = 2.6;

type Point = readonly [number, number];

const CARD = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
/** Its alpha is kept off the picture's own, which art/look reads as where no sun shafts fall. */
const PALE = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: DoubleSide, fog: false, blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });

/** Flat pieces of one painted card, nearer ones a hair further forward. */
class Card {
	private at: number[] = [];
	private colours: number[] = [];
	private hazes: number[] = [];
	/** How far what is drawn next goes towards the colour of the air. */
	haze = 0;

	piece(points: readonly Point[], colour: number | Color, z: number, low?: number): void {
		const c = colour instanceof Color ? colour : new Color(colour);
		const foot = low === undefined ? c : new Color(low);
		const top = Math.max(...points.map((p) => p[1]));
		const bottom = Math.min(...points.map((p) => p[1]));
		for (let i = 1; i < points.length - 1; i++) {
			for (const [x, y] of [points[0]!, points[i]!, points[i + 1]!]) {
				this.at.push(x, y, z);
				const shade = foot.clone().lerp(c, (y - bottom) / (top - bottom || 1));
				this.colours.push(shade.r, shade.g, shade.b);
				this.hazes.push(this.haze && Math.min(1, this.haze + FOOT_HAZE * Math.max(0, 1 - y / FOOT_HEIGHT)));
			}
		}
	}

	box(x: number, y: number, w: number, h: number, colour: number | Color, z: number, low?: number): void {
		this.piece([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], colour, z, low);
	}

	/** A round tower: its shades in bands, darkest first, the moon on its right. */
	tower(x: number, w: number, top: number, roof: number, z: number, stone: readonly number[]): void {
		const bands = [0.34, 0.3, 0.24, 0.12];
		let from = x - w / 2;
		bands.forEach((share, i) => {
			this.box(from, 0, share * w, top, stone[i]!, z, stone[Math.max(0, i - 1)]);
			from += share * w;
		});
		// The head stands out a little over the wall, with its teeth.
		const head = w * 1.22;
		const hh = w * 0.34;
		from = x - head / 2;
		bands.forEach((share, i) => {
			this.box(from, top, share * head, hh, stone[i]!, z + 0.01);
			from += share * head;
		});
		if (roof > 0) {
			const y = top + hh;
			const r = head / 2 + 0.06;
			this.piece([[x - r, y], [x - r * 0.2, y], [x, y + roof]], ROOF[0], z + 0.02);
			this.piece([[x - r * 0.2, y], [x + r * 0.55, y], [x, y + roof]], ROOF[1], z + 0.02);
			this.piece([[x + r * 0.55, y], [x + r, y], [x, y + roof]], ROOF[2], z + 0.02);
			return;
		}
		const teeth = 4;
		const tw = head / (teeth * 2 - 1);
		for (let i = 0; i < teeth; i++) this.box(x - head / 2 + i * 2 * tw, top + hh, tw, tw * 1.1, stone[Math.min(3, i + 1)]!, z + 0.01);
	}

	wall(x0: number, x1: number, h: number, z: number, stone: readonly number[]): void {
		this.box(x0, 0, x1 - x0, h, stone[2]!, z, stone[0]);
		const tw = 0.26;
		for (let x = x0; x < x1 - tw; x += tw * 2) this.box(x, h, tw, 0.24, stone[2]!, z);
		this.box(x0, h - 0.1, x1 - x0, 0.07, stone[3]!, z + 0.005);
	}

	window(x: number, y: number, w = 0.13, h = 0.3): void {
		this.piece([[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h * 0.7], [x, y + h], [x - w / 2, y + h * 0.7]], WINDOW, 0.09);
	}

	build(): { mesh: Mesh; tint(air: Color): void } {
		const geo = new BufferGeometry();
		const own = this.colours;
		const hazes = this.hazes;
		const colour = new Float32BufferAttribute(own, 3);
		geo.setAttribute('position', new Float32BufferAttribute(this.at, 3));
		geo.setAttribute('color', colour);
		geo.computeVertexNormals();
		const mesh = new Mesh(geo, CARD);
		return {
			mesh,
			tint({ r, g, b }) {
				hazes.forEach((k, i) => colour.setXYZ(i, own[i * 3]! + (r - own[i * 3]!) * k, own[i * 3 + 1]! + (g - own[i * 3 + 1]!) * k, own[i * 3 + 2]! + (b - own[i * 3 + 2]!) * k));
				colour.needsUpdate = true;
			},
		};
	}
}

/** A soft patch of pale air, clear at its rim, standing behind the seal so that the stone parts from the dark gate. */
function paleAir(): Mesh {
	const at: number[] = [];
	const colours: number[] = [];
	const RINGS = [[0, 1], [0.35, 0.8], [0.7, 0.26], [1, 0]] as const;
	const SIDES = 20;
	const put = ([r, alpha]: readonly [number, number], i: number) => {
		const a = (i / SIDES) * Math.PI * 2;
		at.push(Math.cos(a) * r, Math.sin(a) * r, 0);
		colours.push(1, 1, 1, alpha);
	};
	for (let ring = 1; ring < RINGS.length; ring++) {
		const [inner, outer] = [RINGS[ring - 1]!, RINGS[ring]!];
		for (let i = 0; i < SIDES; i++) {
			put(inner, i);
			put(outer, i);
			put(outer, i + 1);
			put(inner, i);
			put(outer, i + 1);
			put(inner, i + 1);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute('position', new Float32BufferAttribute(at, 3));
	geo.setAttribute('color', new Float32BufferAttribute(colours, 4));
	return new Mesh(geo, PALE);
}

export interface Castle {
	group: Group;
	/** Give its far walls some of the colour of the room's air, and the pale air by the seal its mist. */
	tint(air: Color, mist: Color): void;
}

/**
 * The castle over its gate (#835): a painted card with its own moonlight, in two meshes. Smaller than life, so that it
 * looks further off than it stands. Its origin is the ground at the gate, `seal` metres north of the seal's stone.
 */
export function castleCard(seal: number): Castle {
	const c = new Card();
	// The keep, off to one side, with a great tower, a turret and a lower tower.
	c.haze = HAZE.keep;
	c.tower(-1.75, 0.8, 3.45, 0.8, -0.12, FAR);
	c.box(-0.4, 0, 4.3, 3.95, FAR[2], -0.1, FAR[0]);
	c.box(3.55, 0, 0.35, 3.95, FAR[3], -0.095, FAR[1]);
	for (let i = 0; i < 8; i++) c.box(-0.4 + i * 0.57, 3.95, 0.32, 0.24, FAR[2], -0.1);
	c.tower(3.95, 0.8, 3.95, 0.85, -0.08, FAR);
	c.tower(1.35, 1.5, 4.25, 0.92, -0.08, FAR);
	// The curtain wall and its towers, no two of a height.
	c.haze = HAZE.wall;
	c.wall(-9.2, 9.2, 2.35, -0.04, STONE);
	c.haze = HAZE.tower;
	c.tower(-5.3, 1.35, 3.25, 1.2, 0.02, STONE);
	c.tower(5.9, 1.1, 2.75, 0.95, 0.02, STONE);
	c.tower(-8.2, 1, 2.6, 0, 0.02, STONE);
	c.tower(8.5, 1.1, 3.05, 0, 0.02, STONE);
	// The gatehouse, whose pale edge shows how dark and shut the gate in it is.
	c.haze = HAZE.gate;
	c.box(-2.05, 0, 4.1, 3.42, STONE[2], 0.05, STONE[1]);
	c.box(-2.05, 3.42, 4.1, 0.07, STONE[3], 0.055);
	for (let i = 0; i < 7; i++) {
		c.box(-2.05 + i * 0.62, 3.49, 0.38, 0.24, STONE[2], 0.05);
		c.box(-2.05 + i * 0.62, 3.7, 0.38, 0.05, STONE[3], 0.055);
	}
	c.haze = HAZE.window;
	for (const [x, y] of [[1.1, 4.3], [1.62, 4.02], [0.25, 3.58], [2.75, 3.55], [3.95, 3.7], [-1.75, 3.2], [-5.35, 2.7], [-5.1, 1.9], [5.85, 2.3]] as const) c.window(x, y);
	const group = new Group();
	group.name = 'castle';
	const { mesh, tint: tintCard } = c.build();
	mesh.name = 'castle:card';
	const pale = paleAir();
	pale.name = 'castle:pale-air';
	pale.scale.set(3.1, 1.9, 1);
	pale.position.set(0, 1.25, seal - 2);
	for (const m of [mesh, pale]) {
		m.userData.noCutaway = true;
		group.add(m);
	}
	return {
		group,
		tint(air, mist) {
			tintCard(air);
			PALE.color.copy(mist);
		},
	};
}
