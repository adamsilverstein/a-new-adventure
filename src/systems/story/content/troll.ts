import { witness } from './witnesses';

/**
 * Old Tollan, the bridge troll (#282). guardian/ (#278) announces it with
 * `npc:talked { npcId: 'troll' }` when the heir talks to it, pays or comes up
 * short at the toll post, spares it and gets its gift; story/ adds `moment`
 * for its fight (the fight starting, its club stuck, the yield) and for an heir who
 * runs `past` it. The facts
 * are its memory: `guardian:troll:*`, `trollPayer` and `trollSparer`.
 *
 * Salience, highest first: the gift; a light pouch at the post (so a short
 * toll always gets an answer); what the heir just did (`now`) and the fight;
 * talk by memory; plain wary or friendly talk; small talk.
 */

/** The toll in coins: guardian/'s `TOLLS.troll`, which story/ may not import. tests/troll-lines.test.ts keeps the two equal. */
export const TROLL_TOLL = 30;

const wary = { 'guardian:troll:disposition': 'wary', 'guardian:troll:now': { exists: false } } as const;
const friendly = { 'guardian:troll:disposition': 'friendly', 'guardian:troll:now': { exists: false } } as const;
const light = { ...wary, pouch: { lt: TROLL_TOLL } } as const;

export const TROLL = witness('troll', [
	['hello', {}, "Grumble, grumble. Bridges don't mend themselves, you know."],
	['hello-2', {}, "A thousand years, and the river still won't stop chattering."],
	['hello-3', {}, 'Under a bridge is cosy, if you like damp.'],
	['hello-4', {}, "Planks, nails and tolls. That's a troll's whole life, that is."],

	// Wary: the first meeting, and what it remembers of the family.
	['first', { ...wary, 'guardian:troll:met': 1 }, `Halt. Nobody crosses my bridge for free. ${TROLL_TOLL} coins, at the post.`],
	['first-2', { ...wary, 'guardian:troll:met': 1 }, `A thousand years I've kept this bridge. Pay ${TROLL_TOLL} at the post, and it's yours to cross.`],
	['first-3', { ...wary, 'guardian:troll:met': 1 }, `Another little heir. The toll's ${TROLL_TOLL} coins, at the post. I don't take promises.`],
	['founder', { ...wary, founder: { exists: true } }, 'I remember {founder}. Your whole family has that same stubborn chin.'],
	// Never resolved, so never `now` either: one condition fewer than `wary`, to stay under a light pouch.
	['again', { 'guardian:troll:disposition': 'wary', 'guardian:troll:last': { exists: false }, 'guardian:troll:met': { gte: 2 } }, "Back again? Your family keeps coming, and the toll's still not paid."],
	['again-2', { 'guardian:troll:disposition': 'wary', 'guardian:troll:last': { exists: false }, 'guardian:troll:met': { gte: 2 } }, "You again. Well, one of you. The toll hasn't changed."],
	['fell-here', { ...wary, lastRoom: 'ruined-bridge' }, "{lastHeir} fell here on my {lastPlace}. I'm sorry for it. Pay, and let's not do that again."],
	['payer', { ...wary, trollPayer: { exists: true } }, "You've {trollPayer}'s chin. They paid. Will you?"],
	['payer-2', { ...wary, trollPayer: { exists: true } }, "{trollPayer} paid like a proper guest. The post's where it always was."],
	['boots', { ...wary, 'guardian:troll:met': { gte: 3 } }, "I'm getting to know your family by its boots. Same mud every time."],
	['stag', { ...wary, 'guardian:old-stag:spared': { gte: 1 } }, "You let the Old Stag go, I hear. Kind. Doesn't get you over my bridge, mind."],
	['mended', { ...wary, 'room:ruined-bridge': 'mended' }, 'Your coin bought new planks. See? Money well spent.'],
	['flood', { ...wary, riverTurn: 'flood' }, "River's up and my bridge is groaning. The toll still stands."],
	['pouch', { ...wary, pouch: { gte: TROLL_TOLL } }, 'That pouch jingles nicely. The post is just there, {heir}.'],
	['pouch-rich', { ...wary, pouch: { gte: 100 } }, "Look at that pouch. I could retire on it. I won't, mind."],

	// A light pouch, on talk or a toll the heir can't pay: always outranks the talk above.
	['short', { ...light, 'guardian:troll:met': 1 }, `My toll's ${TROLL_TOLL} coins, and that pouch won't stretch to it. Come back heavier, {heir}.`],
	['short-2', { ...light, 'guardian:troll:met': { gte: 2 } }, `Short? The toll's ${TROLL_TOLL}, same as last time. It's always the same.`],
	['short-payer', { ...light, trollPayer: { exists: true } }, `{trollPayer} brought all ${TROLL_TOLL}. Your pouch rattles, {heir}.`],

	// The toll paid.
	['paid', { 'guardian:troll:now': 'paid' }, 'Pleasure doing business. Mind the loose planks.'],
	['paid-2', { 'guardian:troll:now': 'paid' }, 'Paid in full. On you go, {heir}, and mind the gaps.'],
	['paid-3', { 'guardian:troll:now': 'paid' }, 'Ta. It all goes on planks, you know. This bridge eats them.'],
	['paid-again', { 'guardian:troll:now': 'paid', 'guardian:troll:paid': { gte: 2 } }, "Your family pays its way. I'm starting to like your family."],

	// Spared on the deck: said on the step off, so the mercy lands at once (#34 F9).
	['spared', { 'guardian:troll:now': 'spared', 'guardian:troll:disposition': 'friendly' }, "You had me, and you walked away. I'll not forget that, {heir}."],
	['spared-2', { 'guardian:troll:now': 'spared', 'guardian:troll:disposition': 'friendly' }, 'Not many walk off my bridge when they could finish it. No toll for your family, ever.'],
	['spared-3', { 'guardian:troll:now': 'spared', 'guardian:troll:disposition': 'friendly' }, 'Sore, but standing. Go on, friend. The bridge is yours to cross.'],
	['spared-stag', { 'guardian:troll:now': 'spared', 'guardian:troll:disposition': 'friendly', 'guardian:old-stag:spared': { gte: 1 } }, 'You spared the Old Stag too, they say. Mercy runs in your family.'],

	// Friendly: the family spared it.
	['friend', friendly, 'Sit a while. Nobody visits a troll just for the chat.'],
	['friend-2', friendly, 'Mind the moss on that rail. Took me three hundred years to grow it.'],
	['sparer', { ...friendly, trollSparer: { exists: true } }, '{trollSparer} spared me. Your family crosses free, for good.'],
	['sparer-2', { ...friendly, trollSparer: { exists: true } }, '{trollSparer} could have finished me. Instead I got a friend. Off you go, {heir}.'],
	['put-by', { ...friendly, 'guardian:troll:last': 'spared' }, "I've something put by for your family. It's not ready yet. Good things keep."],
	['lost', { ...friendly, lastCause: 'died' }, "{lastHeir} won't be crossing again, then. I'll think of them when the river's quiet."],
	['friend-mended', { ...friendly, 'room:ruined-bridge': 'mended' }, 'See the new planks? Mended it myself. For friends, a bridge should hold.'],
	['friend-seal', { ...friendly, 'seal:river-seal': true }, 'You broke the seal past my bridge. Took a thousand years for anyone to manage it.'],
	['friend-flood', { ...friendly, riverTurn: 'flood' }, "River's up. My bridge groans, but it holds for friends."],

	// Let past as a friend.
	['passed', { 'guardian:troll:now': 'passed' }, 'Off you go, friend. Say hello to the seal for me.'],
	['passed-2', { 'guardian:troll:now': 'passed' }, 'Cross away. The planks hold for friends.'],
	['passed-iron', { 'guardian:troll:now': 'passed', 'guardian:troll:gifted': true }, 'Still got my iron? Good. Off you go.'],

	// The gift, once: guardian/ talks as it hands the bridge iron over.
	['gift', { ...friendly, 'guardian:troll:gifted': true, 'guardian:troll:spared': { gte: 1 } }, "Here. Iron off my bridge. Your family's earned it, twice over.", { once: true }],
	['iron', { 'guardian:troll:disposition': 'friendly', 'guardian:troll:gifted': true }, 'Still swinging my iron? Good. Hit hard, but mind my planks.'],

	// The fight (story/ asks with `moment`, once a visit each).
	['fight', { moment: 'fight' }, 'Right. You asked for this.'],
	['fight-2', { moment: 'fight' }, "Oi. That's my bridge you're stamping on."],
	['fight-3', { moment: 'fight' }, 'No toll, then? Have it your way.'],
	// Only when the heir struck first; a first-visit step on to the deck draws from the three above.
	['fight-first', { moment: 'fight', 'guardian:troll:met': 1, fightBy: 'swing' }, 'First visit, and you swing at me? Charming.'],
	['fight-payer', { moment: 'fight', trollPayer: { exists: true } }, '{trollPayer} paid, you know. Just saying.'],
	// Called after an heir who ran by him, as they come out by the seal he keeps (#801).
	['past', { ...wary, 'guardian:troll:slain': 0, moment: 'past' }, `Oi, {heir}. That seal won't open till you've settled with me. ${TROLL_TOLL} coins, or your sword.`],
	['past-2', { ...wary, 'guardian:troll:slain': 0, moment: 'past' }, "Running won't help you, {heir}. I keep that seal. Pay me or fight me first."],
	['stuck', { moment: 'stuck' }, "Hold on. It's stuck. Don't you dare."],
	['stuck-2', { moment: 'stuck' }, 'Every time. This deck is older than it looks.'],
	['stuck-3', { moment: 'stuck' }, "Give me a moment. Club's taken root."],
	['yield', { moment: 'yield' }, "Enough. Enough. You've made your point."],
	['yield-2', { moment: 'yield' }, "Oof. I'll sit a moment. Your choice now, {heir}."],
	['yield-3', { moment: 'yield' }, "Walk away, or don't. A troll can't ask for more than that."],
]);
