/**
 * Heir's-note lines for river set C's changed states (world/rooms/river, #277), in the
 * fallen heir's voice. Keys follow `note.change.<room>.<state>[.<reason>]`. The flood
 * states' lines have no deed variant: the river's turn is never the heir's deed.
 */
export const RIVER_C_NOTES: Record<string, string> = {
	'note.change.ruined-bridge.mended': 'The troll has mended its bridge. Not a plank is missing now.',
	'note.change.ruined-bridge.mended.spared': 'I spared the troll, and it mended its bridge. Not a plank is missing now.',
	'note.change.ruined-bridge.mended.paid': "I paid the troll's toll. It has mended the bridge since.",
	'note.change.ruined-bridge.fallen': 'The bridge span has fallen into the river. Take the old ford.',
	'note.change.ruined-bridge.fallen.slain': 'I felled the troll, and its bridge fell with it. Take the old ford now.',
	'note.change.bridge-foot.garden': 'The troll has planted a garden at the bridge foot.',
	'note.change.bridge-foot.garden.spared': 'I spared the troll. Now it keeps a garden at the bridge foot.',
	'note.change.bridge-foot.garden.paid': 'I paid the troll, and it has dug a garden at the bridge foot.',
	'note.change.bridge-foot.cairn': 'Someone has raised a cairn for the troll at the bridge foot.',
	'note.change.bridge-foot.cairn.slain': 'I felled the troll. Its club lies by a cairn at the bridge foot now.',
	'note.change.old-ford.flooded': 'The river runs high at the old ford. Wider channels, but still a dash each.',
	'note.change.old-ford.silted': 'The water fell back at the old ford. One dash crosses it, and the toll house way is open.',
	'note.change.river-seal.overgrown': 'Scrub has grown up round the river seal.',
	'note.change.river-seal.overgrown.visited': 'Nobody tends the river seal. Scrub has grown up round it.',
	'note.change.river-seal.flooded': 'The river has cut across the landing by the seal. Dash it from the bridge.',
};
