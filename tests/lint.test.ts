import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/** Lints a snippet as if it lived at `filePath`, with the repo's eslint.config.js. */
async function ruleIds(code: string, filePath: string): Promise<string[]> {
	const [result] = await new ESLint().lintText(code, { filePath });
	return result!.messages.map((m) => m.ruleId ?? m.message);
}

describe('import boundaries', () => {
	it('lets a system import src/art', async () => {
		expect(await ruleIds("export { buildHeir } from '@art/heir';\n", 'src/systems/player/look.ts')).toEqual([]);
		expect(await ruleIds("export { buildHeir } from '../../art/heir';\n", 'src/systems/player/look.ts')).toEqual([]);
	});

	it('stops src/art importing a system', async () => {
		expect(await ruleIds("export { ROOMS } from '../systems/world/rooms';\n", 'src/art/kit.ts')).toEqual(['ana/art-imports']);
		expect(await ruleIds("export { createPlayerSystem } from '../systems/player';\n", 'src/art/heir.ts')).toEqual(['ana/art-imports']);
	});

	it('lets src/art import three, core and itself', async () => {
		const code = "export { Group } from 'three';\nexport type { HeirLook } from '@core/types';\nexport { PALETTE } from './palette';\n";
		expect(await ruleIds(code, 'src/art/heir.ts')).toEqual([]);
	});

	it('still stops one system importing another', async () => {
		expect(await ruleIds("export { TUNING } from '../enemies/tuning';\n", 'src/systems/player/x.ts')).toEqual(['ana/no-cross-system-imports']);
	});
});
