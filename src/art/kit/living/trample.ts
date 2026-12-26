import { DataTexture, LinearFilter, RGBAFormat, RGFormat, type Texture, UnsignedByteType, Vector4 } from 'three';
import { FIELD_CELL } from './field';

/** Spring back upright: stiff enough to feel alive, loose enough to swing past and settle. */
const STIFF = 95;
const DAMP = 6.5;
/** Share of a flattening that lifts again each second. */
const LIFT = 0.45;
/** How fast grass goes from under a warning, and comes back after it, as shares a second. */
const HIDE = 12;
const SHOW = 2.5;
/** Below this a cell is at rest and drops out of the update. */
const REST = 0.004;

const EMPTY = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
EMPTY.needsUpdate = true;
const UNCUT = new DataTexture(new Uint8Array(4), 1, 1, RGFormat);
UNCUT.needsUpdate = true;

/** The room now shown, for the grass and the floor under it. Shared, so a new room swaps values and never recompiles. */
export const TRAMPLED = { trampleMap: { value: EMPTY as Texture }, mownMap: { value: UNCUT as Texture }, trampleArea: { value: new Vector4() } };

/**
 * What has happened to the grass, on a coarse grid over the room: which way it
 * is pushed, how flat it lies and how much is left standing. Everything that
 * touches grass writes here and the grass shader reads it back as one small
 * texture, so ten enemies cost each blade no more than one does, and a trail
 * stays behind whoever made it. Only disturbed cells are stepped.
 */
export class Trample {
	readonly texture: DataTexture;
	/** R: where a blade has mown, apart from what is merely short or bare, so only a swing leaves its mark on the floor. G: grass hidden from a warning. */
	readonly mown: DataTexture;
	private readonly mownData: Uint8Array<ArrayBuffer>;
	readonly cols: number;
	readonly rows: number;
	private readonly x0: number;
	private readonly z0: number;
	private readonly data: Uint8Array<ArrayBuffer>;
	/** Lean along x and z, about -1 to 1, and its speed. */
	private readonly px: Float32Array;
	private readonly pz: Float32Array;
	private readonly vx: Float32Array;
	private readonly vz: Float32Array;
	/** Lean it is held at while it lies flat, easing off as it lifts: what keeps a trail lying the way it was made. */
	private readonly hx: Float32Array;
	private readonly hz: Float32Array;
	/** 0 upright to 1 pressed into the ground. */
	private readonly flat: Float32Array;
	/** Share of the blade left standing. */
	private readonly left: Float32Array;
	/** Share hidden under a warning now, and the share asked for this frame. */
	private readonly hidden: Float32Array;
	private readonly hide: Float32Array;
	private readonly hiding: number[] = [];
	private readonly active: number[] = [];
	private readonly isActive: Uint8Array;

	constructor(w: number, d: number) {
		this.cols = Math.ceil(w / FIELD_CELL) + 1;
		this.rows = Math.ceil(d / FIELD_CELL) + 1;
		this.x0 = -w / 2;
		this.z0 = -d / 2;
		const n = this.cols * this.rows;
		this.px = new Float32Array(n);
		this.pz = new Float32Array(n);
		this.vx = new Float32Array(n);
		this.vz = new Float32Array(n);
		this.hx = new Float32Array(n);
		this.hz = new Float32Array(n);
		this.flat = new Float32Array(n);
		this.left = new Float32Array(n).fill(1);
		this.hidden = new Float32Array(n);
		this.hide = new Float32Array(n);
		this.isActive = new Uint8Array(n);
		this.data = new Uint8Array(n * 4);
		// Every cell starts at rest, so work one out and copy it.
		this.write(0);
		const cells = new Uint32Array(this.data.buffer);
		cells.fill(cells[0]!);
		this.texture = new DataTexture(this.data, this.cols, this.rows, RGBAFormat, UnsignedByteType);
		this.texture.minFilter = this.texture.magFilter = LinearFilter;
		this.texture.needsUpdate = true;
		// Rows of a two-byte texture must be told they aren't padded to four.
		this.mownData = new Uint8Array(n * 2);
		this.mown = new DataTexture(this.mownData, this.cols, this.rows, RGFormat, UnsignedByteType);
		this.mown.minFilter = this.mown.magFilter = LinearFilter;
		this.mown.unpackAlignment = 1;
		this.mown.needsUpdate = true;
	}

