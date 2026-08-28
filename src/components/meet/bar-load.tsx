"use client";

import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { type BarLoad, describeSide } from "@/lib/bar";

/**
 * What to put on the bar, for whoever is loading it.
 *
 * One side, heaviest first, because that is how a loader works and mirrors.
 * The bar itself is named separately so the arithmetic is checkable at a
 * glance rather than taken on trust — a misloaded bar is a lift that has to be
 * given again.
 */
export function BarLoadPanel({
  load,
  className,
}: {
  load: BarLoad;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-2 gap-y-1", className)}>
      {/* The target restated, so the line is a whole sentence a loader can
          read without looking up at the big number and back down. */}
      <span className="text-sm font-semibold tabular-nums">
        {load.target} {load.units}
      </span>
      <span className="text-xs text-muted-foreground">= each side</span>

      {load.perSide.length ? (
        load.perSide.map((plate, i) => (
          <span
            key={`${plate}-${i}`}
            className="inline-flex items-center rounded-md border border-border bg-muted px-1.5 py-0.5 text-sm font-semibold tabular-nums"
          >
            {plate}
          </span>
        ))
      ) : (
        <span className="text-sm text-muted-foreground">bar only</span>
      )}

      <span className="text-xs text-muted-foreground tabular-nums">
        + {load.bar} bar
      </span>

      {/* A weight the plates cannot make is not a rounding matter: the number
          announced is the number judged. */}
      {load.remainder > 0 && (
        <span
          className="inline-flex items-center gap-1 text-xs font-medium text-no"
          role="alert"
        >
          <CircleAlert className="size-3.5" aria-hidden />
          {load.remainder} {load.units} short — cannot be loaded exactly
        </span>
      )}

      <span className="sr-only">
        Load {describeSide(load)} on each side of a {load.bar} {load.units} bar.
      </span>
    </div>
  );
}
