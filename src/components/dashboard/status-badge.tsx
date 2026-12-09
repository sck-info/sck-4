import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const TONES = {
  success: "border-transparent bg-[#eaf2eb] text-[#2f6a3d]",
  warning: "border-transparent bg-[#fdf0dc] text-[#9a5610]",
  danger: "border-transparent bg-[#faf0ee] text-[#b13b2f]",
  info: "border-transparent bg-[#edf2fa] text-[#365f96]",
  neutral: "border-transparent bg-muted text-muted-foreground",
} as const;

export type StatusTone = keyof typeof TONES;

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("font-medium", TONES[tone], className)}>
      {children}
    </Badge>
  );
}
