import Link from "next/link";
import { CommandCenter } from "@/components/meet/command-center";
import { MeetLoadError, loadLiveMeet } from "@/lib/load-meet";
import type { LiftKey, MeetState } from "@/lib/meet";

// A meet in progress is never static. Without this the route would be
// prerendered at build time and every scorekeeper would open a snapshot of
// whatever the database held the day it was deployed.
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  // A scorekeeper works one platform at a time; which one is a view choice, so
  // it lives in the URL rather than in the database.
  searchParams: Promise<{ platform?: string; flight?: string; lift?: string }>;
}) {
  const { platform, flight, lift } = await searchParams;

  // Only the read is guarded. Building the JSX inside the try would also
  // swallow render errors, which belong to an error boundary, not to us.
  let initialState: MeetState | null = null;
  let detail = "";

  try {
    initialState = await loadLiveMeet({
      platformId: platform,
      flightId: flight,
      lift: lift as LiftKey | undefined,
    });
  } catch (error) {
    detail =
      error instanceof MeetLoadError
        ? error.message
        : "The database did not answer.";
  }

  if (!initialState) return <MeetUnavailable detail={detail} />;
  return <CommandCenter initialState={initialState} />;
}

/**
 * Competition day has no room for a stack trace. Say what is wrong, and leave
 * the archived prototypes one click away — they run entirely in the browser, so
 * they still work when the database is the thing that is down.
 */
function MeetUnavailable({ detail }: { detail: string }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-6 py-16">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
        Origin Competition Manager
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">
        No meet to show
      </h1>
      <p className="mt-3 text-muted-foreground">{detail}</p>
      <div className="mt-6 flex flex-wrap gap-4 text-sm">
        <Link href="/" className="font-medium underline underline-offset-4">
          Try again
        </Link>
        <Link
          href="/archive"
          className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          Archived versions
        </Link>
      </div>
    </div>
  );
}
