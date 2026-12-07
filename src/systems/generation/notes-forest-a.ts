/**
 * Heir's-note lines for forest set A's changed states (world/rooms/forest, #61), in the
 * fallen heir's voice. Keys follow `note.change.<room>.<state>[.<reason>]`.
 */
export const FOREST_A_NOTES: Record<string, string> = {
	'note.change.forest-edge.overgrown': 'Brambles have crept over the pot trail at the forest edge.',
	'note.change.forest-edge.scorched': 'The overgrowth at the forest edge burned back. The grove there stands open now.',
	'note.change.forest-edge.scorched.fought': 'I fought at the forest edge and the brambles caught fire. The grove stands open.',
	'note.change.bramble-path.scorched': 'The bramble hedges burned down to stumps.',
	'note.change.bramble-path.scorched.fought': 'I fought on the bramble path and the hedges caught fire. Walk through.',
	'note.change.bramble-path.overgrown': 'The brambles grew back thicker, across both lanes. Smash through.',
	'note.change.ember-hollow.cleared': 'Someone cut back the brambles in the ember hollow and stacked the wood.',
	'note.change.ember-hollow.cleared.smashed': 'I hacked the brambles out of the ember hollow. The way north is clear.',
	'note.change.ember-hollow.collapsed': 'The floor of the ember hollow has sunk. Go round, or dash it.',
	'note.change.ember-hollow.collapsed.died': 'The hollow floor sank where I fell. There is a cairn by it.',
	'note.change.mossy-bridge.flooded': 'The stream at the mossy bridge rose. Silt made a ford out to the island.',
	'note.change.mossy-bridge.collapsed': 'The west bank at the mossy bridge fell in. Two dashes to cross now.',
	'note.change.mossy-bridge.collapsed.died': 'The bank gave way where I fell at the mossy bridge. Two dashes to cross now.',
	'note.change.woodcutter-camp.cleared': 'The woodcutters cut the path home from their camp to the forest edge.',
	'note.change.woodcutter-camp.cleared.died': 'The woodcutters found where I fell, and cut a path home from their camp.',
	'note.change.woodcutter-camp.cleared.smashed': 'I broke up the camp, and the woodcutters came to set it right. They cut a path home too.',
	'note.change.woodcutter-camp.scorched': 'Fire swept the woodcutter camp. They fled, but the path home is still open.',
	'note.change.fallen-oak.cleared': 'Someone sawed a way through the fallen oak.',
	'note.change.fallen-oak.cleared.smashed': 'I hacked at the fallen oak until the woodcutters sawed it through.',
	'note.change.fallen-oak.overgrown': 'Brambles have filled the cut in the fallen oak.',
	'note.change.swarm-hive.scorched': 'The hive tree burned out. Fewer of them now.',
	'note.change.swarm-hive.scorched.fought': 'I fought at the hive tree and it caught fire. Fewer of them now.',
	'note.change.swarm-hive.overgrown': 'A second hive has grown in the clearing. Two swarms now.',
	'note.change.swarm-hive.overgrown.died': 'The swarm took me, and now a second hive grows there.',
	'note.change.mushroom-ring.overgrown': 'The mushroom ring grew tall around the shrine. Go in from the south.',
	'note.change.mushroom-ring.scorched': 'The mushroom ring burned to ash.',
};
