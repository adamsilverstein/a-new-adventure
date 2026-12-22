/**
 * Every recording the game's sound is built from, and how each shipped sample
 * is cut from them (#474). The credits list in the pause menu is read from
 * `SOURCES`, and `tools/build-samples.ts` builds `files/` from `SAMPLES`.
 * A recording ships only with an entry here: `samples.test.ts` checks it.
 */

export interface Source {
	title: string;
	author: string;
	site: 'Freesound' | 'OpenGameArt' | 'University of Iowa';
	/** The page that states the licence. */
	url: string;
	licence: 'CC0 1.0' | 'Free for any use';
	/** Where the build tool fetches it. */
	download: string;
	/** A file inside the downloaded zip. */
	member?: string;
}

const IOWA = 'University of Iowa' as const;
const IOWA_GUITAR = 'https://theremin.music.uiowa.edu/sound%20files/MIS/Piano_Other/guitar/';
const KENNEY_ZIP = 'https://opengameart.org/sites/default/files/RPGsounds_Kenney.zip';
const RUBBERDUCK_ZIP = 'https://opengameart.org/sites/default/files/80-CC0-RPG-SFX_0.zip';

const kenney = (file: string): Source => ({
	title: '50 RPG sound effects',
	author: 'Kenney',
	site: 'OpenGameArt',
	url: 'https://opengameart.org/content/50-rpg-sound-effects',
	licence: 'CC0 1.0',
	download: KENNEY_ZIP,
	member: `OGG/${file}.ogg`,
});
const rubberduck = (file: string): Source => ({
	title: '80 CC0 RPG SFX',
	author: 'rubberduck',
	site: 'OpenGameArt',
	url: 'https://opengameart.org/content/80-cc0-rpg-sfx',
	licence: 'CC0 1.0',
	download: RUBBERDUCK_ZIP,
	member: `${file}.ogg`,
});
const IOWA_STRINGS = 'https://theremin.music.uiowa.edu/sound%20files/MIS/Strings/violin/';
const IOWA_CLARINET = 'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/Bbclarinet/';
const iowa = (title: string, download: string): Source => ({
	title: `${title}, Musical Instrument Samples`,
	author: 'Lawrence Fritts',
	site: IOWA,
	url: 'https://theremin.music.uiowa.edu/MIS.html',
	licence: 'Free for any use',
	download,
});
/** One note's rolls from batchku's India Santoor pack: an Indian santoor recorded with contact microphones. */
const santoor = (id: number): Source => ({
	title: 'India Santoor',
	author: 'batchku',
	site: 'Freesound',
	url: 'https://freesound.org/people/batchku/packs/581/',
	licence: 'CC0 1.0',
	download: `https://cdn.freesound.org/previews/10/${id}_186-hq.mp3`,
});
const iowaGuitar = (file: string): Source => ({
	title: 'Guitar, Musical Instrument Samples',
	author: 'Lawrence Fritts',
	site: IOWA,
	url: 'https://theremin.music.uiowa.edu/MIS.html',
	licence: 'Free for any use',
	download: `${IOWA_GUITAR}${file}.mono.aif`,
});

