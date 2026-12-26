import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { TROLL } from './tuning';

/** The heir's body, which the sweep only has to touch: the mark's edge is where standing is safe. */
const HEIR_RADIUS = 0.45;
/** How far round to each side the mark goes, radians from straight ahead. */
const HALF = 1.9;
const SEGMENTS = 48;
const RIM = 0.13;
const FRONT = 0.16;
/** The share filled as the wind-up starts, so its side shows at once. */
const START = 0.16;

const FILL = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.3, side: DoubleSide, depthWrite: false });

/** Distance from the troll to the edge of the sweep's hit circle, `angle` radians round from straight ahead. */
export function sweepEdge(angle: number): number {
	const { reach, hitRadius } = TROLL.sweep;
	const r = hitRadius + HEIR_RADIUS;
	return reach * Math.cos(angle) + Math.sqrt(r * r - (reach * Math.sin(angle)) ** 2);
}

/** Share of the mark filled, `tell` (0..1) through the wind-up. Full is when it lands. */
export const sweepFill = (tell: number): number => START + (1 - START) * Math.min(1, Math.max(0, tell));

/** A band from `inner` to the edge, in the ground plane, its triangles in order from the club's side (-x) to the other. */
function band(inner: (edge: number) => number): BufferGeometry {
	const at: number[] = [];
	const point = (i: number, out: boolean): [number, number, number] => {
		const a = -HALF + (2 * HALF * i) / SEGMENTS;
		const r = out ? sweepEdge(a) : inner(sweepEdge(a));
		return [Math.sin(a) * r, 0, Math.cos(a) * r];
	};
	for (let i = 0; i < SEGMENTS; i++) at.push(...point(i, false), ...point(i, true), ...point(i + 1, true), ...point(i, false), ...point(i + 1, true), ...point(i + 1, false));
	const g = new BufferGeometry();
	g.setAttribute('position', new Float32BufferAttribute(at, 3));
	return g;
}

/**
 * The sweep's warning on the ground: the edge of what it hits, filling round from the side the club
 * comes from. In the troll's own space, facing +z, with the club in the hand at -x.
 */
export function createSweepMark(red: MeshBasicMaterial): { group: Group; set(tell: number | null): void; dispose(): void } {
	const group = new Group();
	group.name = 'guardian:troll:sweep';
	group.position.y = 0.03;
	group.visible = false;
	const fill = new Mesh(band(() => 0), FILL);
	const rim = new Mesh(band((edge) => edge - RIM), red);
	// The front of the fill: the club's own path round.
	const front = new Mesh(new PlaneGeometry(FRONT, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), red);
	group.add(fill, rim, front);
	return {
		group,
		set(tell) {
			group.visible = tell !== null;
			if (tell === null) return;
			const share = sweepFill(tell);
			fill.geometry.setDrawRange(0, Math.round(SEGMENTS * share) * 6);
			const angle = HALF * (2 * share - 1);
			front.rotation.y = angle;
			front.scale.z = sweepEdge(angle);
		},
		dispose() {
			fill.geometry.dispose();
			rim.geometry.dispose();
			front.geometry.dispose();
		},
	};
}
