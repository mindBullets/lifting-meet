import Link from "next/link";
import { CheckIn } from "@/components/meet/check-in";
import { MeetLoadError, loadLiveMeet } from "@/lib/load-meet";
import type { MeetState } from "@/lib/meet";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Origin · Check-in",
};

export default async function CheckInPage() {
  let initialState: MeetState | null = null;
  let detail = "";

  try {
    initialState = await loadLiveMeet();
  } catch (error) {
    detail =
      error instanceof MeetLoadError
        ? error.message
        : "The database did not answer.";
  }

  if (!initialState) {
    return (
      <div className="mx-auto w-full max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold tracking-tight">
          No meet to check into
        </h1>
        <p className="mt-3 text-muted-foreground">{detail}</p>
        <Link
          href="/"
          className="mt-6 inline-block text-sm underline underline-offset-4"
        >
          Back to the meet
        </Link>
      </div>
    );
  }

  return (
    <CheckIn initialState={initialState} flightId={initialState.flightId} />
  );
}
