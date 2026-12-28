import type { Condition, Storylet } from '../storylets';

/** `[name, when, text, overrides?]`. An empty `when` is small talk: it repeats. Anything else is said once per generation. */
export type Line = [name: string, when: Record<string, Condition>, text: string, extra?: Partial<Storylet>];

/** Who stands where, by role: the village (#55), the forest (#94) and the river (M3a). The role is the `npc` fact a witness line matches on. */
export const WITNESS_NAMES: Record<string, string> = {
	elder: 'Old Maren',
	child: 'Pip',
	shopkeeper: 'Tobin the shopkeeper',
	widow: 'Widow Rowena',
	/** Two stand in woodcutter-camp's `cleared` state (world/, #94), so they share a name. */
	woodcutter: 'A woodcutter',
	/** At ferry-landing once the ferry runs (`FERRY_LANDING_WITNESSES`). */
	ferryman: 'Hobb the ferryman',
	/** The miller's family, in mill-race (`MILL_RACE_WITNESSES`). */
	miller: 'Agnes the miller',
	'miller-child': "Tam, the miller's boy",
	/** In fishers-hut (`FISHERS_HUT_WITNESSES`). The one river witness who may exclaim. */
	'fisher-child': 'Minnow',
	/** The bridge troll: guardian/ owns it and announces its talk with `npc:talked`; its lines are in troll.ts. */
	troll: 'Old Tollan',
};

/** Storylets and their text for one witness. */
export function witness(role: string, lines: Line[]): { storylets: Storylet[]; strings: Record<string, string> } {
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
/** The last heir grew old at home (#589). */
const cameHome = { lastCause: 'banked' } as const;
/** The last heir fell somewhere on the river. */
const diedRiver = { lastCause: 'died', lastArea: 'river' } as const;
// The Old Stag's own memory: since M3a, guardiansSpared and guardiansSlain count the troll too.
const stagSpared = { 'guardian:old-stag:spared': { gte: 1 } } as const;
const stagSlain = { 'guardian:old-stag:slain': { gte: 1 } } as const;
const trollSpared = { 'guardian:troll:spared': { gte: 1 } } as const;
const trollSlain = { 'guardian:troll:slain': { gte: 1 } } as const;
// Facts named by tasks still in flight: the bridge chain (#277), the ferry (#275) and the toll (#278).
const bridgeMended = { 'room:ruined-bridge': 'mended' } as const;
const bridgeFallen = { 'room:ruined-bridge': 'fallen' } as const;
const ferryRuns = { 'room:ferry-landing': 'cleared' } as const;
const trollPaid = { 'guardian:troll:paid': { gte: 1 } } as const;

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
	['changed', { ...died, changedElsewhere: true }, 'Since {lastHeir} fell in the {lastPlace}, the {changedPlace} has not been the same.'],
	['elders', { ...died, generation: { gte: 3 } }, 'I bounced {heirLine} on my knee. Now here you are, {heir}.'],
	['home', cameHome, '{lastHeir} and I grew old across the square from each other. I had someone to wave to.'],
	['many', { deaths: { gte: 3 } }, '{deaths} heirs now. I remember every one of their faces.'],
	['stash', { stashesWaiting: { gte: 1 } }, '{stashHider} hid something in the {stashPlace}, just for you. I promised to tell you.'],
	['spared', stagSpared, 'They say the Old Stag bowed its head to our family. Mercy is long remembered.'],
	['slain', stagSlain, 'The Old Stag is gone, and its fawn keeps the glade now. Tread gently there.'],
	['seal', { sealsBroken: { gte: 1 } }, 'The seal is broken. Your founder would have laughed out loud, I think.'],
	['danger', { danger: { gte: 1 } }, 'The more your family finds, the more comes out to meet you. Never let them get behind you, {heir}.'],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, "That blade has come home. I'd know its glow anywhere."],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood! Plant one by the house someday. Oaks remember too.'],
	// The river (M3a).
	['river.fell', diedRiver, '{lastHeir} fell in the {lastPlace}. Word came down with the river, and we rang the bell.'],
	['river.flood', { riverTurn: 'flood', riverTurnPlace: { exists: true } }, 'Word came down from the river. The {riverTurnPlace} is under water now. Keep to high ground.'],
	['river.flood-unseen', { riverTurn: 'flood', riverTurnPlace: { exists: false } }, 'The river has risen, they say. Keep to high ground past the forest, child.'],
	['river.spared', trollSpared, 'One of ours spared the old bridge troll. It will remember that longer than I will.'],
	['river.fallen', bridgeFallen, 'The old bridge has fallen, child. Take the ford, and mind your footing on the stones.'],
]);

