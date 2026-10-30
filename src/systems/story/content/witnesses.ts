import type { Condition, Storylet } from '../storylets';

/** `[name, when, text, overrides?]`. An empty `when` is small talk: it repeats. Anything else is said once per generation. */
type Line = [name: string, when: Record<string, Condition>, text: string, extra?: Partial<Storylet>];

/** Who stands in the village, by role (the roles #55 places). The role is the `npc` fact a witness line matches on. */
export const WITNESS_NAMES: Record<string, string> = {
	elder: 'Old Maren',
	child: 'Pip',
	shopkeeper: 'Tobin the shopkeeper',
	widow: 'Widow Rowena',
	/** Two stand in woodcutter-camp's `cleared` state (world/, #94), so they share a name. */
	woodcutter: 'A woodcutter',
};

/** Storylets and their text for one witness. */
function witness(role: string, lines: Line[]): { storylets: Storylet[]; strings: Record<string, string> } {
	const storylets: Storylet[] = [];
	const strings: Record<string, string> = {};
	for (const [name, when, text, extra] of lines) {
		const line = `story.${role}.${name}`;
		const smallTalk = Object.keys(when).length === 0;
		storylets.push({ id: `${role}.${name}`, channel: 'bark', when: { npc: role, ...when }, line, speaker: `story.npc.${role}`, cooldown: smallTalk ? 0 : 1, ...extra });
		strings[line] = text;
	}
	return { storylets, strings };
}

const died = { lastCause: 'died' } as const;

const ELDER = witness('elder', [
	['hello', {}, 'Bank your coins, child. A full pouch is a heavy thing to lose.'],
	['hello-2', {}, 'This oak was a sapling when your founder was a girl. We have both grown old watching your family.'],
	['oath', { generation: 1 }, 'Your founder sealed the treasure away, {heir}. Every one of us grew up on that story.'],
	['oath-gate', { generation: 1 }, 'Mind the forest gate. The old tales say the seal lies somewhere past it.'],
	['founder', { generation: { gte: 2 } }, '{founder} sat under this oak as a child. You have the very same frown.'],
	// Says where, so it outranks the founder line the first time a new heir asks.
	['fell', { ...died, lastPlace: { exists: true } }, '{lastHeir} fell in the {lastPlace}. We rang the bell for them at dusk.'],
	// Coins waiting matter most: one more condition than the other death lines.
	['fell-relic', { ...died, lastRelicWaiting: true, lastCoinsLost: { gte: 1 } }, "{lastHeir}'s coins still lie in the {lastPlace}. Go and bring them home."],
	['fell-forest', { ...died, lastArea: 'forest' }, '{lastHeir} fell in the {lastPlace}. The forest keeps what it takes, for a while.'],
	['changed', { ...died, changedThisGeneration: { gte: 1 } }, 'Since {lastHeir} fell in the {lastPlace}, the {changedPlace} has not been the same.'],
	['elders', { ...died, generation: { gte: 3 } }, 'I bounced {elderHeir} on my knee, then {lastHeir}. Now here you are, {heir}.'],
	['many', { deaths: { gte: 3 } }, '{deaths} heirs now. I remember every one of their faces.'],
	['stash', { stashesWaiting: { gte: 1 } }, '{stashHider} hid something in the {stashPlace}, just for you. I promised to tell you.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'They say the Old Stag bowed its head to our family. Mercy is long remembered.'],
	['slain', { guardiansSlain: { gte: 1 } }, 'The Old Stag is gone, and its fawn keeps the glade now. Tread gently there.'],
	['seal', { sealsBroken: { gte: 1 } }, 'The seal is broken. Your founder would have laughed out loud, I think.'],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, "That blade has come home. I'd know its glow anywhere."],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood! Plant one by the house someday. Oaks remember too.'],
]);

const CHILD = witness('child', [
	['hello', {}, 'I counted every pot in the square. Then your family smashed them all.'],
	['hello-2', {}, "When I grow up I'm going into the forest too!"],
	['first', { generation: 1 }, 'Are you really going to find the treasure? Can I hold it after?'],
	['fell', died, 'Did {lastHeir} really fall in the {lastPlace}? I bet they were brave.'],
	['fell-well', { ...died, lastRoom: 'well-yard' }, '{lastHeir} fell in the {lastPlace}. I put flowers by the well for them.'],
	['relic', { lastRelicWaiting: true }, "There's a shiny pouch in the {lastPlace}. I didn't touch it. Much."],
	['flood', { 'room:well-yard': 'flooded' }, 'The well flooded and now there are frogs! Hundreds! Well, six.'],
	['collapsed', { 'room:pot-corridor': 'collapsed' }, 'The pot corridor floor fell in. I dropped a pebble and never heard it land.'],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Show me the fire trick! Please? Just a little one?'],
	['feather', { 'item:fleet-feather': { gte: 1 } }, 'You dashed so fast! Is it the feather? Can I borrow it?'],
	['spared', { guardiansSpared: { gte: 1 } }, "Is it true the Old Stag bowed? I'm practising bowing back."],
	['elders', { generation: { gte: 3 } }, 'My gran says {elderHeir} could jump the whole broken lane. Can you?'],
]);

