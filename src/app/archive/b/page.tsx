"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMeet } from "@/archive/hooks/use-meet";
import { LedgerTable, type LedgerRow } from "@/archive/components/meet/ledger-table";
import { LifterPane, PlatformPane } from "@/archive/components/meet/detail-pane";
import { CommandBar } from "@/archive/components/meet/command-bar";
import { MeetHeader } from "@/archive/components/meet/shared";
import {
  type AttemptIndex,
  type MeetState,
  LIFTS,
  attemptLabel,
  getUpNow,
  isUpNow,
  logResult,
  nextPendingIndex,
  setWeight,
  totalFor,
  undo,
} from "@/archive/lib/meet";

export default function LedgerPage() {
  const { state, update, reset } = useMeet("b");
  // The cursor is only pinned once the scorekeeper moves it. Until then, and
  // whenever the pinned lifter leaves the flight, it falls back to the platform.
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [openRows, setOpenRows] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const messageTimer = useRef<number | null>(null);

  const lift = state.currentLift;
  const upNow = useMemo(() => getUpNow(state), [state]);

  const flash = useCallback((text: string) => {
    setMessage(text);
    if (messageTimer.current) window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(null), 2600);
  }, []);

  useEffect(
    () => () => {
      if (messageTimer.current) window.clearTimeout(messageTimer.current);
    },
    [],
  );

  const activeId = useMemo(() => {
    if (pinnedId && state.lifters.some((l) => l.id === pinnedId)) return pinnedId;
    return upNow?.lifter.id ?? state.lifters[0]?.id ?? null;
  }, [pinnedId, state.lifters, upNow]);

  useEffect(() => {
    if (!activeId) return;
    document
      .querySelector(`[data-row-id="${activeId}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  /* ---------------------------------------------------------------- actions */

  const applyLog = useCallback(
    (lifterId: string, index: AttemptIndex, result: "good" | "no") => {
      const next = logResult(state, lifterId, lift, index, result);
      if (next === state) {
        flash("That attempt needs a declared weight first. Press W.");
        return;
      }
      const wasUpNow = isUpNow(upNow, lifterId, lift, index);
      update(() => next);
      const lifter = state.lifters.find((l) => l.id === lifterId);
      flash(
        `${lifter?.name ?? "Attempt"} · ${attemptLabel(lift, index)} · ${
          result === "good" ? "good lift" : "no lift"
        }`,
      );
      // Following the platform keeps the scorekeeper in the run of the meet.
      if (wasUpNow) {
        const advanced = getUpNow(next);
        if (advanced) setPinnedId(advanced.lifter.id);
      }
    },
    [state, lift, upNow, update, flash],
  );

  const applyWeight = useCallback(
    (lifterId: string, index: AttemptIndex) => {
      const lifter = state.lifters.find((l) => l.id === lifterId);
      if (!lifter) return;
      const current = lifter.lifts[lift][index];
      if (current.result !== null) {
        flash("That attempt is already logged. Undo it with Z first.");
        return;
      }

      const answer = window.prompt(
        `${lifter.name} · ${attemptLabel(lift, index)} — weight in pounds`,
        current.weight === null ? "" : String(current.weight),
      );
      if (answer === null) return;

      const trimmed = answer.trim();
      if (trimmed === "") {
        update((s) => setWeight(s, lifterId, lift, index, null));
        flash(`${lifter.name} · ${attemptLabel(lift, index)} weight cleared`);
        return;
      }

      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        flash(`"${trimmed}" is not a weight.`);
        return;
      }
      update((s) => setWeight(s, lifterId, lift, index, parsed));
      flash(`${lifter.name} · ${attemptLabel(lift, index)} set to ${parsed} lb`);
    },
    [state, lift, update, flash],
  );

  const applyUndo = useCallback(() => {
    const entry = state.history[state.history.length - 1];
    if (!entry) {
      flash("Nothing to undo.");
      return;
    }
    const next: MeetState = undo(state);
    update(() => next);
    // Undo returns the platform to the attempt it reversed, so the cursor goes
    // with it and the same key can log it again.
    setPinnedId(entry.lifterId);
    const lifter = state.lifters.find((l) => l.id === entry.lifterId);
    flash(
      `Undid ${lifter?.name ?? "attempt"} · ${attemptLabel(entry.lift, entry.attempt)}`,
    );
  }, [state, update, flash]);

  const moveActive = useCallback(
    (delta: number) => {
      const i = state.lifters.findIndex((l) => l.id === activeId);
      const from = i === -1 ? 0 : i;
      const to = Math.min(Math.max(from + delta, 0), state.lifters.length - 1);
      const target = state.lifters[to];
      if (target) setPinnedId(target.id);
    },
    [state.lifters, activeId],
  );

  const logActive = useCallback(
    (result: "good" | "no") => {
      const lifter = state.lifters.find((l) => l.id === activeId);
      if (!lifter) return;
      const index = nextPendingIndex(lifter, lift);
      if (index === null) {
        flash(`${lifter.name} has no attempts left in this lift.`);
        return;
      }
      applyLog(lifter.id, index, result);
    },
    [state.lifters, activeId, lift, applyLog, flash],
  );

  const editActiveWeight = useCallback(() => {
    const lifter = state.lifters.find((l) => l.id === activeId);
    if (!lifter) return;
    const index = nextPendingIndex(lifter, lift);
    if (index === null) {
      flash(`${lifter.name} has no attempts left in this lift.`);
      return;
    }
    applyWeight(lifter.id, index);
  }, [state.lifters, activeId, lift, applyWeight, flash]);

  /* --------------------------------------------------------------- keyboard */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          moveActive(1);
          return;
        case "ArrowUp":
          e.preventDefault();
          moveActive(-1);
          return;
        case "Enter":
          e.preventDefault();
          if (upNow) {
            setPinnedId(upNow.lifter.id);
            flash(`Jumped to ${upNow.lifter.name} on the platform.`);
          }
          return;
      }

      switch (e.key.toLowerCase()) {
        case "g":
          e.preventDefault();
          logActive("good");
          return;
        case "n":
          e.preventDefault();
          logActive("no");
          return;
        case "w":
          e.preventDefault();
          editActiveWeight();
          return;
        case "z":
          e.preventDefault();
          applyUndo();
          return;
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveActive, logActive, editActiveWeight, applyUndo, upNow, flash]);

  /* ------------------------------------------------------------------- rows */

  const rows: LedgerRow[] = useMemo(
    () =>
      state.lifters.map((lifter, i) => ({
        id: lifter.id,
        order: i + 1,
        name: lifter.name,
        bw: lifter.bw,
        division: lifter.division,
        total: totalFor(lifter),
        active: lifter.id === activeId,
        hasUpNow: upNow?.lifter.id === lifter.id,
        open: upNow?.lifter.id === lifter.id || openRows.includes(lifter.id),
        lifts: Object.fromEntries(
          LIFTS.map((key) => [
            key,
            lifter.lifts[key].map((attempt, index) => ({
              weight: attempt.weight,
              result: attempt.result,
              upNow: isUpNow(upNow, lifter.id, key, index),
            })),
          ]),
        ) as LedgerRow["lifts"],
      })),
    [state.lifters, upNow, activeId, openRows],
  );

  const handlers = useMemo(
    () => ({
      onActivate: (id: string) => setPinnedId(id),
      onToggle: (id: string) =>
        setOpenRows((current) =>
          current.includes(id)
            ? current.filter((x) => x !== id)
            : [...current, id],
        ),
      onEditWeight: (id: string, index: AttemptIndex) => {
        setPinnedId(id);
        applyWeight(id, index);
      },
    }),
    [applyWeight],
  );

  const renderDetail = useCallback(
    (row: LedgerRow) => {
      const lifter = state.lifters.find((l) => l.id === row.id);
      if (!lifter) return null;

      if (row.hasUpNow && upNow) {
        return (
          <PlatformPane
            lifter={lifter}
            lift={upNow.lift}
            attempt={upNow.attempt}
            weight={upNow.weight}
            onLog={(result) => applyLog(lifter.id, upNow.attempt, result)}
            onEditWeight={() => applyWeight(lifter.id, upNow.attempt)}
          />
        );
      }

      return (
        <LifterPane
          lifter={lifter}
          lift={lift}
          onLog={(index, result) => applyLog(lifter.id, index, result)}
          onEditWeight={(index) => applyWeight(lifter.id, index)}
        />
      );
    },
    [state.lifters, upNow, lift, applyLog, applyWeight],
  );

  return (
    <div className="flex flex-1 flex-col bg-background pb-14">
      <MeetHeader state={state} version="B" />

      <main className="flex-1 p-4">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <LedgerTable
            rows={rows}
            currentLift={lift}
            handlers={handlers}
            renderDetail={renderDetail}
          />
        </div>
        {!upNow && (
          <p className="mt-3 text-sm text-muted-foreground">
            No attempt has a declared weight. Move to a lifter and press{" "}
            <kbd className="rounded bg-muted px-1">W</kbd> to put them on the
            platform.
          </p>
        )}
      </main>

      <CommandBar message={message} onReset={reset} />
    </div>
  );
}
