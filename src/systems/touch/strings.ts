import { registerStrings } from '@core/strings';

/** The buttons are wordless: these are their names for screen readers, the words the first-run panel uses. */
export function registerTouchStrings(): void {
	registerStrings({
		'touch.attack': 'Attack',
		'touch.dash': 'Dash',
		'touch.cast': 'Cast',
		'touch.interact': 'Use',
		'touch.pause': 'Pause',
		'touch.map': 'Map',
	});
}
