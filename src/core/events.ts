import type { ChangeReason, GuardianDisposition, GuardianOutcome, HeirLook, HeirMods, ItemSource, RoomArea, RoomId, RoomStateId, Team, Vec3 } from './types';
import type { GiftTier } from './kingdom';
import type { InputDevice } from './input/input';
import type { Settings } from './settings';

/** Events a life may hold that aren't on the map (#588). */
export type SurpriseKind = 'ambush' | 'ebb' | 'traveller' | 'runaway';

/**
 * The shared event catalogue. Every cross-system message is declared here, up
 * front, so feature agents can emit and subscribe without editing this file.
 *
 * Need a new event? Prefer reusing one below. If you must add one, add it in
 * its own line at the end of the right section to keep merges trivial.
 */
export interface GameEvents {
	// Run and generation lifecycle (owner: generation/)
	/** `resumed`: the same life goes on after a closed tab or a reload (#830), in this room, with these hearts. */
	'run:started': { runId: string; generation: number; heirName: string; resumed?: { roomId: RoomId; doorId: string | null; at: { x: number; z: number }; hearts: number } };
	/** The room a closed tab was to come back to can't be shown (owner: world/). generation/ then starts the heir in the village, and loot/ leaves their pouch where they were. */
	'run:astray': { roomId: RoomId };
	'run:ended': { runId: string; cause: 'died' | 'banked' | 'quit'; durationMs: number };
	'generation:started': { generation: number; heirName: string; changedRooms: RoomId[] };
	'intro:finished': { generation: number };
	/** The player chose "Continue as <heir>" after a death (owner: hud/). generation/ then emits run:started. */
	'run:continue': { generation: number };
	/** The player pressed through the heir's fall (hud/): juice/ ends the slow motion and generation/ hands over at once. */
	'heir:hurried': Record<string, never>;
	/** One per room that changed at a handoff, after generation:started. */
	'room:changed': { roomId: RoomId; from: RoomStateId; to: RoomStateId; generation: number; reason: ChangeReason };
	/** The river's turn at this handoff (D37). One event, after generation:started and before its room:changed lines. */
	'region:event': { area: RoomArea; kind: 'flood' | 'silt'; generation: number; rooms: RoomId[] };
	/** There is a reason to stop now: the fire at home is lit for this heir. Once per heir. */
	'home:offered': { generation: number };
	/** The heir at the family house is asked whether to stay for good (#589), and then what they chose. */
	'home:asked': { generation: number; coins: number };
	'home:answered': { generation: number; stay: boolean };
	/** The heir has come home for good: the fireside scene starts and lasts `seconds` of game time, until `cinematic:ended` with id `home-fire`. `still` holds it on one picture. */
	'home:fire': { giver: HeirLook; heir: HeirLook; tier: GiftTier; seconds: number; still: boolean };
	/**
	 * The river seal is broken and the family is told of it by the fire (#803): the scene runs for `seconds` of game time, until
	 * `cinematic:ended` with id `home-telling`. `comes`: when each of `family` steps into the light. Sent again with a later `at` when a press jumps ahead.
	 */
	'home:telling': { teller: HeirLook; family: readonly HeirLook[]; comes: readonly number[]; seconds: number; at: number; still: boolean };
	/** Request (owner: world/): set the heir down before the family house's door, wherever they are. */
	'home:return': Record<string, never>;
	/** The shield an heir was given turned a blow (combat/). `left`: how many more it can turn. `direction`: the way the heir is pushed, so the blow came from the opposite side. */
	'gift:blocked': { left: number; position: Vec3; direction?: Vec3 };
	/** A crest-locked ancestor chest was opened by the heir it was meant for. camera/ and audio/ react. */
	'stash:opened': { stashId: string; roomId: RoomId; itemId: string; position: Vec3; hiddenBy: { name: string; generation: number; look: HeirLook } };

