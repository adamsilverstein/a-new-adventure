import type { TelemetryExport } from './schema';

/** `ana-telemetry-2026-10-28T14-03-11.json`: sortable, safe on every OS. */
export function exportFilename(exportedAt: string): string {
	return `ana-telemetry-${exportedAt.slice(0, 19).replace(/:/g, '-')}.json`;
}

/** Save the export as a JSON file. Local only: a Blob and an object URL, no network. */
export function downloadExport(data: TelemetryExport, doc: Document = document): string {
	const filename = exportFilename(data.exportedAt);
	const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
	const a = doc.createElement('a');
	a.href = url;
	a.download = filename;
	a.style.display = 'none';
	doc.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	return filename;
}

/** Copy the export to the clipboard. Resolves false when the browser refuses. */
export async function copyExport(data: TelemetryExport): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
		return true;
	} catch {
		return false;
	}
}
