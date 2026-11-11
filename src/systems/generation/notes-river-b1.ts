/**
 * Heir's-note lines for river set B's changed states, batch B1 (world/rooms/river, #276), in the
 * fallen heir's voice. Keys follow `note.change.<room>.<state>[.<reason>]`.
 */
export const RIVER_B1_NOTES: Record<string, string> = {
	'note.change.stepping-stones.flooded': 'High water runs over the middle of the stepping stones. Cross at their ends.',
	'note.change.stepping-stones.silted': 'The river fell back and left a sandbar between the stepping stones. Two dashes now, not three.',
	'note.change.heron-island.overgrown': 'Reeds have closed the west shore of heron island. Dash over at the south end.',
	'note.change.heron-island.flooded': 'High water cut the east end off heron island. The chest there is a dash further.',
	'note.change.fishers-hut.flooded': "The river rose over the footbridge at the fisher's hut. You will have to dash.",
	'note.change.fishers-hut.silted': "The flood took the fisher's footbridge, but silt has closed the far channel at its east end.",
};
