"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase";
import { useSession } from "@/hooks/use-session";

export type MeetRole = "anonymous" | "signed-in" | "staff";

/**
 * Whether the person at the keyboard may score this meet.
 *
 * Purely for telling them so. The database decides the real answer on every
 * write, and `apply_mutation` raises rather than quietly matching no rows — a
 * failed write must never look like a saved one.
 */
export function useMeetRole(meetId: string) {
  const { session, loading } = useSession();
  // Answered only from async callbacks, never synchronously inside the effect,
  // so a re-check shows the previous answer instead of flashing a blank bar.
  const [staff, setStaff] = useState({ known: false, isStaff: false });
  const [nonce, setNonce] = useState(0);

  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (loading) return;
    let active = true;

    void (async () => {
      if (!userId) {
        if (active) setStaff({ known: true, isStaff: false });
        return;
      }
      const { data } = await supabaseBrowser()
        .from("meet_staff")
        .select("role")
        .eq("meet_id", meetId)
        .eq("user_id", userId)
        .maybeSingle();
      if (active) setStaff({ known: true, isStaff: Boolean(data) });
    })();

    return () => {
      active = false;
    };
  }, [loading, userId, meetId, nonce]);

  /**
   * Take ownership of a meet nobody has claimed. The policy allows this only
   * while meet_staff holds no row for it, so the first scorekeeper to sign in
   * becomes the owner and everyone after is added by them.
   */
  const claim = useCallback(async (): Promise<string | null> => {
    if (!userId) return "Sign in first.";
    const { error } = await supabaseBrowser()
      .from("meet_staff")
      .insert({ meet_id: meetId, user_id: userId, role: "owner" });
    if (error) return error.message;
    setNonce((n) => n + 1);
    return null;
  }, [userId, meetId]);

  const role: MeetRole = !session
    ? "anonymous"
    : staff.isStaff
      ? "staff"
      : "signed-in";

  return { role, loading: loading || !staff.known, session, claim };
}
