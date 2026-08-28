"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Radio } from "lucide-react";
import { cn } from "@/lib/utils";
import { supabaseBrowser } from "@/lib/supabase";
import {
  type LiftKey,
  type MeetState,
  LIFTS,
  LIFT_LABEL,
  flightsOnPlatform,
  isViewingLive,
  shortName,
} from "@/lib/meet";

/**
 * Where you are in the meet: platform, flight, lift.
 *
 * Dropdowns rather than pills. Switching is rare and staff-only in practice, so
 * eleven controls compete with the grid for attention all day to serve a
 * decision made a few times an event. A closed select says where you are and
 * gets out of the way.
 *
 * Picking any of them changes *what you are looking at* — a view, held in the
 * URL, open to anyone. What is actually on the platform is meet state in the
 * database, because the projection screen has to agree with it, and only staff
 * move that, through "Make live".
 */

function Field({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-1.5">
      <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-border bg-card px-2 py-1 text-sm focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {children}
      </select>
    </label>
  );
}

function LiveTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-no px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
      <Radio className="size-3" aria-hidden />
      Live
    </span>
  );
}

export function FlightBar({
  state,
  canScore,
  onChanged,
}: {
  state: MeetState;
  canScore: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const flights = flightsOnPlatform(state);
  const viewingLive = isViewingLive(state);

  const go = (next: Partial<Record<"platform" | "flight" | "lift", string>>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) q.set(k, v);
    // A bare "?a=b" does not navigate here — the push needs the path with it.
    router.push(`${pathname}?${q.toString()}`);
  };

  /** Promote what you are viewing to what is running. Staff only. */
  async function makeLive() {
    if (!state.platformId) return;
    setBusy(true);
    setError(null);
    const { error: rpcError } = await supabaseBrowser().rpc(
      "set_platform_focus",
      {
        p_platform_id: state.platformId,
        p_flight_id: state.flightId ?? undefined,
        p_lift: state.currentLift,
      },
    );
    setBusy(false);
    if (rpcError) setError(rpcError.message);
    else onChanged();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Field
        label="Platform"
        value={state.platformId ?? ""}
        onChange={(v) => go({ platform: v })}
      >
        {state.platforms.map((p) => (
          <option key={p.id} value={p.id}>
            {p.number}
          </option>
        ))}
      </Field>

      <Field
        label="Flight"
        value={state.flightId ?? ""}
        onChange={(v) => go({ flight: v })}
      >
        {flights.length === 0 && <option value="">None</option>}
        {flights.map((f) => (
          <option key={f.id} value={f.id}>
            {shortName(f.name)}
          </option>
        ))}
      </Field>

      {/* Exact complement of the notice below: either this is what is on the
          platform, or it says so. Never both, never neither. */}
      {viewingLive && <LiveTag />}

      <Field
        label="Lift"
        value={state.currentLift}
        onChange={(v) => go({ lift: v })}
      >
        {LIFTS.map((lift: LiftKey) => (
          <option key={lift} value={lift}>
            {LIFT_LABEL[lift]}
          </option>
        ))}
      </Field>

      {!viewingLive && (
        <div className="flex items-center gap-2">
          <span className={cn("text-xs text-muted-foreground")}>
            Not what is on the platform
          </span>
          {canScore && (
            <button
              type="button"
              onClick={() => void makeLive()}
              disabled={busy}
              className="rounded-full border border-good-border bg-good-soft px-2.5 py-1 text-xs font-medium text-good hover:opacity-80 disabled:opacity-50"
            >
              {busy ? "Setting…" : "Make live"}
            </button>
          )}
        </div>
      )}

      {error && (
        <span className="text-xs text-no" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
