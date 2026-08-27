/**
 * A small CSV reader for the gym's sign-up sheet.
 *
 * Deliberately forgiving: this file is typed by whoever ran registration, so
 * column order varies, headers may be missing, and dates arrive in whatever the
 * spreadsheet felt like. Anything it cannot read becomes a labelled problem on
 * the row rather than a thrown error — the importer shows the whole sheet with
 * the bad rows marked, so one typo does not reject the other forty.
 */

export type ImportRow = {
  line: number;
  name: string;
  sex: "f" | "m" | null;
  birthDate: string | null; // ISO
  lot: number | null;
  problems: string[];
};

/** Handles quoted fields and escaped quotes; splits on comma or tab. */
function splitLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === "," || ch === "\t") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const HEADERS: Record<string, string[]> = {
  name: ["name", "lifter", "full name", "fullname", "athlete", "competitor"],
  sex: ["sex", "gender", "division", "m/f"],
  birthDate: ["birth date", "birthdate", "dob", "date of birth", "born"],
  lot: ["lot", "lot number", "lot #", "#"],
};

function headerIndex(cells: string[]): Record<string, number> | null {
  const lower = cells.map((c) => c.toLowerCase());
  const found: Record<string, number> = {};
  for (const [field, aliases] of Object.entries(HEADERS)) {
    const i = lower.findIndex((c) => aliases.includes(c));
    if (i !== -1) found[field] = i;
  }
  // A header row has to at least name the name column, or we are guessing.
  return found.name !== undefined ? found : null;
}

function parseSex(raw: string): "f" | "m" | null {
  const v = raw.trim().toLowerCase();
  if (["f", "female", "w", "women", "woman"].includes(v)) return "f";
  if (["m", "male", "men", "man"].includes(v)) return "m";
  return null;
}

/** Accepts ISO, US, and dotted forms. Two-digit years are refused, not guessed. */
function parseDate(raw: string): { iso: string | null; problem?: string } {
  const v = raw.trim();
  if (!v) return { iso: null };

  let y: number, m: number, d: number;
  const iso = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  const us = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);

  if (iso) [, y, m, d] = iso.map(Number) as [number, number, number, number];
  else if (us) {
    const [, mm, dd, yy] = us.map(Number) as [number, number, number, number];
    m = mm;
    d = dd;
    y = yy;
  } else if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2}$/.test(v)) {
    return {
      iso: null,
      problem: `Two-digit year in "${v}" — write it in full, so 68 is not read as 2068`,
    };
  } else {
    return { iso: null, problem: `Could not read the date "${v}"` };
  }

  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900) {
    return { iso: null, problem: `"${v}" is not a real date` };
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return { iso: `${y}-${pad(m)}-${pad(d)}` };
}

export function parseSignUpSheet(text: string): ImportRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const first = splitLine(lines[0]);
  const map = headerIndex(first);
  const body = map ? lines.slice(1) : lines;
  const cols = map ?? { name: 0, sex: 1, birthDate: 2, lot: 3 };

  return body.map((line, i) => {
    const cells = splitLine(line);
    const at = (key: string) =>
      cols[key] !== undefined ? (cells[cols[key]] ?? "") : "";

    const problems: string[] = [];
    const name = at("name");
    if (!name) problems.push("No name");

    const sex = parseSex(at("sex"));
    if (!sex) problems.push(`Sex must be f or m, got "${at("sex") || "nothing"}"`);

    const { iso, problem } = parseDate(at("birthDate"));
    if (problem) problems.push(problem);
    // Not fatal: a lifter with no birth date simply places in Open only.
    if (!iso && !problem) problems.push("No birth date — Open division only");

    const lotRaw = at("lot");
    const lot = lotRaw && /^\d+$/.test(lotRaw) ? Number(lotRaw) : null;

    return {
      line: i + (map ? 2 : 1),
      name,
      sex,
      birthDate: iso,
      lot,
      problems,
    };
  });
}

/** A row that carries the two things an entry cannot exist without. */
export type UsableRow = ImportRow & { sex: "f" | "m" };

/**
 * A type predicate rather than a plain boolean, so the importer's call is
 * type-checked against the schema instead of asserting past it. Filtering a
 * list is exactly where TypeScript otherwise loses what the filter proved.
 */
export const isImportable = (r: ImportRow): r is UsableRow =>
  Boolean(r.name && r.sex);
