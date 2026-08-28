"use client";

import Link from "next/link";
import {
  Check,
  CloudAlert,
  CloudCheck,
  CloudUpload,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OutboxStatus } from "@/lib/outbox";
import {
  type AttemptResult,
  type MeetState,
  LIFT_LABEL,
  formatClock,
} from "@/lib/meet";

/* -------------------------------------------------------------------------- */
/* Result colours — one source of truth for both routes                       */
/* -------------------------------------------------------------------------- */

export type CellTone = {
  result: AttemptResult;
  declared: boolean;
  upNow?: boolean;
  selected?: boolean;
};

export function attemptToneClasses({
  result,
  declared,
  upNow,
  selected,
}: CellTone) {
  return cn(
    "border transition-colors",
    result === "good" && "border-good-border bg-good-soft text-good font-semibold",
    result === "no" && "border-no-border bg-no-soft text-no font-semibold",
    result === null &&
      declared &&
      "border-border bg-muted/50 text-foreground tabular-nums",
    result === null && !declared && "border-transparent text-muted-foreground/60",
    upNow && "border-platform bg-platform-soft text-foreground font-semibold ring-2 ring-platform ring-offset-1 ring-offset-background",
    selected && !upNow && "border-ring ring-2 ring-ring/40",
  );
}

export function ResultMark({ result }: { result: AttemptResult }) {
  if (result === "good") return <Check className="size-3.5" aria-hidden />;
  if (result === "no") return <X className="size-3.5" aria-hidden />;
  return null;
}

/** Screen-reader text so colour is never the only carrier of meaning. */
export const resultWord = (result: AttemptResult) =>
  result === "good" ? "good lift" : result === "no" ? "no lift" : "pending";

/* -------------------------------------------------------------------------- */
/* Header                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * What the queue is doing, in the one place a scorekeeper already looks.
 *
 * This replaces the first pass's decorative "Backed up" chip. It now reports a
 * real state, which matters most when it is bad: work sitting unsent is exactly
 * the thing that must not look like work saved.
 */
export function SyncChip({ outbox }: { outbox: OutboxStatus }) {
  // Held, not lost. Says what to do about it, and names the count so the size
  // of what is waiting is never a mystery.
  if (outbox.blocked?.kind === "auth") {
    return (
      <Link
        href="/sign-in"
        className="inline-flex items-center gap-1.5 rounded-full border border-platform-border bg-platform-soft px-2.5 py-1 text-xs font-medium hover:underline"
        title={`${outbox.blocked.reason} Nothing is lost — signing in sends them.`}
        role="status"
      >
        <CloudAlert className="size-3.5" aria-hidden />
        Sign in to save {outbox.pending}
      </Link>
    );
  }

  if (outbox.blocked) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-no-border bg-no-soft px-2.5 py-1 text-xs font-medium text-no"
        title={outbox.blocked.reason}
        role="status"
      >
        <CloudAlert className="size-3.5" aria-hidden />
        Not saving
      </span>
    );
  }

  if (outbox.pending > 0) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-platform-border bg-platform-soft px-2.5 py-1 text-xs font-medium"
        title="Changes are queued on this device and will send when the connection returns."
        role="status"
      >
        <CloudUpload className="size-3.5" aria-hidden />
        {outbox.pending} unsaved
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs text-muted-foreground"
      title="Every change so far is in the database."
      role="status"
    >
      <CloudCheck className="size-3.5" aria-hidden />
      Saved · {formatClock(outbox.lastSyncedAt)}
    </span>
  );
}

export function MeetHeader({
  state,
  outbox,
  right,
  className,
}: {
  state: MeetState;
  outbox: OutboxStatus;
  right?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-5 py-3",
        className,
      )}
    >
      <div className="flex min-w-0 items-baseline gap-3">
        <Link
          href="/"
          className="text-sm font-semibold tracking-tight hover:underline"
        >
          Origin
        </Link>
        <span className="truncate text-sm text-muted-foreground">
          {state.meetName} · {state.flight} ·{" "}
          <span className="text-foreground">{LIFT_LABEL[state.currentLift]}</span>
        </span>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {right}
        <SyncChip outbox={outbox} />
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------------- */
/* Platform actions                                                           */
/* -------------------------------------------------------------------------- */

export function GoodLiftButton({
  onClick,
  disabled,
  size = "lg",
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  size?: "lg" | "sm";
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-good font-semibold text-good-foreground transition-colors hover:bg-good/90 focus-visible:ring-3 focus-visible:ring-good/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
        size === "lg" ? "h-12 px-4 text-sm tracking-wide" : "h-8 px-3 text-xs",
        className,
      )}
    >
      <Check className={size === "lg" ? "size-4" : "size-3.5"} aria-hidden />
      GOOD LIFT
    </button>
  );
}

export function NoLiftButton({
  onClick,
  disabled,
  size = "lg",
  className,
}: {
  onClick: () => void;
  disabled?: boolean;
  size?: "lg" | "sm";
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-no font-semibold text-no-foreground transition-colors hover:bg-no/90 focus-visible:ring-3 focus-visible:ring-no/40 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40",
        size === "lg" ? "h-12 px-4 text-sm tracking-wide" : "h-8 px-3 text-xs",
        className,
      )}
    >
      <X className={size === "lg" ? "size-4" : "size-3.5"} aria-hidden />
      NO LIFT
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* Footer                                                                     */
/* -------------------------------------------------------------------------- */

export function MeetFooter({
  onReset,
  onUndo,
  undoLabel,
  canScore = true,
}: {
  onReset: () => void;
  onUndo: () => void;
  undoLabel: string | null;
  canScore?: boolean;
}) {
  return (
    <footer className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
      {canScore && (
        <Link
          href="/check-in"
          className="hover:text-foreground hover:underline"
          title="Import the sign-up sheet and weigh lifters in."
        >
          Check-in
        </Link>
      )}
      <Link
        href="/live"
        target="_blank"
        className="hover:text-foreground hover:underline"
        title="Opens the spectator board in a new tab, for the projector."
      >
        Projection screen ↗
      </Link>
      <Link
        href="/archive"
        className="hover:text-foreground hover:underline"
        title="The two prototypes tested in research. Frozen, local to this browser."
      >
        Archived versions
      </Link>
      {canScore && (
        <Button
          variant="ghost"
          size="xs"
          onClick={onUndo}
          disabled={!undoLabel}
          className="text-muted-foreground"
        >
          <Undo2 aria-hidden />
          {undoLabel ? `Undo ${undoLabel}` : "Nothing to undo"}
        </Button>
      )}
      <Button
        variant="ghost"
        size="xs"
        onClick={onReset}
        className="ml-auto text-muted-foreground"
      >
        <RotateCcw aria-hidden />
        Reset to seed
      </Button>
    </footer>
  );
}
