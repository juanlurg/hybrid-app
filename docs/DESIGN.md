# Bloques — design spec

**Colour is the kind of day.** A screen stands on one field: saffron for
strength, blue for running, pink for mobility, green for rest, paper for
whatever is not a day. The field says what today is before a word is read, so
nothing else is boxed, tinted or shadowed. In dark the ground is near-black and
the kind of day survives only in figures, tabs and buttons.

**One thing at a time.** A screen answers one question, its answer is the
largest thing on it, and it has one main action. What is behind an answer —
why that weight, how it went last time, what else can be done with the day —
opens in a sheet from the thing itself, never from a menu of links.

**Plain words by default, the mechanism on demand.** A screen says what the
athlete does and what changed — "peso congelado", "sin hacer". Training
vocabulary the athlete already uses (RM, RIR, Z2, re-test) stays; the engine's
own words (motor, ola, bump, phase keys like F2) never reach a screen. One week
number per screen: the week of the phase.

## Themes

Light lives on the `k-*` classes, dark on `[data-theme="dark"]` over them.
`THEME_SCRIPT` (from `src/lib/theme.ts`, inlined at the top of the body)
resolves the athlete's preference against `prefers-color-scheme` and stamps
`data-theme` before the first paint, so the CSS only ever knows two themes.
`THEME_COLOR` there is the band's ink and must match `k-ink`. `ThemeToggle`
writes the override to `localStorage`; "sistema" removes the key.

Strength is saffron or, for who finds it loud, lilac: `StrengthColorToggle`
stamps `data-strength="lila"` the same way, per device, and `--strength-*` and
`--hue-strength` are all it swaps. Another choice has to stay apart from the
other three hues in both themes.

## Fields (defined in `src/app/globals.css`)

`Screen kind` puts `k-strength`, `k-run`, `k-mobility`, `k-rest` or `k-paper` on
the page; the shell reads it and dresses the tab bar the same. Inside, nothing
names a colour: every token means whatever the nearest field says.

| Token | Use |
|---|---|
| `bg-field` / `text-on` / `text-mut` | the ground, its ink, the second ink |
| `text-fig` | figures and titles that carry the kind of day — ink in light, the hue in dark |
| `bg-well` | a control or an inert fill |
| `bg-cta` / `text-on-cta` | the main action, and a chosen chip |
| `border-line` / `divide-line` | the hairline between rows |
| `text-alert` | a problem or something that cannot be undone |
| `bg-tab` / `text-on-tab` | a day drawn small: tabs, the pill of the warm-up |

