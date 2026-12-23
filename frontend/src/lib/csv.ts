import type { CsvPreview } from "@/types/research";

const MISSING_TOKENS = new Set(["", "na", "n/a", "null", "nan", "none", "?"]);

function detectDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      else if (ch === ";") semicolonCount += 1;
    }
  }
  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvLine(line: string, delimiter: "," | ";"): string[] {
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
    } else if (ch === delimiter && !inQuotes) {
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
 * Safely parses a local CSV file in the browser, returning bounded preview rows
 * along with exact row/column counts and missing-value diagnostics.
 * Does not upload or transmit file contents anywhere.
 */
export async function buildLocalCsvPreview(
  file: File,
  maxPreviewRows = 5,
  maxBytesToInspect = 20 * 1024 * 1024
): Promise<CsvPreview> {
  if (file.size === 0) {
    return {
      filename: file.name,
      sizeBytes: 0,
      delimiter: ",",
      headers: [],
      rows: [],
      rowCount: 0,
      columnCount: 0,
      missingValueCount: 0,
      columnsWithMissing: [],
      truncated: false,
    };
  }

  const slice = file.slice(0, maxBytesToInspect);
  const rawText = await slice.text();
  const text = rawText.replace(/^\uFEFF/, "");

  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length === 0) {
    return {
      filename: file.name,
      sizeBytes: file.size,
      delimiter: ",",
      headers: [],
      rows: [],
      rowCount: 0,
      columnCount: 0,
      missingValueCount: 0,
      columnsWithMissing: [],
      truncated: false,
    };
  }

  const delimiter = detectDelimiter(rawLines[0]);
  const headers = parseCsvLine(rawLines[0], delimiter);
  const columnCount = headers.length;
  const dataLines = rawLines.slice(1);
  const previewRows: string[][] = [];
  const missingColumnSet = new Set<string>();
  let missingValueCount = 0;

  for (let r = 0; r < dataLines.length; r++) {
    const parsed = parseCsvLine(dataLines[r], delimiter);
    if (r < maxPreviewRows) {
      previewRows.push(parsed);
    }
    for (let c = 0; c < columnCount; c++) {
      const cell = (parsed[c] ?? "").trim().toLowerCase();
      if (MISSING_TOKENS.has(cell)) {
        missingValueCount += 1;
        missingColumnSet.add(headers[c] || `col_${c + 1}`);
      }
    }
  }

  return {
    filename: file.name,
    sizeBytes: file.size,
    delimiter,
    headers,
    rows: previewRows,
    rowCount: dataLines.length,
    columnCount,
    missingValueCount,
    columnsWithMissing: Array.from(missingColumnSet),
    truncated: file.size > maxBytesToInspect || dataLines.length > maxPreviewRows,
  };
}
