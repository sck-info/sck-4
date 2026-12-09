import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The one Export button used across the dashboard. */
export function ExportButton({
  onClick,
  loading = false,
  disabled = false,
  label = "Export CSV",
}: {
  onClick: () => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={() => void onClick()}
      disabled={loading || disabled}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
      {label}
    </Button>
  );
}