	/** Point the shared materials at this room. */
	show(): void {
		TRAMPLED.trampleMap.value = this.texture;
		TRAMPLED.mownMap.value = this.mown;
		TRAMPLED.trampleArea.value.set(...this.map);
	}

	/** xy: the grid's corner, zw: one over its size, so `(p - xy) * zw` is a texture coordinate. */
	get map(): [number, number, number, number] {
		// Texel centres sit on the grid points.
		return [this.x0 - FIELD_CELL / 2, this.z0 - FIELD_CELL / 2, 1 / (this.cols * FIELD_CELL), 1 / (this.rows * FIELD_CELL)];
	}

	/** Cells still moving, for tests and the debug hook. */
	get moving(): number {
		return this.active.length;
	}

	/** Cells out of a warning's way, for the same. */
	get hiddenCells(): number {
		return this.hiding.length;
	}

	/** How much grass is left at a point, 0 to 1. */
	standing(x: number, z: number): number {
		return this.read(this.left, x, z);
	}

	/** How much of the grass at a point is out of a warning's way, 0 to 1. */
	cleared(x: number, z: number): number {
		return this.read(this.hidden, x, z);
	}

	private read(from: Float32Array, x: number, z: number): number {
		const i = Math.round((x - this.x0) / FIELD_CELL);
		const j = Math.round((z - this.z0) / FIELD_CELL);
		return i < 0 || j < 0 || i >= this.cols || j >= this.rows ? 0 : from[j * this.cols + i]!;
	}

	/** Part the grass round a body. `dx`, `dz` add a lean along its way, at most 1 long. */
	part(x: number, z: number, r: number, strength: number, dx = 0, dz = 0): void {
		this.each(x, z, r, (k, dist, ox, oz) => {
			const fall = 1 - dist / r;
			const s = strength * Math.min(1, fall * 1.8);
			const n = dist > 1e-3 ? 1 / dist : 0;
			this.lean(k, (ox * n + dx * 0.7) * s, (oz * n + dz * 0.7) * s);
			this.press1(k, fall * fall * 0.75 * strength);
		});
	}

	/** Lay the grass flat along a direction: a dash, a gust from a blow. */
	sweep(x: number, z: number, r: number, dx: number, dz: number, strength: number): void {
		this.each(x, z, r, (k, dist) => {
			const fall = Math.min(1, (1 - dist / r) * 2);
			this.lean(k, dx * strength * fall, dz * strength * fall);
			this.press1(k, 0.55 * strength * fall);
		});
	}

	/** Open a trail along a direction: grass on each side is laid over away from the middle, and lifts again slowly. */
	trail(x: number, z: number, r: number, dx: number, dz: number): void {
		this.each(x, z, r, (k, dist, ox, oz) => {
			const side = ox * -dz + oz * dx;
			const fall = Math.min(1, (1 - dist / r) * 2.5);
			// The edge of the next step must not undo the middle of this one.
			if (fall < this.flat[k]!) return;
			const across = Math.max(-1, Math.min(1, (side / r) * 3)) * 0.8;
			const lx = (dx * 0.55 - dz * across) * fall;
			const lz = (dz * 0.55 + dx * across) * fall;
			this.lean(k, lx, lz);
			this.hx[k] = lx;
			this.hz[k] = lz;
			this.press1(k, fall);
		});
	}

	/**
	 * Take the grass away from under a warning, whatever else pushes it about: a
	 * blade laid flat still covers a ring. Ask every frame; it comes back once nobody does.
	 */
	clear(x: number, z: number, r: number): void {
		this.each(x, z, r, (k, dist) => {
			const want = Math.min(1, (1 - dist / r) * 6);
			if (this.hidden[k] === 0 && this.hide[k] === 0) this.hiding.push(k);
			this.hide[k] = Math.max(this.hide[k]!, want);
		});
	}

	/**
	 * Cut the grass to `to` of its height. Calls `each` for every cell that lost a
	 * good part of its grass just now, and never for one already cut. `fan` is
	 * a swing: it mows `half` radians either side of a unit direction.
	 */
	cut(x: number, z: number, r: number, to: number, each?: (x: number, z: number) => void, fan?: { x: number; z: number; half: number }): void {
		const edge = fan ? Math.cos(fan.half) : 0;
		this.each(x, z, r, (k, dist, ox, oz) => {
			if (fan) {
				if (ox * fan.x + oz * fan.z < dist * edge) return;
				this.mownData[k * 2] = 255;
				this.mown.needsUpdate = true;
			}
			const was = this.left[k]!;
			if (was <= to) return;
			this.left[k] = to;
			this.wake(k);
			if (was - to > 0.3) each?.(x + ox, z + oz);
		});
	}

