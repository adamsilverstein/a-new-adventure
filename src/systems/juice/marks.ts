import { MARKS, STROKE_ORDER, strokeMaterial, type MarkKind } from '@art/strokes';
import type { Vec3 } from '@core/types';
import { type BufferGeometry, type Camera, Group, Mesh, Quaternion, Vector3 } from 'three';

/** Seconds each drawn frame holds: two screen frames at 60 Hz. */
const STEP = 1 / 30;
/** Marks sit this far towards the camera from the hit, so the body they land on doesn't bury them. */
const TOWARDS_CAMERA = 1.1;
/** More than the busiest swing lands at once. The oldest gives way. */
const POOL = 16;

/** Size of each further mark in one blow: a swing through a crowd is one burst with echoes, not a heap of stars. */
const ECHO = [1, 0.62, 0.5, 0.42];

interface Slot {
	mesh: Mesh;
	frames: BufferGeometry[];
	/** Seconds since it landed, or Infinity when free. */
	at: number;
	kind: MarkKind;
}

const Z = new Vector3(0, 0, 1);

/** The drawn stars and strokes where a blow lands, turned to the camera and along the blow. Pooled: showing one makes nothing. */
export class Marks {
	readonly group = new Group();
	private readonly material = strokeMaterial();
	private readonly frames = Object.fromEntries(Object.entries(MARKS).map(([k, make]) => [k, make()])) as Record<MarkKind, BufferGeometry[]>;
	private readonly slots: Slot[];
	private next = 0;
	private readonly right = new Vector3();
	private readonly up = new Vector3();
	private readonly back = new Vector3();
	private readonly spin = new Quaternion();

	constructor() {
		this.group.name = 'juice:marks';
		this.slots = Array.from({ length: POOL }, () => {
			const mesh = new Mesh(this.frames.hit[0], this.material);
			mesh.visible = false;
			mesh.renderOrder = STROKE_ORDER;
			mesh.userData.noCutaway = true;
			this.group.add(mesh);
			return { mesh, frames: this.frames.hit, at: Infinity, kind: 'hit' as const };
		});
	}

	/** Marks on screen now, by kind. */
	get showing(): MarkKind[] {
		return this.slots.filter((s) => s.at < s.frames.length * STEP).map((s) => s.kind);
	}

	show(kind: MarkKind, at: Vec3, direction: Vec3, scale: number, camera: Camera): void {
		let together = 0;
		for (const s of this.slots) if (s.at === 0) together++;
		const slot = this.slots[this.next]!;
		this.next = (this.next + 1) % POOL;
		slot.kind = kind;
		slot.frames = this.frames[kind];
		slot.at = 0;
		const { mesh } = slot;
		camera.matrixWorld.extractBasis(this.right, this.up, this.back);
		const x = direction.x * this.right.x + direction.y * this.right.y + direction.z * this.right.z;
		const y = direction.x * this.up.x + direction.y * this.up.y + direction.z * this.up.z;
		mesh.quaternion.setFromRotationMatrix(camera.matrixWorld).multiply(this.spin.setFromAxisAngle(Z, Math.atan2(y, x)));
		mesh.position.set(at.x, at.y, at.z).addScaledVector(this.back, TOWARDS_CAMERA);
		mesh.scale.setScalar(scale * ECHO[Math.min(together, ECHO.length - 1)]!);
		mesh.geometry = slot.frames[0]!;
		mesh.visible = true;
	}

	/** Step the drawn frames in real time. In a hit pause the first two hold, so the blow stays on screen for all of it. */
	update(dt: number, frozen: boolean): void {
		for (const s of this.slots) {
			if (s.at === Infinity) continue;
			const frame = Math.floor(s.at / STEP);
			if (frame >= s.frames.length) {
				s.at = Infinity;
				s.mesh.visible = false;
				continue;
			}
			s.mesh.geometry = s.frames[frame]!;
			s.at = frozen ? Math.max(s.at, Math.min(s.at + dt, STEP * 1.9)) : s.at + dt;
		}
	}

	/** Draw one mark too small to see, so its shader is built before a fight. */
	warm(on: boolean): void {
		const { mesh, at } = this.slots[POOL - 1]!;
		if (at !== Infinity) return;
		mesh.visible = on;
		mesh.scale.setScalar(1e-4);
	}

	clear(): void {
		for (const s of this.slots) {
			s.at = Infinity;
			s.mesh.visible = false;
		}
	}

	dispose(): void {
		for (const frames of Object.values(this.frames)) for (const g of frames) g.dispose();
		this.material.dispose();
	}
}