	// Player (owner: player/; damage events owner: combat/)
	'player:spawned': { position: Vec3; roomId: RoomId };
	/** `dashStrike`: an attack out of a dash, which breaks armour. */
	/** `pressGap`: real seconds between the last two presses of attack, whatever the game's speed or pauses; none for a swing from holding it. */
	'player:attack': { origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number; pressGap?: number; dashStrike?: true };
	'player:dash': { from: Vec3; direction: Vec3 };
	'player:dash-ended': { position: Vec3 };
	/** The heir walked into a gap and is back on its edge at `position` (owner: world/). */
	'player:fell': { position: Vec3; roomId: RoomId };
	'player:interact': { position: Vec3; targetId: string | null };
	'player:damaged': { amount: number; hearts: number; maxHearts: number; sourceId: string; position: Vec3 };
	'player:healed': { amount: number; hearts: number; maxHearts: number };
	/** A request any system may make: combat/ heals the heir by `amount` hearts, up to their max, and sends player:healed if that changed anything. */
	'heal:request': { amount: number; sourceId: string };
	/** Request: the heir gives up `hearts` of their own. combat/ takes them and sends `hearts:given`, or does nothing if it would leave less than one. Not a wound: nothing spills or flinches. */
	'hearts:give': { hearts: number; to: string };
	'hearts:given': { hearts: number; maxHearts: number; to: string };
	'player:died': { position: Vec3; roomId: RoomId; sourceId: string };
	/** Cast pressed while the heir has a spell. A request: magic/ decides whether it fires (cooldown). */
	'player:cast': { spellId: string; origin: Vec3; direction: Vec3 };

	// Enemies (owner: enemies/; hit and death events owner: combat/)
	'enemy:spawned': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	'enemy:telegraph': { id: string; position: Vec3; durationMs: number };
	'enemy:attack': { id: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number };
	'enemy:projectile': { id: string; ownerId: string; origin: Vec3; velocity: Vec3; damage: number };
	/** `shrugged`: the hit cost health but didn't stagger it. */
	'enemy:hit': { id: string; kind: string; amount: number; remaining: number; position: Vec3; direction: Vec3; shrugged?: boolean };
	/** Request: bring these enemies into the room the heir is in, now. Ids are spawn ids, as in room data. `from`: where they leap out of, as they arrive. */
	'enemy:reinforce': { roomId: RoomId; spawns: { id: string; kind: 'rusher' | 'weak-rusher' | 'caster' | 'swarm'; x: number; z: number; count?: number; from?: { x: number; z: number } }[] };
	/** A sleeping tank noticed the heir and got up. Other kinds don't announce it. */
	'enemy:woke': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	/** An idle enemy heard a neighbour being hit (#615) and is about to join the fight. For a swarm, the id of one live critter. */
	'enemy:alarmed': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	/** A dash strike knocked an enemy's armour off: it is helpless, and every hit counts, until it has it back on. */
	'enemy:armour-broken': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	'enemy:died': { id: string; kind: string; roomId: RoomId; position: Vec3 };
	/** A timed swing sent a caster's bolt back. */
	'projectile:deflected': { id: string; position: Vec3 };
	/**
	 * The returned bolt touched something. A request: combat/ resolves it like spell:attack, team player,
	 * with `attackerId` set to this payload's `id` (`deflect:<projectile id>`), never `'player'`: guardian/
	 * slays a kneeling guardian only on a hit from `'player'`. `casterId` is the damageable that fired it.
	 */
	'deflect:attack': { id: string; casterId: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number };
	/** A swing reached a caster's bolt too early or off-line: the bolt is gone, not sent back. With projectile:deflected, every deflect tried (telemetry/). */
	'projectile:swatted': { id: string; position: Vec3 };

	// Breakables, chests, doors (owner: world/; breakable:smashed owner: combat/)
	'breakable:smashed': { id: string; kind: string; roomId: RoomId; position: Vec3; direction: Vec3 };
	'chest:opened': { chestId: string; kind: 'normal' | 'hidden' | 'inherited' | 'shrine' | 'stash'; roomId: RoomId; position: Vec3 };
	'door:opened': { doorId: string; roomId: RoomId; to: RoomId };
	'wall:broken': { id: string; roomId: RoomId; position: Vec3 };
	/** Request: remove a block by id for the rest of this visit (a plank the troll's slam breaks). */
	'block:break': { roomId: RoomId; blockId: string; cause: string };
	'block:broken': { roomId: RoomId; blockId: string; position: Vec3 };
	/** A door kept shut by `sealedBy` is open, because its seal is broken. Fired on room entry and on seal:broken. */
	'door:unsealed': { roomId: RoomId; doorId: string; sealId: string };
	/** Request: travel between two lit waystones. world/ moves the heir as through a door. */
	'waystone:travel': { from: string; to: string };
	'waystone:lit': { waystoneId: string; roomId: RoomId; generation: number };