	/** Step the disturbed cells. True when the texture changed. */
	update(dt: number): boolean {
		this.stepHidden(dt);
		if (!this.active.length) return false;
		const step = Math.min(dt, 1 / 30);
		let kept = 0;
		for (const k of this.active) {
			this.vx[k] = this.vx[k]! + (STIFF * (this.hx[k]! * this.flat[k]! - this.px[k]!) - DAMP * this.vx[k]!) * step;
			this.vz[k] = this.vz[k]! + (STIFF * (this.hz[k]! * this.flat[k]! - this.pz[k]!) - DAMP * this.vz[k]!) * step;
			this.px[k] = this.px[k]! + this.vx[k]! * step;
			this.pz[k] = this.pz[k]! + this.vz[k]! * step;
			this.flat[k] = Math.max(0, this.flat[k]! - LIFT * step);
			const rest = this.flat[k]! < REST && Math.abs(this.px[k]!) + Math.abs(this.pz[k]!) + (Math.abs(this.vx[k]!) + Math.abs(this.vz[k]!)) * 0.1 < REST;
			if (rest) {
				this.hx[k] = this.hz[k] = this.px[k] = this.pz[k] = this.vx[k] = this.vz[k] = this.flat[k] = 0;
				this.isActive[k] = 0;
			} else this.active[kept++] = k;
			this.write(k);
		}
		this.active.length = kept;
		this.texture.needsUpdate = true;
		return true;
	}

	private stepHidden(dt: number): void {
		if (!this.hiding.length) return;
		let kept = 0;
		for (const k of this.hiding) {
			const want = this.hide[k]!;
			const now = this.hidden[k]!;
			this.hidden[k] = now < want ? Math.min(want, now + HIDE * dt) : Math.max(want, now - SHOW * dt);
			this.hide[k] = 0;
			this.mownData[k * 2 + 1] = Math.round(this.hidden[k]! * 255);
			if (this.hidden[k]! > 0) this.hiding[kept++] = k;
		}
		this.hiding.length = kept;
		this.mown.needsUpdate = true;
	}

	dispose(): void {
		this.texture.dispose();
		this.mown.dispose();
		// The next room may already be up.
		if (TRAMPLED.trampleMap.value !== this.texture) return;
		TRAMPLED.trampleMap.value = EMPTY;
		TRAMPLED.mownMap.value = UNCUT;
	}

	private lean(k: number, x: number, z: number): void {
		// The stronger push wins, so two bodies don't add up to more than either.
		if (x * x + z * z < this.px[k]! ** 2 + this.pz[k]! ** 2) return;
		this.px[k] = x;
		this.pz[k] = z;
		this.vx[k] = this.vz[k] = 0;
		this.wake(k);
	}

	private press1(k: number, amount: number): void {
		if (amount <= this.flat[k]!) return;
		this.flat[k] = Math.min(1, amount);
		this.wake(k);
	}

	private wake(k: number): void {
		if (this.isActive[k]) return;
		this.isActive[k] = 1;
		this.active.push(k);
	}

	private write(k: number): void {
		const d = this.data;
		const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
		d[k * 4] = byte(127 + this.px[k]! * 90);
		d[k * 4 + 1] = byte(127 + this.pz[k]! * 90);
		d[k * 4 + 2] = byte(this.flat[k]! * 255);
		d[k * 4 + 3] = byte(this.left[k]! * 255);
	}

	private each(x: number, z: number, r: number, visit: (k: number, dist: number, ox: number, oz: number) => void): void {
		const i0 = Math.max(0, Math.ceil((x - r - this.x0) / FIELD_CELL));
		const i1 = Math.min(this.cols - 1, Math.floor((x + r - this.x0) / FIELD_CELL));
		const j0 = Math.max(0, Math.ceil((z - r - this.z0) / FIELD_CELL));
		const j1 = Math.min(this.rows - 1, Math.floor((z + r - this.z0) / FIELD_CELL));
		for (let j = j0; j <= j1; j++) {
			const oz = this.z0 + j * FIELD_CELL - z;
			for (let i = i0; i <= i1; i++) {
				const ox = this.x0 + i * FIELD_CELL - x;
				const dist = Math.hypot(ox, oz);
				if (dist < r) visit(j * this.cols + i, dist, ox, oz);
			}
		}
	}
}
