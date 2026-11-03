// Small RFC 4180 CSV helpers shared by interactives (backlog import/export).

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(escapeCell).join(",")).join("\r\n");
}

export interface TitledRow {
  title: string;
  description: string;
}

export interface ImportIssue {
  line: number;
  message: string;
}

export interface ImportParseResult {
  rows: TitledRow[];
  issues: ImportIssue[];
}

export const MAX_TITLE_LENGTH = 300;
export const MAX_DESCRIPTION_LENGTH = 4000;

/** Parse a CSV with `title` and optional `description` columns. */
export function parseTitledCsv(text: string): ImportParseResult {
  const table = parseCsv(text);
  if (table.length === 0) return { rows: [], issues: [{ line: 1, message: "The file is empty." }] };
  const header = table[0].map((h) => h.trim().toLowerCase());
  const titleIdx = header.indexOf("title");
  const descIdx = header.indexOf("description");
  if (titleIdx === -1) {
    return { rows: [], issues: [{ line: 1, message: 'The first row must include a "title" column (and optionally "description").' }] };
  }
  const rows: TitledRow[] = [];
  const issues: ImportIssue[] = [];
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const title = (cells[titleIdx] ?? "").trim();
    const description = descIdx === -1 ? "" : (cells[descIdx] ?? "").trim();
    if (!title) {
      issues.push({ line, message: "Missing title; row skipped." });
      return;
    }
    if (title.length > MAX_TITLE_LENGTH) {
      issues.push({ line, message: `Title is longer than ${MAX_TITLE_LENGTH} characters; row skipped.` });
      return;
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      issues.push({ line, message: `Description is longer than ${MAX_DESCRIPTION_LENGTH} characters; row skipped.` });
      return;
    }
    rows.push({ title, description });
  });
  return { rows, issues };
}

/** Parse pasted text: one request per line. */
export function parseLines(text: string): ImportParseResult {
  const rows: TitledRow[] = [];
  const issues: ImportIssue[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const title = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
    if (!title) return;
    if (title.length > MAX_TITLE_LENGTH) {
      issues.push({ line: i + 1, message: `Line is longer than ${MAX_TITLE_LENGTH} characters; skipped.` });
      return;
    }
    rows.push({ title, description: "" });
  });
  return { rows, issues };
}
