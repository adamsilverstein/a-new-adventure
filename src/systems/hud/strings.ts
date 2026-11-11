import { registerStrings } from '@core/strings';

export function registerHudStrings(): void {
	registerStrings({
		'hud.hearts.label': '{hearts} of {max} hearts',
		'hud.pouch.label': '{coins} coins carried',
		'hud.pouch.risk': '{coins} coins carried, at risk',
		'hud.bank.label': '{coins} coins banked',
		'hud.generation': 'Gen {generation}',
		'hud.generation.label': 'Generation {generation}, {heir}',
		'hud.card.generation': 'Generation {generation}',
		'hud.interact': 'Press {key} to {verb}',
		'hud.continue': 'Continue as {heir}',
		'hud.death': '{heir} has fallen',
		'hud.death.relic': '{coins} left where they fell',
		'hud.note.author': '- {author}',
		'hud.item.granted': '{item}',
		'hud.announce.damaged': 'Hit. {hearts} of {max} hearts.',
		'hud.announce.healed': 'Healed. {hearts} of {max} hearts.',
		'hud.announce.banked': 'Banked {amount}. {total} in the bank.',
		'hud.announce.item': 'Inherited: {item}',
		'hud.announce.note': 'A note from {author}: {text}',
		'hud.announce.bark': '{speaker}: {text}',
		'hud.announce.yielded': '{guardian} kneels. Walk away to spare it, or strike to slay it.',
		'hud.spell.ready': '{spell} ready',
		'spell.ember': 'Ember',
		'hud.teach.move': 'Move',
		'hud.teach.attack': 'Attack',
		'hud.teach.dash': 'Dash',
		'hud.teach.interact': 'Use',
		'hud.teach.cast': '{spell} found. Press {key} to cast it.',
		'hud.guardian.spare': 'Walk away to spare',
		'hud.guardian.slay': 'Strike to slay',
		'hud.guardian.spared': '{guardian} spared.',
		'hud.guardian.slain': '{guardian} slain.',
		// Added after spared or slain while the seal still stands.
		'hud.guardian.way-open': 'The way to the seal is open.',
		'hud.guardian.passed': '{guardian} lets you pass',
		// The troll's toll paid at its post (guardian/, #278).
		'hud.guardian.paid': '{guardian} takes the toll and steps aside.',
	});
}
