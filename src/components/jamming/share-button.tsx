"use client";

import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { jammingPath } from "@/lib/jamming/shared";

/** Opens the device's own share sheet, or copies the link where there is none. */
export function ShareButton({ slug, title, when, className }: { slug: string; title: string; when: string; className?: string }) {
  const share = async () => {
    const url = `${window.location.origin}${jammingPath(slug)}`;
    const text = `Hi 👋 Join me at ${title} on ${when}`;
    try {
      if (navigator.share) return await navigator.share({ title, text, url });
      await navigator.clipboard.writeText(`${text}\n${url}`);
      toast.success("Link copied. Paste it to your friends.");
    } catch (err) {
      // Closing the share sheet is not an error
      if ((err as Error).name !== "AbortError") window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank");
    }
  };

  return (
    <Button type="button" onClick={share} className={className}>
      <Share2 /> Share with friends
    </Button>
  );
}
