/**
 * Build a content batch's review sheet (docs/STYLE-GUIDE.md, D34, D38).
 *
 *   npm run review-sheet -- docs/review/<batch>.json [--shots] [--out <dir>]
 *   npm run review-sheet -- --check
 *
 * The manifest names the batch's room-states, characters and items, plus the
 * line keys the author marked unsure. The sheet lists, per room-state, its
 * screenshot, tell, prize and lines; per character, their lines; per item, its
 * name, find line and family-tree line; per line, where the player sees it,
 * from the storylet that fires it or the manifest's `context`. A third of the lines, picked by a seed
 * from the batch name, are marked for Adam to read. Every line on the sheet is
 * linted, and the script exits 1 if any line fails. `--shots` captures the
 * screenshots first, from the real game. `--check` writes nothing: it exits 1 if
 * a sheet in docs/review no longer matches the game's text. Run through scripts/run.mjs, which
 * closes its module runner after import, so imports stay static.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import type { RoomDef } from '../src/systems/world/rooms';
import { ROOMS } from '../src/systems/world/rooms';
import { STORYLETS, STORY_STRINGS } from '../src/systems/story/content';
import { lintLines, kindOf, wordCount, type LintProblem } from '../src/systems/story/content/lint';
import type { Storylet } from '../src/systems/story/storylets';

export interface Manifest {
	/** Batch id, e.g. `A1`. Seeds the sample, names the sheet. */
	batch: string;
	/** Room ids; every non-base state is reviewed, and base too when `base` is true. */
	rooms?: string[];
	base?: boolean;
	/** Speaker roles: every `story.<role>.*` line, e.g. `elder`, `troll`. */
	characters?: string[];
	/** Item ids: `item.<id>`, `item.<id>.desc`, `item.<id>.tree`. */
	items?: string[];
	/** Other string keys or key prefixes (ending in `.`) the batch adds, e.g. `story.chronicle.river`. */
	keys?: string[];
	/** Screen templates that show the batch's text, e.g. `family.found`. The guide has no rules for their prefix, so the key-kind check skips them; the rest of the lint still runs. */
	screen?: string[];
	/** Where and when the player sees a line no storylet fires (a door line, a HUD announcement), by key. Shown in the sheet's "Fires on" column. */
	context?: Record<string, string>;
	/** Keys the author is unsure of. Adam reads all of them. */
	unsure?: string[];
}

export interface SheetLine {
	key: string;
	text: string;
	sampled: boolean;
	unsure: boolean;
}

export interface Section {
	title: string;
	/** Screenshot path relative to the sheet, if any. */
	shot?: string;
	facts: string[];
	lines: string[];
}

const repo = fileURLToPath(new URL('..', import.meta.url));

/** FNV-1a, so the same batch always samples the same lines. */
export function seedOf(text: string): number {
	let h = 0x811c9dc5;
	for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
	return h;
}

function mulberry32(seed: number): () => number {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A seeded third (rounded up) of `keys`, independent of their order. Item names are never sampled: Adam reads them all. */
export function sample(keys: readonly string[], seed: number): Set<string> {
	const pool = [...new Set(keys)].filter((k) => kindOf(k) !== 'item-name').sort();
	const rand = mulberry32(seed);
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[pool[i], pool[j]] = [pool[j]!, pool[i]!];
	}
	return new Set(pool.slice(0, Math.ceil(pool.length / 3)));
}

/**
 * `'key.with.dots': 'text'` entries from every string table in src (one per
 * line), story/'s built tables on top. `unparsed` lists line keys the pattern
 * saw but couldn't read (a template literal, a value on the next line, a
 * trailing comment), so a sheet never drops them silently.
 */
