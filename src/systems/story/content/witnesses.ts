import type { Condition, Storylet } from '../storylets';

/** `[name, when, text, overrides?]`. An empty `when` is small talk: it repeats. Anything else is said once per generation. */
type Line = [name: string, when: Record<string, Condition>, text: string, extra?: Partial<Storylet>];

/** Who stands in the village, by role. The role is the `npc` fact a witness line matches on. */
export const WITNESS_NAMES: Record<string, string> = {
	elder: 'Old Maren',
	baker: 'Tobin the baker',
	smith: 'Hild the smith',
	keeper: 'Sister Agnes',
	child: 'Pip',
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
	['hello-2', {}, 'The square was quieter before your family went looking for trouble. I like it better now.'],
	['oath', { generation: 1 }, 'Your founder sealed the treasure away, {heir}. Every one of us grew up on that story.'],
	['oath-gate', { generation: 1 }, 'Mind the forest gate. The old tales say the seal lies somewhere past it.'],
	['fell', died, '{lastHeir} fell in the {lastPlace}. We rang the bell for them at dusk.'],
	['fell-relic', { ...died, lastRelicWaiting: true }, "{lastHeir}'s coins still lie in the {lastPlace}. Go and bring them home."],
	['fell-forest', { ...died, lastArea: 'forest' }, '{lastHeir} fell in the {lastPlace}. The forest keeps what it takes, for a while.'],
	['changed', { ...died, changedThisGeneration: { gte: 1 } }, 'Since {lastHeir} fell in the {lastPlace}, the {changedPlace} has not been the same.'],
	['elders', { ...died, generation: { gte: 3 } }, 'I bounced {elderHeir} on my knee, then {lastHeir}. Now here you are, {heir}.'],
	['many', { deaths: { gte: 3 } }, '{deaths} heirs now. I remember every one of their faces.'],
	['stash', { stashesWaiting: { gte: 1 } }, '{stashHider} hid something in the {stashPlace}, just for you. I promised to tell you.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'They say the Old Stag bowed its head to our family. Mercy is long remembered.'],
	['slain', { guardiansSlain: { gte: 1 } }, 'The Old Stag is gone, and its fawn keeps the glade now. Tread gently there.'],
	['seal', { sealsBroken: { gte: 1 } }, 'The seal is broken. Your founder would have laughed out loud, I think.'],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, "That blade has come home. I'd know its glow anywhere."],
]);

const BAKER = witness('baker', [
	['hello', {}, 'Fresh rolls at dawn, same as always. Some things the kingdom keeps the same.'],
	['hello-2', {}, 'Come back hungry, {heir}. Your family always does.'],
	['first', { generation: 1 }, 'Off to find the treasure? Take a roll. Heroes forget to eat.'],
	['fell', died, 'Poor {lastHeir}. They always took the burnt loaf so nobody else had to.'],
	['coins', { ...died, lastCoinsLost: { gte: 10 } }, "{lastCoinsLost} coins left in the {lastPlace}! That's a year of flour, that is."],
	['shop', { 'room:market-street': 'opened-wall' }, 'My shop front fell in! There was a chest in the back. Help yourself, I owe the family.'],
	['flood', { 'room:well-yard': 'flooded' }, "The well flooded, so I'm baking with rainwater. Don't tell anyone."],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Is that an ember charm? Mind my ovens, they are hot enough already.'],
	['lodestone', { 'item:lodestone': { gte: 1 } }, "Coins fly to you like sparrows to crumbs. That's a lodestone, isn't it?"],
	['rich', { bank: { gte: 100 } }, 'The family coffers are fat, {heir}. You can afford a cake.'],
	['many', { deaths: { gte: 3 } }, "I've baked a farewell loaf for {deaths} heirs. I'd rather bake a wedding cake."],
]);

