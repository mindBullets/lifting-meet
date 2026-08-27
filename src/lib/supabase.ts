import { createClient } from "@supabase/supabase-js";

/**
 * One anon-key client, used from the server and the browser alike.
 *
 * The anon key is public by design — it ships in the bundle. What it can reach
 * is decided by row level security, not by keeping the key secret: a live meet
 * is readable by anyone, and every write is gated on meet_staff. That is why
 * the spectator screen needs no account.
 *
 * Built lazily rather than at module scope so a missing variable surfaces as a
 * clear error at request time instead of failing the production build.
 */
export function supabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and " +
        "NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local, and in the Vercel " +
        "project for every environment you deploy to.",
    );
  }

  return createClient(url, anonKey, {
    // No sign-in yet. When staff auth lands this becomes a per-request client
    // so a scorekeeper's session, not the anon role, carries the write.
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
