import type { Storylet } from '../storylets';
import { CHRONICLE, CHRONICLE_STRINGS } from './chronicle';
import { PLACES, PLACE_STRINGS } from './places';
import { TROLL } from './troll';
import { WITNESSES, WITNESS_STRINGS } from './witnesses';

/** Every storylet story/ knows, and the text for their line keys. One file per channel or cast. */
export const STORYLETS: readonly Storylet[] = [...CHRONICLE, ...PLACES, ...WITNESSES, ...TROLL.storylets];

export const STORY_STRINGS: Readonly<Record<string, string>> = { ...CHRONICLE_STRINGS, ...PLACE_STRINGS, ...WITNESS_STRINGS, ...TROLL.strings };
