"use client";

import type { Cell } from "@tanstack/react-table";
import { useTableContext } from "./table-context";

interface ColumnMetaExt {
  stickyRight?: boolean;
  cellClassName?: string;
}

export interface TableCellProps {
  cell: Cell<any, any>;
  className?: string;
}

export function TableCell({
  cell,
  className = "",
}: TableCellProps) {
  const { table } = useTableContext();
  const meta = cell.column.columnDef.meta as ColumnMetaExt | undefined;

  return (
    <td
      className={[
        cell.column.id === "select" || cell.column.id === "actions" ? "w-px whitespace-nowrap" : "min-w-[120px]",
        "px-4 sm:px-5 py-3.5 sm:py-4 align-middle",
        "text-xs sm:text-sm text-foreground",
        meta?.stickyRight
          ? "sticky right-0 z-10 bg-surface/95 backdrop-blur-sm shadow-[-6px_0_12px_-6px_var(--shadow-dark)]"
          : "bg-transparent",
        "transition-colors duration-200",
        "border-r border-border/10 last:border-r-0",
        meta?.cellClassName ?? "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {cell.getIsPlaceholder() ? null : (
        <table.FlexRender cell={cell} />
      )}
    </td>
  );
}

export default TableCell;
