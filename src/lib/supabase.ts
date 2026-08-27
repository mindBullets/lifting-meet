import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// Generated from the live schema by `supabase gen types typescript`. Typing the
// clients with it means a renamed column or a wrong RPC argument is a build
// error rather than a 404 discovered mid-meet.
export type Db = SupabaseClient<Database>;

/**
 * Two clients, because they answer to different people.
 *
 * The server reads as `anon`: a live meet is public, which is exactly what lets
 * the projection screen work with no account. The browser client carries the
 * scorekeeper's session, and every write goes through it — the anon role can
 * read the meet and change nothing.
 *
 * The anon key is public by design; it ships in the bundle. Row level security,
 * not secrecy, is what decides who may write.
 */

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local, and in the Vercel " +
        "project for every environment you deploy to.",
    );
  }
  return { url, anonKey };
}

/** Read-only, sessionless. Used by the server component that renders the meet. */
export function supabaseServer(): Db {
  const { url, anonKey } = config();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let browserClient: Db | null = null;

/**
 * One instance for the tab's lifetime, so the session, the token refresh timer
 * and the realtime socket are not duplicated on every render.
 */
export function supabaseBrowser(): Db {
  if (browserClient) return browserClient;
  const { url, anonKey } = config();
  browserClient = createClient<Database>(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      // The magic link comes back with the session in the URL fragment; this is
      // what picks it up without a dedicated callback route.
      detectSessionInUrl: true,
    },
  });
  return browserClient;
}
