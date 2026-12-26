import { registerStrings } from '@core/strings';

export function registerTitleStrings(): void {
	registerStrings({
		'title.name': 'A New Adventure',
		'title.begin': 'Set out as {heir}',
		'title.continue': 'Continue as {heir}',
		'title.settings': 'Settings',
		'title.new': 'New kingdom',
		'title.generation': 'Generation {generation}',
		'title.coins': '{coins} coins banked',
		'title.coins.one': '1 coin banked',
		'title.seals': '{seals} seals broken',
		'title.seals.one': '1 seal broken',
		'title.and': '{first}, {second}',
		'title.erase.question': 'Erase this kingdom?',
		'title.erase.family': "{heir}'s whole family line goes with it, all {generations} generations. This can't be undone.",
		'title.erase.one': "{heir}'s story ends here. This can't be undone.",
		'title.erase.keep': 'Keep this kingdom',
		'title.erase.confirm': 'Erase and start over',
	});
}
