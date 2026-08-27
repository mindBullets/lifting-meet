"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { seedState } from "@/archive/lib/meet";
import { resetMeet } from "@/archive/lib/meet-store";
import {
  ROUTE_KEYS,
  type RouteKey,
  UNKNOWN_STATUS,
  getMeetsStatus,
  subscribeMeets,
} from "@/archive/lib/storage";

const SEED = seedState();
const getServerStatus = () => UNKNOWN_STATUS;

const VERSIONS: {
  route: RouteKey;
  title: string;
  blurb: string;
  detail: string;
}[] = [
  {
    route: "a",
    title: "Command center",
    blurb: "The whole flight leads.",
    detail:
      "A full-width attempt grid with a right rail for the platform, division standings, and who is up next. Built for corrections and lookups that never stop.",
  },
  {
    route: "b",
    title: "Ledger with inline detail",
    blurb: "Spreadsheet muscle memory carries the flow.",
    detail:
      "A dense row per lifter across all three lifts, with one unmissable platform pane that opens inline beneath whoever is up now. Keyboard first.",
  },
];

export default function HubPage() {
  const [confirming, setConfirming] = useState(false);

  // Read straight from storage so the hub reflects a session even after the
  // moderator navigates back from a route or switches tabs.
  const status = useSyncExternalStore(
    subscribeMeets,
    getMeetsStatus,
    getServerStatus,
  );

  const resetBoth = () => {
    ROUTE_KEYS.forEach(resetMeet);
    setConfirming(false);
  };

  const anyModified = ROUTE_KEYS.some((route) => status[route].modified);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-6 py-12">
      <header>
        <Link
          href="/"
          className="text-xs font-semibold tracking-widest text-muted-foreground uppercase hover:text-foreground hover:underline"
        >
          ← Origin Competition Manager
        </Link>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Research archive
        </h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          The two approaches tested with staff in session 3. Direction A won and
          became the live app; both are kept here exactly as they were tested.
          They run entirely in this browser and never touch the database — {" "}
          {SEED.meetName} · {SEED.flight} · {SEED.lifters.length} lifters ·
          currently in squat.
        </p>
      </header>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {VERSIONS.map((version) => {
          const s = status[version.route];
          return (
            <Link
              key={version.route}
              href={`/archive/${version.route}`}
              className="group flex flex-col rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
                  Version {version.route.toUpperCase()}
                </span>
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>

              <h2 className="mt-3 text-xl font-semibold tracking-tight">
                {version.title}
              </h2>
              <p className="text-sm font-medium text-muted-foreground">
                {version.blurb}
              </p>
              <p className="mt-3 flex-1 text-sm text-muted-foreground">
                {version.detail}
              </p>

              <div className="mt-5 flex items-center gap-2 border-t border-border pt-3">
                <span
                  aria-hidden
                  className={cn(
                    "size-2 rounded-full",
                    s.modified ? "bg-platform" : "bg-good",
                  )}
                />
                <span className="text-xs text-muted-foreground">
                  {s.modified
                    ? `In progress · ${s.logged} attempt${s.logged === 1 ? "" : "s"} logged`
                    : "Clean · at seed"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Moderator controls — each route keeps its own state, so a session can be
          reset without touching the other. */}
      <section className="mt-8 rounded-xl border border-border p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">Between sessions</h3>
            <p className="text-sm text-muted-foreground">
              {anyModified
                ? "One or both versions carry a previous participant's meet. Reset before the next run."
                : "Both versions are at seed and ready for a participant."}
            </p>
          </div>

          {confirming ? (
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CircleAlert className="size-3.5" aria-hidden />
                Clears both A and B
              </span>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button onClick={resetBoth}>Confirm reset</Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => setConfirming(true)}>
              <RotateCcw aria-hidden />
              Reset both to seed
            </Button>
          )}
        </div>

        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Version B keys</h3>
          <p className="mb-3 text-sm text-muted-foreground">
            Version B is keyboard first. These work without clicking in.
          </p>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              { keys: ["↑", "↓"], label: "Move the active row" },
              { keys: ["G"], label: "Log a good lift" },
              { keys: ["N"], label: "Log a no lift" },
              { keys: ["W"], label: "Change the pending weight" },
              { keys: ["Z"], label: "Undo the last result" },
              { keys: ["↵"], label: "Jump back to the platform" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                <dt className="w-14 shrink-0">
                  <KbdGroup>
                    {item.keys.map((k) => (
                      <Kbd key={k}>{k}</Kbd>
                    ))}
                  </KbdGroup>
                </dt>
                <dd className="text-muted-foreground">{item.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <footer className="mt-auto pt-10 text-xs text-muted-foreground">
        Frozen on their own copy of the meet logic, so nothing in the live app
        can change them. Each keeps its own state in this browser and survives a
        refresh. The backup chip is a placeholder — nothing is sent anywhere.
      </footer>
    </div>
  );
}
