"use client";

import { cn } from "@/lib/utils";
import {
  type DivisionRef,
  type Lifter,
  type MeetState,
  ageLabel,
  divisionsOf,
  primaryDivision,
  weightClass,
} from "@/lib/meet";

/**
 * What a lifter competes in, as badges.
 *
 * The old column read "W123 +1", which needed explaining every time. A lifter
 * is in one weight class and one or two age categories, and there are few
 * enough of either to simply name them. Nothing to decode.
 *
 * The class badge is filled because it identifies the lifter; the category
 * badges are outlined because they say which boards they appear on.
 */

export function ClassBadge({
  code,
  className,
}: {
  code: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap",
        className,
      )}
    >
      {code}
    </span>
  );
}

export function CategoryBadge({
  label,
  active,
  className,
}: {
  label: string;
  active?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] whitespace-nowrap",
        active
          ? "border-foreground/40 bg-foreground text-background font-medium"
          : "border-border text-muted-foreground",
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Weight class, then every age category the lifter places in. */
export function DivisionBadges({
  state,
  lifter,
  className,
}: {
  state: MeetState;
  lifter: Lifter;
  className?: string;
}) {
  const primary = primaryDivision(state, lifter);
  const divisions = divisionsOf(state, lifter);

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {primary && <ClassBadge code={weightClass(primary)} />}
      {divisions.map((d: DivisionRef) => (
        <CategoryBadge key={d.id} label={ageLabel(d.ageCategory)} />
      ))}
    </span>
  );
}
