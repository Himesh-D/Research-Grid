import type { CsvPreview } from "@/types/research";

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Safely parses a bounded preview of a local CSV file in the browser.
 * Does not upload or transmit file contents anywhere.
 */
export async function buildLocalCsvPreview(
  file: File,
  maxPreviewRows = 5,
  maxBytesToRead = 64 * 1024
): Promise<CsvPreview> {
  const slice = file.slice(0, maxBytesToRead);
  const text = await slice.text();
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      filename: file.name,
      sizeBytes: file.size,
      headers: [],
      rows: [],
      totalLinesRead: 0,
      truncated: false,
    };
  }

  const headers = parseCsvLine(rawLines[0]);
  const rows = rawLines.slice(1, maxPreviewRows + 1).map(parseCsvLine);

  return {
    filename: file.name,
    sizeBytes: file.size,
    headers,
    rows,
    totalLinesRead: rawLines.length,
    truncated: file.size > maxBytesToRead || rawLines.length - 1 > maxPreviewRows,
  };
}
