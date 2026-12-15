"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ExportFormat } from "@/lib/export";

/** The one Export button used across the dashboard. */
export function ExportButton({
  onExport,
  loading = false,
  disabled = false,
  label = "Export",
}: {
  onExport: (format: ExportFormat) => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={loading || disabled}
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          {label}
          <ChevronDown className="size-4 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        <DropdownMenuItem
          onClick={() => void onExport("csv")}
          className="cursor-pointer"
        >
          <FileText className="size-4" />
          Export CSV
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => void onExport("excel")}
          className="cursor-pointer"
        >
          <FileSpreadsheet className="size-4" />
          Export Excel
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
