import { csvCell } from '@/utils/csv';

/** Numbers are never formulas, so a negative amount stays a number in the sheet. */
const cell = (value: CsvRow[string]) => (typeof value === 'number' && Number.isFinite(value) ? `"${value}"` : csvCell(value));

export type CsvRow = Record<string, string | number | null | undefined>;

/**
 * Builds a CSV document (CRLF line endings) from objects. The header is the
 * union of keys in first-seen order; missing values become empty cells.
 * Every cell is quoted; formula-like text (=, +, -, @) is neutralised, numbers are kept as-is.
 */
export function toCsv(rows: CsvRow[]): string {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }
  if (columns.length === 0) return '';
  const lines = [columns.map(csvCell).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c])).join(','));
  return lines.join('\r\n');
}

/** Triggers a browser download of `rows` as a UTF-8 CSV file (with BOM, so Excel reads it correctly). */
export function downloadCsv(filename: string, rows: CsvRow[]): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