const CHILD = witness('child', [
	['hello', {}, 'I counted every pot in the square. Then your family smashed them all.'],
	['hello-2', {}, "When I grow up I'm going into the forest too!"],
	['first', { generation: 1 }, 'Are you really going to find the treasure? Can I hold it after?'],
	['fell', died, 'Did {lastHeir} really fall in the {lastPlace}? I bet they were brave.'],
	['home', cameHome, 'Did {lastHeir} make that shield? With only a knife? Can I hit it with a stick?'],
	['fell-well', { ...died, lastRoom: 'well-yard' }, '{lastHeir} fell in the {lastPlace}. I put flowers by the well for them.'],
	['relic', { lastRelicWaiting: true }, "There's a shiny pouch in the {lastPlace}. I didn't touch it. Much."],
	['flood', { 'room:well-yard': 'flooded' }, 'The well flooded and now there are frogs! Hundreds! Well, six.'],
	['collapsed', { 'room:pot-corridor': 'collapsed' }, 'The pot corridor floor fell in. I dropped a pebble and never heard it land.'],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Show me the fire trick! Please? Just a little one?'],
	['feather', { 'item:fleet-feather': { gte: 1 } }, 'You dashed so fast! Is it the feather? Can I borrow it?'],
	['spared', stagSpared, "Is it true the Old Stag bowed? I'm practising bowing back."],
	['elders', { generation: { gte: 3 } }, 'My gran says {elderHeir} could jump the whole broken lane. Can you?'],
	// The river (M3a).
	['river.fell', diedRiver, '{lastHeir} got all the way to the river! Is it really bigger than the well?'],
	['river.troll', { 'guardian:troll:met': { gte: 1 } }, 'Is there really a troll at the bridge? Is it bigger than the shop?'],
	['river.feather', { 'item:kingfisher-feather': { gte: 1 } }, 'A kingfisher feather! Do you dash twice now? Show me! Please?'],
	['river.seal', { 'seal:river-seal': true }, 'Two seals broken! Is the castle next? Can I come this time?'],
]);

const SHOPKEEPER = witness('shopkeeper', [
	['hello', {}, 'Rope, lamps, a good loaf. Some things the kingdom keeps the same.'],
	['hello-2', {}, 'Come back with coin, {heir}. Your family always does.'],
	['first', { generation: 1 }, 'Off to find the treasure? Take a loaf. Heroes forget to eat.'],
	['fell', died, 'Poor {lastHeir}. They always paid a coin over the price and said I had earned it.'],
	['home', cameHome, '{lastHeir} bought a loaf from me every morning for years. Good trade, an old hero.'],
	['coins', { ...died, lastCoinsLost: { gte: 10 } }, "{lastCoinsLost} coins left in the {lastPlace}! That's a month of trade, that is."],
	['shop', { 'room:market-street': 'opened-wall' }, 'My shop front fell in! There was a chest in the back. Help yourself, I owe the family.'],
	['flood', { 'room:well-yard': 'flooded' }, "The well flooded, so I'm selling buckets. Don't look at me like that."],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Is that an ember charm? Mind my lamp oil, please.'],
	['lodestone', { 'item:lodestone': { gte: 1 } }, "Coins fly to you like sparrows to crumbs. That's a lodestone, isn't it?"],
	['rich', { bank: { gte: 100 } }, 'The family coffers are fat, {heir}. You can afford the good rope.'],
	['many', { deaths: { gte: 3 } }, '{deaths} heirs have shopped here before you. I keep all their tabs in a little book.'],
	// The river (M3a).
	['river.silt', { riverTurn: 'silt' }, "The river's gone down, they say, and left mud on everything. I'm selling boots now."],
	['river.paid', trollPaid, "A troll charging tolls? I'm in the wrong trade, {heir}."],
	['river.coin', { 'item:ferrymans-coin': { gte: 1 } }, "A ferryman's coin? Don't spend that one here. It's worth more to you."],
	['river.seals', { sealsBroken: { gte: 2 } }, "Two seals broken. I'll have to raise my prices to match the family's fame."],
]);

