"use client";

import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Narrowing the board, for looking something up.
 *
 * A filter changes what a scorekeeper can see, never what the meet is doing:
 * the lifting order, up-now and the standings are all derived from the meet
 * itself, not from these rows. Hiding a lifter cannot move them in the queue.
 *
 * Because of that, the one thing this must never do is look like an unfiltered
 * board. The count and the clear control stay visible the whole time a filter
 * is on.
 */

export type ResultFilter = "all" | "good" | "no" | "pending";

export type GridFilter = {
  query: string;
  result: ResultFilter;
};

export const EMPTY_FILTER: GridFilter = { query: "", result: "all" };

export const isFiltering = (f: GridFilter) =>
  f.query.trim() !== "" || f.result !== "all";

const RESULTS: { value: ResultFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "good", label: "Made" },
  { value: "no", label: "Missed" },
  { value: "pending", label: "To come" },
];

export function GridFilters({
  filter,
  onChange,
  shown,
  total,
}: {
  filter: GridFilter;
  onChange: (f: GridFilter) => void;
  shown: number;
  total: number;
}) {
  const active = isFiltering(filter);

  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2">
      <Input
        value={filter.query}
        onChange={(e) => onChange({ ...filter, query: e.target.value })}
        placeholder="Athlete or division"
        aria-label="Filter by athlete or division"
        className="h-8 w-56"
      />

      <div className="flex items-center gap-1">
        {RESULTS.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => onChange({ ...filter, result: r.value })}
            aria-pressed={filter.result === r.value}
            className={cn(
              "rounded-md border px-2 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
              filter.result === r.value
                ? "border-foreground bg-foreground font-medium text-background"
                : "border-border text-foreground hover:bg-muted",
            )}
          >
            {r.label}
          </button>
        ))}
      </div>

      {active && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_FILTER)}
          className="inline-flex items-center gap-1 rounded-md border border-platform-border bg-platform-soft px-2 py-1 text-xs font-medium"
        >
          <X className="size-3" aria-hidden />
          Showing {shown} of {total} — clear
        </button>
      )}
    </div>
  );
}
