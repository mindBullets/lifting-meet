import { Projection } from "@/components/meet/projection";
import { MeetLoadError, loadLiveMeet } from "@/lib/load-meet";
import type { LiftKey, MeetState } from "@/lib/meet";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Origin · Live standings",
};

/**
 * The spectator projection. Anyone can open it, on any device, with no account:
 * RLS lets the anon role read a live meet, and realtime keeps it current.
 */
export default async function LivePage({
  searchParams,
}: {
  searchParams: Promise<{ platform?: string; flight?: string; lift?: string }>;
}) {
  const { platform, flight, lift } = await searchParams;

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

  if (!initialState) {
    return (
      <div className="flex min-h-screen flex-1 flex-col items-center justify-center px-[4vw] text-center">
        <p className="text-[2vw] font-semibold">No meet is running</p>
        <p className="mt-[1.5vh] text-[1.4vw] text-muted-foreground">{detail}</p>
      </div>
    );
  }

  return <Projection initialState={initialState} />;
}
