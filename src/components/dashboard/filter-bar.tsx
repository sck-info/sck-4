"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * The one filter bar for every dashboard list page.
 *
 * Fixed order, left to right:  Search  ->  selects  ->  date range  ->  [Clear] [Apply]
 * Wrap each control in <FilterField kind="search|select|date" label="...">.
 * Enter submits the form.
 */
export function FilterBar({
  onApply,
  onClear,
  children,
  applyLabel = "Apply",
  showClear = true,
  extraActions,
  className,
}: {
  onApply: () => void;
  onClear?: () => void;
  children: React.ReactNode;
  applyLabel?: string;
  showClear?: boolean;
  /** Optional extra buttons rendered after Apply. */
  extraActions?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApply();
          }}
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
        >
          {children}
          <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
            {showClear && onClear && (
              <Button type="button" variant="outline" onClick={onClear} className="flex-1 sm:flex-none">
                Clear
              </Button>
            )}
            <Button type="submit" className="flex-1 sm:flex-none">
              {applyLabel}
            </Button>
            {extraActions}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

const KIND_CLASS = {
  search: "w-full sm:min-w-64 sm:flex-[2_1_16rem]",
  select: "w-full sm:min-w-44 sm:flex-[1_1_11rem]",
  date: "w-full sm:min-w-56 sm:flex-[1_1_14rem]",
} as const;

export function FilterField({
  label,
  kind = "select",
  htmlFor,
  children,
  className,
}: {
  label: string;
  kind?: keyof typeof KIND_CLASS;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    // flex-col + gap (not space-y): Radix Select renders a hidden sibling that
    // space-y would give a top margin, making select fields taller than the rest.
    <div className={cn("flex flex-col gap-1.5", KIND_CLASS[kind], className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  );
}
