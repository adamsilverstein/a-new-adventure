import { addSwell, setScreen, THROUGH_ORDER, throughMaterial } from '@art/through';
import { type ShaderMaterial, SkinnedMesh, Vector3 } from 'three';

/** Warm white: not the blue an enemy shows through a boat in, nor the red of a warning. */
const COLOUR = 0xfff3d6;
const FILL = 0.12;
/** Width of the outline, metres. */
const LINE = 0.035;
/** What is this far in front of the heir's middle or more is something that hides them, metres. Their own body is drawn after the shape, so it doesn't count. */
export const FRONT = 0.3;
/** Frames it is drawn clear for with a new heir, so that its shader is ready before the first fight. */
const WARM_FRAMES = 2;

/**
 * The heir's outline where a guardian stands in front of them (#819), who stays solid. A fill, then a wider
 * copy of the same shape for the line round it.
 */
export class HiddenHeir {
	readonly parts: SkinnedMesh[];
	private warm = WARM_FRAMES;

	/** @param height The heir's, in the mesh's own units. */
	constructor(heir: SkinnedMesh, height: number) {
		if (!heir.geometry.attributes.swellBy) addSwell(heir.geometry);
		const middle = new Vector3(0, height / 2, 0);
		this.parts = [0, LINE].map((swell, i) => {
			const part = new SkinnedMesh(heir.geometry, throughMaterial(COLOUR, 0, middle, FRONT, { swell, upright: true }));
			part.name = i ? 'heir-hidden-line' : 'heir-hidden';
			part.bind(heir.skeleton, heir.bindMatrix);
			part.renderOrder = THROUGH_ORDER + i * 0.1;
			part.frustumCulled = false;
			part.userData.noCutaway = true;
			setScreen(part);
			heir.add(part);
			return part;
		});
	}

	show(on: boolean): void {
		const warming = this.warm > 0;
		if (warming) this.warm--;
		this.parts.forEach((part, i) => {
			part.visible = on || warming;
			(part.material as ShaderMaterial).uniforms.opacity!.value = !on ? 0 : i ? 1 : FILL;
		});
	}

	dispose(): void {
		for (const part of this.parts) {
			part.removeFromParent();
			(part.material as ShaderMaterial).dispose();
		}
	}
}
