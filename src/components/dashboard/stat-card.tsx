import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "gold",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "gold" | "indigo" | "sage" | "rose" | "slate";
  className?: string;
}) {
  const tones: Record<string, string> = {
    gold: "bg-[#fdf0dc] text-[#b86a16]",
    indigo: "bg-[#1c1f4a]/10 text-[#1c1f4a]",
    sage: "bg-[#eaf2eb] text-[#3f7a4d]",
    rose: "bg-[#faf0ee] text-[#c0463a]",
    slate: "bg-[#edf2fa] text-[#4a6fa5]",
  };
  return (
    <Card className={cn("gap-0 py-0 shadow-xs", className)}>
      <CardContent className="flex items-center gap-4 p-4 sm:p-5">
        {Icon && (
          <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", tones[tone])}>
            <Icon className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold leading-tight text-foreground">{value}</p>
          {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
