/**
 * Credits for the recorded work the game uses (#474). A system registers the
 * recordings it ships in init; the pause menu lists them. Credits are data,
 * not localised: a title and an author stay as their source gives them.
 */
export interface Credit {
	title: string;
	author: string;
	/** Where it was published, eg. Freesound. */
	site: string;
	licence: string;
	url: string;
}

const groups = new Map<string, Credit[]>();

/** Register `credits` under a string key for the group's heading (`credits.sounds`). Registering a group again replaces it. */
export function registerCredits(group: string, credits: readonly Credit[]): void {
	groups.set(group, [...credits]);
}

/** Every group, in the order registered. */
export function creditGroups(): ReadonlyMap<string, readonly Credit[]> {
	return groups;
}
