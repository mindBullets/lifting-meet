"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabaseBrowser } from "@/lib/supabase";

export type SessionState = {
  session: Session | null;
  /** True until the first answer arrives, so the UI can avoid flashing. */
  loading: boolean;
};

/**
 * The signed-in scorekeeper, if any.
 *
 * Client-side only by design. The meet itself is public to read, so the server
 * renders it as `anon` and never needs a session; a session only decides
 * whether writes are allowed, and every write leaves from the browser.
 */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({
    session: null,
    loading: true,
  });

  useEffect(() => {
    const supabase = supabaseBrowser();
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (active) setState({ session: data.session, loading: false });
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ session, loading: false });
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return state;
}
