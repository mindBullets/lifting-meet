"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Radio } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
 * eleven controls competing with the grid all day to serve a decision made a
 * few times an event was the wrong trade. A closed select says where you are
 * and gets out of the way.
 *
 * Picking any of them changes *what you are looking at* — a view, held in the
 * URL, open to anyone. What is actually on the platform is meet state in the
 * database, because the projection screen has to agree with it, and only staff
 * move that, through "Make live".
 */

/** Red, so it is findable in a list without reading it. */
function LiveTag({ className }: { className?: string }) {
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-md bg-no px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase " +
        (className ?? "")
      }
    >
      <Radio className="size-3" aria-hidden />
      Live
    </span>
  );
}

function Field({
  label,
  value,
  onChange,
  children,
  width,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] font-semibold tracking-widest text-muted-foreground uppercase">
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className={width}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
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
        width="w-[68px]"
      >
        {state.platforms.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            <SelectItemText>{p.number}</SelectItemText>
            {/* Each platform runs its own flight, so more than one can be
                live at once. The tag belongs on every one that is. */}
            {p.currentFlightId && <LiveTag className="ml-1" />}
          </SelectItem>
        ))}
      </Field>

      <Field
        label="Flight"
        value={state.flightId ?? ""}
        onChange={(v) => go({ flight: v })}
        width="w-[76px]"
      >
        {flights.map((f) => (
          <SelectItem key={f.id} value={f.id}>
            <SelectItemText>{shortName(f.name)}</SelectItemText>
            {f.id === state.liveFlightId && <LiveTag className="ml-1" />}
          </SelectItem>
        ))}
      </Field>

      <Field
        label="Lift"
        value={state.currentLift}
        onChange={(v) => go({ lift: v })}
        width="w-[118px]"
      >
        {LIFTS.map((lift: LiftKey) => (
          <SelectItem key={lift} value={lift}>
            <SelectItemText>{LIFT_LABEL[lift]}</SelectItemText>
            {lift === state.liveLift && <LiveTag className="ml-1" />}
          </SelectItem>
        ))}
      </Field>

      {!viewingLive && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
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
