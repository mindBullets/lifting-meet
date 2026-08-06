# Origin Competition Manager · A/B first pass

Attempt logging for powerlifting meets at Origin Strength & Conditioning, replacing
the scoring spreadsheet on competition day. Two approaches to the same core screen
are built as two routes so they can be tested against each other with real users.

| Route | Approach | Idea |
| --- | --- | --- |
| `/` | Moderator hub | Links to both versions, shows whether each is still at seed, resets both between sessions, lists B's keys. |
| `/a` | Command center | The whole flight leads. Full-width attempt grid, right rail for the platform, division standings, and up next. |
| `/b` | Ledger with inline detail | Spreadsheet muscle memory. Dense row per lifter across all three lifts, with the platform pane opening inline under whoever is up now. Keyboard first. |

## Running it

```bash
npm install
npm run dev
```

Next.js App Router, TypeScript, Tailwind v4, shadcn/ui, TanStack Table v9. No
backend: each route keeps its own state in `localStorage` (`origin-meet:a`,
`origin-meet:b`), so a refresh survives and the two versions never contaminate
each other. Every route has a reset-to-seed control, and the hub can reset both.

## Version B keys

Always live, no click required first.

| Key | Action |
| --- | --- |
| `↑` `↓` | Move the active row |
| `G` | Log a good lift |
| `N` | Log a no lift |
| `W` | Change the active row's pending weight |
| `Z` | Undo the last result |
| `↵` | Jump back to the platform row |

## Meet logic

All of it lives in `src/lib/meet.ts` and is shared by both routes, so the two
versions can only differ in presentation.

- **Lifting order.** Every pending attempt in the current lift that has a declared
  weight, lightest first. Ties break by attempt number, then by lower bodyweight.
  An attempt with no declared weight is not in the running.
- **Logging** records a result; up-now advances by itself because the order is
  derived, not stored.
- **Best and total.** Best per lift is the heaviest good attempt; total is the sum
  of bests. Standings rank by total within a division, tie to the lower bodyweight.
- **Undo** reverses the most recent result and returns the attempt to the queue.

### One change from the handoff

The handoff's seed and its ordering rule disagreed. Sorting the seed as written
puts Lena Brooks (155) and Alex Wu (185) ahead of Dana Reyes, and puts Priya Nair
(230) between Dana's 225 and Maya Kim's 235 — so neither "Dana on the platform"
nor "Maya surfaces next" could hold. Three seed edits fix it without touching the
rule:

- Alex Wu misses the repeat at 185 and has not declared a third attempt
- Lena Brooks has not declared a third attempt
- Priya Nair jumps to 240 after missing 230

Queue from seed: **Dana 225 → Maya 235 → Priya 240 → Jorge 345 → Sam 365 → Omar 425.**
Two lifters sitting in an undeclared state is also a realistic thing to test against.

## Not in this pass

Registration and weigh-in, bench and deadlift flows beyond the empty columns, the
spectator projection view, real Google Drive backup (the "Backed up" chip is a
visual placeholder — nothing is sent anywhere), auth, and styling polish beyond
these layouts. Session 3's research decides which approach wins.
