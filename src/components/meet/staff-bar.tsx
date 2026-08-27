"use client";

import { useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabaseBrowser } from "@/lib/supabase";
import { useMeetRole } from "@/hooks/use-meet-role";

/**
 * Says plainly whether this browser can score, because the alternative is a
 * scorekeeper tapping GOOD LIFT for ten minutes before discovering none of it
 * was ever allowed to save.
 */
export function StaffBar({ meetId }: { meetId: string }) {
  const { role, loading, session, claim } = useMeetRole(meetId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) return null;

  if (role === "anonymous") {
    return (
      <Link
        href="/sign-in"
        className="rounded-full border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
      >
        Sign in to score
      </Link>
    );
  }

  if (role === "signed-in") {
    return (
      <div className="flex items-center gap-2">
        <Button
          size="xs"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(await claim());
            setBusy(false);
          }}
          title="Nobody is running this meet yet. Taking it makes you its owner."
        >
          {busy ? "Claiming…" : "Claim this meet"}
        </Button>
        {error && (
          <span className="max-w-[16rem] truncate text-xs text-no" title={error}>
            {error}
          </span>
        )}
      </div>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="hidden max-w-[12rem] truncate sm:inline">
        {session?.user.email}
      </span>
      <Button
        size="xs"
        variant="ghost"
        className="text-muted-foreground"
        onClick={() => void supabaseBrowser().auth.signOut()}
        title="Sign out"
      >
        <LogOut aria-hidden />
      </Button>
    </span>
  );
}
