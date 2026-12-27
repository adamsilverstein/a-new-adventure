import { BackSide, Box3, type BufferAttribute, type BufferGeometry, DoubleSide, type InterleavedBufferAttribute, type Material, Matrix4, Mesh, Ray, type Raycaster, SkinnedMesh, Vector3 } from 'three';

/** Triangles to a run. */
const RUN = 32;
/** Smaller meshes than this are as quick to test whole. */
const LEAST = 256;

interface Runs {
	position: BufferAttribute | InterleavedBufferAttribute;
	version: number;
	boxes: Box3[];
}

const known = new WeakMap<BufferGeometry, Runs>();
const [a, b, c, at] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const inverse = new Matrix4();
const local = new Ray();

const versionOf = (p: BufferAttribute | InterleavedBufferAttribute): number => ('data' in p ? p.data.version : p.version);

/** A box round each run of triangles. A mesh joined from parts has each part's triangles together, so the boxes are small. */
function runsOf(geometry: BufferGeometry): Runs {
	const position = geometry.getAttribute('position');
	const version = versionOf(position);
	const old = known.get(geometry);
	if (old?.position === position && old.version === version) return old;
	const { index } = geometry;
	const corners = index?.count ?? position.count;
	const boxes: Box3[] = [];
	for (let i = 0; i < corners; i++) {
		if (i % (RUN * 3) === 0) boxes.push(new Box3());
		boxes[boxes.length - 1]!.expandByPoint(a.fromBufferAttribute(position, index ? index.getX(i) : i));
	}
	const runs = { position, version, boxes };
	known.set(geometry, runs);
	return runs;
}

/**
 * Whether anything of `mesh` is on the ray: the answer three's own raycast gives, without testing every
 * triangle of a large mesh (#740). A house is thousands of them, and most lines past it only cross its box.
 */
export function blocks(ray: Raycaster, mesh: Mesh): boolean {
	if (!mesh.layers.test(ray.layers)) return false;
	const { geometry } = mesh;
	const position = geometry.getAttribute('position');
	const corners = geometry.index?.count ?? position?.count ?? 0;
	const whole = geometry.drawRange.start === 0 && geometry.drawRange.count >= corners;
	const plain = mesh.raycast === Mesh.prototype.raycast && !(mesh instanceof SkinnedMesh) && !Array.isArray(mesh.material) && !Object.keys(geometry.morphAttributes).length;
	if (corners < LEAST * 3 || !whole || !plain) return ray.intersectObject(mesh, false).length > 0;

	local.copy(ray.ray).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
	if (!geometry.boundingBox) geometry.computeBoundingBox();
	if (!local.intersectsBox(geometry.boundingBox!)) return false;
	const { side } = mesh.material as Material;
	const { index } = geometry;
	const { boxes } = runsOf(geometry);
	for (const [n, box] of boxes.entries()) {
		if (!local.intersectsBox(box)) continue;
		const end = Math.min(corners, (n + 1) * RUN * 3);
		for (let i = n * RUN * 3; i < end; i += 3) {
			const [p, q, r] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
			a.fromBufferAttribute(position, p);
			b.fromBufferAttribute(position, q);
			c.fromBufferAttribute(position, r);
			const hit = side === BackSide ? local.intersectTriangle(c, b, a, true, at) : local.intersectTriangle(a, b, c, side !== DoubleSide, at);
			if (!hit) continue;
			const far = at.applyMatrix4(mesh.matrixWorld).distanceTo(ray.ray.origin);
			if (far >= ray.near && far <= ray.far) return true;
		}
	}
	return false;
}
