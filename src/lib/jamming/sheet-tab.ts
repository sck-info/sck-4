import { SheetError, type SheetCall } from "./google-sheets";

// Writes one tab. Rows are found by booking reference and columns by their
// heading, so the team can add notes beside them. Rows and tabs are only ever
// added or updated, never removed.

export type Column = { key: string; header: string };
export type SheetRecord = {
  reference: string;
  /** Whether a row is created for it; rows already there are always updated */
  add: boolean;
  cells: Record<string, string | number>;
};
export type TabResult = { added: number; updated: number; turnedPaid: number };

export const WARNING =
  "Grey columns are filled by the system and locked. Please don't edit them. Write your notes in the columns to the right.";
export const TEAM_HEADERS = ["Called by", "Call status", "Notes", "Next follow-up"];
const HEADER_ROW = 1; // zero based: the second row
const FIRST_DATA_ROW = 2;
const LOCK = "sck:";

type Meta = {
  sheets?: {
    properties: { sheetId: number; title: string; gridProperties: { rowCount: number; columnCount: number } };
    protectedRanges?: { description?: string; range: { startColumnIndex?: number } }[];
  }[];
};

export function columnName(index: number): string {
  return (index >= 26 ? columnName(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26));
}

const metaOf = (call: SheetCall) => call<Meta>("?fields=sheets(properties(sheetId,title,gridProperties),protectedRanges(description,range))");

export async function syncTab(call: SheetCall, title: string, columns: Column[], records: SheetRecord[], editor: string): Promise<TabResult> {
  let tab = (await metaOf(call)).sheets?.find((s) => s.properties.title === title);
  if (!tab) {
    await call(":batchUpdate", { requests: [{ addSheet: { properties: { title } } }] });
    tab = (await metaOf(call)).sheets!.find((s) => s.properties.title === title)!;
  }
  const { sheetId, gridProperties } = tab.properties;
  const range = `'${title}'`;

  const rows = (await call<{ values?: string[][] }>(`/values/${encodeURIComponent(range)}`)).values ?? [];
  const headers = rows[HEADER_ROW] ?? [];
  const noteData = await call<{ sheets?: { data?: { rowData?: { values?: { note?: string }[] }[] }[] }[] }>(
    `?ranges=${encodeURIComponent(`${range}!2:2`)}&fields=sheets(data(rowData(values(note))))`,
  );
  const notes = (noteData.sheets?.[0]?.data?.[0]?.rowData?.[0]?.values ?? []).map((cell) => cell.note ?? "");

  const fresh = !rows.some((row) => row.some((cell) => cell !== ""));
  // Somebody's own tab with the same name is left alone
  if (!fresh && !headers.includes("Reference")) {
    throw new SheetError(`The "${title}" tab already holds other data. Rename that tab and sync again.`);
  }

  // Where each of our columns is, or goes
  let free = Math.max(headers.length, ...rows.map((r) => r.length), 0);
  const at = new Map<string, number>();
  const created: Column[] = [];
  for (const column of columns) {
    let index = notes.findIndex((note) => note === `${LOCK}${column.key}`);
    if (index < 0) index = headers.findIndex((header, i) => header === column.header && !notes[i] && ![...at.values()].includes(i));
    if (index < 0) {
      index = free++;
      created.push(column);
    }
    at.set(column.key, index);
  }
  const teamAt = fresh ? TEAM_HEADERS.map(() => free++) : [];

  // Which row each reference is on
  const referenceAt = at.get("reference")!;
  const rowOf = new Map<string, number>();
  for (let i = FIRST_DATA_ROW; i < rows.length; i += 1) {
    const reference = rows[i]?.[referenceAt];
    if (reference && !rowOf.has(reference)) rowOf.set(reference, i);
  }

  const result: TabResult = { added: 0, updated: 0, turnedPaid: 0 };
  const statusAt = at.get("status");
  const writes = new Map<number, SheetRecord>();
  let next = Math.max(rows.length, FIRST_DATA_ROW);
  for (const record of records) {
    const row = rowOf.get(record.reference);
    if (row !== undefined) {
      writes.set(row, record);
      result.updated += 1;
      if (statusAt !== undefined && rows[row]?.[statusAt] === "Lead" && ["Paid", "Booked"].includes(String(record.cells.status))) {
        result.turnedPaid += 1;
      }
    } else if (record.add) {
      writes.set(next++, record);
      result.added += 1;
    }
  }

  const grow = [
    next - gridProperties.rowCount > 0 && { appendDimension: { sheetId, dimension: "ROWS", length: next - gridProperties.rowCount + 200 } },
    free - gridProperties.columnCount > 0 && { appendDimension: { sheetId, dimension: "COLUMNS", length: free - gridProperties.columnCount } },
  ].filter(Boolean);
  if (grow.length) await call(":batchUpdate", { requests: grow });

  // One write per column of ours. An empty (null) entry leaves that cell as it is.
  const data = columns.map((column) => {
    const index = at.get(column.key)!;
    const values = Array.from({ length: next - HEADER_ROW }, (_, offset) => {
      const row = HEADER_ROW + offset;
      if (row === HEADER_ROW) return [column.header];
      return [writes.get(row)?.cells[column.key] ?? (writes.has(row) ? "" : null)];
    });
    return { range: `${range}!${columnName(index)}${HEADER_ROW + 1}:${columnName(index)}${next}`, values };
  });
  if (fresh) {
    data.push({ range: `${range}!${columnName(referenceAt)}1`, values: [[WARNING]] });
    TEAM_HEADERS.forEach((header, i) => data.push({ range: `${range}!${columnName(teamAt[i])}2`, values: [[header]] }));
  }
  await call("/values:batchUpdate", { valueInputOption: "RAW", data });

  // Mark and lock our columns that are not locked yet
  const locked = new Set(
    (tab.protectedRanges ?? []).filter((p) => p.description?.startsWith(LOCK)).map((p) => p.range.startColumnIndex ?? 0),
  );
  const requests: unknown[] = [];
  for (const column of columns) {
    const index = at.get(column.key)!;
    const only = { sheetId, startColumnIndex: index, endColumnIndex: index + 1 };
    if (created.includes(column)) {
      requests.push(
        { updateCells: { range: { ...only, startRowIndex: HEADER_ROW, endRowIndex: HEADER_ROW + 1 }, rows: [{ values: [{ note: `${LOCK}${column.key}` }] }], fields: "note" } },
        { repeatCell: { range: { ...only, startRowIndex: HEADER_ROW }, cell: { userEnteredFormat: { backgroundColor: { red: 0.95, green: 0.95, blue: 0.95 } } }, fields: "userEnteredFormat.backgroundColor" } },
      );
    }
    if (!locked.has(index)) {
      requests.push({ addProtectedRange: { protectedRange: { range: only, description: `${LOCK}${column.key}`, warningOnly: false, editors: { users: [editor] } } } });
    }
  }
  if (fresh) {
    requests.push(
      { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: FIRST_DATA_ROW } }, fields: "gridProperties.frozenRowCount" } },
      { repeatCell: { range: { sheetId, startRowIndex: HEADER_ROW, endRowIndex: HEADER_ROW + 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: "userEnteredFormat.textFormat.bold" } },
    );
  }
  if (requests.length) await call(":batchUpdate", { requests });

  return result;
}
