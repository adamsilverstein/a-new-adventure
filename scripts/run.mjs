/**
 * Run a TypeScript script with the game's Vite config (aliases, TS), on Node 20.
 *
 *   node scripts/run.mjs scripts/review-sheet.ts <args...>
 *
 * The script reads its own arguments from process.argv after the script path.
 */
import { resolve } from 'node:path';
import { loadConfigFromFile, runnerImport } from 'vite';

const [, , script, ...args] = process.argv;
if (!script) {
	console.error('usage: node scripts/run.mjs <script.ts> [args...]');
	process.exit(2);
}
process.argv = [process.argv[0], resolve(script), ...args];
// runnerImport reads no config file of its own.
const found = await loadConfigFromFile({ command: 'serve', mode: 'development' });
const { module } = await runnerImport(resolve(script), { logLevel: 'warn', resolve: { alias: found?.config.resolve?.alias } });
if (typeof module.main === 'function') process.exitCode = (await module.main(args)) ?? 0;
