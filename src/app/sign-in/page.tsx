"use client";

import { useState } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabaseBrowser } from "@/lib/supabase";

/**
 * Staff sign-in. A link in an email, no password to remember or reset in the
 * middle of a competition.
 *
 * The link returns with the session in the URL fragment and the browser client
 * picks it up on load (`detectSessionInUrl`), so there is no callback route to
 * keep in step with the redirect settings.
 */
export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const { error: authError } = await supabaseBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo:
          typeof window !== "undefined" ? window.location.origin : undefined,
      },
    });

    setBusy(false);
    if (authError) setError(authError.message);
    else setSent(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        Origin Competition Manager
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Staff sign in
      </h1>

      {sent ? (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-good-border bg-good-soft p-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
          <div>
            <p className="font-medium">Check {email}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Open the link on this device and you will land back on the meet,
              signed in.
            </p>
          </div>
        </div>
      ) : (
        <>
          <p className="mt-2 text-muted-foreground">
            Anyone can watch the meet without an account. Signing in is what
            allows scoring.
          </p>

          <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
            <Input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            <Button type="submit" disabled={busy || !email.trim()}>
              {busy ? "Sending…" : "Email me a link"}
            </Button>
          </form>

          {error && (
            <p className="mt-3 text-sm text-no" role="alert">
              {error}
            </p>
          )}
        </>
      )}

      <Link
        href="/"
        className="mt-8 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        ← Back to the meet
      </Link>
    </div>
  );
}