const SMITH = witness('smith', [
	['hello', {}, "Hold your sword like it's a promise, not a stick."],
	['hello-2', {}, 'The forest gate is just north of here. It creaks, but it holds.'],
	['gauntlets', { generation: 1, 'item:founders-gauntlets': { gte: 1 } }, "The founder's gauntlets! Swing hard and no pot will stand a chance."],
	['fell', died, "I sharpened {lastHeir}'s sword the morning they left. It's yours now, keen as ever."],
	['fell-forest', { ...died, lastArea: 'forest' }, "{lastHeir} went into the {lastPlace} and didn't come back. Go armed, {heir}."],
	['blade', { 'item:ancestor-blade': { gte: 1 } }, 'The ancestor blade. I could never forge its like. Nobody could.'],
	['feather', { 'item:fleet-feather': { gte: 1 } }, "A fleet feather? You'll dash clean past my anvil."],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood acorn. Old wood, strong heart. It suits you.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'One of ours let the Old Stag walk away. Strong arms are good. Kind ones are better.'],
	['slain', { guardiansSlain: { gte: 1 } }, "The family felled the Old Stag. I'll not cut wood near that glade again."],
	['seal', { sealsBroken: { gte: 1 } }, "The seal's broken, they say. Whatever was behind it is ours to keep safe now."],
]);

const KEEPER = witness('keeper', [
	['hello', {}, 'Light a candle if you like. The chapel keeps every name.'],
	['hello-2', {}, 'The bells are old, but they still know the family tune.'],
	['oath', { generation: 1 }, "Every evening we tell the founder's story here. One day we'll tell yours."],
	['fell', died, "We said {lastHeir}'s name at evensong. The {lastPlace} won't forget them either."],
	['founder', { generation: { gte: 2 } }, '{founder} sat in that pew as a child. You have the very same frown.'],
	['elders', { ...died, generation: { gte: 3 } }, '{elderHeir}, then {lastHeir}, and now {heir}. The family tree grows a new branch.'],
	['many', { deaths: { gte: 3 } }, '{deaths} candles burn for the family now. They make the chapel warm.'],
	['acorn', { 'item:heartwood-acorn': { gte: 1 } }, 'Heartwood! The founder planted an oak by this door from just such an acorn.'],
	['spared', { guardiansSpared: { gte: 1 } }, 'Mercy for the Old Stag. That will be told here long after we are gone.'],
	['seal', { sealsBroken: { gte: 1 } }, "The seal is open, and the bells rang all by themselves. I'm sure of it."],
]);

const CHILD = witness('child', [
	['hello', {}, 'I can see the whole sky in the well. Want to look?'],
	['hello-2', {}, "When I grow up I'm going into the forest too!"],
	['fell', died, 'Did {lastHeir} really fall in the {lastPlace}? I bet they were brave.'],
	['fell-here', { ...died, lastRoom: 'well-yard' }, '{lastHeir} fell right here in the {lastPlace}. I put flowers by the well.'],
	['relic', { lastRelicWaiting: true }, "There's a shiny pouch in the {lastPlace}. I didn't touch it. Much."],
	['flood', { 'room:well-yard': 'flooded' }, 'The well flooded and now there are frogs! Hundreds! Well, six.'],
	['collapsed', { 'room:pot-corridor': 'collapsed' }, 'The pot corridor floor fell in. I dropped a pebble and never heard it land.'],
	['ember', { 'item:ember-charm': { gte: 1 } }, 'Show me the fire trick! Please? Just a little one?'],
	['spared', { guardiansSpared: { gte: 1 } }, "Is it true the Old Stag bowed? I'm practising bowing back."],
	['elders', { generation: { gte: 3 } }, 'My gran says {elderHeir} could jump the whole broken lane. Can you?'],
]);

const ALL = [ELDER, BAKER, SMITH, KEEPER, CHILD];

export const WITNESSES: Storylet[] = ALL.flatMap((w) => w.storylets);

export const WITNESS_STRINGS: Record<string, string> = Object.assign(
	{ 'prompt.talk': 'Talk' },
	Object.fromEntries(Object.entries(WITNESS_NAMES).map(([role, name]) => [`story.npc.${role}`, name])),
	...ALL.map((w) => w.strings),
);