	// Rooms (owner: world/)
	/** `resumed`: a closed tab came back to it, so it is no new visit (#830). */
	'room:entered': { roomId: RoomId; stateId: RoomStateId; fromRoomId: RoomId | null; doorId: string | null; spawn: Vec3; resumed?: true };
	'room:exited': { roomId: RoomId };
	/** Request (owner: settings/): lead the heir to this door, prop or guardian's spawn in the room they are in, or null to stop. world/ draws the star (#571). */
	'goal:point': { target: { doorId: string } | { propId: string } | { spawnId: string } | null };
	/** The heir has walked out of the square past the family's unopened chest. world/ hangs its picture over the door back for a moment. Once a life (#726). */
	'chest:passed': { roomId: RoomId; doorId: string };

	/** Request: slam every open door of the room the heir is in, or open them again. world/ also opens them when the heir leaves. `line`: what they answer meanwhile, as a string id. */
	'doors:shut': { roomId: RoomId; shut: boolean; line?: string };
	/** Request: the doors of this room may be slammed later, so world/ makes the planks now, out of sight. Sent as the room is entered, where a load hides the work. */
	'doors:ready': { roomId: RoomId };

	/** Request: light a cold fire ring of the room the heir is in, until they leave it. `fresh`: it catches now, rather than having burnt since they were last here (#806). */
	'fire:light': { roomId: RoomId; blockId: string; fresh: boolean };

	// Surprises (owner: surprises/, ebb/)
	/** Something is about to happen here, in `seconds`: a moment to be afraid in. It may still come to nothing, if the heir leaves. world/ leans the grass in. */
	'surprise:warned': { event: SurpriseKind; roomId: RoomId; seconds: number };
	/** What was warned of comes to nothing: the heir left, fell or was too hurt for it before it began. */
	'surprise:called-off': { event: SurpriseKind; roomId: RoomId };
	/** The one event a life holds that isn't on the map (#588) has begun. */
	'surprise:started': { event: SurpriseKind; roomId: RoomId; generation: number };
	/** `won`: the heir saw it through, rather than leaving, dying or outlasting it. */
	'surprise:ended': { event: SurpriseKind; roomId: RoomId; generation: number; won: boolean };
	/** Request (owner: ebb/): the river in this room has run out, or is back. world/ lets the heir walk its bed meanwhile. `gold`: the sources of the coins on `bed` that are the river's own, and go with it; loot/ keeps all others for the family. */
	'river:drained': { roomId: RoomId; drained: boolean; bed?: { x0: number; x1: number; z0: number; z1: number }; gold?: readonly string[] };

	// Loot, bank, relics (owner: loot/)
	/** Request: `value` coins fall here, for the heir to pick up. */
	'loot:give': { value: number; position: Vec3; sourceId: string };
	/** Request: lay coins down, each pile where it is, or throw it to land about `to`. `settle`: seconds before they fly to the heir. */
	'loot:strew': { sourceId: string; piles: { position: Vec3; value: number; to?: { x: number; z: number } }[]; settle: number };
	/** Request: the river takes this stretch of its bed back. Its own coins there (see `river:drained`) are gone for good, and all others are left on the bank. */
	'loot:wash': { x0: number; x1: number; z0: number; z1: number };
	'loot:dropped': { dropId: string; position: Vec3; value: number; sourceId: string };
	'loot:picked': { dropId: string; value: number; pouch: number; position: Vec3 };
	'loot:banked': { amount: number; bankTotal: number };
	/** The family gave coins from its bank to the village (#700). `given` is all it has given, `firstMs` and `landMs` when the first and the last coin get there. */
	'village:given': { amount: number; given: number; firstMs: number; landMs: number };
	/** Request: put the pouch and any loose coins in the bank, wherever the heir stands. loot/ answers with loot:banked if there were any. */
	'bank:request': Record<string, never>;
	'relic:dropped': { relicId: string; roomId: RoomId; position: Vec3; coins: number };
	/** The enemy with a fallen heir's cape is beaten, and the grudge is over. */
	'grudge:beaten': { name: string; heirName: string; fromGeneration: number; relicId: string | null; roomId: RoomId; position: Vec3 };
	'relic:recovered': { relicId: string; roomId: RoomId; coins: number; fromGeneration: number };
	/** Request: take coins from the pouch. loot/ answers with exactly one of pouch:spent or pouch:refused; a repeat of a requestId that already paid gets no answer. */
	'pouch:spend': { requestId: string; coins: number; reason: string };
	'pouch:spent': { requestId: string; coins: number; reason: string; pouch: number };
	'pouch:refused': { requestId: string; coins: number; reason: string; pouch: number };