export function readStrings(srcDir = join(repo, 'src')): { strings: Record<string, string>; unparsed: string[] } {
	const out: Record<string, string> = {};
	const seen = new Set<string>();
	const entry = /^\s*(['"])([a-z][\w:-]*(?:\.[\w:-]+)+)\1\s*:\s*(['"])((?:\\.|(?!\3)[^\\\n])*)\3\s*,?\s*$/gm;
	const lineKey = /^\s*(['"])((?:note|item|tell|room|story|prompt)\.[\w.:-]+)\1\s*:/gm;
	const walk = (dir: string): void => {
		for (const d of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, d.name);
			if (d.isDirectory()) walk(path);
			else if (d.name.endsWith('.ts') && !d.name.endsWith('.test.ts')) {
				const text = readFileSync(path, 'utf8');
				for (const m of text.matchAll(entry)) out[m[2]!] = m[4]!.replace(/\\(.)/g, '$1');
				for (const m of text.matchAll(lineKey)) seen.add(m[2]!);
			}
		}
	};
	walk(srcDir);
	const strings = { ...out, ...STORY_STRINGS };
	return { strings, unparsed: [...seen].filter((k) => strings[k] === undefined).sort() };
}

export const allStrings = (srcDir?: string): Record<string, string> => readStrings(srcDir).strings;

/** A storylet's `when`, short, for the sheet's "Fires on" column. */
const firesOn = (s: Storylet): string =>
	Object.entries(s.when)
		.map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v).replace(/[{}"]/g, '').replace(/:/g, ' ') : v}`)
		.join(', ') || 'small talk';

/** Story lines that fire only in this room-state (or, for base, in this room whatever its state). */
function storyKeysFor(roomId: string, stateId: string, storylets: readonly Storylet[]): string[] {
	return storylets
		.filter((s) => {
			const w = s.when;
			if (w[`room:${roomId}`] === stateId) return true;
			if (w.here !== roomId) return false;
			return stateId === 'base' ? w.hereState === undefined || w.hereState === 'base' : w.hereState === stateId;
		})
		.map((s) => s.line);
}

const escape = (text: string): string => text.replace(/\|/g, '\\|');

export interface CollectOptions {
	rooms?: Readonly<Record<string, RoomDef>>;
	storylets?: readonly Storylet[];
	/** From readStrings(): keys in source the script couldn't read. */
	unparsed?: readonly string[];
}

/** Build every section, the sampled set, the lint problems and what's missing for a manifest. */
export function collect(m: Manifest, strings: Readonly<Record<string, string>>, { rooms = ROOMS, storylets = STORYLETS, unparsed = [] }: CollectOptions = {}) {
	const sections: { heading: string; items: Section[] }[] = [];
	const missing: string[] = [];
	const extra: LintProblem[] = [];
	const prefixes: string[] = [];
	const lineKeys: string[] = [];
	const use = (keys: string[]): string[] => {
		const found = [...new Set(keys)].filter((k) => {
			if (strings[k] !== undefined) return true;
			missing.push(k);
			return false;
		});
		lineKeys.push(...found);
		return found;
	};
	const byPrefix = (prefix: string) => Object.keys(strings).filter((k) => k.startsWith(prefix)).sort();

	const states: Section[] = [];
	for (const roomId of m.rooms ?? []) {
		const room = rooms[roomId];
		if (!room) {
			missing.push(`room ${roomId}`);
			continue;
		}
		for (const [stateId, state] of Object.entries(room.states)) {
			if (stateId === 'base' && !m.base) continue;
			const prizes = state.props.filter((p) => p.prize).map((p) => `${p.kind} \`${p.id}\`${p.loot ? `, ${p.loot} coins` : ''}`);
			const facts = [`**Label:** ${state.label}`, `**Prize:** ${prizes.length ? prizes.join('; ') : stateId === 'base' ? 'none (base)' : '**none**'}`];
			if (state.deeds?.length) facts.push(`**Deeds:** ${state.deeds.join(', ')}`);
			const base = `note.change.${roomId}.${stateId}`;
			prefixes.push(base);
			const notes = byPrefix(base).filter((k) => k === base || k.startsWith(`${base}.`));
			if (stateId !== 'base' && !notes.length) missing.push(base);
			const tell = state.tell ? [state.tell.label] : [];
			states.push({ title: `${strings[room.name] ?? roomId} (\`${roomId}\`): ${stateId}`, shot: `${m.batch}/${roomId}-${stateId}.png`, facts, lines: use([...tell, ...notes, ...storyKeysFor(roomId, stateId, storylets)]) });
		}
	}
	if (states.length) sections.push({ heading: 'Room-states', items: states });

	const people = (m.characters ?? []).map((role) => {
		prefixes.push(`story.${role}.`);
		const own = byPrefix(`story.${role}.`);
		if (!own.length) missing.push(`story.${role}.*`);
		return { title: `${strings[`story.npc.${role}`] ?? role} (\`${role}\`)`, facts: [], lines: use([`story.npc.${role}`, ...own]) };
	});
	if (people.length) sections.push({ heading: 'Characters', items: people });

	for (const id of m.items ?? []) prefixes.push(`item.${id}`);
	const items = (m.items ?? []).map((id) => ({ title: `\`${id}\``, facts: [], lines: use([`item.${id}`, `item.${id}.desc`, `item.${id}.tree`]) }));
	if (items.length) sections.push({ heading: 'Items', items });

	const other = (m.keys ?? []).flatMap((k) => (k.endsWith('.') ? byPrefix(k) : [k]));
	if (other.length) sections.push({ heading: 'Other lines', items: [{ title: 'Other lines', facts: [], lines: use(other) }] });
	const screen = new Set(m.screen ?? []);
	if (screen.size) sections.push({ heading: 'Screen text', items: [{ title: 'Screen text', facts: [], lines: use([...screen]) }] });

	const onSheet = new Set(lineKeys);
	for (const k of m.unsure ?? []) if (!onSheet.has(k)) missing.push(`${k} (marked unsure, not on the sheet)`);
	for (const k of Object.keys(m.context ?? {})) if (!onSheet.has(k)) missing.push(`${k} (has context, not on the sheet)`);
	for (const k of unparsed) if (prefixes.some((p) => k === p || k.startsWith(p.endsWith('.') ? p : `${p}.`))) extra.push({ key: k, rule: 'unparsed', message: 'the script can\'t read this line: keep it on one line, in plain quotes, with no trailing comment' });
	for (const k of onSheet) if (kindOf(k) === 'other' && !screen.has(k)) extra.push({ key: k, rule: 'kind', message: 'no style rules for this key prefix; see the guide\'s key names' });
	const fires: Record<string, string> = {};
	for (const s of storylets) if (onSheet.has(s.line)) fires[s.line] = fires[s.line] ? `${fires[s.line]}; ${firesOn(s)}` : firesOn(s);
	for (const [k, where] of Object.entries(m.context ?? {})) if (onSheet.has(k)) fires[k] = fires[k] ? `${fires[k]}; ${where}` : where;
	const sampled = sample(lineKeys, seedOf(m.batch));
	const sheetStrings = Object.fromEntries([...onSheet].map((k) => [k, strings[k]!]));
	return { sections, sampled, missing, fires, problems: [...lintLines(sheetStrings), ...extra], lineCount: onSheet.size };
}

/** The sheet's markdown. `hasShot` says whether a screenshot exists at a sheet-relative path. */
export function render(m: Manifest, strings: Readonly<Record<string, string>>, data: ReturnType<typeof collect>, hasShot: (path: string) => boolean = () => true, docs = '..'): string {
	const unsure = new Set(m.unsure ?? []);
	const out: string[] = [
		`# Review sheet: ${m.batch}`,
		'',
		`Generated by \`npm run review-sheet\` from \`${m.batch}.json\`. Rules: [the style guide](${docs}/STYLE-GUIDE.md). Seed ${seedOf(m.batch)}.`,
		'',
		`**Read:** every screenshot, every item name, every line marked **read** (a seeded third: ${data.sampled.size} of ${data.lineCount}) and every line marked **unsure**.`,
		'',
		'**Pass rule:** if more than 1 in 10 sampled lines miss the guide, the whole batch goes back and each miss becomes a new rule in the guide. Otherwise the sampled fixes go in and the batch merges.',
		'',
		'## Lint',
		'',
	];
	if (!data.problems.length && !data.missing.length) out.push('Clean: every line passes the mechanical rules.');
	for (const p of data.problems) out.push(`- \`${p.key}\` ${p.rule}: ${p.message}`);
	for (const k of data.missing) out.push(`- \`${k}\` missing`);
	for (const { heading, items } of data.sections) {
		out.push('', `## ${heading}`);
		for (const s of items) {
			if (s.title !== heading) out.push('', `### ${s.title}`);
			if (s.shot) out.push('', hasShot(s.shot) ? `![${s.title}](${s.shot})` : `_No screenshot yet: run with \`--shots\`._`);
			if (s.facts.length) out.push('', ...s.facts.map((f) => `- ${f}`));
			out.push('', '| Read | Key | Line | Words | Fires on |', '|---|---|---|---|---|');
			for (const key of s.lines) {
				const mark = [kindOf(key) === 'item-name' || data.sampled.has(key) ? '**read**' : '', unsure.has(key) ? '**unsure**' : ''].filter(Boolean).join(' ');
				const text = strings[key]!;
				const words = wordCount(text);
				// A bark aims for 15 words; the lint stops it at 25.
				const count = kindOf(key) === 'bark' && words > 15 ? `**${words}**` : String(words);
				out.push(`| ${mark} | \`${key}\` | ${escape(text)} | ${count} | ${escape(data.fires[key] ?? '')} |`);
			}
		}
	}
	out.push('', '## Minutes', '', `Adam fills this in; the lead copies it to [the director log](${docs}/director-log.md).`, '', '**Minutes:** ___ | **Sampled lines missed:** ___ of ' + data.sampled.size + ' | **Result:** pass / return | **New rules:** ___', '');
	return out.join('\n');
}

/** Screenshot each room-state from the real game, with sound off. */
async function captureShots(m: Manifest, outDir: string): Promise<void> {
	const port = Number(process.env.REVIEW_PORT ?? 5310);
	const server = await createServer({ root: repo, configFile: join(repo, 'vite.config.ts'), server: { port, strictPort: true }, logLevel: 'warn' });
	await server.listen();
	const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--disable-audio-output'] });
	try {
		for (const roomId of m.rooms ?? []) {
			for (const stateId of Object.keys(ROOMS[roomId]?.states ?? {})) {
				if (stateId === 'base' && !m.base) continue;
				const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
				await page.goto(`http://localhost:${port}/?seed=1&skipIntro=1&fresh=1&kingdom=review-${m.batch}&room=${roomId}`);
				await page.waitForFunction(() => window.__game?.ready === true && window.__game.currentRoom !== null, null, { timeout: 90_000 });
				await page.evaluate(
					([id, state]) => {
						const g = window.__game!;
						const ctx = g.ctx as { kingdom: { room(id: string): object }; time: { speed: number } };
						Object.assign(ctx.kingdom.room(id!), { stateId: state, changedInGeneration: 1 });
						g.do('reloadRoom');
					},
					[roomId, stateId],
				);
				await page.waitForTimeout(1200);
				await page.evaluate(() => {
					(window.__game!.ctx as { time: { speed: number } }).time.speed = 0;
				});
				const path = join(outDir, m.batch, `${roomId}-${stateId}.png`);
				mkdirSync(dirname(path), { recursive: true });
				await page.screenshot({ path });
				console.log('shot', relative(repo, path));
				await page.close();
			}
		}
	} finally {
		await browser.close();
		await server.close();
	}
}

/** The sheets in docs/review that the script would now write differently. What Adam fills in under "Minutes" doesn't count. */
export function stale(dir = join(repo, 'docs/review')): string[] {
	const { strings, unparsed } = readStrings();
	const lines = (sheet: string) => sheet.split('\n## Minutes')[0];
	return readdirSync(dir)
		.filter((f) => f.endsWith('.json'))
		.map((f) => basename(f, '.json'))
		.filter((batch) => {
			const m = { batch, ...(JSON.parse(readFileSync(join(dir, `${batch}.json`), 'utf8')) as Partial<Manifest>) };
			const sheet = join(dir, `${batch}.md`);
			return !existsSync(sheet) || lines(readFileSync(sheet, 'utf8')) !== lines(render(m, strings, collect(m, strings, { unparsed }), (p) => existsSync(join(dir, p))));
		});
}

export async function main(args: string[]): Promise<number> {
	if (args.includes('--check')) {
		const old = stale();
		for (const batch of old) console.error(`docs/review/${batch}.md is out of date: npm run review-sheet -- docs/review/${batch}.json`);
		if (!old.length) console.log('Every review sheet matches the game.');
		return old.length ? 1 : 0;
	}
	const file = args.find((a) => a.endsWith('.json'));
	if (!file) {
		console.error('usage: npm run review-sheet -- docs/review/<batch>.json [--shots] [--out <dir>]');
		return 2;
	}
	const m = JSON.parse(readFileSync(resolve(file), 'utf8')) as Manifest;
	if (!m.batch) m.batch = basename(file, '.json');
	const outAt = args.indexOf('--out');
	const outDir = outAt >= 0 && args[outAt + 1] ? resolve(args[outAt + 1]!) : dirname(resolve(file));
	if (args.includes('--shots')) await captureShots(m, outDir);
	const { strings, unparsed } = readStrings();
	const data = collect(m, strings, { unparsed });
	const sheet = join(outDir, `${m.batch}.md`);
	mkdirSync(outDir, { recursive: true });
	writeFileSync(sheet, render(m, strings, data, (p) => existsSync(join(outDir, p)), relative(outDir, join(repo, 'docs')) || '.'));
	console.log(`wrote ${relative(repo, sheet)}: ${data.lineCount} lines, ${data.sampled.size} sampled, ${data.problems.length} lint problems, ${data.missing.length} missing`);
	for (const p of data.problems as LintProblem[]) console.error(`  ${p.key} ${p.rule}: ${p.message}`);
	for (const k of data.missing) console.error(`  missing ${k}`);
	return data.problems.length || data.missing.length ? 1 : 0;
}
