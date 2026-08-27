"use client";

import Link from "next/link";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";

const KEYS: { keys: string[]; label: string }[] = [
  { keys: ["↑", "↓"], label: "move" },
  { keys: ["G"], label: "good lift" },
  { keys: ["N"], label: "no lift" },
  { keys: ["W"], label: "weight" },
  { keys: ["Z"], label: "undo" },
  { keys: ["↵"], label: "jump to now" },
];

/**
 * Fixed along the bottom. The `dark` class flips the shadcn tokens inside it, so
 * the bar reads as a dark command strip whatever the page theme is.
 */
export function CommandBar({
  message,
  onReset,
}: {
  message: string | null;
  onReset: () => void;
}) {
  return (
    <div className="dark fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background text-foreground">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-2.5">
        {KEYS.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <KbdGroup>
              {item.keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </KbdGroup>
            <span className="text-xs text-muted-foreground">{item.label}</span>
          </span>
        ))}

        <span
          role="status"
          aria-live="polite"
          className="ml-auto min-h-4 text-xs text-muted-foreground"
        >
          {message}
        </span>

        <Link
          href="/"
          className="text-xs text-muted-foreground hover:text-foreground hover:underline"
        >
          Hub
        </Link>
        <Button
          variant="ghost"
          size="xs"
          onClick={onReset}
          className="text-muted-foreground"
        >
          <RotateCcw aria-hidden />
          Reset
        </Button>
      </div>
    </div>
  );
}
