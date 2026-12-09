import * as React from "react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Deprecated and ignored: headings carry no icon. */
  icon?: React.ComponentType<{ className?: string }>;
  /** Buttons / controls aligned to the right on wide screens, stacked on mobile. */
  actions?: React.ReactNode;
  /** Small element rendered above the title (e.g. a back link). */
  eyebrow?: React.ReactNode;
  className?: string;
};

export function PageHeader({
  title,
  description,
  icon: _icon,
  actions,
  eyebrow,
  className,
}: PageHeaderProps) {
  return (
    <div className={cn("flex flex-col gap-4 pb-4 sm:flex-row sm:items-start sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        {eyebrow}
        <div className="min-w-0">
          <h1 className="truncate font-display text-2xl font-bold text-[#1c1f4a]">{title}</h1>
          {description && (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
