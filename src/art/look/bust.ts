import type { HeirLook } from '@core/types';
import type { WebGLRenderer } from 'three';
import { LOOKS, PixelLook } from './pixel-look';
import { buildPortrait, type PortraitStage } from './portrait';

/** Painted head-and-shoulders portraits for the family tree, square, in the painted set-piece look. */
export interface BustPainter {
	/** One heir's portrait, `size` pixels square, ready for a 2D canvas. */
	paint(look: HeirLook, size: number): ImageData;
	dispose(): void;
}

/** One stage reused for every heir: the sky, land and lights are built once, the heir is swapped in. */
export function createBustPainter(renderer: WebGLRenderer): BustPainter {
	const pixel = new PixelLook(renderer, LOOKS.painted);
	let stage: PortraitStage | null = null;
	return {
		paint(look, size) {
			if (stage) stage.setHeir(look);
			else stage = buildPortrait(look, 'bust');
			return pixel.capture(stage.scene, stage.camera, size, size);
		},
		dispose() {
			pixel.dispose();
			stage?.dispose();
		},
	};
}