`k-inverse` turns a stretch of the field inside out with the same tokens (the
runner's action panel, the rest clock); it goes on a child, never beside a
`k-<kind>`. `k-ink` is the band on top of every screen; `k-sheet` the paper of
a sheet. On paper, a kind of day is a mark in its hue: `accentFor(group)`, or
`bg-strength` / `bg-run` / `bg-mobility` / `bg-rest`. State is shape, not
colour: done is solid with a check, partial is half, missed or skipped is an
outline. Under a date (`SeasonCalendar`) partial is the hue at 40 %, so the
number reads, and missed is dashed with a cross. Text holds 4.5:1 on every field in both themes.

## Type

Gabarito, 400–900. Weight and size carry the hierarchy; no eyebrows, no
uppercase, no tracking. Sizes are tokens, and nothing is under 13px.

| Class | Size | Role |
|---|---|---|
| `text-title` | 60 | the name of a day (`Title`) |
| `text-figure` | 46 | a basic's weight in a list |
| `text-head` | 34 | a section (`Section`) |
| `text-lead` | 26 | a basic's name, a screen's name in its band |
| `text-name` | 19 | a row |
| `text-note` | 16 | the line under it, prose |
| `text-small` | 14 | captions, axis labels |

A screen whose answer is one number — the weight in the runner, the minutes of a
run, a dose of mobility — sizes it to its box with `fitFontSize` (`GiantFigure`).
Put `num` on anything numeric.

## Layout idioms

- **Page**: `Screen`, then `DayBand` (a day) or `TopBar` (anything else), then
  `column` — 22px gutters, 600px at most, centred in its field on a desktop.
  The document scrolls; the band, the action and the tab bar stay. A screen
  without an `ActionBar` ends in `above-nav`.
- **Band**: ink, on every screen, so the status bar always matches. Over a day
  it holds the week and its seven tabs; a tab says what the day holds (`A`,
  `55′`) and how it stands. Days change by tapping them, never by swiping.
- **Rows**: `List` + `Row`, hairlines and no boxes. A row that opens something
  has a chevron and is the target whole; a row with a control has no chevron.
  An exercise of the day has none either: its weight needs the width.
- **Action**: `ActionBar` with one `Cta`, 64px, and at most one `quiet` beside
  it. Everything else is a `Row` or `linkClass()`.
- **Sheet**: a native dialog (`Sheet`, `SheetButton` from a server page) for
  what is behind a thing. `Toast` says what just happened and carries its undo;
  a confirmation is only for what cannot be undone.
- **Note**: at most one per screen, ruled above and below.
- **Radii**: `sm` 10, `md` 14 (tabs, chips, keys), `lg` 16 (inputs), `xl` 22
  (the action), `2xl` 30 (panels, sheets). No shadows, no gradients.
- **Touch**: 44px at least, 48px where it repeats mid-set.
- **Language**: Spanish, sentence case, decimal comma (`formatWeight`).

## Copy voice

Direct, second person, no exclamation marks, no emoji. State the mechanism, not
the encouragement: *"Se repite 127,5 kg en la próxima sesión. Otro fallo y la RM
baja un 5 %."* — never *"¡Buen trabajo!"*. A line that restates its label, or
explains the app instead of the training, goes.

## Screen inventory

Three destinations — **Hoy** (what I do now) · **Temporada** (how it goes and
what is coming) · **Tú** (my numbers, my gym, my data). Every other screen
belongs to one of them and keeps that tab lit (`PRIMARY.owns` in
`app-shell.tsx`). A day looks the same wherever it is opened: "/" is
`DayScreen` for today and `/dia/[fecha]` for any other.

| Route | Tab | Screen |
|---|---|---|
| `/`, `/dia/[fecha]` | Hoy | The day on its field. Strength: warm-up, basics large, the rest a line each, supersets tied by a bar. Run: minutes, the effort drawn, its blocks. "Cambiar" skips it, adds something else or opens the plan |
| `/semana` | Hoy | The week unfolded out of the band: seven bands, ‹ › between weeks, "Cambiar la semana" |
| `/movilidad` | Hoy | The mobility block, guided or as a list; `?activacion=1` is the 5′ before the bar |
| `/extra/[fecha]` | Hoy | A session outside the plan — what it was, minutes, pulse, RPE, note; edit or delete |
| `/sesion/[id]` | — | The runner. Set: the weight giant, its plates, − / + on the reps "Hecho" logs, and always what comes next ("Luego", or "Seguido" without rest) and the exercise after ("Después"). Rest: the clock, the RIR question, the next set. Never both. Under 700px of height the next exercise keeps its name and drops its detail. Left with nothing logged, the day goes back to planned; `?corregir=1` opens a closed session on its list; one whose plan is gone can only be closed |
| `/sesion/[id]/resumen` | — | What was lifted, what changes next time and, on a re-test week, the RM that comes out |
| `/temporada` | Temporada | Weeks to the race, the season as a calendar (‹ › between months, a date opens its day), the phases, strength, running, the last sessions, the next season |
| `/temporada/sesiones` | Temporada | The whole log |
| `/editor?fase=` | Temporada | The week of a phase: the arrows of two days swap them, a strength day opens its exercises (`&sesion=`), the coach's proposals. `&desde=temporada` sends back there |
| `/generar` | Temporada | AI program builder — brief in, preview (`?plan=`), explicit activation |
| `/tu` | Tú | RMs, then the menu below |
| `/tu/copia`, `/gimnasio`, `/pantalla`, `/carrera`, `/pesos`, `/cuenta` | Tú | One short screen each: the backup, equipment, session and theme, pulse and watch, how weights are worked out and every change to them, the account |

Older addresses (`/progreso`, `/programa`, `/motor`, `/ajustes`, `/fuerza`,
`/carrera`) redirect from `next.config.ts`. `scripts/walkthrough.ts` holds each
screen to a density budget — controls and words in the first viewport. A change
that adds to a screen takes something away or raises its budget in the same
diff.

Technique GIFs (`gifFor(slug)` in `catalog.ts`, files in `public/ejercicios/`)
come from hasaneyldrm/exercises-dataset; the media is © Gym visual, kept at
180×180 and credited wherever it opens. The repo must stay private.

Session notifications are client-side only: one tray card per session
(`tag`), the rest line carries an absolute end time so a frozen tab still
tells the truth; no push server, no background countdown, iOS only as an
installed PWA.

Runs reach the watch through intervals.icu, which forwards its calendar to
Garmin. `plannedRuns` writes the next 7 days as its workout text and
`syncWatch` mirrors them: after a plan edit or a skip (`queueWatchSync`), and
daily from `/api/watch`. It touches only events it marked (`bloques-`), sends
only what changed, and names them in plain letters and digits — with "·" and
"'" in a name a Garmin offered no workout at all. Pulse targets are scaled to
the LTHR intervals.icu holds, so the watch shows the app's bpm. Work by feel
carries none, except on a Huawei account: that watch drops a step without a
target, so it gets a range too wide to warn. The key lives in `watch_links`,
outside the profile and the export.

They come back when the app opens: `/api/watch/runs` hands the client the
recorded runs of the last 7 days that fall on a planned one still without
figures, and it queues them as the same `run_log` "Marcar hecha" writes.
A run with figures or a skipped day is never touched.

Where `watch_links.run_detail` is on, the same read brings each logged run of
the last 35 days its time in zone and laps (`run_logs.watch`), max pulse and,
on a long run, the drift nobody typed — computed from the samples
(`driftFromSamples`, minus the first 10 minutes), since intervals.icu only has it with power. `pairRuns` finds the activity by its
figures, not its date, so a run moved inside its week gets them too. It
travels as a `run_detail` op; `get_sessions` is what shows it.

## Non-negotiables

1. **Only the engine invents weights.** UI reads `ResolvedExercise.weightKg`.
   Never compute a load in a component. The athlete may still log a
   different one: the runner's stepper moves it with `nextLoadableWeight()`
   and the load travels with the set (`set_logs.weight_kg`), so the
   regression holds at the weight actually missed — and only a clean
   session at (or above) the held weight releases the hold. An accessory's
   prescription follows the bar: closing a session leaves `fixed_weight_kg`
   at the load of its last set, plus the double-progression jump when every
   set earned it at that load (`doubleProgression`); a one-number range
   only jumps with a noted RIR. By-feel work remembers kilos the same way
   and never progresses them.
2. **Only the basics move the engine.** A strength day has one or two —
   the leg lift and, where the day presses heavy, the torso one — never two
   on the same lift (`program_exercises_one_primary_per_lift`). `/api/sync`
   folds each on its own lift; `day.primary` is the first. Accessories never
   trigger a regression — say so in the UI where it matters.
3. **The AI proposes, the athlete disposes.** Changes are a diff to tick.
   The AI never edits `lifts`. It picks exercises from the catalogue by
   slug — it never invents a name. Both coaches, Gemini in Editor and a Claude
   chat through `/api/mcp`, only ever write a pending `ai_proposals` row;
   `applyProposal` is the one path into the plan.
4. **Every engine action is undoable and logged** in `engine_events`.
5. **The calendar rules.** The plan lives on dates; a missed day is lost
   once its week ends — inside the current week any day can be trained
   early or late from `/dia/[fecha]`, and the session fulfils its plan
   day (`scheduled_on`; the real timing lives in `started_at`/`completed_at`).
   Training before the season starts files under the real date and marks
   no plan day. Moving the season is a bulk shift (`shift_program`,
   Temporada → Mover el plan de fecha): phases move together, logged sessions keep
   their real dates, the race does not move. What sits outside that
   contract is never owed: a session outside the plan is a `sessions` row
   with no slot (`/extra/[fecha]`, type `cross` for aerobic work that is
   not running), and an optional slot (`program_slots.optional`, the
   coach's `add_session`) is suggested — neither can be missed, and
   adherence counts neither.
6. **The engine speaks phase-local weeks.** Every phase starts at wave[0]
   with its own progression (`program_phases.progression_mode`): F2 waves,
   F3/F4 hold a fixed %RM. A wave step can carry the basic's rep range
   (`wave_reps`, read through `repRangeFor`): F2's 85 % week is 4×3-4, so
   a 4 there is not a miss. Never feed `absoluteWeek` to the engine.
   A phase can name the week it re-tests RMs (`retest_week`): the basic's
   last set is worked up to 1 in reserve, `retestRm` reads the RM off the
   sets whose RIR was noted, and the athlete takes it or leaves it
   (`recordMeasurement`, an `rm_retest` event) — it is never applied by
   itself.
7. **One write path for the session.** The runner writes to the local
   queue (IndexedDB) and `/api/sync` replays the engine idempotently
   (`engine_events.dedup_key`). No per-set server actions — ever again.
   Correcting a closed session rewrites its sets: a freeze or an RM that
   came after it stands, and a set stays with the exercise it was lifted with.
8. **The export is the backup.** Free tier, no snapshots: the JSON from
   Tú → Copia de seguridad is the only copy of the only irreplaceable thing.
   `scripts/restore.ts` replays it into a fresh project (catalogue ids
   re-linked by slug); that screen shows the age of the last copy, and Tú
   carries a dot past 14 days; a daily `vercel.json` cron pings `/api/keepalive` so
   the free project never pauses for inactivity (holidays, layoffs).
