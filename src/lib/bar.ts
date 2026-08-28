/**
 * How to load the bar.
 *
 * Loaders work one side and mirror it, so the answer they need is a list of
 * plates for one side, heaviest first — which is also the order they go on.
 *
 * Weights are stored in whatever unit the meet is run in and are never
 * converted. A meet is announced, judged and recorded in one unit from start to
 * finish, and quietly reinterpreting a stored 140 as kilograms would turn a
 * lifter's total into a different number than the one the room heard.
 */

export type Units = "lb" | "kg";

type BarSpec = {
  bar: number;
  /** Heaviest first: both the greedy order and the loading order. */
  plates: number[];
};

const SPECS: Record<Units, BarSpec> = {
  lb: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5, 1.25] },
  // 20 kg is the men's bar. USAPL contests a 15 kg women's bar too, which will
  // need a per-lifter or per-flight choice before a sanctioned meet.
  kg: { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5, 0.25] },
};

export const barWeight = (units: Units) => SPECS[units].bar;

export type BarLoad = {
  /** What the bar should weigh. */
  target: number;
  units: Units;
  bar: number;
  /** Plates for one side, heaviest first. */
  perSide: number[];
  /** Weight on one side once those plates are on. */
  perSideWeight: number;
  /**
   * What the plates cannot make, in the meet's unit, counting both sides.
   * Non-zero means the declared weight is not loadable — worth saying out loud
   * rather than rounding silently, because the announced weight is judged.
   */
  remainder: number;
  /** True when the bar alone already meets or exceeds the target. */
  barOnly: boolean;
};

/**
 * Greedy is exact here rather than merely close: in both plate sets every plate
 * is a whole multiple of the one below it, so taking the heaviest that fits can
 * never strand a remainder a smaller-first pass would have avoided.
 */
export function loadBar(
  target: number | null,
  units: Units = "lb",
): BarLoad | null {
  if (target === null || !Number.isFinite(target) || target <= 0) return null;

  const { bar, plates } = SPECS[units];

  if (target <= bar) {
    return {
      target,
      units,
      bar,
      perSide: [],
      perSideWeight: 0,
      remainder: Math.max(0, bar - target),
      barOnly: true,
    };
  }

  let left = (target - bar) / 2;
  const perSide: number[] = [];

  for (const plate of plates) {
    while (left >= plate - 1e-9) {
      perSide.push(plate);
      left -= plate;
    }
  }

  return {
    target,
    units,
    bar,
    perSide,
    perSideWeight: perSide.reduce((sum, p) => sum + p, 0),
    // Doubled: the shortfall is on both sides.
    remainder: Math.round(left * 200) / 100,
    barOnly: false,
  };
}

/** Collapses repeats: [45,45,25] reads "45 × 2 · 25". */
export function describeSide(load: BarLoad): string {
  if (!load.perSide.length) return "bar only";
  const runs: { plate: number; count: number }[] = [];
  for (const p of load.perSide) {
    const last = runs[runs.length - 1];
    if (last && last.plate === p) last.count++;
    else runs.push({ plate: p, count: 1 });
  }
  return runs
    .map((r) => (r.count > 1 ? `${r.plate} × ${r.count}` : `${r.plate}`))
    .join(" · ");
}
