import type { HeirLook } from '@core/types';
import type { WebGLRenderer } from 'three';
import { LOOKS, PixelLook } from './pixel-look';
import { buildPortrait, type PortraitStage } from './portrait';

/** Painted head-and-shoulders portraits for the family tree, square, in the painted set-piece look. */
export interface BustPainter {
	/** One heir's portrait, `size` pixels square, ready for a 2D canvas. */
	paint(look: HeirLook, size: number): ImageData;
	/** Build the stage for `look` and compile its shaders, in parallel where the browser supports it. */
	warm(look: HeirLook): Promise<void>;
	dispose(): void;
}

/** One stage reused for every heir: the sky, land and lights are built once, the heir is swapped in. */
export function createBustPainter(renderer: WebGLRenderer): BustPainter {
	const pixel = new PixelLook(renderer, LOOKS.painted);
	let stage: PortraitStage | null = null;
	let current = '';
	const use = (look: HeirLook): PortraitStage => {
		const key = JSON.stringify(look);
		if (!stage) stage = buildPortrait(look, 'bust');
		else if (key !== current) stage.setHeir(look);
		current = key;
		return stage;
	};
	return {
		async warm(look) {
			const s = use(look);
			await pixel.compile(s.scene, s.camera);
		},
		paint(look, size) {
			const s = use(look);
			return pixel.capture(s.scene, s.camera, size, size);
		},
		dispose() {
			pixel.dispose();
			stage?.dispose();
		},
	};
}