	// Inheritance (owner: whichever system grants the item - generation/ for the inherited chest and stashes, magic/ for chests and the shrine)
	/**
	 * Any system that hands the heir an item emits this; magic/ records every grant
	 * in `kingdom.items` and `.finds`. `stack`: copies the family now owns, once magic/ counts them.
	 */
	'item:granted': { itemId: string; source: ItemSource; stack?: number };
	/** The ancestor's letter, in its short form (#634): hud/ shows it for a few seconds. */
	'note:shown': { text: string; author: string };

	// Magic (owner: magic/)
	/** The family's items or their combined bonuses changed. Emitted on run:started and after every item:granted. */
	'magic:changed': { items: string[]; stacks: Record<string, number>; mods: HeirMods };
	/** A cast actually fired. hud/ shows the cooldown. */
	'spell:cast': { spellId: string; origin: Vec3; direction: Vec3; cooldownMs: number };
	/** A spell projectile touched something. A request: combat/ resolves it like player:attack (team player). */
	/** `spare`: damageable ids the burst leaves alone (what a skipping bolt already struck). */
	'spell:attack': { id: string; spellId: string; origin: Vec3; direction: Vec3; radius: number; damage: number; knockback: number; burns: boolean; spare?: string[] };

	// Guardian and seal (owner: guardian/)
	'guardian:encountered': { guardianId: string; roomId: RoomId; disposition: GuardianDisposition; generation: number };
	/** A fight with a guardian starts or ends: from its first move against the heir until it is settled or the heir leaves. A troll on guard, or a friend, is no fight. */
	'guardian:fighting': { guardianId: string; roomId: RoomId; on: boolean };
	/** A hit hurt a guardian: in full while it lay `open`, or only a chip off its guard. One that glances off tells nothing. */
	'guardian:struck': { guardianId: string; roomId: RoomId; open: boolean };
	/** The Old Stag has gone into the trees to charge out of the dark, or its light is back: world/ puts the arrows to the doors away meanwhile. */
	'guardian:hunting': { guardianId: string; roomId: RoomId; on: boolean };
	/** Something is in the trees here. A request: world/ shakes those round the point. */
	'trees:shake': { roomId: RoomId; x: number; z: number; durationMs: number };
	/** Low on health, the guardian stops fighting. The heir may walk away (spare) or strike (slay). `facing`: the way its head lies, a unit vector. */
	'guardian:yielded': { guardianId: string; roomId: RoomId; position: Vec3; facing?: Vec3 };
	/** `seal`: the seal this guardian keeps, and whether it was already broken when the encounter ended (hud/'s "the way is open"). */
	'guardian:resolved': { guardianId: string; roomId: RoomId; outcome: GuardianOutcome; generation: number; seal?: { id: string; broken: boolean } };
	'seal:broken': { sealId: string; roomId: RoomId; generation: number; heirName: string; outcome: GuardianOutcome };
	/** The heir paid a guardian's toll (the troll's 30 coins). guardian:resolved follows with outcome `paid`. */
	'guardian:toll': { guardianId: string; roomId: RoomId; coins: number; generation: number };

	// Story (owner: story/)
	'storylet:fired': { storyletId: string; channel: 'bark' | 'chronicle' | 'place'; roomId: RoomId | null };
	/** A line to show. hud/ renders it: a bubble at `position`, or on the generation card for the chronicle. Always subtitled. `bothInSight`: at the head of the screen rather than over the heir or the speaker. `spare`: the end of `text`, which the card leaves out where there is no room (#800). */
	'bark:show': { id: string; text: string; speaker: string | null; position: Vec3 | null; durationMs: number; channel: 'bark' | 'chronicle'; bothInSight?: true; spare?: string };
	/** hud/ puts the place line `id` by until the letter has gone (`waits`), or it is up after all. story/ counts it as said only then (#801). */
	'bark:held': { id: string; waits: boolean };
	/** The line `id` no longer fits what is on screen: hud/ fades it early. */
	'bark:hide': { id: string };
	'npc:talked': { npcId: string; roomId: RoomId };