const WIDOW = witness('widow', [
	['hello', {}, 'My husband cut wood past that gate for forty years. The trees still know his whistle.'],
	['hello-2', {}, 'The forest gate is just there. It creaks, but it holds.'],
	['first', { generation: 1 }, "Going into the forest? Keep to the paths my husband cut. They'll bring you home."],
	['gauntlets', { generation: 1, 'item:founders-gauntlets': { gte: 1 } }, "The founder's gauntlets! My husband swore they could split an oak in one blow."],
	['fell', died, "I lit a lamp in the window for {lastHeir}. I'll light one for you too, {heir}."],
	['home', cameHome, 'No lamp for {lastHeir}. They walked home on their own two feet. I was so glad, {heir}.'],
	['fell-forest', { ...died, lastArea: 'forest' }, 'The {lastPlace} kept {lastHeir}, as the woods once kept my husband. Go carefully.'],
	['elders', { ...died, generation: { gte: 3 } }, '{heirLine}, and now {heir}. The family tree grows a new branch.'],
	['many', { deaths: { gte: 3 } }, '{deaths} lamps burn in my window now. They make the alley warm at night.'],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, 'The ancestor blade, home at last. Even the old trees will bow to that.'],
	['feather', { 'item:fleet-feather': { gte: 1 } }, "A fleet feather? You'll be past the brambles before they catch your cloak."],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood acorn. My husband would have planted it. Old wood, strong heart.'],
	['spared', stagSpared, 'One of ours let the Old Stag walk away. My husband called it the forest\'s oldest friend.'],
	['slain', stagSlain, 'The family felled the Old Stag. The woods are quieter now, and not in a good way.'],
	['seal', { sealsBroken: { gte: 1 } }, "The seal's broken, they say. Whatever was behind it is ours to keep safe now."],
	// The river (M3a).
	['river.fell', diedRiver, "I lit a lamp for {lastHeir}, who fell in the {lastPlace}. I've turned it to face the river."],
	['river.flood', { riverTurn: 'flood' }, 'Water over the river paths again, they say. Mind your feet, and keep your lamp dry.'],
	['river.slain', trollSlain, 'They say the bridge troll is gone. The river sounds lonelier for it, I should think.'],
	['river.moth', { 'item:lantern-moth': { gte: 1 } }, "A lantern moth. My husband said they find what's hidden. Keep it close."],
]);

const WOODCUTTER = witness('woodcutter', [
	['hello', {}, 'We cleared the old path back to the forest edge. Your family walks home quicker now.'],
	['hello-2', {}, "Mind the axe. It's sharper than it looks, and it looks very sharp."],
	['widow', {}, "Tell Rowena by the gate her husband's old axe still hangs here. We keep it oiled."],
	['fell', died, 'We heard about {lastHeir}. The forest is kinder near our fire. Rest a moment.'],
	['fell-forest', { ...died, lastArea: 'forest' }, "We found {lastHeir}'s tracks heading for the {lastPlace}. We'll keep a lamp lit here."],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Keep that ember charm away from the woodpile, if you please.'],
	['spared', stagSpared, 'The Old Stag walks past our camp at dusk now, calm as a cow. That is your family\'s doing.'],
	['slain', stagSlain, 'No stag at dusk anymore. Only the fawn, watching us from the ferns.'],
	// The river (M3a).
	['river.fell', diedRiver, 'We heard {lastHeir} fell in the {lastPlace}. Next time, rest by our fire before the river.'],
	['river.mended', bridgeMended, "They say the troll mended its own bridge. We'd have lent it an axe, if it asked."],
]);

const FERRYMAN = witness('ferryman', [
	['hello', {}, 'Mind the step. The boat is older than I am, and twice as steady.'],
	['hello-2', {}, 'The ferry runs back to the willow gate. It saves your legs, if not your pride.'],
	['hello-3', {}, "I've poled this river since I was your age. It still surprises me most mornings."],
	['fell', diedRiver, "{lastHeir} fell in the {lastPlace}. I'll keep a lantern lit on the jetty for you, {heir}."],
	['fell-here', { ...diedRiver, lastRoom: 'ferry-landing' }, "{lastHeir} fell right here at the {lastPlace}. I've swept the jetty and said a word for them."],
	['pouch', { ...diedRiver, lastRelicWaiting: true }, "{lastHeir}'s pouch still lies in the {lastPlace}. Go and fetch it. I'll hold the boat."],
	// The river's turn elsewhere: the landing has no flood state while the ferry runs.
	['flood', { riverTurn: 'flood', riverTurnPlace: { exists: true } }, "Word is the river's over the {riverTurnPlace} now. It'll be a lively crossing."],
	['silt', { riverTurn: 'silt' }, 'The water has fallen back. I spent all morning poling us off a new sandbar.'],
	['coin', { 'item:ferrymans-coin': { gte: 1 } }, 'You kept my coin. Good. Fetch what your family left behind, and it pays you more.'],
	['spared', trollSpared, 'Your family spared the old troll, I hear. It never once spared me a toll.'],
	['paid', trollPaid, "Your family paid the troll's toll? I'd have taken you halfway for less."],
	['mended', bridgeMended, "The troll has mended its bridge, I hear. Fewer fares for me, but I'm glad of it."],
	['fallen', bridgeFallen, 'The bridge is in the river now. Take the old ford, and mind the casters.'],
]);

