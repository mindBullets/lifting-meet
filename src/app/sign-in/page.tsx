"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabaseBrowser } from "@/lib/supabase";

/**
 * Staff sign-in, password first.
 *
 * A magic link would make signing in depend on email arriving, over the gym's
 * wifi, at the moment someone needs to start scoring — a new way for the tool
 * to fail in front of a room, which is the failure this whole project exists to
 * remove. A password the staff already know works with no inbox and no
 * delivery delay. The emailed link stays as a fallback for a forgotten one.
 *
 * Accounts are created by the owner in the Supabase dashboard rather than here.
 * Open sign-up would let a stranger claim an unclaimed meet.
 */
export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkSent, setLinkSent] = useState(false);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const { error: authError } = await supabaseBrowser().auth.signInWithPassword(
      { email: email.trim(), password },
    );

    setBusy(false);
    if (authError) {
      setError(authError.message);
      return;
    }
    router.push("/");
    router.refresh();
  }

  async function emailLink() {
    if (!email.trim()) {
      setError("Enter your email first.");
      return;
    }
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
    else setLinkSent(true);
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-16">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        Origin Competition Manager
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        Staff sign in
      </h1>
      <p className="mt-2 text-muted-foreground">
        Anyone can watch the meet without an account. Signing in is what allows
        scoring.
      </p>

      <form onSubmit={signIn} className="mt-6 flex flex-col gap-3">
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />

        <label htmlFor="password" className="mt-1 text-sm font-medium">
          Password
        </label>
        <Input
          id="password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <Button type="submit" disabled={busy || !email.trim() || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      {error && (
        <p className="mt-3 text-sm text-no" role="alert">
          {error}
        </p>
      )}

      {linkSent ? (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-good-border bg-good-soft p-4">
          <MailCheck className="mt-0.5 size-5 shrink-0 text-good" aria-hidden />
          <div>
            <p className="font-medium">Check {email}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Open the link on this device to sign in without a password.
            </p>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={emailLink}
          disabled={busy}
          className="mt-5 self-start text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground disabled:opacity-50"
        >
          Forgot it? Email me a sign-in link instead
        </button>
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
