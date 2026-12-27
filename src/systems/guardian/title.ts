import './title.css';

/** The guardian's name over its entrance. */
export interface Title {
	/** `up` (the name) and `bands` are 0..1. */
	show(name: string, up: number, bands: number): void;
	hide(): void;
	dispose(): void;
}

export function createTitle(overlay: HTMLElement): Title {
	const root = document.createElement('div');
	root.className = 'guardian-title';
	root.hidden = true;
	const line = document.createElement('p');
	root.append(line);
	// First in the overlay, so the fade of the room and the menu are drawn over it.
	overlay.prepend(root);
	return {
		show(name, up, bands) {
			root.hidden = false;
			if (line.textContent !== name) line.textContent = name;
			root.style.setProperty('--up', up.toFixed(3));
			root.style.setProperty('--bands', bands.toFixed(3));
		},
		hide: () => void (root.hidden = true),
		dispose: () => root.remove(),
	};
}
