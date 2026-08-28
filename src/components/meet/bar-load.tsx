"use client";

import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { type BarLoad, describeSide } from "@/lib/bar";

/**
 * The plates, at the same weight as the number they make.
 *
 * A loader reads this from across the platform, so it sits on the headline
 * rather than under it: the weight and how to build it are one glance, not two.
 * The bar is a meet-wide setting and every attempt uses it, so naming it on
 * every attempt is noise.
 */
export function BarLoadPanel({
  load,
  className,
}: {
  load: BarLoad;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-2", className)}>
      <span className="text-3xl font-medium text-muted-foreground">=</span>

      {load.perSide.length ? (
        load.perSide.map((plate, i) => (
          <span
            key={`${plate}-${i}`}
            className="inline-flex items-baseline rounded-lg border border-border bg-card px-2 py-0.5 text-3xl font-bold tabular-nums"
          >
            {plate}
          </span>
        ))
      ) : (
        <span className="text-3xl font-bold text-muted-foreground">bar only</span>
      )}

      <span className="text-base font-medium text-muted-foreground">
        each side
      </span>

      {/* A weight the plates cannot make is not a rounding matter: the number
          announced is the number judged. */}
      {load.remainder > 0 && (
        <span
          className="inline-flex items-center gap-1 text-sm font-medium text-no"
          role="alert"
        >
          <CircleAlert className="size-4" aria-hidden />
          {load.remainder} {load.units} short
        </span>
      )}

      <span className="sr-only">
        Load {describeSide(load)} on each side.
      </span>
    </span>
  );
}