const MILLER = witness('miller', [
	['hello', {}, 'The wheel turns, the flour flies, and I sneeze. Same as every day.'],
	['hello-2', {}, 'Mind the race, love. It runs deeper than it looks, and colder.'],
	['hello-3', {}, 'Tam, stop staring at the hero and fetch the sacks.'],
	['fell', diedRiver, "We heard about {lastHeir}, in the {lastPlace}. I've set a loaf aside for you, {heir}."],
	['fell-here', { ...diedRiver, lastRoom: 'mill-race' }, '{lastHeir} fell in our {lastPlace}. We stopped the wheel for a whole afternoon.'],
	['changed', { 'room:mill-race:changed': { exists: true } }, "The race isn't what it was when your family first came by. We'll manage."],
	// mill-race never floods or silts: the miller hears about the room that did.
	['flood', { riverTurn: 'flood', riverTurnPlace: { exists: true } }, "The river's over the {riverTurnPlace}, they say. Tam wants to go and look. He won't."],
	['silt', { riverTurn: 'silt', riverTurnPlace: { exists: true } }, "The flood left silt over the {riverTurnPlace}. Good soil, that, for anyone who'll dig it."],
	['ferry', ferryRuns, "Hobb's ferry is running again. He'll take you back to the willow gate."],
	['fallen', bridgeFallen, 'No bridge now, they say. Folk bound for the ford will want bread for the long way.'],
]);

const MILLER_CHILD = witness('miller-child', [
	['hello', {}, "Mum says I can't go past the race. I've been past it twice."],
	['hello-2', {}, 'I count the turns of the wheel. I lose count at about ninety.'],
	['fell', diedRiver, "I waved to {lastHeir} from the wheel. Mum says they fell in the {lastPlace}. I'll wave to you too."],
	['troll', { 'guardian:troll:met': { gte: 1 } }, 'Is the troll really a thousand years old? Is it older than the mill?'],
	['seal', { 'seal:river-seal': true }, "The river seal broke. Mum says the castle is next, and I'm not to follow you."],
]);

const FISHER_CHILD = witness('fisher-child', [
	['hello', {}, 'I caught three fish today! Well, one fish, three times.'],
	['hello-2', {}, "Shh. I'm watching the water. Fish can hear you think."],
	['hello-3', {}, "I'm going to be the best fisher on the whole river! I've got a stick already!"],
	// The footbridge is gone once the room floods (#308).
	// The first heir here: from the next on it lies at the willow gate (#724). The last two always hold, and put it ahead of all else she has to say.
	['boat', { boat: { exists: false }, 'visited:fishers-hut': true, here: 'fishers-hut', generation: { gte: 1 } }, "Your family can have my boat! I'll leave it at the willow gate, so they can row here!"],
	['chest', { 'item:kingfisher-feather': { exists: false }, 'room:fishers-hut': 'base' }, "There's a chest out on the sandbar! Cross my footbridge and see what's in it!"],
	['feather', { 'item:kingfisher-feather': { gte: 1 } }, "You've got a kingfisher feather! Now you can dash twice, like a real kingfisher!"],
	['fell', diedRiver, "{lastHeir} fell in the {lastPlace}? I'll catch a fish for them. A big one!"],
	['fell-here', { ...diedRiver, lastRoom: 'fishers-hut' }, '{lastHeir} fell right here by the {lastPlace}! I put shells round the spot. See?'],
	// Her own room's flood and silt (#308's states).
	['flood', { 'room:fishers-hut': 'flooded' }, "The river's gone right over my footbridge! Now I fish from the doorstep!"],
	['silt', { 'room:fishers-hut': 'silted' }, 'The water went down, and it took my footbridge with it! I found a boot, though.'],
	['spared', trollSpared, "Is it true your family spared the troll? I'd have shared my fish with it!"],
	['fallen', bridgeFallen, 'The big bridge fell in the river! I heard the splash from here! Nearly.'],
]);

const ALL = [ELDER, CHILD, SHOPKEEPER, WIDOW, WOODCUTTER, FERRYMAN, MILLER, MILLER_CHILD, FISHER_CHILD];

export const WITNESSES: Storylet[] = ALL.flatMap((w) => w.storylets);

export const WITNESS_STRINGS: Record<string, string> = Object.assign(
	{ 'prompt.talk': 'Talk' },
	Object.fromEntries(Object.entries(WITNESS_NAMES).map(([role, name]) => [`story.npc.${role}`, name])),
	...ALL.map((w) => w.strings),
);
