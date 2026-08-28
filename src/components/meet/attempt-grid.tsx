"use client";

import { useMemo } from "react";
import {
  columnVisibilityFeature,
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

const features = tableFeatures({ columnVisibilityFeature });

/**
 * Bodyweight is defined and hidden rather than removed: it still reaches the
 * row and still feeds the Wilks score, it is simply not a number anyone acts on
 * mid-meet. One entry here brings it back.
 */
const HIDDEN_COLUMNS = { bw: false };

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
  /** Rack pin for the lift on the board; null for deadlift. */
  rack: number | null;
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
  if (id === "rack") return "w-[64px] text-center";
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
      // Read out before the bar is loaded, so it sits with the athlete rather
      // than among the numbers that change.
      helper.accessor("rack", {
        id: "rack",
        header: "Rack",
        cell: ({ row }) => (
          <span className="tabular-nums text-muted-foreground">
            {row.original.rack ?? "—"}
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
    state: { columnVisibility: HIDDEN_COLUMNS },
  });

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
        {table.getRowModel().rows.map((row) => (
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
