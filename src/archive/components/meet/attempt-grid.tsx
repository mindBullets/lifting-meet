"use client";

import { useMemo } from "react";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  attemptToneClasses,
  ResultMark,
  resultWord,
} from "@/archive/components/meet/shared";
import { anchorFrom, type Anchor } from "@/archive/components/meet/cell-actions";
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  type AttemptResult,
  type LiftKey,
  LIFT_SHORT,
  formatWeight,
} from "@/archive/lib/meet";

const features = tableFeatures({});

export type AttemptVM = {
  index: AttemptIndex;
  weight: number | null;
  result: AttemptResult;
  upNow: boolean;
  selected: boolean;
};

export type RowVM = {
  id: string;
  name: string;
  bw: number;
  division: string;
  attempts: AttemptVM[];
  best: number | null;
  hasUpNow: boolean;
};

type SelectHandler = (
  lifterId: string,
  index: AttemptIndex,
  anchor: Anchor,
) => void;

const helper = createColumnHelper<typeof features, RowVM>();

function AttemptButton({
  row,
  index,
  onSelect,
}: {
  row: RowVM;
  index: AttemptIndex;
  onSelect: SelectHandler;
}) {
  const attempt = row.attempts[index];
  const declared = attempt.weight !== null;

  return (
    <button
      type="button"
      onClick={(e) => onSelect(row.id, index, anchorFrom(e.currentTarget))}
      aria-label={`${row.name}, attempt ${index + 1}, ${
        declared ? `${attempt.weight} pounds` : "no weight declared"
      }, ${resultWord(attempt.result)}`}
      className={cn(
        "flex h-10 w-full items-center justify-center gap-1.5 rounded-md px-2 text-sm hover:brightness-[0.97] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        attemptToneClasses({
          result: attempt.result,
          declared,
          upNow: attempt.upNow,
          selected: attempt.selected,
        }),
      )}
    >
      <ResultMark result={attempt.result} />
      <span className="tabular-nums">{formatWeight(attempt.weight)}</span>
    </button>
  );
}

/**
 * The whole flight at once. Every attempt in the current lift is one tappable
 * cell; the attempt on the platform carries the highlight.
 */
export function AttemptGrid({
  rows,
  lift,
  onSelect,
}: {
  rows: RowVM[];
  lift: LiftKey;
  onSelect: SelectHandler;
}) {
  // Column definitions are rebuilt only when the lift or the handler identity
  // changes; the page memoises onSelect, so in practice that is once.
  const columns = useMemo(() => {
    const short = LIFT_SHORT[lift];
    return helper.columns([
      helper.accessor("name", {
        header: "Lifter",
        cell: ({ row }) => (
          <span className="font-medium whitespace-nowrap">
            {row.original.name}
          </span>
        ),
      }),
      helper.accessor("bw", {
        header: "BW",
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">
            {row.original.bw.toFixed(1)}
          </span>
        ),
      }),
      helper.accessor("division", {
        header: "Div",
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.division}</span>
        ),
      }),
      ...([0, 1, 2] as AttemptIndex[]).map((index) =>
        helper.display({
          id: `${short}${index + 1}`,
          header: `${short}${index + 1}`,
          cell: ({ row }) => (
            <AttemptButton row={row.original} index={index} onSelect={onSelect} />
          ),
        }),
      ),
      helper.display({
        id: "best",
        header: "Best",
        cell: ({ row }) => (
          <span
            className={cn(
              "tabular-nums",
              row.original.best === null
                ? "text-muted-foreground"
                : "font-semibold",
            )}
          >
            {formatWeight(row.original.best)}
          </span>
        ),
      }),
    ]);
  }, [lift, onSelect]);

  const table = useTable({ features, columns, data: rows });

  return (
    <Table className="border-separate border-spacing-0">
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header, i) => (
              <TableHead
                key={header.id}
                className={cn(
                  "h-9 border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                  i >= 3 && i <= 5 && "text-center",
                  i === 6 && "text-center",
                )}
              >
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>

      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow
            key={row.id}
            data-up-now={row.original.hasUpNow || undefined}
            className={cn(
              "border-b border-border",
              row.original.hasUpNow && "bg-platform-soft/40",
            )}
          >
            {row.getAllCells().map((cell, i) => (
              <TableCell
                key={cell.id}
                className={cn(
                  "px-2 py-1.5 align-middle",
                  // Bodyweight and division stay narrow so the attempt columns
                  // sit close together and the name column absorbs the slack.
                  i === 1 && "w-[76px]",
                  i === 2 && "w-[76px]",
                  // Generous attempt columns pull the numbers back toward the
                  // names, so a row stays trackable at arm's length.
                  i >= 3 && i <= 5 && "w-[150px]",
                  i === 6 && "w-[104px] text-center",
                )}
              >
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
