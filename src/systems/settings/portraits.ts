import type { BustPainter } from '@art/look/index';
import type { HeirLook } from '@core/types';
import type { WebGLRenderer } from 'three';
import type { HeirEntry } from './family';

/** Low-res pixels a side; CSS scales them up nearest-neighbour. */
export const PORTRAIT_PIXELS = 56;

/**
 * Painted family tree portraits (D41, option A). The Family tab renders its
 * SVG placeholders as before; `fill` then swaps in a painted portrait for
 * each heir with a look: cached ones at once, new ones one per frame, so
 * opening the tab never stalls. The painter loads on first use, in the same
 * chunk as the card and chest set pieces. Without a renderer, or if the
 * chunk fails, the placeholders stay. Painting stops as soon as the tab
 * isn't showing (`showing`), so none paint during play.
 */
export function createFamilyPortraits(renderer: WebGLRenderer | null, showing: () => boolean) {
	const cache = new Map<string, ImageData>();
	let painter: Promise<BustPainter | null> | null = null;
	let pass = 0;
	let painted = 0;
	let disposed = false;

	const keyFor = (look: HeirLook) => JSON.stringify(look);

	function load(): Promise<BustPainter | null> {
		painter ??= import('@art/look/index')
			.then((m) => (disposed || !renderer ? null : m.createBustPainter(renderer)))
			.catch((error: unknown) => {
				console.warn('Painted portraits unavailable:', error);
				return null;
			});
		return painter;
	}

	function swap(list: HTMLElement, generation: number, image: ImageData): void {
		const placeholder = list.querySelector(`#family-${generation} .family-portrait`);
		if (!placeholder) return;
		const canvas = document.createElement('canvas');
		canvas.width = image.width;
		canvas.height = image.height;
		canvas.getContext('2d')?.putImageData(image, 0, 0);
		canvas.className = 'family-portrait family-portrait-painted';
		canvas.setAttribute('role', 'img');
		canvas.setAttribute('aria-label', placeholder.getAttribute('aria-label') ?? '');
		placeholder.replaceWith(canvas);
	}

	return {
		/** Swap the placeholders in `list` (just rendered from `heirs`) for painted portraits. */
		fill(list: HTMLElement, heirs: HeirEntry[]): void {
			if (!renderer) return;
			const run = ++pass;
			const todo: { generation: number; look: HeirLook; key: string }[] = [];
			for (const heir of heirs) {
				if (!heir.look) continue;
				const key = keyFor(heir.look);
				const hit = cache.get(key);
				if (hit) swap(list, heir.generation, hit);
				else todo.push({ generation: heir.generation, look: heir.look, key });
			}
			if (!todo.length) return;
			void load().then(async (p) => {
				if (!p || run !== pass) return;
				// Compile the portrait's shaders off the main thread first, where the browser can.
				await p.warm(todo[0]!.look);
				const next = () => {
					// A newer fill, the menu closing or the tab changing (stop, or no longer showing), or a closed game ends this run.
					if (run !== pass || disposed || !showing()) return;
					const job = todo.shift();
					if (!job) return;
					const image = cache.get(job.key) ?? p.paint(job.look, PORTRAIT_PIXELS);
					if (!cache.has(job.key)) painted++;
					cache.set(job.key, image);
					swap(list, job.generation, image);
					requestAnimationFrame(next);
				};
				next();
			});
		},
		/** Drop what's left of the queue: the Family tab closed, so nothing paints during play. */
		stop(): void {
			pass++;
		},
		/** For tests: portraits painted so far, and how many are cached. */
		stats: () => ({ painted, cached: cache.size }),
		dispose(): void {
			disposed = true;
			void painter?.then((p) => p?.dispose());
		},
	};
}
