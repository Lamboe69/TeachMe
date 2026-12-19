/**
 * Escapes a value for CSV, neutralising spreadsheet formula injection: a cell
 * starting with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with
 * `'` so Excel / Sheets treat it as text rather than executing it.
 */
export function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

/** Builds a CSV document (CRLF line endings) from a header and rows. */
export function toCsv(header: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** Triggers a browser download of a CSV document. */
export function downloadCsv(filename: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // Revoke after the click has been dispatched so the download can start.
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
