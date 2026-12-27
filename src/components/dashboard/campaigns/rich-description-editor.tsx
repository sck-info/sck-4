"use client";

import { useEffect, useRef, useState } from "react";
import { Bold, Italic, Underline, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

// Rich description editor using contentEditable (same behaviour as before).
export function RichDescriptionEditor({
  value,
  onChange,
  placeholder,
  showPlaceholder,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  showPlaceholder?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState({ bold: false, italic: false, underline: false });

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== value) {
      ref.current.innerHTML = value;
    }
  }, [value]);

  const checkActive = () => {
    if (typeof document === "undefined") return;
    setActive({
      bold: document.queryCommandState("bold"),
      italic: document.queryCommandState("italic"),
      underline: document.queryCommandState("underline"),
    });
  };

  const command = (cmd: string) => {
    ref.current?.focus();
    if (typeof document === "undefined") return;
    document.execCommand(cmd, false);
    onChange(ref.current?.innerHTML ?? "");
    checkActive();
  };

  const tools = [
    { cmd: "bold", label: "Bold", icon: Bold, on: active.bold },
    { cmd: "italic", label: "Italic", icon: Italic, on: active.italic },
    { cmd: "underline", label: "Underline", icon: Underline, on: active.underline },
  ];

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-input bg-background shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30",
        className,
      )}
    >
      <div className="flex items-center gap-0.5 border-b bg-muted/60 p-1">
        {tools.map(({ cmd, label, icon: Icon, on }) => (
          <Button
            key={cmd}
            type="button"
            size="icon-sm"
            variant={on ? "default" : "ghost"}
            aria-label={label}
            aria-pressed={on}
            title={label}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => command(cmd)}
          >
            <Icon />
          </Button>
        ))}
        <Separator orientation="vertical" className="mx-1 h-5" />
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="Bulleted list"
          title="Bulleted list"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => command("insertUnorderedList")}
        >
          <List />
        </Button>
      </div>
      <div
        ref={ref}
        contentEditable
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder}
        data-placeholder={showPlaceholder && !value.replace(/<br\s*\/?>/g, "") ? placeholder : undefined}
        onInput={() => onChange(ref.current?.innerHTML ?? "")}
        onKeyUp={checkActive}
        onMouseUp={checkActive}
        onFocus={checkActive}
        className="admin-scroll max-h-64 min-h-28 overflow-y-auto px-3 py-2 text-sm outline-none [&_ul]:list-disc [&_ul]:pl-5 data-[placeholder]:before:pointer-events-none data-[placeholder]:before:float-left data-[placeholder]:before:h-0 data-[placeholder]:before:text-muted-foreground data-[placeholder]:before:content-[attr(data-placeholder)]"
      />
    </div>
  );
}