	// Camera (requests: anyone; started and ended owner: camera/, and generation/ for `home-ask`, `home-fire` and `home-telling`, which hold the heir but don't move the camera)
	/** Push the camera in to `focus`, hold, then return. player/ drops control between started and ended. `skipAfterMs`: from then on attack, interact or dash skips to the return; absent means unskippable. `pitchDeg`: how far down it looks, instead of the usual 20. `sight`: points besides the heir that scenery must not hide. `path`: the camera opens on its first pose, a cut, and moves along it through the push and the hold instead. */
	'cinematic:request': { id: string; focus: Vec3; distance: number; pitchDeg?: number; pushMs: number; holdMs: number; skipAfterMs?: number; sight?: readonly Vec3[]; path?: readonly { atMs: number; focus: Vec3; distance: number; pitchDeg: number; yawDeg?: number }[] };
	'cinematic:started': { id: string };
	/** The heir skipped it: the camera is on its way back from here, and `cinematic:ended` still follows. */
	'cinematic:skipped': { id: string };
	'cinematic:ended': { id: string };

	// Feel requests any system may emit; juice/ listens (owner: juice/)
	'fx:impact': { position: Vec3; strength: number; kind: 'hit' | 'smash' | 'dash' | 'land' | 'death' };
	'fx:shake': { strength: number; durationMs: number };
	'fx:rumble': { strong: number; weak: number; durationMs: number };
	'fx:hitstop': { frames: number };
	/** A puff of dust, seen and not heard: where a beaten enemy comes down and goes. `kick`: the little earth a running foot raises. */
	'fx:puff': { position: Vec3; strength: number; kick?: true };

	// Sound requests any system may emit (owner: audio/)
	/** Play a cue from audio/'s catalogue (see systems/audio/README.md). juice/ maps its recipes to cues. */
	'fx:sound': { cue: string; position?: Vec3; strength?: number };
	/** Whether the sound is still waiting on a key, click or tap to start it. Sent at game:ready and on each change. hud/ hints it to a pad player (#418). */
	'audio:waiting': { waiting: boolean };
	/** The music's code failed to load (#485). `final`: no tries left, so the session goes on without music. telemetry/ records it. */
	'audio:music-failed': { attempt: number; final: boolean; message: string };

	// Combat bookkeeping (owner: combat/)
	'combat:hit': { attackerId: string; targetId: string; team: Team; amount: number; position: Vec3 };

	// Settings and input (owner: core settings store / core input)
	'settings:changed': { settings: Settings; changed: (keyof Settings)[] };
	'input:device': { device: InputDevice };

	// Game shell (owner: core)
	'game:ready': { seed: number };
	'game:paused': Record<string, never>;
	'game:resumed': Record<string, never>;
	'kingdom:saved': { kingdomId: string; generation: number };
	'kingdom:reset': { kingdomId: string };
	/** Another tab has stored a newer save of this kingdom, so this tab's saves are refused from here on. Once per page, or once more after a reset. settings/ shows the notice. */
	'kingdom:stale': { kingdomId: string };
	/** The renderer stepped its quality (#460): 0 is full, higher draws less. `frameMs` is the frame time that moved it. */
	'quality:changed': { level: number; pixelRatio: number; shadows: boolean; frameMs: number | null };

	// Telemetry (owner: telemetry/; settings/ emits export requests from the pause menu)
	'telemetry:export': { format: 'download' | 'clipboard' };

	// The doorstep (owner: hud/)
	/** How far a new life's first words have come: the chest still shut, its letter up, the place line after it, or null once all is said (#726). What is no answer to the player waits for its turn. */
	'doorstep:stage': { stage: 'chest' | 'letter' | 'line' | null };

	// Screens (owner: settings/)
	'screen:opened': { screen: 'map' | 'family' };
	'screen:closed': { screen: 'map' | 'family' };
	/** Anyone asks for the pause menu on a tab, as the title's Settings button does. */
	'menu:request': { tab: 'settings' | 'family' | 'map' };

	// Title (owner: title/)
	/** The player has pressed start on the title screen: the first run may begin. Never sent when `options.title` is off. */
	'title:closed': Record<string, never>;
}

export type GameEventName = keyof GameEvents;
