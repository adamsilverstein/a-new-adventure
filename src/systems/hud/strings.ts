import { registerStrings, t } from '@core/strings';
import type { ItemSource } from '@core/types';

export function registerHudStrings(): void {
	registerStrings({
		'hud.hearts.label': '{hearts} of {max} hearts',
		'hud.pouch.label': '{coins} coins carried',
		'hud.pouch.risk': '{coins} coins carried, at risk',
		'hud.bank.label': '{coins} coins banked',
		'hud.generation': 'Gen {generation}',
		'hud.generation.label': 'Generation {generation}, {heir}',
		'hud.card.generation': 'Generation {generation}',
		'hud.card.sound': 'Press any key, click or tap for sound',
		'hud.interact': 'Press {key} to {verb}',
		'hud.cut': 'Cut',
		'hud.continue.plain': 'Continue',
		'hud.continue': 'Continue as {heir}',
		'hud.death': '{heir} has fallen',
		'hud.death.relic': '{coins} left where they fell',
		'hud.note.author': '- {author}',
		'hud.item.granted': '{item}',
		'hud.announce.damaged': 'Hit. {hearts} of {max} hearts.',
		'hud.announce.shield.2': 'The shield turned a blow. Two left.',
		'hud.announce.shield.1': 'The shield turned a blow. One left.',
		'hud.announce.shield.0': 'The shield turned its last blow, and split.',
		'hud.announce.given': 'A heart given. {hearts} of {max} hearts.',
		'hud.announce.healed': 'Healed. {hearts} of {max} hearts.',
		'hud.announce.banked': 'Banked {amount}. {total} in the bank.',
		// Says where the item came from (#340); a source without its own line falls back to 'Found'.
		'hud.announce.item': 'Found: {item}',
		'hud.announce.item.inherited-chest': 'Inherited: {item}',
		'hud.announce.item.stash': 'Inherited: {item}',
		'hud.announce.item.shrine': 'From the shrine: {item}',
		'hud.announce.item.gift': 'A gift: {item}',
		'hud.announce.item.relic': 'Recovered: {item}',
		'hud.announce.note': 'A note from {author}: {text}',
		'hud.announce.chest-passed': 'The family chest at home is still closed',
		'hud.announce.bark': '{speaker}: {text}',
		'hud.announce.yielded': '{guardian} kneels. Leave the glade to spare it, or strike to slay it.',
		'hud.spell.ready': '{spell} ready',
		'spell.ember': 'Ember',
		'hud.teach.move': 'Move',
		'hud.teach.attack': 'Attack',
		'hud.teach.dash': 'Dash',
		'hud.teach.interact': 'Use',
		// The pointer's star came up (#571), for those who can't see it.
		'hud.announce.pointer': 'A star shows the way on.',
		'hud.announce.dash': 'Press {key} to dash.',
		'hud.announce.dash.touch': 'Use the Dash button to cross.',
		// {key} is a key's or pad button's name. On touch it is the Cast button's glyph, read out as hud.touch.cast (#426).
		'hud.teach.cast': '{spell} found. Press {key} to cast it.',
		'hud.touch.cast': 'Cast',
		'hud.guardian.spare': 'Leave the glade to spare',
		// The troll is spared by leaving the deck, not the room (guardian/, #270).
		'hud.guardian.spare.troll': 'Step off the bridge to spare',
		'hud.announce.yielded.troll': '{guardian} sits down. Step off the bridge to spare it, or strike to slay it.',
		'hud.guardian.slay': 'Strike to slay',
		'hud.guardian.spared': '{guardian} spared.',
		'hud.guardian.slain': '{guardian} slain.',
		// Added after spared, slain or paid while the seal in the guardian's area still stands.
		'hud.guardian.way-open': 'The way to the seal is open.',
		'hud.guardian.passed': '{guardian} lets you pass',
		// The troll's toll paid at its post (guardian/, #278).
		'hud.guardian.paid': '{guardian} takes the toll and steps aside.',
		// M3a (#286): the toll at the prompt and the pouch, the deflect hint, dash charges, the river's turn.
		'hud.toll.short': 'You carry {coins}',
		'hud.toll.needed': '{coins} needed',
		// Beside the pouch in a fight, where loot/'s longer line would lie over the next blow.
		'hud.spilled': '-{coins}',
		'hud.spilled.grab': 'Grab the coins!',
		'hud.announce.spilled': '{coins} coins dropped.',
		'hud.announce.spilled.one': '1 coin dropped.',
		'hud.announce.waits': '{verb}: not while an enemy is near',
		'hud.announce.toll-short': '{verb}. You carry {coins}.',
		'hud.announce.spent': 'Paid {coins}. {pouch} coins carried.',
		'hud.announce.refused': 'Not enough coins. {pouch} of {coins}.',
		'hud.teach.deflect': 'Swing as a bolt reaches you to send it back.',
		'hud.announce.deflect': 'Press {key} as a bolt reaches you to send it back.',
		'hud.announce.deflected': 'Bolt sent back.',
		'hud.teach.armour': 'Strike out of a dash to knock its boat off.',
		'hud.announce.armour': 'Press {dash}, then {key} as you dash, to knock its boat off.',
		'hud.announce.armour-broken': 'Its boat is off. Strike now.',
		'hud.teach.club': 'Wait for his club to stick, then strike.',
		'hud.announce.club': 'Your blows barely mark him. Wait for his club to stick, then press {key}.',
		'hud.announce.club-struck': 'That hurt him.',
		'hud.shield': 'The shield can turn {left} more heavy blows',
		'hud.shield.none': 'The shield has split',
		'hud.shield.one': 'The shield can turn one more heavy blow',
		'hud.dash.label': '{left} of {max} dashes ready',
		'hud.turn.flood': 'A flood year',
		'hud.turn.silt': 'A silt year',
	});
}

/** The screen-reader line for a new item, saying where it came from. */
export function itemAnnouncement(source: ItemSource, item: string): string {
	const key = `hud.announce.item.${source}`;
	return t(t(key) === key ? 'hud.announce.item' : key, { item });
}
