"use client";

import { Fragment, useMemo } from "react";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ChevronRight } from "lucide-react";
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
import { cn } from "@/lib/utils";
import {
  type AttemptIndex,
  type AttemptResult,
  type LiftKey,
  LIFTS,
  LIFT_SHORT,
  formatWeight,
} from "@/archive/lib/meet";

const features = tableFeatures({});

export type LedgerAttempt = {
  weight: number | null;
  result: AttemptResult;
  upNow: boolean;
};

export type LedgerRow = {
  id: string;
  order: number;
  name: string;
  bw: number;
  division: string;
  lifts: Record<LiftKey, LedgerAttempt[]>;
  total: number | null;
  active: boolean;
  open: boolean;
  hasUpNow: boolean;
};

export type LedgerHandlers = {
  onActivate: (lifterId: string) => void;
  onToggle: (lifterId: string) => void;
  onEditWeight: (lifterId: string, index: AttemptIndex) => void;
};

const helper = createColumnHelper<typeof features, LedgerRow>();

function LedgerCell({
  row,
  lift,
  index,
  editable,
  onEditWeight,
}: {
  row: LedgerRow;
  lift: LiftKey;
  index: AttemptIndex;
  editable: boolean;
  onEditWeight: (lifterId: string, index: AttemptIndex) => void;
}) {
  const attempt = row.lifts[lift][index];
  const declared = attempt.weight !== null;
  const pending = attempt.result === null;
  const interactive = editable && pending;

  const content = (
    <>
      <ResultMark result={attempt.result} />
      <span className="tabular-nums">{formatWeight(attempt.weight)}</span>
    </>
  );

  const shared = cn(
    "flex h-7 w-full items-center justify-center gap-1 rounded px-1 text-xs",
    attemptToneClasses({ result: attempt.result, declared, upNow: attempt.upNow }),
  );

  if (!interactive) {
    return (
      <span className={shared}>
        {content}
        <span className="sr-only">{resultWord(attempt.result)}</span>
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onEditWeight(row.id, index);
      }}
      title="Set weight"
      aria-label={`${row.name}, attempt ${index + 1}, ${
        declared ? `${attempt.weight} pounds` : "no weight declared"
      }. Set weight.`}
      className={cn(
        shared,
        "hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none",
      )}
    >
      {content}
    </button>
  );
}

/**
 * The ledger: every lifter, every attempt, one screen. Rows collapse to a single
 * dense line; the platform pane opens inline beneath whichever row is up now.
 */
export function LedgerTable({
  rows,
  currentLift,
  handlers,
  renderDetail,
}: {
  rows: LedgerRow[];
  currentLift: LiftKey;
  handlers: LedgerHandlers;
  renderDetail: (row: LedgerRow) => React.ReactNode;
}) {
  const columns = useMemo(() => {
    const attemptColumns = LIFTS.flatMap((lift) =>
      ([0, 1, 2] as AttemptIndex[]).map((index) =>
        helper.display({
          id: `${lift}-${index}`,
          header: `${LIFT_SHORT[lift]}${index + 1}`,
          cell: ({ row }) => (
            <LedgerCell
              row={row.original}
              lift={lift}
              index={index}
              editable={lift === currentLift}
              onEditWeight={handlers.onEditWeight}
            />
          ),
        }),
      ),
    );

    return helper.columns([
      helper.display({
        id: "chevron",
        header: () => <span className="sr-only">Expand</span>,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlers.onToggle(row.original.id);
            }}
            aria-expanded={row.original.open}
            aria-label={`${row.original.open ? "Collapse" : "Expand"} ${row.original.name}`}
            className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <ChevronRight
              className={cn(
                "size-4 transition-transform",
                row.original.open && "rotate-90",
              )}
              aria-hidden
            />
          </button>
        ),
      }),
      helper.accessor("order", {
        header: "#",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.original.order}
          </span>
        ),
      }),
      helper.accessor("name", {
        header: "Lifter",
        cell: ({ row }) => (
          <span className="text-sm font-medium whitespace-nowrap">
            {row.original.name}
          </span>
        ),
      }),
      helper.accessor("bw", {
        header: "BW",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.original.bw.toFixed(1)}
          </span>
        ),
      }),
      helper.accessor("division", {
        header: "Div",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.division}
          </span>
        ),
      }),
      ...attemptColumns,
      helper.display({
        id: "total",
        header: "TOT",
        cell: ({ row }) => (
          <span
            className={cn(
              "text-sm tabular-nums",
              row.original.total === null
                ? "text-muted-foreground"
                : "font-semibold",
            )}
          >
            {formatWeight(row.original.total)}
          </span>
        ),
      }),
    ]);
  }, [currentLift, handlers]);

  const table = useTable({ features, columns, data: rows });
  const colCount = table.getAllLeafColumns().length;

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id} className="hover:bg-transparent">
            {group.headers.map((header) => (
              <TableHead
                key={header.id}
                className={cn(
                  "h-8 px-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase",
                  header.id.includes("-") && "text-center",
                  header.id === "total" && "text-center",
                )}
              >
                {header.isPlaceholder ? null : (
                  <table.FlexRender header={header} />
                )}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>

      <TableBody>
        {table.getRowModel().rows.map((row) => {
          const vm = row.original;
          return (
            <Fragment key={row.id}>
              <TableRow
                data-row-id={vm.id}
                onClick={() => handlers.onActivate(vm.id)}
                aria-current={vm.active ? "true" : undefined}
                className={cn(
                  "cursor-pointer border-b border-border transition-colors",
                  vm.active && "bg-muted/70",
                  vm.hasUpNow && "bg-platform-soft/40",
                )}
              >
                {row.getAllCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cn(
                      "px-2 py-1",
                      cell.column.id === "chevron" &&
                        "relative w-8 pl-2 pr-0",
                      cell.column.id === "order" && "w-8",
                      cell.column.id === "bw" && "w-[62px]",
                      cell.column.id === "division" && "w-[62px]",
                      cell.column.id.includes("-") && "w-[58px]",
                      cell.column.id === "total" && "w-16 text-center",
                    )}
                  >
                    {/* Active-row accent, drawn inside the first cell so it does
                        not disturb the dense column rhythm. */}
                    {cell.column.id === "chevron" && vm.active && (
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 w-[3px] bg-foreground"
                      />
                    )}
                    <table.FlexRender cell={cell} />
                  </TableCell>
                ))}
              </TableRow>

              {vm.open && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount} className="p-0">
                    {renderDetail(vm)}
                  </TableCell>
                </TableRow>
              )}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
