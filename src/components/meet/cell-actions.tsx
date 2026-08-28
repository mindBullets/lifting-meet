"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { GoodLiftButton, NoLiftButton } from "@/components/meet/shared";
import type { Attempt } from "@/lib/meet";

export type Anchor = { top: number; left: number; width: number; height: number };

/** Capture where a cell sits so the panel can float clear of the table's scroll box. */
export const anchorFrom = (el: HTMLElement): Anchor => {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};

/**
 * Acting on a pending cell without leaving the grid: set or change the weight,
 * or log the attempt outright. Fixed positioning keeps it clear of the table's
 * overflow container.
 */
export function CellActions({
  anchor,
  attempt,
  title,
  subtitle,
  onLog,
  onWeight,
  onClear,
  onClose,
  canScore = true,
}: {
  anchor: Anchor;
  attempt: Attempt;
  title: string;
  subtitle: string;
  onLog: (result: "good" | "no") => void;
  onWeight: (weight: number | null) => void;
  onClear: () => void;
  onClose: () => void;
  /** Every control here writes, so one flag covers the panel. */
  canScore?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(
    attempt.weight === null ? "" : String(attempt.weight),
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onPointer = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    // Deferred so the click that opened the panel does not immediately close it.
    const id = window.setTimeout(
      () => window.addEventListener("pointerdown", onPointer),
      0,
    );
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(id);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  const commitWeight = () => {
    const trimmed = draft.trim();
    if (trimmed === "") {
      onWeight(null);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed > 0) onWeight(parsed);
  };

  // Keep the panel inside the viewport on narrow screens.
  const half = 128;
  const left = Math.min(
    Math.max(anchor.left + anchor.width / 2, half + 8),
    (typeof window === "undefined" ? 1280 : window.innerWidth) - half - 8,
  );

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={`Actions for ${title}, ${subtitle}`}
      style={{ top: anchor.top + anchor.height + 6, left }}
      className="fixed z-50 w-64 -translate-x-1/2 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-lg"
    >
      <p className="text-sm font-semibold leading-tight">{title}</p>
      <p className="mb-3 text-xs text-muted-foreground">{subtitle}</p>

      <div className="mb-3 flex items-center gap-1.5">
        <Input
          autoFocus
          inputMode="numeric"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitWeight();
            }
          }}
          placeholder="Weight"
          aria-label="Attempt weight in pounds"
          disabled={!canScore}
          className="h-8"
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={!canScore}
          onClick={commitWeight}
        >
          Set
        </Button>
      </div>

      <div className="flex gap-1.5">
        <GoodLiftButton
          size="sm"
          disabled={attempt.weight === null || !canScore}
          onClick={() => onLog("good")}
        />
        <NoLiftButton
          size="sm"
          disabled={attempt.weight === null || !canScore}
          onClick={() => onLog("no")}
        />
      </div>

      {/* An attempt already judged can be judged again, or sent back to
          pending. A meet corrects a mistyped 245 rounds later, and refusing
          the edit preserves the typo rather than the truth. */}
      {attempt.result !== null && canScore && (
        <Button
          size="sm"
          variant="ghost"
          onClick={onClear}
          className="mt-1.5 w-full text-muted-foreground"
        >
          Clear result
        </Button>
      )}

      {!canScore ? (
        <p className="mt-2 text-[11px] leading-tight text-muted-foreground">
          Sign in as staff to change this attempt.
        </p>
      ) : attempt.weight === null ? (
        <p className="mt-2 text-[11px] leading-tight text-muted-foreground">
          Declare a weight before this attempt can be logged.
        </p>
      ) : (
        attempt.result !== null && (
          <p className="mt-2 text-[11px] leading-tight text-muted-foreground">
            Already scored {attempt.result === "good" ? "good" : "no lift"}.
            Changing it is recorded.
          </p>
        )
      )}
    </div>
  );
}
