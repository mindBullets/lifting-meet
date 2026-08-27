"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { supabaseBrowser } from "@/lib/supabase";
import { useMeetRole } from "@/hooks/use-meet-role";
import { type ImportRow, isImportable, parseSignUpSheet } from "@/lib/csv";
import {
  type MeetState,
  divisionsOf,
  formatBw,
  weightClass,
  primaryDivision,
} from "@/lib/meet";

/**
 * Before the meet: get the sign-up sheet in, then put people on the scale.
 *
 * Importing and weighing in are one screen because they are one job, done in
 * that order, by the same person at the same table.
 */
export function CheckIn({
  initialState,
  flightId,
}: {
  initialState: MeetState;
  flightId: string | null;
}) {
  const { role, loading } = useMeetRole(initialState.meetId);
  const [state, setState] = useState(initialState);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => (text.trim() ? parseSignUpSheet(text) : []), [text]);
  const usable = rows.filter(isImportable);

  const refresh = useCallback(async () => {
    // Cheapest correct thing: ask the server for the meet again rather than
    // trying to mirror the RPC's placement rules on the client.
    window.location.reload();
  }, []);

  async function runImport() {
    if (!flightId) {
      setLog(["This meet has no flight to import into."]);
      return;
    }
    setBusy(true);
    const supabase = supabaseBrowser();
    const messages: string[] = [];
    let created = 0;
    let updated = 0;

    for (const r of usable) {
      const { data, error } = await supabase.rpc("import_entry", {
        p_meet_id: state.meetId,
        p_flight_id: flightId,
        p_name: r.name,
        p_sex: r.sex,
        // Optional in SQL, so absent rather than explicitly null.
        p_birth_date: r.birthDate ?? undefined,
        p_lot: r.lot ?? undefined,
      });
      if (error) messages.push(`Line ${r.line}, ${r.name}: ${error.message}`);
      else if ((data as { created?: boolean })?.created) created++;
      else updated++;
    }

    setBusy(false);
    setLog([
      `${created} added, ${updated} already entered.`,
      ...messages,
    ]);
    if (created > 0 || updated > 0) await refresh();
  }

  async function weigh(entryId: string, value: string) {
    const bw = value.trim() === "" ? null : Number(value);
    if (bw !== null && (!Number.isFinite(bw) || bw <= 0)) return;

    const { error } = await supabaseBrowser().rpc("set_bodyweight", {
      p_entry_id: entryId,
      // Clearing a weight is a real action — someone withdrawn before the scale,
      // or a reading typed against the wrong lifter. The function accepts null
      // and unassigns their divisions; the generated types just do not model
      // nullability of arguments, so this asserts what the SQL already allows.
      p_bodyweight: bw as number,
    });
    if (error) {
      setLog([`Could not save that weight: ${error.message}`]);
      return;
    }
    setState((s) => ({
      ...s,
      lifters: s.lifters.map((l) => (l.id === entryId ? { ...l, bw } : l)),
    }));
    await refresh();
  }

  if (loading) return null;

  if (role !== "staff") {
    return (
      <div className="mx-auto w-full max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">Staff only</h1>
        <p className="mt-2 text-muted-foreground">
          Check-in changes who is in the meet, so it needs a signed-in
          scorekeeper.
        </p>
        <Link
          href={role === "anonymous" ? "/sign-in" : "/"}
          className="mt-6 inline-block text-sm underline underline-offset-4"
        >
          {role === "anonymous" ? "Sign in" : "Back to the meet"}
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <header>
        <Link
          href="/"
          className="text-xs font-semibold tracking-widest text-muted-foreground uppercase hover:text-foreground"
        >
          ← {state.meetName}
        </Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Check-in</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Paste the sign-up sheet, then weigh people in. Divisions are worked out
          from bodyweight and birth date as each weight lands — Open always, plus
          an age band when one applies.
        </p>
      </header>

      {/* ── Import ─────────────────────────────────────────────────────── */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold">1 · Import the sheet</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Columns in any order: name, sex, birth date, lot. A header row is
          detected if present. Comma or tab separated.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) setText(await file.text());
            }}
          />
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <Upload aria-hidden />
            Choose a file
          </Button>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          spellCheck={false}
          placeholder={"name,sex,birth date\nPriya Nair,f,1983-04-12"}
          className="mt-3 w-full rounded-lg border border-border bg-card p-3 font-mono text-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        />

        {rows.length > 0 && (
          <>
            <div className="mt-4 overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">Line</th>
                    <th className="px-3 py-2 text-left font-medium">Name</th>
                    <th className="px-3 py-2 text-left font-medium">Sex</th>
                    <th className="px-3 py-2 text-left font-medium">Born</th>
                    <th className="px-3 py-2 text-left font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r: ImportRow) => (
                    <tr
                      key={r.line}
                      className={cn(
                        "border-t border-border",
                        !isImportable(r) && "bg-no-soft",
                      )}
                    >
                      <td className="px-3 py-2 text-muted-foreground tabular-nums">
                        {r.line}
                      </td>
                      <td className="px-3 py-2 font-medium">{r.name || "—"}</td>
                      <td className="px-3 py-2">{r.sex ?? "—"}</td>
                      <td className="px-3 py-2 tabular-nums">
                        {r.birthDate ?? "—"}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {r.problems.join(" · ") || "Ready"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button onClick={runImport} disabled={busy || usable.length === 0}>
                {busy
                  ? "Importing…"
                  : `Import ${usable.length} lifter${usable.length === 1 ? "" : "s"}`}
              </Button>
              {usable.length < rows.length && (
                <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <CircleAlert className="size-4 text-no" aria-hidden />
                  {rows.length - usable.length} row
                  {rows.length - usable.length === 1 ? "" : "s"} skipped — a name
                  and sex are required
                </span>
              )}
            </div>
          </>
        )}

        {log.length > 0 && (
          <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
            {log.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        )}
      </section>

      {/* ── Weigh-in ───────────────────────────────────────────────────── */}
      <section className="mt-12">
        <h2 className="text-lg font-semibold">2 · Weigh in</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Type a bodyweight and tab away. Placings are written as each one lands,
          so a correction moves the lifter deliberately rather than silently.
        </p>

        <div className="mt-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Lifter</th>
                <th className="px-3 py-2 text-left font-medium">Bodyweight</th>
                <th className="px-3 py-2 text-left font-medium">Class</th>
                <th className="px-3 py-2 text-left font-medium">Places in</th>
              </tr>
            </thead>
            <tbody>
              {state.lifters.map((l) => {
                const primary = primaryDivision(state, l);
                return (
                  <tr key={l.id} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{l.name}</td>
                    <td className="px-3 py-2">
                      <Input
                        type="number"
                        step="0.1"
                        min="0"
                        defaultValue={l.bw ?? ""}
                        aria-label={`Bodyweight for ${l.name}`}
                        onBlur={(e) => void weigh(l.id, e.target.value)}
                        className="h-8 w-24 tabular-nums"
                      />
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {primary ? weightClass(primary) : "—"}
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {l.divisionIds.length
                        ? divisionsOf(state, l)
                            .map((d) => d.label)
                            .join(" · ")
                        : `Awaiting weigh-in (${formatBw(l.bw)})`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
