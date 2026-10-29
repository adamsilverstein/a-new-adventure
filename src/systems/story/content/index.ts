import type { Storylet } from '../storylets';
import { CHRONICLE, CHRONICLE_STRINGS } from './chronicle';

/** Every storylet story/ knows, and the text for their line keys. One file per channel or cast. */
export const STORYLETS: readonly Storylet[] = [...CHRONICLE];

export const STORY_STRINGS: Readonly<Record<string, string>> = { ...CHRONICLE_STRINGS };
