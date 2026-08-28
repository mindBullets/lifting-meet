"use client";

import { useEffect, useMemo } from "react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  filterFn_includesString,
  globalFilteringFeature,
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
} from "@/components/meet/shared";
import { anchorFrom, type Anchor } from "@/components/meet/cell-actions";
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  type AttemptResult,
  type LiftKey,
  LIFT_SHORT,
  bestLabel,
  formatBw,
  formatWeight,
  formatWilks,
} from "@/lib/meet";

// v9 registers the row model and the filter functions on the feature set
// itself, not as table options.
const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  columnVisibilityFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
});

/**
 * Bodyweight is defined and hidden rather than removed: it still reaches the
 * row and still feeds the Wilks score, it is simply not a number anyone acts on
 * mid-meet. One entry here brings it back.
 */
const HIDDEN_COLUMNS = { bw: false, results: false };

/**
 * Does this lifter have an attempt in the lift on the board matching the
 * filter? "pending" means declared and not yet judged, which is what "still to
 * come" means at a meet — an undeclared attempt is not waiting for anything.
 */
const resultsFilter = (
  row: { getValue: (id: string) => unknown },
  columnId: string,
  value: unknown,
) => {
  if (value === "all" || !value) return true;
  const attempts = row.getValue(columnId) as AttemptVM[];
  if (value === "pending") {
    return attempts.some((a) => a.weight !== null && a.result === null);
  }
  return attempts.some((a) => a.result === value);
};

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
  /** Rendered by the page, which has the meet state the badges need. */
  divisionBadges: React.ReactNode;
  bw: number | null;
  division: string;
  attempts: AttemptVM[];
  best: number | null;
  total: number | null;
  wilks: number | null;
  hasUpNow: boolean;
};

/**
 * Sizing keyed by column id rather than position, so moving or hiding one
 * cannot silently shift the widths of its neighbours.
 */
function widthFor(id: string): string {
  if (id === "division") return "w-[196px]";
  if (id === "best") return "w-[92px] text-center";
  if (id === "total") return "w-[80px] text-center";
  if (id === "wilks") return "w-[104px] text-center";
  // Generous attempt columns pull the numbers back toward the names, so a row
  // stays trackable at arm's length.
  if (/^(SQ|BP|DL)[123]$/.test(id)) return "w-[150px] text-center";
  return "";
}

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
  globalFilter = "",
  resultFilter = "all",
  onVisibleCount,
}: {
  rows: RowVM[];
  lift: LiftKey;
  onSelect: SelectHandler;
  /** Free text over athlete and division. */
  globalFilter?: string;
  /** all | good | no | pending, matched against the lift on the board. */
  resultFilter?: string;
  onVisibleCount?: (shown: number, total: number) => void;
}) {
  // Column definitions are rebuilt only when the lift or the handler identity
  // changes; the page memoises onSelect, so in practice that is once.
  const columns = useMemo(() => {
    const short = LIFT_SHORT[lift];
    return helper.columns([
      helper.accessor("name", {
        id: "name",
        header: "Athlete",
        cell: ({ row }) => (
          <span className="font-medium whitespace-nowrap">
            {row.original.name}
          </span>
        ),
      }),
      // `division` holds the searchable text — "W123 Teen 3 W123 Open" — while
      // the cell renders badges. Global search reads the value, not the render.
      helper.accessor("division", {
        id: "division",
        header: "Div",
        cell: ({ row }) => row.original.divisionBadges,
      }),
      // Kept, not deleted. Bodyweight is still read from the row and still
      // feeds the Wilks score; it is only withheld from the board, where it
      // was a number nobody acts on mid-meet. Remove "bw" from HIDDEN below to
      // bring the column back.
      helper.accessor("bw", {
        id: "bw",
        header: "BW",
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">
            {formatBw(row.original.bw)}
          </span>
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
        // Named for the lift on the board, because "Best" beside a Total reads
        // as the best of everything.
        header: bestLabel(lift),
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
      helper.display({
        id: "total",
        header: "Total",
        cell: ({ row }) => (
          <span
            className={cn(
              "tabular-nums",
              row.original.total === null
                ? "text-muted-foreground"
                : "font-semibold",
            )}
          >
            {formatWeight(row.original.total)}
          </span>
        ),
      }),
      helper.accessor("attempts", {
        id: "results",
        header: "",
        filterFn: resultsFilter,
        cell: () => null,
      }),
      helper.display({
        id: "wilks",
        // Wilks scores the meet total, not the lift on the board. Saying so in
        // the header stops it being read as a per-lift number.
        header: "Wilks Total",
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">
            {formatWilks(row.original.wilks)}
          </span>
        ),
      }),
    ]);
  }, [lift, onSelect]);

  const table = useTable({
    features,
    columns,
    data: rows,
    state: {
      globalFilter,
      columnVisibility: HIDDEN_COLUMNS,
      columnFilters: [{ id: "results", value: resultFilter }],
    },
  });

  const visible = table.getRowModel().rows;

  // Reported upward so the filter bar can say how much is hidden. Filtering the
  // row model changes what is on screen and nothing else: the lifting order,
  // up-now and the standings are all derived from the meet, not from these
  // rows, so a hidden athlete still lifts when their turn comes.
  useEffect(() => {
    onVisibleCount?.(visible.length, rows.length);
  }, [onVisibleCount, visible.length, rows.length]);

  return (
    <Table className="border-separate border-spacing-0">
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead
                key={header.id}
                className={cn(
                  "h-9 border-b border-border bg-muted/40 text-xs font-semibold tracking-wide text-muted-foreground uppercase",
                  widthFor(header.column.id),
                )}
              >
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>

      <TableBody>
        {visible.map((row) => (
          <TableRow
            key={row.id}
            data-up-now={row.original.hasUpNow || undefined}
            className={cn(
              "border-b border-border",
              row.original.hasUpNow && "bg-platform-soft/40",
            )}
          >
            {// getAllCells ignores column visibility, so a hidden column still
              // renders a cell and shifts every header off its data.
              row.getVisibleCells().map((cell) => (
              <TableCell
                key={cell.id}
                className={cn(
                  "px-2 py-1.5 align-middle",
                  widthFor(cell.column.id),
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
