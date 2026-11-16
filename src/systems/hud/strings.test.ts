import { describe, expect, it } from 'vitest';
import { itemAnnouncement, registerHudStrings } from './strings';

describe('itemAnnouncement (#340)', () => {
	registerHudStrings();

	it('says where the item came from', () => {
		expect(itemAnnouncement('inherited-chest', "Founder's gauntlets")).toBe("Inherited: Founder's gauntlets");
		expect(itemAnnouncement('stash', 'Family blade')).toBe('Inherited: Family blade');
		expect(itemAnnouncement('chest', 'Lantern moth')).toBe('Found: Lantern moth');
		expect(itemAnnouncement('shrine', 'Lodestone')).toBe('From the shrine: Lodestone');
		expect(itemAnnouncement('gift', 'Bridge iron')).toBe('A gift: Bridge iron');
		expect(itemAnnouncement('relic', 'River charm')).toBe('Recovered: River charm');
	});
});
