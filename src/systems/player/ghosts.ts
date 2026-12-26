import { Group, type Mesh, MeshBasicMaterial, Skeleton, SkinnedMesh } from 'three';

/** A skeleton that keeps the pose it was given: the renderer updates every skeleton it draws. */
class HeldPose extends Skeleton {
	override update(): void {}

	/** Copy the pose `from` holds now, in world space. */
	hold(from: Skeleton): void {
		// Three pads the arrays differently once a texture is made, so copy the bones and no more.
		this.boneMatrices!.set(from.boneMatrices!.subarray(0, from.bones.length * 16));
		if (this.boneTexture) this.boneTexture.needsUpdate = true;
	}
}

interface Ghost {
	mesh: SkinnedMesh;
	pose: HeldPose;
	/** Seconds it still shows for; 0 when free. */
	left: number;
	/** Where the heir stood, on XZ. */
	x: number;
	z: number;
}

/** A silhouette shows once the heir is this far from it, metres: any nearer and it would cover the heir. */
const CLEAR = 0.75;

/** Newest to oldest: pale, gold, deep amber. Not red, which is an enemy's warning. */
const COLOURS = [0xfff0c0, 0xffc24a, 0xc9692a];

/**
 * Flat silhouettes of the heir left standing along a dash, like held frames of animation. Each copies the
 * heir's bones as they stood, so no geometry is made for it; all of them are built with the heir.
 */
export class Ghosts {
	readonly group = new Group();
	private ghosts: Ghost[] = [];
	private readonly materials = COLOURS.map((color) => new MeshBasicMaterial({ color, toneMapped: false, fog: false }));
	private next = 0;
	/** Frames left to draw the empty ghosts for, so their shader is ready before the first dash. */
	private warm = 0;

	constructor() {
		this.group.name = 'heir-ghosts';
	}

	get count(): number {
		return this.ghosts.filter((g) => g.left > 0).length;
	}

	/** Make the silhouettes for a newly built heir. */
	setHeir(heir: SkinnedMesh): void {
		this.clearHeir();
		this.ghosts = this.materials.map((material) => {
			const pose = new HeldPose(heir.skeleton.bones, heir.skeleton.boneInverses);
			pose.computeBoneTexture();
			// All zeros draw nothing: every corner lands on one point.
			pose.boneMatrices!.fill(0);
			const mesh = new SkinnedMesh(heir.geometry, material);
			mesh.name = 'heir-ghost';
			mesh.bind(pose, heir.bindMatrix);
			mesh.frustumCulled = false;
			mesh.userData.noCutaway = true;
			this.group.add(mesh);
			return { mesh, pose, left: 0, x: 0, z: 0 };
		});
		this.warm = 2;
	}

	/** Leave a silhouette of `heir` where it stands. Its world matrices must be up to date. */
	drop(heir: SkinnedMesh, seconds: number, x: number, z: number): void {
		const g = this.ghosts[this.next];
		if (!g) return;
		this.next = (this.next + 1) % this.ghosts.length;
		heir.skeleton.update();
		g.pose.hold(heir.skeleton);
		g.left = seconds;
		g.x = x;
		g.z = z;
	}

	/** @param x @param z Where the heir is now. */
	update(dt: number, x: number, z: number): void {
		const warming = this.warm > 0;
		if (warming) this.warm--;
		// The newest is palest, whichever slot it is in.
		for (let i = 0; i < this.ghosts.length; i++) {
			const g = this.ghosts[i]!;
			g.left = Math.max(0, g.left - dt);
			g.mesh.visible = (g.left > 0 && Math.hypot(g.x - x, g.z - z) >= CLEAR) || warming;
			const age = (this.next - 1 - i + this.ghosts.length * 2) % this.ghosts.length;
			(g.mesh as Mesh).material = this.materials[age]!;
		}
	}

	clear(): void {
		for (const g of this.ghosts) g.left = 0;
	}

	clearHeir(): void {
		for (const g of this.ghosts) {
			this.group.remove(g.mesh);
			g.pose.dispose();
		}
		this.ghosts = [];
		this.next = 0;
	}

	dispose(): void {
		this.clearHeir();
		for (const m of this.materials) m.dispose();
	}
}
