import { alarmFrames, STROKE_ORDER, strokeMaterial } from '@art/strokes';
import { prefersReducedMotion } from '@core/motion';
import { type BufferGeometry, type Camera, Group, Mesh } from 'three';

/** Seconds each opening frame holds, and how long the mark stays in all. */
const STEP = 1 / 20;
const LASTS = 0.75;
/** One for each of the ten bodies a room may hold. */
const POOL = 10;
/** The jump: seconds and metres. */
const HOP = { time: 0.32, height: 0.42 } as const;

/** Height of the jump `t` seconds after hearing. None with reduced motion. */
export function hopHeight(t: number): number {
	if (t < 0 || t >= HOP.time || prefersReducedMotion()) return 0;
	const k = t / HOP.time;
	return 4 * k * (1 - k) * HOP.height;
}

interface Slot {
	mesh: Mesh;
	id: string | null;
	at: number;
}

/** The "!" over each enemy that hears the alarm (#615). Pooled, so showing one makes nothing. */
export class AlarmMarks {
	readonly group = new Group();
	private readonly material = strokeMaterial();
	private readonly frames: BufferGeometry[] = alarmFrames();
	private readonly slots: Slot[];

	constructor() {
		this.group.name = 'enemy:alarm-marks';
		// Seen over a bush or a wall: who is coming is worth knowing.
		this.material.depthTest = false;
		this.slots = Array.from({ length: POOL }, () => {
			const mesh = new Mesh(this.frames[0], this.material);
			mesh.visible = false;
			mesh.renderOrder = STROKE_ORDER;
			mesh.userData.noCutaway = true;
			this.group.add(mesh);
			return { mesh, id: null, at: 0 };
		});
	}

	show(id: string): void {
		const slot = this.slots.find((s) => s.id === null) ?? this.slots.reduce((a, b) => (a.at > b.at ? a : b));
		slot.id = id;
		slot.at = 0;
	}

	/** Seconds since `id` heard, or -1 when it has no mark. */
	since(id: string): number {
		return this.slots.find((s) => s.id === id)?.at ?? -1;
	}

	/** Advance in real time. `headOf` says where the foot of each mark goes, or null once its owner has gone. */
	update(dt: number, camera: Camera, headOf: (id: string) => { x: number; y: number; z: number } | null): void {
		for (const s of this.slots) {
			if (s.id === null) continue;
			const head = headOf(s.id);
			if (!head || s.at >= LASTS) {
				s.id = null;
				s.mesh.visible = false;
				continue;
			}
			s.mesh.visible = true;
			s.mesh.geometry = this.frames[Math.min(this.frames.length - 1, Math.floor(s.at / STEP))]!;
			s.mesh.position.set(head.x, head.y, head.z);
			s.mesh.quaternion.copy(camera.quaternion);
			s.at += dt;
		}
	}

	clear(): void {
		for (const s of this.slots) {
			s.id = null;
			s.mesh.visible = false;
		}
	}

	dispose(): void {
		this.group.removeFromParent();
		this.material.dispose();
		for (const f of this.frames) f.dispose();
	}
}
