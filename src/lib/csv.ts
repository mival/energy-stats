// CSV import and export of readings.
// Short format: date, value, note.
// Export format: date, value, type, old_meter_final_value, source, note, value_low, old_meter_final_value_low.
// The last two columns are the low tariff (NT) of a two-tariff meter. They are empty for other meters.

export type CsvRow = {
  readAt: Date;
  value: number;
  type: "regular" | "replacement";
  oldMeterFinalValue: number | null;
  note: string | null;
  valueLow: number | null;
  oldMeterFinalValueLow: number | null;
};

function parseNumber(text: string) {
  return Number(text.replace(/\s/g, "").replace(",", "."));
}

function splitLine(line: string, separator: string): string[] {
  const out: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else current += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) {
      out.push(current);
      current = "";
    } else current += ch;
  }
  out.push(current);
  return out.map((s) => s.trim());
}

function parseDate(text: string): Date | null {
  // YYYY-MM-DD, optional time HH:MM. Also D.M.YYYY (Czech format).
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (m)
    return new Date(
      +m[1],
      +m[2] - 1,
      +m[3],
      m[4] ? +m[4] : 12,
      m[5] ? +m[5] : 0,
    );
  m = text.match(
    /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/,
  );
  if (m)
    return new Date(
      +m[3],
      +m[2] - 1,
      +m[1],
      m[4] ? +m[4] : 12,
      m[5] ? +m[5] : 0,
    );
  return null;
}

/** Returns null when a data row is not valid. A first row that is not data is a header. */
export function parseCsv(text: string): CsvRow[] | null {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim());
  if (lines.length === 0) return [];
  const separator = lines[0].includes(";") ? ";" : ",";
  const rows: CsvRow[] = [];
  for (const [index, line] of lines.entries()) {
    const fields = splitLine(line, separator);
    const [dateText = "", valueText = ""] = fields;
    const full = fields.length >= 6;
    const note = (full ? fields[5] : fields[2]) || null;
    const type =
      full && fields[2] === "replacement" ? "replacement" : "regular";
    const oldText = full ? fields[3] : "";
    const oldMeterFinalValue = oldText ? parseNumber(oldText) : null;
    const lowText = full ? (fields[6] ?? "") : "";
    const oldLowText = full ? (fields[7] ?? "") : "";
    const valueLow = lowText ? parseNumber(lowText) : null;
    const oldMeterFinalValueLow = oldLowText ? parseNumber(oldLowText) : null;
    const readAt = parseDate(dateText);
    const value = parseNumber(valueText);
    const bad = (n: number | null) => n !== null && !Number.isFinite(n);
    if (
      !readAt ||
      valueText === "" ||
      !Number.isFinite(value) ||
      bad(oldMeterFinalValue) ||
      bad(valueLow) ||
      bad(oldMeterFinalValueLow)
    ) {
      if (index === 0) continue;
      return null;
    }
    rows.push({
      readAt,
      value,
      type,
      oldMeterFinalValue,
      note,
      valueLow,
      oldMeterFinalValueLow,
    });
  }
  return rows;
}

function quote(value: string) {
  return /[";\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

export function toCsv(
  rows: {
    readAt: Date;
    value: number;
    type: string;
    oldMeterFinalValue: number | null;
    source: string;
    note: string | null;
    valueLow?: number | null;
    oldMeterFinalValueLow?: number | null;
  }[],
) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const lines = [
    "date;value;type;old_meter_final_value;source;note;value_low;old_meter_final_value_low",
  ];
  for (const r of rows) {
    const d = r.readAt;
    const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    lines.push(
      [
        date,
        String(r.value),
        r.type,
        r.oldMeterFinalValue?.toString() ?? "",
        r.source,
        quote(r.note ?? ""),
        r.valueLow?.toString() ?? "",
        r.oldMeterFinalValueLow?.toString() ?? "",
      ].join(";"),
    );
  }
  return `${lines.join("\n")}\n`;
}
