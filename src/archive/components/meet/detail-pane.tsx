"use client";

import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoodLiftButton, NoLiftButton } from "@/archive/components/meet/shared";
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  type Lifter,
  type LiftKey,
  LIFTS,
  LIFT_LABEL,
  attemptLabel,
  bestFor,
  formatWeight,
  nextPendingIndex,
} from "@/archive/lib/meet";

/**
 * The platform pane. It sits inline under the up-now row, spanning the ledger,
 * and moves with up-now as the meet advances.
 */
export function PlatformPane({
  lifter,
  lift,
  attempt,
  weight,
  onLog,
  onEditWeight,
}: {
  lifter: Lifter;
  lift: LiftKey;
  attempt: AttemptIndex;
  weight: number;
  onLog: (result: "good" | "no") => void;
  onEditWeight: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 border-y-2 border-platform bg-platform-soft/60 px-5 py-4">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
          Now
        </p>
        <p className="truncate text-3xl leading-tight font-semibold tracking-tight">
          {lifter.name}
        </p>
        <p className="text-sm text-muted-foreground">
          {attemptLabel(lift, attempt)} · {lifter.division} ·{" "}
          {lifter.bw.toFixed(1)} lb
        </p>
      </div>

      <div className="flex items-baseline gap-2">
        <span className="text-6xl leading-none font-bold tabular-nums">
          {weight}
        </span>
        <span className="text-lg font-medium text-muted-foreground">lb</span>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onEditWeight}
          aria-label="Change this attempt's weight"
          title="Change weight (W)"
        >
          <Pencil aria-hidden />
        </Button>
      </div>

      <div className="ml-auto flex w-full gap-2 sm:w-auto sm:min-w-[280px]">
        <GoodLiftButton onClick={() => onLog("good")} />
        <NoLiftButton onClick={() => onLog("no")} />
      </div>
    </div>
  );
}

/**
 * A row the scorekeeper opened by hand: the lifter's whole meet so far, plus
 * controls for their next attempt if one is waiting.
 */
export function LifterPane({
  lifter,
  lift,
  onLog,
  onEditWeight,
}: {
  lifter: Lifter;
  lift: LiftKey;
  onLog: (attempt: AttemptIndex, result: "good" | "no") => void;
  onEditWeight: (attempt: AttemptIndex) => void;
}) {
  const pending = nextPendingIndex(lifter, lift);
  const pendingAttempt = pending === null ? null : lifter.lifts[lift][pending];
  const declared = pendingAttempt?.weight ?? null;

  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 border-y border-border bg-muted/40 px-5 py-3.5">
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold">{lifter.name}</p>
        <p className="text-xs text-muted-foreground">
          {lifter.division} · {lifter.bw.toFixed(1)} lb
        </p>
      </div>

      <dl className="flex gap-6">
        {LIFTS.map((key) => (
          <div key={key}>
            <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
              {LIFT_LABEL[key]}
            </dt>
            <dd
              className={cn(
                "text-lg tabular-nums",
                bestFor(lifter, key) === null
                  ? "text-muted-foreground"
                  : "font-semibold",
              )}
            >
              {formatWeight(bestFor(lifter, key))}
            </dd>
          </div>
        ))}
      </dl>

      <div className="ml-auto flex items-center gap-2">
        {pending === null ? (
          <p className="text-sm text-muted-foreground">
            No attempts left in {LIFT_LABEL[lift].toLowerCase()}.
          </p>
        ) : (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onEditWeight(pending)}
            >
              <Pencil aria-hidden />
              {declared === null
                ? `Declare ${attemptLabel(lift, pending)}`
                : `${declared} lb`}
            </Button>
            <GoodLiftButton
              size="sm"
              disabled={declared === null}
              onClick={() => onLog(pending, "good")}
            />
            <NoLiftButton
              size="sm"
              disabled={declared === null}
              onClick={() => onLog(pending, "no")}
            />
          </>
        )}
      </div>
    </div>
  );
}
