/**
 * Whether a shut door shows the seal slab (and says it opens when the seal breaks)
 * rather than the barricade. Only while the river is open (RIVER_OPEN): a release
 * build keeps M2's barricade and barred line, since there the door never opens.
 */
export function showsSeal(riverOpen: boolean, blocked: boolean, seal: string | null, broken: (id: string) => boolean): boolean {
	return riverOpen && blocked && seal !== null && !broken(seal);
}
