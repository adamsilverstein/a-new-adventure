import { createGame } from '@core/game';
import { parseOptions } from '@core/options';
import { createSystems } from './systems';

const container = document.getElementById('game');
const overlay = document.getElementById('overlay');
if (!container || !overlay) throw new Error('index.html is missing #game or #overlay');

createGame(container, overlay, parseOptions(window.location.search), createSystems()).catch((err: unknown) => {
	console.error('Failed to start the game', err);
	overlay.textContent = 'The game failed to start. See the console for details.';
});