const SHOPKEEPER = witness('shopkeeper', [
	['hello', {}, 'Rope, lamps, a good loaf. Some things the kingdom keeps the same.'],
	['hello-2', {}, 'Come back with coin, {heir}. Your family always does.'],
	['first', { generation: 1 }, 'Off to find the treasure? Take a loaf. Heroes forget to eat.'],
	['fell', died, 'Poor {lastHeir}. They always paid a coin over the price and said I had earned it.'],
	['coins', { ...died, lastCoinsLost: { gte: 10 } }, "{lastCoinsLost} coins left in the {lastPlace}! That's a month of trade, that is."],
	['shop', { 'room:market-street': 'opened-wall' }, 'My shop front fell in! There was a chest in the back. Help yourself, I owe the family.'],
	['flood', { 'room:well-yard': 'flooded' }, "The well flooded, so I'm selling buckets. Don't look at me like that."],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Is that an ember charm? Mind my lamp oil, please.'],
	['lodestone', { 'item:lodestone': { gte: 1 } }, "Coins fly to you like sparrows to crumbs. That's a lodestone, isn't it?"],
	['rich', { bank: { gte: 100 } }, 'The family coffers are fat, {heir}. You can afford the good rope.'],
	['many', { deaths: { gte: 3 } }, '{deaths} heirs have shopped here before you. I keep all their tabs in a little book.'],
]);

const WIDOW = witness('widow', [
	['hello', {}, 'My husband cut wood past that gate for forty years. The trees still know his whistle.'],
	['hello-2', {}, 'The forest gate is just there. It creaks, but it holds.'],
	['first', { generation: 1 }, "Going into the forest? Keep to the paths my husband cut. They'll bring you home."],
	['gauntlets', { generation: 1, 'item:founders-gauntlets': { gte: 1 } }, "The founder's gauntlets! My husband swore they could split an oak in one blow."],
	['fell', died, "I lit a lamp in the window for {lastHeir}. I'll light one for you too, {heir}."],
	['fell-forest', { ...died, lastArea: 'forest' }, 'The {lastPlace} kept {lastHeir}, as the woods once kept my husband. Go carefully.'],
	['elders', { ...died, generation: { gte: 3 } }, '{elderHeir}, then {lastHeir}, and now {heir}. The family tree grows a new branch.'],
	['many', { deaths: { gte: 3 } }, '{deaths} lamps burn in my window now. They make the alley warm at night.'],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, 'The ancestor blade, home at last. Even the old trees will bow to that.'],
	['feather', { 'item:fleet-feather': { gte: 1 } }, "A fleet feather? You'll be past the brambles before they catch your cloak."],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood acorn. My husband would have planted it. Old wood, strong heart.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'One of ours let the Old Stag walk away. My husband called it the forest\'s oldest friend.'],
	['slain', { guardiansSlain: { gte: 1 } }, 'The family felled the Old Stag. The woods are quieter now, and not in a good way.'],
	['seal', { sealsBroken: { gte: 1 } }, "The seal's broken, they say. Whatever was behind it is ours to keep safe now."],
]);

const WOODCUTTER = witness('woodcutter', [
	['hello', {}, 'We cleared the old path back to the forest edge. Your family walks home quicker now.'],
	['hello-2', {}, "Mind the axe. It's sharper than it looks, and it looks very sharp."],
	['widow', {}, "Tell Rowena by the gate her husband's old axe still hangs here. We keep it oiled."],
	['fell', died, 'We heard about {lastHeir}. The forest is kinder near our fire. Rest a moment.'],
	['fell-forest', { ...died, lastArea: 'forest' }, "We found {lastHeir}'s tracks heading for the {lastPlace}. We'll keep a lamp lit here."],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Keep that ember charm away from the woodpile, if you please.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'The Old Stag walks past our camp at dusk now, calm as a cow. That is your family\'s doing.'],
	['slain', { guardiansSlain: { gte: 1 } }, 'No stag at dusk anymore. Only the fawn, watching us from the ferns.'],
]);

const ALL = [ELDER, CHILD, SHOPKEEPER, WIDOW, WOODCUTTER];

export const WITNESSES: Storylet[] = ALL.flatMap((w) => w.storylets);

export const WITNESS_STRINGS: Record<string, string> = Object.assign(
	{ 'prompt.talk': 'Talk' },
	Object.fromEntries(Object.entries(WITNESS_NAMES).map(([role, name]) => [`story.npc.${role}`, name])),
	...ALL.map((w) => w.strings),
);
