"use client";

import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { type BarLoad, describeSide } from "@/lib/bar";

/**
 * The loaded bar, drawn.
 *
 * A loader matches a shape faster than they read a list, so each plate is sized
 * and coloured by denomination: the silhouette says "two big blues and a small
 * green" before any number is read. Plates run heaviest-in, which is the order
 * they go on.
 *
 * Only one side is drawn. That is what a loader works with, and drawing both
 * halves would double the width to say the same thing.
 */

/**
 * Competition plate colours. Deliberately literal rather than themed — a 45 is
 * blue in the room whether the screen is in light or dark mode, and recolouring
 * it would break the one association the diagram depends on.
 */
const PLATE: Record<
  number,
  { bg: string; ink: string; w: number; h: number; fs: number }
> = {
  // Pounds — what Origin owns.
  55: { bg: "#E03A3E", ink: "#fff", w: 30, h: 104, fs: 13 },
  45: { bg: "#3B7DD8", ink: "#fff", w: 30, h: 96, fs: 13 },
  35: { bg: "#F2D024", ink: "#1A1A1A", w: 27, h: 86, fs: 12 },
  25: { bg: "#4CAF50", ink: "#fff", w: 27, h: 76, fs: 12 },
  10: { bg: "#F1F1F1", ink: "#1A1A1A", w: 23, h: 62, fs: 11 },
  5: { bg: "#3B7DD8", ink: "#fff", w: 21, h: 50, fs: 11 },
  2.5: { bg: "#4CAF50", ink: "#fff", w: 21, h: 42, fs: 10 },
  1.25: { bg: "#9E9E9E", ink: "#1A1A1A", w: 18, h: 34, fs: 9 },
  // Kilograms, for a meet run in kg.
  20: { bg: "#3B7DD8", ink: "#fff", w: 30, h: 96, fs: 13 },
  15: { bg: "#F2D024", ink: "#1A1A1A", w: 27, h: 86, fs: 12 },
  0.5: { bg: "#F1F1F1", ink: "#1A1A1A", w: 16, h: 30, fs: 9 },
  0.25: { bg: "#9E9E9E", ink: "#1A1A1A", w: 14, h: 26, fs: 9 },
};

const FALLBACK = { bg: "#B0B0B0", ink: "#1A1A1A", w: 20, h: 40, fs: 10 };

export function BarLoadPanel({
  load,
  className,
}: {
  load: BarLoad;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-1.5", className)}>
      <div
        className="flex items-center"
        role="img"
        aria-label={`Load ${describeSide(load)} on each side of a ${load.bar} ${load.units} bar.`}
      >
        {/* The sleeve, running out of the collar toward the loader. */}
        <span className="h-3.5 w-12 shrink-0 rounded-sm bg-muted-foreground/70" />

        {load.perSide.map((plate, i) => {
          const p = PLATE[plate] ?? FALLBACK;
          return (
            <span
              key={`${plate}-${i}`}
              // No gap: plates on a bar touch.
              className="flex shrink-0 items-center justify-center rounded-[3px] border border-black/10"
              style={{
                background: p.bg,
                color: p.ink,
                width: p.w,
                height: p.h,
                fontSize: p.fs,
              }}
            >
              <span className="font-bold tabular-nums">{plate}</span>
            </span>
          );
        })}

        {load.perSide.length === 0 && (
          <span className="px-2 text-sm text-muted-foreground">bar only</span>
        )}

        <span className="h-6 w-3 shrink-0 rounded-sm bg-muted-foreground/70" />
      </div>

      {/* A weight the plates cannot make is not a rounding matter: the number
          announced is the number judged. */}
      {load.remainder > 0 && (
        <span
          className="inline-flex items-center gap-1 text-xs font-medium text-no"
          role="alert"
        >
          <CircleAlert className="size-3.5" aria-hidden />
          {load.remainder} {load.units} short
        </span>
      )}
    </div>
  );
}
