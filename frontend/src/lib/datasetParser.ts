import * as XLSX from "xlsx";
import type {
  DatasetColumnInfo,
  DetectedColumnType,
  TabularDatasetPreview,
} from "@/types/research";

const MISSING_TOKENS = new Set(["", "na", "n/a", "null", "nan", "none", "?"]);

export const TABULAR_EXTENSIONS = ["csv", "tsv", "xlsx", "json"] as const;
export const REFERENCE_EXTENSIONS = ["pdf", "docx", "txt"] as const;

export function getFileExtension(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx + 1).toLowerCase() : "";
}

export function isTabularFile(filename: string): boolean {
  const ext = getFileExtension(filename);
  return (TABULAR_EXTENSIONS as readonly string[]).includes(ext);
}

export function isReferenceFile(filename: string): boolean {
  const ext = getFileExtension(filename);
  return (REFERENCE_EXTENSIONS as readonly string[]).includes(ext);
}

function parseDelimitedLine(line: string, delimiter: "," | ";" | "\t"): string[] {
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

function detectCsvDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;
  for (let i = 0; i < headerLine.length; i++) {
    const ch = headerLine[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      else if (ch === ";") semicolonCount += 1;
    }
  }
  return semicolonCount > commaCount ? ";" : ",";
}

function isMissingCell(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  const str = String(raw).trim().toLowerCase();
  return MISSING_TOKENS.has(str);
}

function detectColumnType(values: string[]): DetectedColumnType {
  const nonEmpty = values.filter((v) => !isMissingCell(v));
  if (nonEmpty.length === 0) return "text";

  const sample = nonEmpty.slice(0, 200);
  const allBool = sample.every((v) =>
    ["true", "false", "0", "1", "yes", "no"].includes(v.toLowerCase())
  );
  if (allBool) return "boolean";

  const allNumeric = sample.every((v) => {
    const cleaned = v.replace(/,/g, "");
    return cleaned !== "" && Number.isFinite(Number(cleaned));
  });
  if (allNumeric) return "numeric";

  const allDate = sample.every((v) => {
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(v)) {
      return Number.isFinite(Date.parse(v));
    }
    return false;
  });
  if (allDate) return "date";

  const uniqueRatio = new Set(sample).size / sample.length;
  if (uniqueRatio <= 0.4 || new Set(sample).size <= 12) {
    return "categorical";
  }

  return "text";
}

function buildColumnsAndRows(
  headers: string[],
  rawRows: string[][],
  maxPreviewRows = 5
): {
  columns: DatasetColumnInfo[];
  previewRows: string[][];
  missingValueCount: number;
} {
  const colCount = headers.length;
  let totalMissing = 0;

  const columns: DatasetColumnInfo[] = headers.map((header, cIdx) => {
    const colValues: string[] = [];
    let missingCount = 0;
    for (let r = 0; r < rawRows.length; r++) {
      const cell = rawRows[r]?.[cIdx] ?? "";
      if (isMissingCell(cell)) {
        missingCount += 1;
      }
      colValues.push(cell);
    }
    totalMissing += missingCount;
    return {
      name: header || `col_${cIdx + 1}`,
      detectedType: detectColumnType(colValues),
      missingCount,
    };
  });

  const previewRows = rawRows.slice(0, maxPreviewRows).map((row) =>
    Array.from({ length: colCount }, (_, cIdx) => row[cIdx] ?? "")
  );

  return { columns, previewRows, missingValueCount: totalMissing };
}

export async function parseTabularDataset(
  file: File,
  requestedSheet?: string
): Promise<TabularDatasetPreview> {
  if (file.size === 0) {
    throw new Error("The selected file is empty.");
  }

  const ext = getFileExtension(file.name);

  if (ext === "csv" || ext === "tsv") {
    const rawText = await file.text();
    const text = rawText.replace(/^\uFEFF/, "");
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      throw new Error("The file must contain a header row and at least one data row.");
    }

    const delimiter = ext === "tsv" ? "\t" : detectCsvDelimiter(lines[0]);
    const headers = parseDelimitedLine(lines[0], delimiter);
    const dataRows = lines.slice(1).map((line) => parseDelimitedLine(line, delimiter));
    const { columns, previewRows, missingValueCount } = buildColumnsAndRows(
      headers,
      dataRows
    );

    return {
      filename: file.name,
      sizeBytes: file.size,
      format: ext,
      sheetNames: [],
      selectedSheet: null,
      columns,
      rows: previewRows,
      rowCount: dataRows.length,
      columnCount: columns.length,
      missingValueCount,
    };
  }

  if (ext === "xlsx") {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetNames = workbook.SheetNames;
    if (sheetNames.length === 0) {
      throw new Error("The XLSX workbook contains no sheets.");
    }

    const targetSheet =
      requestedSheet && sheetNames.includes(requestedSheet)
        ? requestedSheet
        : sheetNames[0];
    const sheet = workbook.Sheets[targetSheet];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
    });

    const nonEmptyRows = matrix.filter(
      (row) => Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== "")
    );

    if (nonEmptyRows.length < 2) {
      throw new Error(`Sheet "${targetSheet}" must contain a header row and at least one data row.`);
    }

    const headers = (nonEmptyRows[0] as unknown[]).map((h, i) => {
      const s = String(h ?? "").trim();
      return s || `col_${i + 1}`;
    });
    const dataRows = nonEmptyRows.slice(1).map((row) =>
      headers.map((_, cIdx) => String((row as unknown[])[cIdx] ?? "").trim())
    );

    const { columns, previewRows, missingValueCount } = buildColumnsAndRows(
      headers,
      dataRows
    );

    return {
      filename: file.name,
      sizeBytes: file.size,
      format: "xlsx",
      sheetNames,
      selectedSheet: targetSheet,
      columns,
      rows: previewRows,
      rowCount: dataRows.length,
      columnCount: columns.length,
      missingValueCount,
    };
  }

  if (ext === "json") {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("Invalid JSON file. Could not parse JSON syntax.");
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("JSON dataset must be a non-empty array of row objects.");
    }

    const objectRows = parsed.filter(
      (item): item is Record<string, unknown> =>
        typeof item === "object" && item !== null && !Array.isArray(item)
    );
    if (objectRows.length === 0) {
      throw new Error("JSON dataset must contain row objects.");
    }

    const headerSet = new Set<string>();
    for (const row of objectRows.slice(0, 200)) {
      for (const key of Object.keys(row)) {
        headerSet.add(key);
      }
    }
    const headers = Array.from(headerSet);
    if (headers.length === 0) {
      throw new Error("JSON dataset contains no columns.");
    }

    const dataRows = objectRows.map((row) =>
      headers.map((h) => {
        const val = row[h];
        return val === null || val === undefined ? "" : String(val).trim();
      })
    );

    const { columns, previewRows, missingValueCount } = buildColumnsAndRows(
      headers,
      dataRows
    );

    return {
      filename: file.name,
      sizeBytes: file.size,
      format: "json",
      sheetNames: [],
      selectedSheet: null,
      columns,
      rows: previewRows,
      rowCount: dataRows.length,
      columnCount: columns.length,
      missingValueCount,
    };
  }

  throw new Error(`Unsupported tabular file format ".${ext}".`);
}
