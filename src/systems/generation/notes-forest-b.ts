/**
 * Heir's-note lines for forest set B's changed states (world/rooms/forest, #62), in the
 * fallen heir's voice. Keys follow `note.change.<room>.<state>[.<reason>]`, and
 * `note.deed.<room>.<deed>[.<form>]` for the glade's guardian, whose deed changes no room (#360).
 */
export const FOREST_B_NOTES: Record<string, string> = {
	'note.change.hunter-blind.scorched': 'Fire took the hunters\' blind. No more arrows from the hides, but there\'s nowhere to hide either.',
	'note.change.hunter-blind.scorched.fought': 'The fight in the hunters\' blind set the trees alight. The hides burned with them.',
	'note.change.hunter-blind.overgrown': 'Thorns have grown over the burned blind, and an archer is back in the east hide.',
	'note.change.hunter-blind.overgrown.died': 'Thorns have grown over the blind where I fell. Cut through, and watch the east hide.',
	'note.change.sunken-path.flooded': 'The stream has filled the middle ditch on the sunken path. You can wade it.',
	'note.change.sunken-path.collapsed': 'The sunken path caved in at the east bend. You will have to dash.',
	'note.change.sunken-path.collapsed.died': 'The sunken path caved in where I fell. There is a cairn at the bend. Dash across.',
	'note.change.old-shrine.overgrown': 'Brambles have closed the stone ring at the old shrine. Go round, or cut through.',
	'note.change.old-shrine.cleared': 'We cleared the old shrine and left offerings by the chest.',
	'note.change.old-shrine.cleared.smashed': 'I cut the brambles at the old shrine and stacked the fallen stones aside.',
	'note.change.thorn-maze.scorched': 'Fire burned a road through the thorn maze. The alcove in the corner is open now.',
	'note.change.thorn-maze.scorched.fought': 'The fight in the thorn maze set it burning, and left a road through. The alcove in the corner is open now.',
	'note.change.thorn-maze.overgrown': 'Thorns have closed the west paths in the maze. Cut through the middle.',
	'note.change.thorn-maze.overgrown.died': 'Thorns grew over the west paths where I fell. Cut through the middle.',
	'note.change.stag-approach.fallen': 'A great tree has fallen across the stag\'s avenue. Go round its east end.',
	'note.change.stag-approach.fallen.died': 'A great tree came down across the avenue where I fell. Go round its east end.',
	'note.change.stag-approach.flooded': 'The fallen tree has dammed the stream. The avenue is a pond now.',
	'note.change.guardian-glade.scorched': 'Fire burned the west side of the glade. The Old Stag\'s ring is broken.',
	'note.change.guardian-glade.scorched.fought': 'Our fight in the glade set the west trees burning.',
	'note.change.guardian-glade.overgrown': 'Thickets have closed the glade into a ring. Only the two paths lead out.',
	'note.deed.guardian-glade.spared': 'I fought the Old Stag in its glade and spared it.',
	'note.deed.guardian-glade.slain': 'I felled the Old Stag in its glade. Its fawn keeps the glade now.',
	'note.deed.guardian-glade.spared.fawn': 'I fought the fawn in the glade and spared it.',
	'note.deed.guardian-glade.slain.fawn': 'I felled the fawn in the glade. Another keeps the glade now.',
	'note.change.seal-stone.overgrown': 'The seal is grown over with brambles.',
	'note.change.seal-stone.cleared': 'We cleared the way to the seal.',
	'note.change.seal-stone.cleared.smashed': 'I cut the brambles back from the seal and laid more stones to it.',
};