export const SOURCES = {
	'stick-swing': {
		title: 'Wooden Stick Swing 1_4',
		author: 'Joao_Janz',
		site: 'Freesound',
		url: 'https://freesound.org/people/Joao_Janz/sounds/485279/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/485/485279_9961300-hq.mp3',
	},
	'stick-woosh': {
		title: 'Woosh (stick swung in the air)',
		author: 'Dalesome',
		site: 'Freesound',
		url: 'https://freesound.org/people/Dalesome/sounds/352719/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/352/352719_6513636-hq.mp3',
	},
	'cable-whoosh': {
		title: 'Clean fast Swoosh',
		author: 'Danjocross',
		site: 'Freesound',
		url: 'https://freesound.org/people/Danjocross/sounds/507466/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/507/507466_2977885-hq.mp3',
	},
	'pipe-whooshes': {
		title: 'Several low fast swooshes',
		author: 'Danjocross',
		site: 'Freesound',
		url: 'https://freesound.org/people/Danjocross/sounds/507470/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/507/507470_2977885-hq.mp3',
	},
	'pot-break': {
		title: 'Breaking pot short',
		author: 'anna_bliss',
		site: 'Freesound',
		url: 'https://freesound.org/people/anna_bliss/sounds/810043/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/810/810043_17435303-hq.mp3',
	},
	punches: {
		title: 'Punch Sounds',
		author: 'uEffects',
		site: 'Freesound',
		url: 'https://freesound.org/people/uEffects/sounds/208791/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/208/208791_2901073-hq.mp3',
	},
	'crate-break': {
		title: 'Wooden Crate Break (ver. 1)',
		author: 'DeltaCode',
		site: 'Freesound',
		url: 'https://freesound.org/people/DeltaCode/sounds/667653/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/667/667653_3271378-hq.mp3',
	},
	'brick-drop': {
		title: 'Brick dropped on other bricks',
		author: 'jackthemurray',
		site: 'Freesound',
		url: 'https://freesound.org/people/jackthemurray/sounds/429402/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/429/429402_5618682-hq.mp3',
	},
	'stones-crumble': {
		title: 'Stone Crumble 2',
		author: 'Kastenfrosch',
		site: 'Freesound',
		url: 'https://freesound.org/people/Kastenfrosch/sounds/521956/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/521/521956_311243-hq.mp3',
	},
	'branches-snap': {
		title: 'few small branches snapping, close up',
		author: 'Bini_trns',
		site: 'Freesound',
		url: 'https://freesound.org/people/Bini_trns/sounds/354103/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/354/354103_6544544-hq.mp3',
	},
	'branch-break': {
		title: 'branch breaking forest twig snap crunch',
		author: 'kyles',
		site: 'Freesound',
		url: 'https://freesound.org/people/kyles/sounds/452570/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/452/452570_612689-hq.mp3',
	},
	'trunk-split': {
		title: 'splitting an old tree trunk, close up',
		author: 'Bini_trns',
		site: 'Freesound',
		url: 'https://freesound.org/people/Bini_trns/sounds/354104/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/354/354104_6544544-hq.mp3',
	},
	'celery': {
		title: 'Breaking Frozen Celery',
		author: 'ABouch',
		site: 'Freesound',
		url: 'https://freesound.org/people/ABouch/sounds/174943/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/174/174943_2655326-hq.mp3',
	},
	bones: {
		title: 'Crunching Bones.wav',
		author: 'spookymodem',
		site: 'Freesound',
		url: 'https://freesound.org/people/spookymodem/sounds/249811/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/249/249811_3756348-hq.mp3',
	},
	'candy': {
		title: 'Hard Candy / Bone Crunch',
		author: 'clif_creates',
		site: 'Freesound',
		url: 'https://freesound.org/people/clif_creates/sounds/392883/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/392/392883_3530854-hq.mp3',
	},
	'gravel': {
		title: 'Gravel Impacts and Falls',
		author: 'lolamadeus',
		site: 'Freesound',
		url: 'https://freesound.org/people/lolamadeus/sounds/179341/',
		licence: 'CC0 1.0',
		download: 'https://cdn.freesound.org/previews/179/179341_544580-hq.mp3',
	},
	'santoor-d4': santoor(10666),
	'santoor-gs4': santoor(10674),
	'santoor-gs5': santoor(10675),
	'wood-1': rubberduck('wood_01'),
	'wood-4': rubberduck('wood_04'),
	'wood-2': rubberduck('wood_02'),
	'wood-3': rubberduck('wood_03'),
	coins: rubberduck('item_coins_01'),
	'book-place-1': kenney('bookPlace1'),
	'book-place-2': kenney('bookPlace2'),
	'book-place-3': kenney('bookPlace3'),
	footstep: kenney('footstep03'),
	latch: kenney('metalLatch'),
	'creak-1': kenney('creak1'),
	'creak-2': kenney('creak2'),
	'door-close': kenney('doorClose_1'),
	'guitar-a-string': iowaGuitar('Guitar.mf.sulA.C3B3'),
	'guitar-d-string': iowaGuitar('Guitar.mf.sulD.D3B3'),
	// The music's instruments (#474): the guitar on every string, the clarinet and the violin.
	'guitar-low-e': iowaGuitar('Guitar.mf.sulE.E2B2'),
	'guitar-low-e-up': iowaGuitar('Guitar.mf.sulE.C3B3'),
	'guitar-d-up': iowaGuitar('Guitar.mf.sulD.C4Ab4'),
	'guitar-g': iowaGuitar('Guitar.mf.sulG.C4B4'),
	'guitar-g-up': iowaGuitar('Guitar.mf.sulG.C5Db5'),
	'guitar-high-e': iowaGuitar('Guitar.mf.sul_E.C5B5'),
	'clarinet-low': iowa('Clarinet', `${IOWA_CLARINET}BbClar.mf.D3B3.aiff`),
	'clarinet-mid': iowa('Clarinet', `${IOWA_CLARINET}BbClar.mf.C4B4.aiff`),
	'clarinet-high': iowa('Clarinet', `${IOWA_CLARINET}BbClar.mf.C5B5.aiff`),
	'violin-a-low': iowa('Violin', `${IOWA_STRINGS}Violin.arco.mf.sulA.A4B4.aiff`),
	'violin-a': iowa('Violin', `${IOWA_STRINGS}Violin.arco.mf.sulA.C5C6.aiff`),
	'violin-a-high': iowa('Violin', `${IOWA_STRINGS}Violin.arco.mf.sulA.Db6Ab6.aiff`),
	'violin-d': iowa('Violin', `${IOWA_STRINGS}Violin.arco.mf.sulD.Bb4C6.aiff`),
	'violin-g': iowa('Violin', `${IOWA_STRINGS}Violin.arco.mf.sulG.C5G5.aiff`),
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

/** One recording placed in a sample. Times in seconds. */
export interface Layer {
	source: SourceId;
	/** Where it starts in the sample. */
	at?: number;
	/** Where to cut it from the recording; the sound's own start when `trim` is set. */
	start?: number;
	length?: number;
	/** Skip the recording's silence before the sound, from `start`. */
	trim?: boolean;
	/** Semitones, by resampling. */
	semis?: number;
	gain?: number;
}

export interface SampleRecipe {
	/** Seconds, a short fade included. Within the cue's `maxLength`. */
	length: number;
	/** Fetched with the music, not at start: `music` samples load the first time the music leaves the village. */
	group?: 'music';
	/** MP3 bitrate (96 when left out). */
	kbps?: number;
	/** The note it sounds, as MIDI (69 is A4), fractional when the recording is off pitch: a pitched sample a cue or the music can play at any note. */
	note?: number;
	/** Decibels taken off the sharpest peaks (6 when left out), for recordings spikier than the game's limiter likes. */
	limit?: number;
	/** Seconds of fade at the end (60 ms or a quarter of the length when left out), longer for a note cut while it still rings. */
	fade?: number;
	/** Peak level in dBFS (-1 when left out): lower for a take that would otherwise stand out from its cue's others. */
	peak?: number;
	layers: Layer[];
}

/** The hurt's sour second on the guitar. The recordings sit a little flat; `semis` brings each note to pitch. */
const F3 = { source: 'guitar-a-string', start: 64.1741, length: 0.3, semis: 0.15 } as const;
const Gb3 = { source: 'guitar-d-string', start: 42.045, length: 0.3, semis: 0.15 } as const;

/**
 * Effects family A from #434, dry and woody (#474). Each file is mono and
 * peaks at -1 dBFS (or its `peak`); a cue's own `SAMPLE_GAIN` sets how loud it plays.
 */
export const SAMPLES = {
	'swing-1': { length: 0.28, layers: [{ source: 'stick-swing', trim: true }] },
	'swing-2': { length: 0.28, layers: [{ source: 'cable-whoosh', trim: true }] },
	'swing-3': { length: 0.28, peak: -3.4, layers: [{ source: 'pipe-whooshes', start: 0.85, length: 0.6, trim: true }] },
	'hit-1': { length: 0.28, layers: [{ source: 'wood-3', trim: true }, { source: 'book-place-1', trim: true, at: 0.005, gain: 0.6 }] },
	'hit-2': { length: 0.28, layers: [{ source: 'wood-1', trim: true }, { source: 'book-place-2', trim: true, at: 0.005, gain: 0.6 }] },
	'hit-3': { length: 0.28, layers: [{ source: 'wood-2', trim: true }, { source: 'book-place-3', trim: true, at: 0.005, gain: 0.6 }] },
	'smash-pot': { length: 0.9, limit: 14, layers: [{ source: 'pot-break', start: 0.7, trim: true }] },
	dash: { length: 0.4, layers: [{ source: 'footstep', trim: true, gain: 0.5 }, { source: 'stick-woosh', trim: true, at: 0.03, semis: 2 }] },
	coin: { length: 0.42, limit: 10, layers: [{ source: 'coins', trim: true }] },
	// The latch and the lid only: the found item's notes or the heirloom chime follow it (triggers.ts).
	'chest-open': { length: 0.8, layers: [{ source: 'latch', trim: true, gain: 0.7 }, { source: 'creak-1', trim: true, at: 0.12, gain: 0.8 }] },
	hurt: {
		length: 0.45,
		layers: [
			{ source: 'punches', start: 0.42, length: 0.4, trim: true, gain: 0.8 },
			{ ...F3, at: 0.02, gain: 0.55 },
			{ ...Gb3, at: 0.02, gain: 0.55 },
		],
	},
	door: { length: 1.05, limit: 10, layers: [{ source: 'creak-2', trim: true, length: 0.45, gain: 0.8 }, { source: 'door-close', trim: true, at: 0.42 }] },
	// The impacts, family A (#474): wood, stone, branches, a crunch for an enemy bursting and rubble for a wall.
	'smash-crate': { length: 0.7, layers: [{ source: 'crate-break', trim: true }] },
	'smash-stone': { length: 0.7, limit: 18, layers: [{ source: 'brick-drop', start: 0.75, length: 0.5, trim: true }, { source: 'stones-crumble', start: 0.45, length: 0.5, trim: true, at: 0.08, gain: 0.6 }] },
	'smash-bramble': { length: 0.5, layers: [{ source: 'branches-snap', start: 1.0, length: 0.45, trim: true }, { source: 'branch-break', trim: true, at: 0.02, gain: 0.7 }] },
	'smash-log': { length: 0.6, limit: 14, layers: [{ source: 'wood-4', trim: true, semis: -7, gain: 0.8 }, { source: 'trunk-split', start: 2.28, length: 0.5, trim: true, at: 0.02, gain: 0.8 }, { source: 'stones-crumble', start: 2.0, length: 0.5, trim: true, at: 0.08, gain: 0.5 }] },
	'crunch-1': { length: 0.45, limit: 14, peak: -3.5, layers: [{ source: 'celery', start: 18.08, length: 0.45, trim: true }] },
	'crunch-2': { length: 0.45, limit: 16, layers: [{ source: 'bones', start: 0.75, length: 0.45, trim: true }] },
	'crunch-3': { length: 0.4, limit: 14, peak: -2.5, layers: [{ source: 'candy', start: 0.12, length: 0.4, trim: true }] },
	boom: { length: 1, limit: 14, layers: [{ source: 'gravel', start: 2.33, length: 1, trim: true }, { source: 'brick-drop', start: 0.75, length: 0.6, trim: true, semis: -5, gain: 0.8 }] },
	thud: { length: 0.22, layers: [{ source: 'wood-4', trim: true }] },
	// The heirloom chime on the santoor (#474): the last strike of three recorded rolls, D4, G#4 and G#5 (measured a
	// little off concert pitch), each pitched to the motif's notes in the generation's key, never more than 10.5
	// semitones. The D4 is shorter so the lowest note, the root in G played slowest, still ends inside the cue.
	'santoor-d4': { length: 1.75, fade: 0.7, note: 61.82, layers: [{ source: 'santoor-d4', start: 5.67, length: 2, trim: true }] },
	'santoor-gs4': { length: 2, fade: 0.7, note: 68.1, layers: [{ source: 'santoor-gs4', start: 6.72, length: 2.2, trim: true }] },
	'santoor-gs5': { length: 2, fade: 0.7, note: 79.53, layers: [{ source: 'santoor-gs5', start: 6.32, length: 2.2, trim: true }] },
	// The music's sampled instruments (#474): a note every three semitones or so, each played at any note by
	// playback rate. Measured pitch in `note`; loaded with the music, at a lower bitrate, with no limiting.
	'gtr-40': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 39.61, layers: [{ source: 'guitar-low-e', start: 0.0813, length: 3.0999999999999996, trim: true }] },
	'gtr-43': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 42.62, layers: [{ source: 'guitar-low-e', start: 33.994, length: 3.0999999999999996, trim: true }] },
	'gtr-46': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 45.64, layers: [{ source: 'guitar-low-e', start: 63.8839, length: 3.0999999999999996, trim: true }] },
	'gtr-50': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 49.65, layers: [{ source: 'guitar-low-e-up', start: 25.4723, length: 3.0999999999999996, trim: true }] },
	'gtr-52': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 51.78, layers: [{ source: 'guitar-low-e-up', start: 49.3482, length: 3.0999999999999996, trim: true }] },
	'gtr-55': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 54.75, layers: [{ source: 'guitar-d-string', start: 65.19, length: 3.0999999999999996, trim: true }] },
	'gtr-58': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 57.89, layers: [{ source: 'guitar-d-string', start: 91.6376, length: 3.0999999999999996, trim: true }] },
	'gtr-61': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 60.84, layers: [{ source: 'guitar-d-up', start: 6.9892, length: 3.0999999999999996, trim: true }] },
	'gtr-64': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 63.83, layers: [{ source: 'guitar-d-up', start: 29.8551, length: 3.0999999999999996, trim: true }] },
	'gtr-67': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 66.88, layers: [{ source: 'guitar-g', start: 51.6992, length: 3.0999999999999996, trim: true }] },
	'gtr-70': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 70.3, layers: [{ source: 'guitar-g', start: 74.745, length: 3.0999999999999996, trim: true }] },
	'gtr-73': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 73.0, layers: [{ source: 'guitar-g-up', start: 6.3042, length: 3.0999999999999996, trim: true }] },
	'gtr-77': { group: 'music', kbps: 80, limit: 0, length: 2.8, note: 76.78, layers: [{ source: 'guitar-high-e', start: 30.8825, length: 3.0999999999999996, trim: true }] },
	'vln-69': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 68.92, layers: [{ source: 'violin-a-low', start: 2.5252, length: 3.8, trim: true }] },
	'vln-72': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 71.97, layers: [{ source: 'violin-d', start: 19.9285, length: 3.8, trim: true }] },
	'vln-75': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 75.46, layers: [{ source: 'violin-g', start: 28.7173, length: 3.8, trim: true }] },
	'vln-78': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 78.44, layers: [{ source: 'violin-d', start: 70.1823, length: 3.8, trim: true }] },
	'vln-81': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 81.02, layers: [{ source: 'violin-d', start: 90.7552, length: 3.8, trim: true }] },
	'vln-84': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 83.74, layers: [{ source: 'violin-a', start: 114.9156, length: 3.8, trim: true }] },
	'vln-87': { group: 'music', kbps: 80, limit: 0, length: 3.5, note: 86.87, layers: [{ source: 'violin-a-high', start: 12.2601, length: 3.8, trim: true }] },
	'clar-57': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 56.98, layers: [{ source: 'clarinet-low', start: 37.2223, length: 2.9, trim: true }] },
	'clar-60': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 59.96, layers: [{ source: 'clarinet-mid', start: 3.0796, length: 2.9, trim: true }] },
	'clar-63': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 62.93, layers: [{ source: 'clarinet-mid', start: 18.0693, length: 2.9, trim: true }] },
	'clar-66': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 65.95, layers: [{ source: 'clarinet-mid', start: 33.0357, length: 2.9, trim: true }] },
	'clar-69': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 68.96, layers: [{ source: 'clarinet-mid', start: 47.172, length: 2.9, trim: true }] },
	'clar-72': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 72.07, layers: [{ source: 'clarinet-high', start: 3.6394, length: 2.9, trim: true }] },
	'clar-75': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 74.96, layers: [{ source: 'clarinet-high', start: 17.1301, length: 2.9, trim: true }] },
	'clar-78': { group: 'music', kbps: 80, limit: 0, length: 2.6, note: 77.92, layers: [{ source: 'clarinet-high', start: 32.8081, length: 2.9, trim: true }] },
} satisfies Record<string, SampleRecipe>;

export type SampleId = keyof typeof SAMPLES;

/** The recordings the shipped samples use, once per work (a pack's files share one line), in the order the credits list them. */
export function creditedSources(): Source[] {
	const used = new Set<SourceId>();
	for (const recipe of Object.values(SAMPLES) as SampleRecipe[]) for (const layer of recipe.layers) used.add(layer.source);
	const seen = new Set<string>();
	const out: Source[] = [];
	for (const id of Object.keys(SOURCES) as SourceId[]) {
		const s: Source = SOURCES[id];
		const key = `${s.title}|${s.url}`;
		if (!used.has(id) || seen.has(key)) continue;
		seen.add(key);
		out.push(s);
	}
	return out;
}
