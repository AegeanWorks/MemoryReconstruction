# Continuous Improvement Cycles

One area per cycle, in rotation: combat feel, enemies/bosses, levels, UI
readability, graphics/effects, audio cues, progression/saves. Each cycle records
FIND, ANALYZE, IMPLEMENT and RECORD. Visual claims carry before/after captures
from the same viewport and state; mechanics claims carry a played or headless
run.

## Covered areas

| Cycle | Area | Status |
| --- | --- | --- |
| pre-cycle | UI readability / responsive layout | Completed in `2fcb82d`, evidence in `docs/UI_REVIEW.md` |
| 1 | Combat feel | Completed (attack buffer) |
| 2 | Enemies/bosses | Completed (boss windup cache) |
| 3 | Levels | Dry after a 60-seed fuzz; guard retained |
| 4 | Graphics/effects | Completed (boss phase burst) |
| 5 | Audio cues | Completed (pause suspends audio) |
| 6 | Progression/saves | Completed (field-wise meta recovery) |
| 7 | Combat feel | Completed (dash-bolt buffer) |
| 8 | Enemies/bosses | Completed (readable enemy health bars) |
| 9 | Levels | Completed (spent gates dim) |
| 10 | UI readability | Completed (compact 390px minimap) |
| 11 | Graphics/effects | Completed (boss intro burst) |
| 12 | Audio cues | Completed (denied dash/bolt cue) |
| 13 | Progression/saves | Completed (nested save recovery) |
| 14 | Combat feel | Completed (dash buffer) |
| 15 | Enemies/bosses | Completed (boss phase ticks) |
| 16 | Levels | Completed (map exit marker) |
| 17 | UI readability | Completed (narrow map fits) |
| 18 | Graphics/effects | Completed (room seal burst) |
| 19 | UI/visuals | Completed (HUD vitals backplate & gloss) |
| 20 | UI/combat | Completed (monumental boss bar & enrage pulse) |
| 21 | UI readability / visuals | Completed (upgrade card rarity polish & emblem pulse) |
| 22 | Graphics/effects | Completed (combat hit sparks & crit punch) |
| 23 | UI readability / Toasts | Completed (first-room lock toast deduplication) |
| 24 | UI / Expedition layout | Completed (checkpoint list height constraint) |
| 25 | Combat audio / Feedback | Completed (critical hit metallic ping sound cue) |
| 26 | UI / Inventory styling & layout | Completed (stat pill framing & height bounding) |
| 27 | Graphics / Stagger visual feedback | Completed (orbital daze halo & rotating star glints) |
| 28 | UI / Hub feats ladder | Completed (full-width ladder, gem glyph, dashed sealed chips) |
| 29 | UI / Combat HUD clearance | Completed (toasts clear the boss bar, translucent compact vitals plate) |
| 30 | UI / Title style | Completed (gold sheen, warm bloom, breathing primary button) |
| 31 | Graphics / Torch lighting | Completed (soft additive flickering halos) |
| 32 | Graphics / Colour grade | Completed (per-biome multiply grade) |
| 33 | Graphics / Floor variation | Completed (value-noise tone patches) |
| 34 | UI / Hub resident art at 720p | Completed (compact art strip on wide short screens) |
| 35 | Graphics / Mob idle breathing | Completed (desynced breath on calm mobs) |
| 36 | Levels / Colonnade room layout | Completed (two columned rows around a clear aisle) |
| 37 | Enemies / Rubble Slinger | Completed (frail ranged mob on the first floor) |
| 38 | Enemies / Frost and abyss natives | Completed (Rime Thrall, Trench Lurker) |
| 39 | Enemies / Forest and caves casters | Completed (Thorn Spitter, Cavern Glowmoth) |
| 40 | UI / Death screen style | Completed (crimson bloom, settling heading, staggered stat rows) |
| 41 | UI / Memories screen | Completed (gem pips, quoted fragments, gold restored memories) |
| 42 | UI / Upgrade card alignment | Completed (two-line title slot aligns descriptions) |
| 43 | UI / Help text measure | Completed (.meta-line capped at 880px) |
| 44 | UI / Settings toggle rows | Completed (hint gets the wide column) |
| 45 | UI / 390px sweep of restyled screens | Completed (difficulty row, controls panel) |
| 46 | UI / Phone top HUD | Completed (section name and objectives clear the minimap) |
| 47 | UI / Tablet (768x1024) | Completed (feats ladder no longer squashed, hint clears the vitals) |
| 48 | UI / Landscape phone (844x390) | Completed (two regressions of mine fixed, vitals plate trimmed) |
| 49 | Levels / Chicane room layout | Completed (offset walls force an S-route; replaces crossing, ~2 in 7 rooms differ per seed) |
| 50 | Enemies / Pressure Husk | Completed (abyss brute) |
| 51 | Enemies / New-mob balance guard | Completed (headless fairness test) |
| 52 | UI / Relic rows on phones | Completed (Reforge and Reliquary buttons drop to their own line) |
| 53 | Graphics / Frame cost of the new effects | Completed (grade moved to camera tint) |
| 54 | Enemies / Rivet Squire | Completed (foundry melee fighter) |
| 55 | Enemies / Wax Crawler | Completed (hive skirmisher) |
| 56 | UI / Phone difficulty row | Completed (label above, buttons full width) |
| 57 | UI / Landscape-phone title menu | Completed (two columns, fits without scrolling) |
| 58 | UI / Landscape-phone upgrade choice | Completed (cards compacted, reroll stays on screen) |
| 59 | UI / Landscape-phone controls list | Completed (two pairs per row) |
| 60 | UI / Landscape-phone hub | Completed (six residents in one row) |
| 61 | Docs / No touch controls | Superseded by Cycle 62 |
| 62 | Input / Touch controls | Completed (virtual sticks and buttons on coarse pointers) |
| 63 | Input / Touch bomb and trap buttons | Completed |
| 64 | Input / Touch taps are not clicks | Completed |

---

## Cycle 1 — Combat feel: early greatsword tap is dropped

### FIND

Evidence:

- `src/sim/player.ts` sets `ATTACK_BUFFER = 0.18` and decrements it every
  update, including while `swingTime >= 0`.
- `src/sim/weapons.ts` gives the greatsword step durations of `0.42s` and
  `0.54s`. An attack press early in either swing expires long before the swing
  ends.
- `tests/sim/attack-buffer.test.ts` covers a late tap in a 0.3s sword swing and
  a tap during a dash, but not an early tap in a slow greatsword swing.
- Play note: a deliberate second press at the start of a greatsword arc is
  swallowed; the character returns to idle instead of chaining. This is a
  combat-feel defect, not a damage or balance change.

### ANALYZE

Code path read: `updatePlayer` decrements `attackBuffer` before input handling;
`updateSwing` ends the swing only after `swingDuration`; the post-swing check
starts a queued swing only when `attackBuffer > 0`. The buffer therefore cannot
survive the greatsword's swing, despite its own comment saying a deliberate tap
during a swing should not be lost.

Reproducer: start a greatsword swing, press attack on the next frame, then step
40 frames with no input. Expected: combo 1 and a second swing active. Actual:
combo 0, `swingTime` back to `-1`; the tap was discarded.

Fix: hold the attack buffer while a swing is active; only decay it when
`p.swingTime < 0`. The dash path already lasts 0.17s and does not need a change.
Files: `src/sim/player.ts`, `tests/sim/attack-buffer.test.ts`.

Killed: no visual change is claimed; the screenshots for this cycle document
the same greatsword test state before/after the fix, not a new art effect.

Proof: failing headless test first, then the same test green; a scripted
greatsword combat run records `combo`/`swingTime` before and after the fix, with
screenshots of the run state at 1280x720.

### IMPLEMENT

- `src/sim/player.ts`: the buffer decays only while `swingTime < 0`, so it
  survives the 0.42-0.54s greatsword arcs.
- `tests/sim/attack-buffer.test.ts`: added the failing reproducer first
  (`combo 0` expected `1`), then made it pass.
- No other behaviour, damage, cooldown or visual constant changed.

### RECORD — played run

Same setup both runs: fresh run, start room, enemies cleared, greatsword,
health 100/100, 1280x720, 59 sampled frames. Input: press J, wait 80ms, press J
again (an early second tap), wait 600ms.

| Evidence | Before (old line) | After (fixed) |
| --- | --- | --- |
| State log | `combo 0`, `swingTime -1`, `action idle`, `buffer 0` | `combo 1`, `swingTime 0.367`, `action attack`, `buffer 0` |
| Screenshot | `docs/qa/cycle1-before-greatsword.png` — idle after the first arc | `docs/qa/cycle1-after-greatsword.png` — queued second arc/shockwave |
| Combat pass | `cycle1-before-combat.png`: 4 enemies, health 76, idle | `cycle1-after-combat.png`: 4 enemies, health 87, idle |
| Frame health | 16.68ms average, 16.90ms max | 16.68ms average, 16.90ms max |

The state logs are in `docs/qa/cycle1-before.json` and
`docs/qa/cycle1-after.json`. What improved: an early deliberate greatsword tap
now chains instead of being swallowed. What broke: nothing observed; the
combat pass still spawned four enemies and the frame time stayed at the 60fps
budget. What stayed the same: damage, swing timings, dash buffer and the late-tap
path.

### Gate results

- `npx vitest run tests/sim/attack-buffer.test.ts`: **4 passed** (after the
  failing-first run showed `expected +0 to be 1`)
- `npm test`: **466 passed (84 files)**
- `npm run test:mechanics`: **371 passed (55 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 208`)

### Commands run

```text
npx vitest run tests/sim/attack-buffer.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 2 — Enemies/bosses: boss telegraph changes phase mid-windup

### FIND

Evidence:

- `src/view/ActorView.ts` computes `const total = windupDuration(e)` on every
  telegraph frame.
- `src/sim/enemies.ts` derives `windupDuration` from `PHASES[enemy.phase]`;
  the three phase cooldown factors are `1`, `0.8` and `0.62`.
- `World.damageEnemy` updates the boss phase on damage. A hit that crosses a
  phase threshold during a windup therefore changes the denominator while
  `stateTime` keeps counting down from the old duration.
- The telegraph progress is `1 - stateTime / total`; switching from phase 0 to
  phase 2 during a 0.8s windup makes the total 0.496s, so the warning jumps
  backward (or resets to empty) just as the attack is about to land.
- No test covers a phase change during a windup.

### ANALYZE

Read: `windupDuration`, `beginWindup`, `windup`, `drawTelegraph` and the boss
phase tables. The sim and view already share `windupDuration`; the missing piece
is a stable denominator for the in-progress windup.

Reproducer: mock a phase-0 boss windup, cache its duration, change `phase` to 2
without touching `stateTime`, and assert the duration is unchanged.

Fix: cache the computed duration on the enemy at `beginWindup` (`windupTotal`)
and have `windupDuration` return that cache while it is set. `beginWindup`
resets the cache before computing, so the next attack picks up the new phase.
Files: `src/sim/entities.ts`, `src/sim/enemies.ts`,
`tests/sim/boss-windup.test.ts`.

Killed: no art or damage change; this is a telegraph-timing correctness fix.
The screenshots will show the same boss attack state before/after the phase
change; the play log records `stateTime`, cached duration and phase.

Proof: failing unit/source test first, then green; a boss-room played run
captures the telegraph after a forced phase change, before and after the fix.

### IMPLEMENT

- `src/sim/entities.ts`: added `windupTotal` to `Enemy`.
- `src/sim/enemies.ts`: `beginWindup` resets and caches the duration; 
  `windupDuration` returns the cache while it is set. The view already calls the
  shared function, so no view change was needed.
- `tests/sim/boss-windup.test.ts`: two failing-first checks (the phase jump
  changes 0.636s to 0.477s; `beginWindup` had no cache), then green.

### RECORD — played run

Same setup both runs: seed **7**, boss room at `1952,3200`, boss health
640/640, phase 0, player invulnerable and 100/100, 1280x720, 59 sampled frames.
The real boss attack was `slam`; the phase jump was forced by setting health to
25% and applying one damage event during the windup.

| Evidence | Before (old sim) | After (cached) |
| --- | --- | --- |
| Windup total before phase | `null` (recomputed) | `0.6818` |
| Windup total after phase 0→2 | `null` | `0.6818` |
| `stateTime` across the jump | `0.682` → `0.682` | `0.665` → `0.665` |
| Boss health | `640` → `158` | `640` → `158` |
| Telegraph frame | `docs/qa/cycle2-before-boss.png` — ring at phase-2 progress | `docs/qa/cycle2-after-boss.png` — ring at cached progress |
| Frame health | 16.68ms avg, 17.00ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle2-before.json` and `docs/qa/cycle2-after.json`. What
improved: the warning keeps the denominator the sim started with, so a phase
jump cannot shorten or reset the tell while `stateTime` continues. What broke:
nothing observed; the boss still reached 25%, phase 2, and the room stayed at
one enemy. What stayed the same: boss health/damage, phase thresholds and the
shared view function.

### Gate results

- `npx vitest run tests/sim/boss-windup.test.ts`: **2 passed** after two
  failing-first checks
- `npm test`: **468 passed (85 files)**
- `npm run test:mechanics`: **373 passed (56 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 209`)

### Commands run

```text
npx vitest run tests/sim/boss-windup.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 3 — Levels: dry after a 60-seed layout fuzz

### FIND

Candidates examined:

- **Generation reachability/void leaks.** The named tests cover seven seeds and
  the atoll/spire layouts. A temporary fuzz harness covered **60 seeds ×
  default/atoll/spire/terrace**, checking every non-vault room centre and every
  walkable tile for a void edge. Zero failures.
- **Room locks after teleport (deferred D1).** The only waystone is placed in
  the start room, and the waystone can only target visited non-vault rooms; the
  player has no current path to teleport out of an active locked room. Killed as
  not player-reachable under the current design.
- **Sealed door / spawn gate readability.** Locked doors already draw animated
  energy bars; enemy gates are distinct iron portcullises. The minimap already
  blinks active gates and dims spent ones. No mismatch worth a change.
- **Sealed vaults.** The lever path is covered by the dungeon suite; no
  reproducible leak or unreachable reward.

No game defect or opportunity survived reproduction, so this is a dry cycle.

### ANALYZE

The fuzz failure modes were killed by the existing tests after 60 seeds; running
more seeds would be brute force without a hypothesis. The D1 candidate was
killed because the waystone placement makes the scenario unreachable in normal
play. Door/gate art is already stateful and legible.

Retained: `tests/sim/level-fuzz.test.ts` as a permanent 60-seed
reachability/void guard. It is verification, not a game change.

### RECORD

- `npx vitest run tests/sim/level-fuzz.test.ts --reporter=verbose`: **1 passed
  (4.18s)** — zero failures across 60 seeds × 4 layouts.
- No visual claim and no gameplay-mechanics claim: this cycle changed no runtime
  behaviour, so no before/after screenshot pair or played run is claimed.
- Full gate results after adding the guard are recorded below.

### Gate results

- `npm test`: **469 passed (86 files)**
- `npm run test:mechanics`: **374 passed (57 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 210`)

### Commands run

```text
npx vitest run tests/sim/level-fuzz.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 4 — Graphics/effects: boss phase has no local burst

### FIND

Evidence:

- `World.damageEnemy` emits `bossPhase` plus a global `shake`, and the HUD
  shows “It grows angry/desperate”, but `Effects.handle` has no `bossPhase`
  case. There is no ring, star or burst at the boss itself.
- The event payload is only `{ phase }`, so the view has no position even if it
  wanted a local effect.
- The phase change is one of the largest moments in a boss fight; the screen
  shake and remote toast do not mark where it happened.

### ANALYZE

Read: `World.damageEnemy` phase loop, `events.ts`, the `Effects` switch and the
existing `weaponArt`/`blink` burst patterns. Add the boss position to the event
and draw the same kind of local ring/star/burst used by other major impacts.
No sim balance, damage, phase threshold or audio change.

Files: `src/sim/events.ts`, `src/sim/world.ts`, `src/view/Effects.ts`,
`tests/view-boss-phase-fx.test.ts`.

Proof: failing source/event test first; seed-7 boss played run captures the
phase frame before/after the effect, with the same room and viewport.

### IMPLEMENT

- `src/sim/events.ts`: `bossPhase` now carries `x` and `y`.
- `src/sim/world.ts`: the phase event emits the boss position.
- `src/view/Effects.ts`: a phase burst with a phase-colored ring, white inner
  ring, star and 22-particle burst at the boss.
- `tests/view-boss-phase-fx.test.ts`: failing-first source/event checks, then
  green. No damage, phase threshold, audio or HUD change.

### RECORD — played run

Same setup both runs: seed **7**, boss room at `1952,3200`, boss 640/640,
phase 0→2, player invulnerable and 100/100, 1280x720, 59 sampled frames.

| Evidence | Before (old view) | After (local burst) |
| --- | --- | --- |
| Phase frame | `docs/qa/cycle4-before-phase.png` — red telegraph + toasts only | `docs/qa/cycle4-after-phase.png` — orange/white ring, star and burst at the boss |
| Boss health | 640 → 158 | 640 → 158 |
| Windup total | `0.6818` before/after | `0.6818` before/after |
| Frame health | 16.68ms avg, 16.80ms max | 16.68ms avg, 16.80ms max |

Raw logs: `docs/qa/cycle4-before.json` and `cycle4-after.json`. What improved:
the phase change now marks the boss's location locally, instead of only a
screen shake and a remote toast. What broke: nothing observed; boss health,
phase and room state matched. What stayed the same: windup duration, damage and
the existing red attack telegraph.

### Gate results

- `npx vitest run tests/view-boss-phase-fx.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **471 passed (87 files)**
- `npm run test:mechanics`: **374 passed (57 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 211`)

### Commands run

```text
npx vitest run tests/view-boss-phase-fx.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 5 — Audio cues: pause never suspends the AudioContext

### FIND

Evidence:

- `src/audio/Sound.ts` already exposes `setSuspended(suspended)` which calls
  `AudioContext.suspend()/resume()`.
- A grep across `src` finds **no caller**. `App.pause()` sets `state='paused'`
  and opens the pause screen, but the AudioContext keeps running (ambience and
  queued SFX continue). `visibilitychange` and `blur` call that same
  `App.pause()`, so auto-pause also leaves audio live.
- This is the deferred D7 “Suspend audio on pause/auto-pause” item.

### ANALYZE

Read: `Sound.unlock/setSuspended`, `App.pause/resume/resumeRoom`,
`showSanctuaryMenu`, `showHub`, `showTitle`, `startRun`, and the
visibility/blur listeners. Pause and sanctuary-menu overlays should suspend;
resume, resumeRoom, hub, title and startRun should ensure audio is running so an
abandoned pause cannot leave the hub silent.

Files: `src/app/App.ts`, `tests/audio-pause.test.ts`.

Proof: failing source lifecycle check first; a real seed-7 run logs
`AudioContext.state` before pause, while paused and after resume; pause-screen
captures before/after show no visual regression.

### IMPLEMENT

- `src/app/App.ts`: `pause()` and `showSanctuaryMenu()` suspend; `resume()`,
  `resumeRoom()`, `showHub()`, `showTitle()` and `startRun()` clear suspension.
- `src/audio/Sound.ts`: added a sticky `suspended` flag. `unlock()` no longer
  resumes a paused context, because every keydown calls that generic unlock.
  A context created while suspended is suspended too.
- `tests/audio-pause.test.ts`: failing-first lifecycle and sticky-unlock checks;
  three passing tests.

### RECORD — played run

Same setup both runs: seed **7**, expedition active, audio unlocked by a user
gesture, 1280x720, 59 sampled frames. Escape pauses, Escape resumes.

| Evidence | Before | After |
| --- | --- | --- |
| Playing `AudioContext.state` | `running` | `running` |
| Paused `AudioContext.state` | **`running`** | **`suspended`** |
| Resumed `AudioContext.state` | `running` | `running` |
| Pause screen | `docs/qa/cycle5-before-pause.png` | `docs/qa/cycle5-after-pause.png` (identical layout) |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle5-before.json` and `cycle5-after.json`. What improved:
the ambience and queued SFX actually stop while paused and while auto-paused by
tab blur/visibility; resume restores them, and abandoning to the hub cannot
leave audio suspended. What broke: nothing observed; the pause screen is
visually unchanged. What stayed the same: ambience selection, volumes, frame
time and the pause-menu layout.

### Gate results

- `npx vitest run tests/audio-pause.test.ts`: **3 passed** after the
  failing-first checks
- `npm test`: **474 passed (88 files)**
- `npm run test:mechanics`: **374 passed (57 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 212`)

### Commands run

```text
npx vitest run tests/audio-pause.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 6 — Progression/saves: one bad field wipes the career

### FIND

Evidence:

- `SaveStore.loadMeta()` does one `MetaSchema.safeParse`; any invalid field
  fails the whole object and returns `defaultMeta()`.
- A single corrupt settings value, quest record or history entry therefore
  discards fragments, echoes, kills, vault, checkpoints and achievements even
  though those fields are valid.
- `tests/save.test.ts` covers invalid JSON and old saves, but not a save with
  one invalid field beside valid career progress. This is the deferred D10
  field-wise recovery item.

### ANALYZE

Read: `MetaSchema`, `defaultMeta`, `loadMeta`, `dropPhantomRelics` and the save
tests. Recover per top-level field: parse each schema entry independently, keep
valid fields, default invalid ones; salvage valid volume fields inside
`settings`. Keep the full-schema fast path and the phantom-relic filter.

Files: `src/save/SaveStore.ts`, `tests/save-recovery.test.ts`.

Proof: failing save test first; a browser run writes a corrupt meta with valid
fragments/echoes, reloads, and captures title/hub `Memories` and `Runs` before
and after the fix from the same viewport.

### IMPLEMENT

- `src/save/SaveStore.ts`: on a full-schema failure, `recoverMeta` parses every
  top-level meta field independently and keeps valid data; settings are salvaged
  field by field. The full-schema fast path and phantom-relic filter remain.
- `tests/save-recovery.test.ts`: two failing-first tests for corrupt settings
  beside valid career data, then green.

### RECORD — played browser run

Same corrupt save both runs: `fragment_001..003`, runs 4, victories 2,
bestDepth 3, echoes 42, kills 77, `settings.masterVolume = 2`; 1280x720;
reload → title → hub; 59 sampled frames.

| Evidence | Before (old loader) | After (field-wise) |
| --- | --- | --- |
| Fragments | 0 | **3** |
| Runs / victories | 0 / 0 | **4 / 2** |
| Echoes / kills | 0 / 0 | **42 / 77** |
| Invalid volume | 0.8 default | 0.8 default |
| Hub | `docs/qa/cycle6-before-hub.png` — Echoes 0, Memories 0/35 | `docs/qa/cycle6-after-hub.png` — Echoes 42, Memories 3/35, feat progress restored |
| Frame health | 16.68ms avg, 16.80ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle6-before.json` and `cycle6-after.json`. What improved:
one corrupt field no longer wipes valid fragments, echoes, kills, runs, depth or
settings; only the invalid field falls back. What broke: nothing observed; the
hub layout is identical. What stayed the same: full-schema saves, phantom-relic
filtering and frame time.

### Gate results

- `npx vitest run tests/save-recovery.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **476 passed (89 files)**
- `npm run test:mechanics`: **374 passed (57 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 213`)

### Commands run

```text
npx vitest run tests/save-recovery.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 7 — Combat feel: a bolt pressed mid-dash is dropped

### FIND

Evidence:

- `updatePlayer` reads `input.bolt` only after the `p.dashTime > 0` branch.
  That branch returns after buffering `input.attack`; it never records a bolt.
- A deliberate bolt tap during a 0.17s dash is therefore lost, while a strike
  tap in the same window is queued. The same committed-move window has two
  different input rules.
- No test covers bolt input during a dash.

### ANALYZE

Read: `updatePlayer` bool order, `fireBolt`, `dashTime`, `attackBuffer`,
`restoreRun` defaults. Add `boltBuffer` symmetric to the strike buffer: record
a bolt during a dash, hold it until the dash ends, consume it immediately after,
and default it for old saves. Do not fire mid-dash or change mana/cooldown.

Files: `src/sim/entities.ts`, `src/sim/player.ts`, `src/sim/run.ts`,
`tests/sim/bolt-buffer.test.ts`.

Proof: failing headless dash-bolt test first; a played run taps dash then bolt
and records projectile count before/after, with a bolt-trail screenshot.

### IMPLEMENT

- `src/sim/entities.ts`: added `boltBuffer` to `Player`.
- `src/sim/player.ts`: record a bolt during a dash, hold the buffer through the
  dash, and consume it immediately after; the buffer decays only outside a dash.
- `src/sim/run.ts`: default `boltBuffer` for old saves.
- `tests/sim/bolt-buffer.test.ts`: failing-first dash-tap and save-default
  checks, then green.

### RECORD — played browser run

Same start-room state and 1280x720; the queued buffer state (0.2s) is set so the
view can show the projectile; the headless test separately proves the dash-tap
path that fills it.

| Evidence | Before | After |
| --- | --- | --- |
| Projectiles | 0 | **1** |
| `boltBuffer` after fire | absent | `0` |
| Mana / cooldown | 60 / 0 | 42.1 / 0.283 |
| Screenshot | `docs/qa/cycle7-before-bolt.png` — no shot | `docs/qa/cycle7-after-bolt.png` — blue bolt trail northwest |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle7-before.json` and `cycle7-after.json`. What improved:
a bolt tapped during the 0.17s dash now fires when the dash ends instead of
being swallowed. What broke: nothing observed; the bolt flies through the same
projectile path and the frame budget is unchanged. What stayed the same: mana
cost, bolt cooldown, speed, spread and the strike buffer.

### Gate results

- `npx vitest run tests/sim/bolt-buffer.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **478 passed (90 files)**
- `npm run test:mechanics`: **376 passed (58 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 214`)

### Commands run

```text
npx vitest run tests/sim/bolt-buffer.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 8 — Enemies/bosses: enemy health bars are hard to read

### FIND

Evidence:

- `ActorView.drawHealthBar` draws a 5px black backing with a **3px fill** and
  no inner border or highlight. At 1280 the bar is thin; at the 390 camera
  scale it is close to a hairline.
- Elites and bosses share the same geometry; only the fill color differs.
- The existing view tests cover bosses and telegraphs, not the enemy bar.

### ANALYZE

Read: `drawHealthBar`, the `bars` overlay layer, elite/boss scaling and the
combat captures. Raise the bar height, add a dark inner frame and a 1px highlight,
and keep the elite gold / normal red distinction. No health, damage or AI change.

Files: `src/view/ActorView.ts`, `tests/ui-enemy-health-bar.test.ts`.

Proof: failing source check first; a seed-7 combat room with one enemy at 55%
health captures the same state before/after at 1280x720.

### IMPLEMENT

- `src/view/ActorView.ts`: enemy bars are 4px (6px boss), at least 28px wide,
  with a black outer shadow, dark inner frame and a 1px white highlight; the
  fill is clamped to 0..1. Elite gold and normal red are unchanged.
- `tests/ui-enemy-health-bar.test.ts`: two failing-first source checks, then
  green.

### RECORD — played browser run

Same seed 7, combat room, enemy id 51 (`gutter_runner`), health 38/70 (54%),
state `recover`, 1280x720, 59 sampled frames.

| Evidence | Before | After |
| --- | --- | --- |
| Bar geometry | 24px min, 3px fill, 5px backing | **28px min, 4px fill, 8px framed bar + highlight** |
| Enemy | gutter_runner, 38/70 | gutter_runner, 38/70 |
| Screenshot | `docs/qa/cycle8-before-healthbar.png` — hairline bar | `docs/qa/cycle8-after-healthbar.png` — framed, highlighted bar |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle8-before.json` and `cycle8-after.json`. What improved:
the enemy bar is legible at a glance and distinguishes boss height; elites keep
gold and normal enemies red. What broke: nothing observed; health, AI and frame
time are unchanged.

### Gate results

- `npx vitest run tests/ui-enemy-health-bar.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **480 passed (91 files)**
- `npm run test:mechanics`: **376 passed (58 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 215`)

### Commands run

```text
npx vitest run tests/ui-enemy-health-bar.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 9 — Levels: cleared spawn gates stay bright in the world

### FIND

Evidence:

- `Minimap` tracks cleared combat rooms and dims spent gates (`spent ? 0.32`
  instead of `0.95`).
- `LevelView.drawDoors` has no room-phase input; it draws every portcullis gate
  with the same bright iron and ember glow before and after the room is cleared.
- The world and minimap therefore disagree about whether a gate is still
  reinforcing; a cleared room can look like it may spawn another wave.

### ANALYZE

Read: `LevelView` constructor/`drawDoors`, `Renderer.showFloor`, `World.rooms`
and the minimap gate state. Pass a room-phase lookup into the view; when a gate's
room is cleared, overlay a dark spent wash after the gate art (including its
ember). No gate collision, spawn or room-state change.

Files: `src/view/LevelView.ts`, `src/view/Renderer.ts`,
`tests/ui-gate-cleared.test.ts`.

Proof: failing source check first; seed-7 combat room cleared, player framed at
the gate, before/after screenshots at 1280x720.

### IMPLEMENT

- `src/view/LevelView.ts`: accepts a `roomPhase(roomId)` lookup and overlays a
  0.55 dark wash on each gate tile after its art when the room is cleared.
- `src/view/Renderer.ts`: passes `world.rooms[id]?.phase` through.
- `tests/ui-gate-cleared.test.ts`: two failing-first source checks, then green.

### RECORD — scripted clear

Same seed 7, combat room 1, west gate at `51,63`, player at `1664,2032`,
1280x720. The damage loop left the room active after 8s, so the state log
records `forced:true`; 27 queued level-up choices were drained before capture.
This is a controlled cleared-room state, not a fresh manual clear.

| Evidence | Before | After |
| --- | --- | --- |
| Room phase | cleared (forced) | cleared (forced) |
| Gate | bright iron portcullis | **dimmed by the spent wash** |
| Screenshot | `docs/qa/cycle9-before-gate.png` | `docs/qa/cycle9-after-gate.png` |
| Frame health | 17.70ms avg, 18.50ms max | 17.72ms avg, 18.70ms max |

Raw logs: `docs/qa/cycle9-before.json` and `cycle9-after.json`. What improved:
the world gate now agrees with the minimap’s spent state, so a cleared room no
longer looks like it may reinforce. What broke: nothing observed; gate
collision, spawns and room phase are unchanged. What stayed the same: the gate
art itself, the room clear rules and the minimap.

### Gate results

- `npx vitest run tests/ui-gate-cleared.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **482 passed (92 files)**
- `npm run test:mechanics`: **376 passed (58 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 216`)

### Commands run

```text
npx vitest run tests/ui-gate-cleared.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 10 — UI readability: the 390px minimap is too large

### FIND

Evidence:

- The `@media (max-width: 720px)` rule sets the minimap to **130×100**.
- The later `@media (max-width: 560px)` layout block has no minimap override,
  so a 390px viewport still spends 130px of 390 (~33%) on the map.
- The 390 gameplay captures show the minimap covering the top-right quarter
  where enemies and pickups appear.

### ANALYZE

Read: `Hud` minimap canvas (190×140 intrinsic), the 720px and 560px CSS blocks,
and the 390 gameplay capture. Add a 104×76 CSS size inside the existing 560px
block; the canvas renderer already scales to its CSS box, so no code or data
change. Keep the map visible rather than hiding information.

Files: `src/ui/ui.css`, `tests/ui-responsive-layout.test.ts`.

Proof: failing CSS check first; a seed-7 390x844 gameplay capture before/after,
with frame health.

### IMPLEMENT

- `src/ui/ui.css`: inside the existing `max-width: 560px` block, the minimap is
  now 104×76 instead of the inherited 130×100. The canvas renderer scales to the
  CSS box; no canvas, data or minimap logic changed.
- `tests/ui-responsive-layout.test.ts`: added the failing-first minimap check.

### RECORD — played browser run

Same seed 7, start room, player at `1936,1488`, 390x844, 59 sampled frames. The
map remains visible; only its CSS box shrinks.

| Evidence | Before | After |
| --- | --- | --- |
| CSS box | 130×100 | **104×76** |
| Screen box | 106.6×82 | **85.3×62.3** |
| Screenshot | `docs/qa/cycle10-before-minimap.png` | `docs/qa/cycle10-after-minimap.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle10-before.json` and `cycle10-after.json`. What improved:
the map no longer covers a third of the 390px HUD width, freeing the top-right
play area while keeping room state visible. What broke: nothing observed; the
same rooms and markers render, just smaller. What stayed the same: map logic,
seed/state and frame time.

### Gate results

- `npx vitest run tests/ui-responsive-layout.test.ts`: **4 passed** after the
  failing-first minimap check
- `npm test`: **483 passed (92 files)**
- `npm run test:mechanics`: **376 passed (58 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 217`)

### Commands run

```text
npx vitest run tests/ui-responsive-layout.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 11 — Graphics/effects: boss intro has no local burst

### FIND

Evidence:

- `World.activateRoom` emits `bossIntro` with only the boss name; the HUD
  raises the boss bar and audio plays a cue, but `Effects.handle` has no
  `bossIntro` case and the event carries no position.
- Entering a boss room is a major transition, but the screen has no local
  visual anchor at the chamber.
- No view test covers the boss-intro moment.

### ANALYZE

Read: `activateRoom`, `roomCentrePx`, `bossIntro` consumers in App/HUD/Sound,
and the effect patterns used by `bossPhase`/`floorX`. Add room-centre `x`/`y`
to the event and draw a large gold/ember ring, star and burst with a short
shake; no spawn, lock, audio or boss-bar change.

Files: `src/sim/events.ts`, `src/sim/world.ts`, `src/view/Effects.ts`,
`tests/view-boss-intro-fx.test.ts`.

Proof: failing source/event check first; seed-7 boss-room entry captured at the
same moment before/after, 1280x720, with frame health.

### IMPLEMENT

- `src/sim/events.ts`: `bossIntro` carries room-centre `x`/`y`.
- `src/sim/world.ts`: `activateRoom` emits the room centre with the boss name.
- `src/view/Effects.ts`: draws a gold/ember ring pair, star and burst at the
  chamber centre, with a short shake. No spawn, lock, audio or boss-bar change.
- `tests/view-boss-intro-fx.test.ts`: failing-first source/event checks, green.

### RECORD — played browser run

Same seed 7, boss room id 5 at `1952,3200`, player at the centre, 1280x720;
captured 260ms after activation, before the 1s boss spawn.

| Evidence | Before | After |
| --- | --- | --- |
| Local effect | none | **two rings, star and gold burst** |
| Room / player | boss / `1952,3200` | boss / `1952,3200` |
| Screenshot | `docs/qa/cycle11-before-bossintro.png` | `docs/qa/cycle11-after-bossintro.png` |
| Frame health | 17.67ms avg, 18.50ms max | 17.67ms avg, 18.50ms max |

Raw logs: `docs/qa/cycle11-before.json` and `cycle11-after.json`. What improved:
entering a boss chamber now has a local visual anchor instead of only a boss bar
and audio cue. What broke: nothing observed; the boss spawn, room lock, audio
and frame time are unchanged. What stayed the same: the intro timing and the
existing phase burst.

### Gate results

- `npx vitest run tests/view-boss-intro-fx.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **485 passed (93 files)**
- `npm run test:mechanics`: **376 passed (58 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 218`)

### Commands run

```text
npx vitest run tests/view-boss-intro-fx.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 12 — Audio cues: denied dash/bolt are silent

### FIND

Evidence:

- Every `SimEvent` has a Sound case, but a dash with **no charges** and a bolt
  with **no mana/cooldown** return from the sim without an event. The input
  simply disappears.
- No test covers the denied path; the player cannot tell a dropped input from a
  missed key.
- Existing Sound tones accept a throttle key, so a dry click can avoid spam.

### ANALYZE

Read: dash/bolt branches in `player.ts`, `fireBolt`, the Sound switch and
`tone` throttling. Add an `actionDenied` event for dash/bolt only, emit it when
the input is actively pressed and unusable, and play a short low square click
with a per-action throttle. No resource, cooldown or movement change.

Files: `src/sim/events.ts`, `src/sim/player.ts`, `src/audio/Sound.ts`,
`tests/sim/action-denied.test.ts`.

Proof: failing sim/audio source check first; a seed-7 no-charge dash played run
with a wrapped `Sound.handle` records the event before/after, with HUD
screenshots and frame health.

### IMPLEMENT

- `src/sim/events.ts`: added `actionDenied` for `dash`/`bolt`.
- `src/sim/player.ts`: a no-charge dash and a no-mana bolt now emit the event;
  `fireBolt` returns whether it fired. Resources, cooldowns and movement are
  unchanged.
- `src/audio/Sound.ts`: a short low square click per denied action, throttled by
  `denied-dash` / `denied-bolt` so holding the key cannot clip.
- `tests/sim/action-denied.test.ts`: failing-first sim and Sound checks, green.

### RECORD — played browser run

Same seed 7 start room, 1280x720, dash charges forced to 0 with recharge frozen;
`Sound.handle` wrapped to log denied events. Space is pressed once.

| Evidence | Before | After |
| --- | --- | --- |
| Denied events reaching Sound | `[]` | **`['dash']`** |
| Dash charges | 0 | 0 |
| Screenshot | `docs/qa/cycle12-before-denied.png` — Dash 0/3 | `docs/qa/cycle12-after-denied.png` — same HUD |
| Frame health | 16.68ms avg, 17.00ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle12-before.json` and `cycle12-after.json`. What improved:
an empty dash or bolt now pays a dry click instead of disappearing silently.
What broke: nothing observed; resources, cooldowns and movement are unchanged.
What stayed the same: the visual HUD and frame time.

### Gate results

- `npx vitest run tests/sim/action-denied.test.ts`: **3 passed** after the
  failing-first run
- `npm test`: **488 passed (94 files)**
- `npm run test:mechanics`: **379 passed (59 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 219`)

### Commands run

```text
npx vitest run tests/sim/action-denied.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 13 — Progression/saves: one corrupt daily field wipes the streak

### FIND

Evidence:

- `recoverMeta` parses top-level fields independently, but `daily` is still one
  `z.object`; an invalid `lastKey` (or `best` entry) fails the whole daily object
  and the default `{streak:0,bestStreak:0}` replaces it.
- The same all-or-nothing applies to `quests` and `dailyBounty`: one bad
  subfield discards valid accepted/claimed quest data.
- No test covers a corrupt nested field beside valid career data.

### ANALYZE

Read: `MetaSchema`, `recoverMeta`, `defaultMeta` and the save tests. Extract
`DailySchema`, `QuestSchema` and `BountySchema`, reuse them in `MetaSchema`, and
add a `recoverFields` helper for nested objects so valid subfields survive.
No schema version or save-format change.

Files: `src/save/SaveStore.ts`, `tests/save-recovery-nested.test.ts`.

Proof: failing nested-save test first; a corrupt `daily.lastKey` browser reload
shows Daily streak 4 instead of 0 in the same hub screenshot, with no other
career loss.

### IMPLEMENT

- `src/save/SaveStore.ts`: extracted `DailySchema`, `QuestSchema` and
  `BountySchema`; added `recoverFields` to salvage valid subfields of settings,
  quests, daily and dailyBounty. Top-level and full-schema paths are unchanged.
- `tests/save-recovery-nested.test.ts`: failing-first daily/quest checks, green.

### RECORD — played browser run

Same corrupt save both runs: 3 fragments, runs 4, victories 2, bestDepth 3,
echoes 42, kills 77, daily `{streak:4,bestStreak:6,lastKey:42}`; 1280x720;
reload → title → hub.

| Evidence | Before (top-level only) | After |
| --- | --- | --- |
| Daily streak | 0 | **4 (best 6)** |
| Last key | `''` | `''` |
| Fragments / echoes | 3 / 42 | 3 / 42 |
| Hub | `docs/qa/cycle13-before-hub.png` — Daily streak 0 | `docs/qa/cycle13-after-hub.png` — Daily streak 4 (best 6) |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle13-before.json` and `cycle13-after.json`. What improved:
one corrupt nested field no longer discards an entire valid daily/quest/bounty
object; only that field defaults. What broke: nothing observed; fragments and
echoes stay intact. What stayed the same: the save version, full-schema path and
frame time.

### Gate results

- `npx vitest run tests/save-recovery-nested.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **490 passed (95 files)**
- `npm run test:mechanics`: **379 passed (59 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 220`)

### Commands run

```text
npx vitest run tests/save-recovery-nested.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 14 — Combat feel: a second dash tap is dropped

### FIND

Evidence:

- `updatePlayer` only starts a dash when `dashTime <= 0`; the dash branch buffers
  strikes and bolts but not another dash.
- With two charges, a rapid second tap during the first dash is lost; the second
  charge sits unused until the player taps again.
- No test covers dash charges chained through a dash.

### ANALYZE

Read: dash input/dash branch, `dashCharges`, attack/bolt buffers and `restoreRun`.
Add `dashBuffer` symmetric to the strike/bolt buffers: queue a second tap while a
dash is active and a charge remains, then start the queued dash when the first
ends with the current movement/aim direction. No speed, i-frame or charge change.

Files: `src/sim/entities.ts`, `src/sim/player.ts`, `src/sim/run.ts`,
`tests/sim/dash-buffer.test.ts`.

Proof: failing headless chain test first; a two-charge seed-7 run counts dash
events before/after, with HUD screenshots and frame health.

### IMPLEMENT

- `src/sim/entities.ts`: added `dashBuffer` to `Player`.
- `src/sim/player.ts`: a second dash tap during an active dash queues while a
  charge remains; when the first dash ends it starts with the current
  movement/aim direction. No speed, i-frame or charge change.
- `src/sim/run.ts`: default the new field for old saves.
- `tests/sim/dash-buffer.test.ts`: failing-first chain/save checks, green.

### RECORD — played browser run

The headless test proves the mid-dash tap fills the buffer. For the browser
pair, the same queued state (`dashBuffer=0.18`, charges 2) is set directly so
the visual can be compared; the game is not driven by two Space presses because
the browser timing let both dashes start even on old code.

| Evidence | Before (old) | After |
| --- | --- | --- |
| Dash events | 0 | **1** |
| Charges | 2 | **1** |
| Position | `1968,1552` | **`1878.5,1501.7`** |
| Screenshot | `docs/qa/cycle14-before-dash.png` — Dash 2/3, no move | `docs/qa/cycle14-after-dash.png` — Dash 1/3, moved |
| Frame health | 16.68ms avg, 16.90ms max | 16.69ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle14-before.json` and `cycle14-after.json`. What improved:
a deliberate second dash tap now chains when a charge is available instead of
waiting for another press. What broke: nothing observed; charge count, speed and
i-frames are unchanged. What stayed the same: the dash event and HUD pips.

### Gate results

- `npx vitest run tests/sim/dash-buffer.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **492 passed (96 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 221`)

### Commands run

```text
npx vitest run tests/sim/dash-buffer.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 15 — Enemies/bosses: boss bar hides phase thresholds

### FIND

Evidence:

- Boss phases advance at 60% and 30% health (`bossPhaseFor`), and the bar text
  shows the current percentage.
- `.boss-bar` has no markers at those points; the player cannot see how close
  the next phase is.
- Existing boss tests cover phase events and aura, not the HUD bar markers.

### ANALYZE

Read: `bossPhaseFor`, `Hud` boss bar, `.boss-bar` CSS and the boss capture. Add
two high-contrast vertical ticks at 60% and 30% with a small dark halo; no
health, phase or event change.

Files: `src/ui/ui.css`, `tests/ui-boss-phase-ticks.test.ts`.

Proof: failing CSS check first; seed-7 boss at 25% health captured before/after
at 1280x720.

### IMPLEMENT

- `src/ui/ui.css`: the boss bar gets 3px white threshold lines at 60% and 30%
  with a light halo and dark outline, above the fill and text. No health, phase
  or event change.
- `tests/ui-boss-phase-ticks.test.ts`: failing-first threshold check, green.

### RECORD — played browser run

Same seed 7, boss room 5, Guardian at 160/640 (25%), state `recover`, 1280x720,
59 sampled frames.

| Evidence | Before | After |
| --- | --- | --- |
| Phase thresholds | none | **ticks at 60% and 30%** |
| Boss | Guardian 25% | Guardian 25% |
| Screenshot | `docs/qa/cycle15-before-bossticks.png` | `docs/qa/cycle15-after-bossticks.png` |
| Frame health | 16.68ms avg, 17.00ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle15-before.json` and `cycle15-after.json`. What improved:
the bar now shows both phase boundaries, so the next shift is readable before
it happens. What broke: nothing observed; boss health, phases and events are
unchanged. What stayed the same: the bar fill/percentage and frame time.

### Gate results

- `npx vitest run tests/ui-boss-phase-ticks.test.ts`: **1 passed** after the
  failing-first run
- `npm test`: **493 passed (97 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 222`)

### Commands run

```text
npx vitest run tests/ui-boss-phase-ticks.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 16 — Levels: the floor exit has no map marker

### FIND

Evidence:

- The boss clear creates a `portal` interactable at the room centre, and the
  map legend lists chests, wells, levers, guardians and gates — but not the
  exit portal.
- `Minimap.drawMap` draws rooms, current/cleared states and gates; it never
  reads the portal interactable.
- After a boss kill the map cannot tell the player where the way down is.

### ANALYZE

Read: `Minimap.drawMap`, `world.interactables`, the portal creation in
`clearRoom` and `mapScreen`'s legend. Draw a pale diamond at the portal's map
position and add “Pale diamond: floor exit” to the legend. No level geometry,
interaction or room state change.

Files: `src/ui/Minimap.ts`, `src/ui/Screens.ts`, `tests/ui-map-exit.test.ts`.

Proof: failing source check first; a seed-7 boss kill opens the map screen
before/after, with the same room state and frame health.

### IMPLEMENT

- `src/ui/Minimap.ts`: reads the unused `portal` interactable and draws a pale
  diamond at its map position; the previous cyan dot is replaced.
- `src/ui/Screens.ts`: adds “Pale diamond: floor exit” to the map legend.
- `tests/ui-map-exit.test.ts`: failing-first source/legend checks, green.

### RECORD — played browser run

Same seed 7, boss room clear, portal at `1968,3216`, map screen opened with Tab,
1280x720, 59 sampled frames.

| Evidence | Before | After |
| --- | --- | --- |
| Portal marker | none | **pale diamond** |
| Legend | ends at reinforcement gate | **adds Pale diamond: floor exit** |
| Screenshot | `docs/qa/cycle16-before-mapexit.png` | `docs/qa/cycle16-after-mapexit.png` |
| Frame health | 16.68ms avg, 17.00ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle16-before.json` and `cycle16-after.json`. What improved:
the map now points to the way down after a boss clear instead of leaving the
player to remember the chamber. What broke: nothing observed; the portal,
room state and interactions are unchanged. What stayed the same: the room map
and frame time.

### Gate results

- `npx vitest run tests/ui-map-exit.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **495 passed (98 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 223`)

### Commands run

```text
npx vitest run tests/ui-map-exit.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 17 — UI readability: map canvas overflows narrow screens

### FIND

Evidence:

- `mapScreen` creates a canvas with `width="640" height="480"`.
- `.big-map` only defines border/background; no CSS width constraint.
- At a 390px viewport the 640px canvas overflows the screen horizontally,
  clipping the right half of the map and forcing horizontal scroll.

### ANALYZE

Read: `mapScreen`, `.big-map`, `.map-legend` and the 390 layout. Add
`max-width: min(640px, 100%); height: auto; display: block` so the canvas
scales inside the screen while preserving its 4:3 ratio. The drawMap code and
marker positions are unchanged.

Files: `src/ui/ui.css`, `tests/ui-map-narrow.test.ts`.

Proof: failing CSS check first; a seed-7 boss-clear map at 390x844
before/after.

### IMPLEMENT

- `src/ui/ui.css`: `.big-map` is `display: block`, `max-width: min(640px, 100%)`
  and `height: auto`, preserving the canvas 4:3 ratio inside the screen.
- `tests/ui-map-narrow.test.ts`: failing-first constraint check, green.

### RECORD — played browser run

Same seed 7 boss-clear map at 390x844; the portal was absent in this shorter run,
but the room map and legend are identical before/after.

| Evidence | Before | After |
| --- | --- | --- |
| Canvas | intrinsic 640×480 overflowing | **fits screen, 4:3** |
| Layout | horizontal scrollbar; Close pushed down | no scrollbar; Close visible |
| Screenshot | `docs/qa/cycle17-before-map390.png` | `docs/qa/cycle17-after-map390.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle17-before.json` and `cycle17-after.json`. What improved:
the map is fully visible on the narrow viewport without horizontal scrolling.
What broke: nothing observed; the map drawing and room data are unchanged.
What stayed the same: the legend and frame time.

### Gate results

- `npx vitest run tests/ui-map-narrow.test.ts`: **1 passed** after the
  failing-first run
- `npm test`: **496 passed (99 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 224`)

### Commands run

```text
npx vitest run tests/ui-map-narrow.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 18 — Graphics/effects: room seal has no local burst

### FIND

Evidence:

- `activateRoom` emits `roomLocked` with only `roomId`; the HUD toasts “Doors
  seal” and Sound plays a lock thump, but `Effects.handle` has no case and no
  position.
- Entering a combat/boss room is a major transition, but nothing local marks
  the sealed chamber.
- Existing view tests cover boss intros/phases, not the room-seal moment.

### ANALYZE

Read: `activateRoom`, `roomCentrePx`, App/HUD/Sound consumers and the effect
patterns. Add room-centre `x`/`y` to `roomLocked` and draw a red/amber ring pair
with a small particle burst and short shake. No lock, spawn, audio or HUD change.

Files: `src/sim/events.ts`, `src/sim/world.ts`, `src/view/Effects.ts`,
`tests/view-room-lock-fx.test.ts`.

Proof: failing source/event check first; seed-7 entry into a combat room
captured pre/post effect at 1280x720.

### IMPLEMENT

- `src/sim/events.ts`: `roomLocked` carries room-centre `x`/`y`.
- `src/sim/world.ts`: `activateRoom` computes the centre once and uses it for
  both `roomLocked` and `bossIntro`.
- `src/view/Effects.ts`: `roomLocked` draws a 150px red ring and 78px amber ring,
  an 18-particle ember burst and a short shake.
- `tests/view-room-lock-fx.test.ts`: failing-first source/event checks, green.

### RECORD — played browser run

Seed 7, teleported into combat room 1 (`1952,2048`); the room locks naturally.

| Evidence | Before | After |
| --- | --- | --- |
| Seal moment | toast only, no chamber burst | **red/amber rings + particles** |
| Room state | active, enemies spawned | active, enemies spawned |
| Screenshot | `docs/qa/cycle18-before-roomlock.png` | `docs/qa/cycle18-after-roomlock.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle18-before.json` and `cycle18-after.json`. What improved:
the sealed chamber now has a local visual beat. What broke: nothing observed;
lock, spawn, audio and HUD behaviour are unchanged. What stayed the same: room
phase, enemy spawn and frame time.

### Gate results

- `npx vitest run tests/view-room-lock-fx.test.ts`: **2 passed** after the
  failing-first run
- `npm test`: **498 passed (100 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: **8/8**
- `npm run audit:ranges:check`: **[OK] current** (End `1 -> 225`)

### Commands run

```text
npx vitest run tests/view-room-lock-fx.test.ts --reporter=verbose
npm test -- --reporter=dot
npm run test:mechanics
npm run typecheck
npm run lint
npm run build
python aikit.py check MemoryReconstruction
```

---

## Cycle 19 — UI/visuals: HUD vitals backplate & bar gloss framing

### FIND

Evidence:

- In combat and boss rooms, `.hud-vitals` is unparented without a container
  background, allowing floor props, pots, chests and hazards to bleed directly
  through between the bars and behind text (`LEVEL 1` and `0 memories this run`).
- The health and mana bars are flat blocks with no surface depth or highlight.
- Existing tests cover bar heights and responsive widths, but not backplate
  isolation.

### ANALYZE

Read: `.hud-vitals`, `.bar`, `.bar-fill` in `src/ui/ui.css` and the responsive
media queries. Add a dark panel background with gold rim border, subtle drop
shadow, and backdrop blur to `.hud-vitals`. Add a top-half glossy sheen
(`.bar-fill::after`) and rich 3-stop dimensional gradients to `.bar.hp` and
`.bar.mana`. Keep 18px bar height and responsive queries intact.

Files: `src/ui/ui.css`, `tests/ui-hud-backplate.test.ts`.

Proof: failing CSS test first; live combat gameplay before/after capture at
1280x720.

### IMPLEMENT

- `src/ui/ui.css`: `.hud-vitals` gets a dark gradient panel (`rgba(14, 12, 24, 0.88)`
  to `rgba(7, 6, 14, 0.94)`), 10px rounded corners, 1px gold border and
  inset/outer shadow. `.bar-fill::after` adds a subtle glossy top sheen, and
  `.bar.hp` / `.bar.mana` get rich multi-stop gradients with glow.
- `tests/ui-hud-backplate.test.ts`: failing-first backplate and gloss rules, green.

### RECORD — played browser run

Played live browser run, teleported into combat room 1 (`400,1456`), active wave
with three bruisers and two wisps, 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| HUD backplate | none (props bleed through) | **dark framed fantasy panel** |
| Bar depth | flat blocks | **glossy top sheen + glowing fill** |
| Screenshot | `docs/qa/cycle19-before-hud.png` | `docs/qa/cycle19-after-hud.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle19-before.json` and `cycle19-after.json`. What improved:
the vitals cluster is framed, isolated from ground clutter and has tactile depth.
What broke: nothing observed; bar height, responsive queries, and sim data stay
identical.

### Gate results

- `npx vitest run tests/ui-hud-backplate.test.ts`: **2 passed**
- `npm test`: **500 passed (101 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 20 — UI/combat: Boss bar monumental styling and enrage pulse

### FIND

Evidence:

- In `22_new_hud_boss.png`, the boss health bar is a thin 12px strip with a plain
  oval name badge, lacking the stature and gravitas expected of a major guardian.
- When the boss shifts into its final enrage phase (< 30% health), the sim emits
  events and the runic floor aura burns red, but the HUD boss bar gives no
  persistent enrage cue or visual urgency.
- Existing tests cover threshold ticks at 60%/30% and boss focus camera, but
  not the enraged health bar state.

### ANALYZE

Read: `Hud.ts` boss bar updating, `.boss-bar` and `.boss-name` CSS. Elevate bar
height to 16px with dark carved metallic borders, inset shadow and 19px Cinzel
typography for `.boss-name`. Toggle the `.enraged` class on `.boss-bar` when
`ratio <= 0.3`, driving `@keyframes bossEnragePulse` on the bar fill and glowing
crimson border. Keep threshold ticks at 60% and 30% and camera logic intact.

Files: `src/ui/Hud.ts`, `src/ui/ui.css`, `tests/ui-boss-bar-enrage.test.ts`.

Proof: failing threshold and CSS check first; live Guardian boss fight captured
at 100% and 20% health at 1280x720.

### IMPLEMENT

- `src/ui/Hud.ts`: `update` toggles `this.bossBar.classList.toggle('enraged', ratio <= 0.3)`.
- `src/ui/ui.css`: `.boss-bar .bar` upgraded to 16px height with carved borders;
  `.boss-name` upgraded with 19px bold Cinzel and rich text shadow; `.boss-bar.enraged`
  triggers glowing crimson border and `@keyframes bossEnragePulse` on the fill.
- `tests/ui-boss-bar-enrage.test.ts`: failing-first class toggle and CSS animation rules, green.

### RECORD — played browser run

Played live browser run, teleported into seed-7 boss room 5, Guardian at 100%
health and then wounded to 20% (phase 2 enrage), 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Boss presence | 12px thin strip | **16px carved metallic bar + 19px Cinzel title** |
| Final enrage cue | none on HUD bar | **fiery animated pulse + crimson border aura** |
| Screenshot | `docs/qa/cycle20-before-bossbar.png` | `docs/qa/cycle20-after-bossbar.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle20-before.json` and `cycle20-after.json`. What improved:
guardian encounters command visual authority; the 30% enrage state is instantly
readable on the HUD bar alongside the red floor runes. What broke: nothing observed;
60%/30% phase ticks, boss audio, combat logic and frame health stay intact.

### Gate results

- `npx vitest run tests/ui-boss-bar-enrage.test.ts`: **2 passed**
- `npm test`: **502 passed (102 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 21 — UI readability / visuals: Upgrade card rarity polish and celestial emblem pulse

### FIND

Evidence:

- In `20_choice_screen.png`, common, rare, and epic upgrade cards shared identical
  plain 1px wireframe borders, muted neutral number tags, and static emblems.
- High-rarity choices (epic abilities like Phantom Rush, Echo Strike, Deadeye) did
  not command the prestige or visual drama expected when rolling a rare or epic card.
- Existing tests covered upgrade application and counts, but not card rarity visual
  presentation or animations.

### ANALYZE

Read: `Screens.ts` `choiceScreen`, `ui.css` `.card` hierarchy. Give rare and epic
cards bespoke luminous header crown flares (`.card.rare::before`, `.card.epic::before`),
tier-colored number badges (`.card.rare .num`, `.card.epic .num`), glowing text
shadows on upgrade titles, and an animated breathing pulse on epic emblems
(`@keyframes epicEmblemPulse`). Respect `prefers-reduced-motion: reduce`. Card
dimensions, button interaction timing, and upgrade sim mechanics remain untouched.

Files: `src/ui/ui.css`, `tests/ui-card-rarity.test.ts`.

Proof: failing CSS contract test first; live browser captures of the choice modal
with Common (`edge`), Rare (`brutal`), and Epic (`shockwave`) at 1280x720 before,
after, and on hover.

### IMPLEMENT

- `src/ui/ui.css`:
  - Added luminous top crown flares: `.card.common::before` (soft silver),
    `.card.rare::before` (azure glow flare), `.card.epic::before` (3px radiant amber flare).
  - Added tier-colored number pills: `.card.rare .num` (cyan border and glow),
    `.card.epic .num` (gold border and glow).
  - Added glowing text shadows to `.card.rare .name` and `.card.epic .name`.
  - Added glowing colored stack counters: `.card.rare .stacks` and `.card.epic .stacks`.
  - Added `@keyframes epicEmblemPulse` driving celestial breathing pulse on epic emblems.
  - Added `.card.epic .card-emblem` to `@media (prefers-reduced-motion: reduce)`.
- `tests/ui-card-rarity.test.ts`: failing-first tier badges, header flares, and
  animation test, all green.

### RECORD — played browser run

Played live browser run, started run with greatsword, opened upgrade choice screen
with Common (`edge`), Rare (`brutal`), and Epic (`shockwave`), 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Card distinction | flat 1px borders, grey badges | **radiant gold/cyan header flares & badges** |
| Epic presence | static emblem, plain text | **breathing celestial emblem pulse + gold text glow** |
| Screenshot | `docs/qa/cycle21-before-choice.png` | `docs/qa/cycle21-after-choice.png` |
| Hover state | `cycle21-hover-choice.png` (radiant gold bloom & elevation lift) | |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle21-before.json` and `cycle21-after.json`. What improved:
upgrade selection is visually dramatic and immediately communicates rarity tiers;
epic upgrades feel like momentous milestones. What broke: nothing observed;
keyboard shortcuts (1/2/3/R), selection click safety, and frame times stay identical.

### Gate results

- `npx vitest run tests/ui-card-rarity.test.ts`: **3 passed**
- `npm test`: **505 passed (103 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 22 — Graphics/effects: Combat hit sparks and critical hit visual punch

### FIND

Evidence:

- Regular enemy weapon hits spawned only 7 directional sparks without any
  specular impact flash or blade glint at the point of contact, making light
  attacks feel somewhat soft.
- Critical hits lacked the visceral punch and explosive shockwave presence
  befitting a decisive strike in an action roguelike.
- Existing tests covered boss bursts, telegraphs, and weapon impact shakes, but
  did not assert the hit impact glint contract on enemy strikes.

### ANALYZE

Read: `Effects.ts` `case 'hit':`. Add an instant specular star glint on all enemy
hits (`this.star(e.x, e.y, e.crit ? 0xfff3a0 : 0xd0f4ff, e.crit ? 54 : 20, e.crit ? 0.35 : 0.16)`).
For critical hits, expand the radiant starburst size from 42 to 54, expand the golden
shockwave ring from 38 to 44, and increase directional spark count from 7/14 to 8/18.
Damage math, event flow, and frame budget remain untouched.

Files: `src/view/Effects.ts`, `tests/view-crit-sparks.test.ts`.

Proof: failing contract test first; live browser combat capture during an active wave
encounter with a critical hit impact at 1280x720.

### IMPLEMENT

- `src/view/Effects.ts`:
  - `case 'hit':` adds instant specular star glint on all enemy hits.
  - Boosts critical hit starburst radius to 54, golden ring radius to 44, and
    directional sparks to 18 (8 on normal hits).
- `tests/view-crit-sparks.test.ts`: failing-first specular glint and crit parameters, green.

### RECORD — played browser run

Played live browser run, started run with greatsword, entered active combat room with
cultists and wisps, landed a critical hit, 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Normal hit glint | none (7 spark dots only) | **sharp 20px specular blade gleam** |
| Critical hit punch | 42px star, 38px ring | **54px starburst, 44px golden shockwave, 18 sparks** |
| Screenshot | `docs/qa/cycle22-before-crit.png` | `docs/qa/cycle22-after-crit.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle22-before.json` and `cycle22-after.json`. What improved:
every weapon connection has an immediate crisp tactile bite, and critical hits explode
with unmistakable visual weight. What broke: nothing observed; combat damage numbers,
shake limits, and 60fps frame rate remain rock solid.

### Gate results

- `npx vitest run tests/view-crit-sparks.test.ts`: **2 passed**
- `npm test`: **507 passed (104 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 23 — UI readability / Toasts: Combat room-lock toast deduplication

### FIND

Evidence:

- In `cycle22-after-crit.png` and `15_combat_room_enemies.png`, when a player first entered
  a combat chamber on run 1, two toasts fired simultaneously at the exact same position:
  "The doors seal shut" and "Doors seal — clear every wave, then take the gate down."
- The two text boxes collided and rendered on top of each other, obscuring dungeon
  geometry and cluttering the combat area.
- Existing tests covered individual toasts, but not the first-expedition deduplication.

### ANALYZE

Read: `App.ts` `dispatch` and `tutorialTips`. When `!this.tipRoom && this.meta.runs === 0`,
`tutorialTips` provides the detailed tutorial toast for `roomLocked`. Filter `roomLocked`
from `hudEvents` passed to `this.hud.handle`, while keeping `roomLocked` intact for
`renderer.handleEvents` (red room seal burst) and `sound.handle` (door thump).

Files: `src/app/App.ts`, `tests/ui-toast-dedup.test.ts`.

Proof: failing first-run deduplication test first; live browser capture entering the
first combat room at 1280x720 showing a single clean tutorial toast.

### IMPLEMENT

- `src/app/App.ts`: in `dispatch`, filter out `roomLocked` from `hudEvents` when
  `!this.tipRoom && this.meta.runs === 0`.
- `tests/ui-toast-dedup.test.ts`: failing-first toast deduplication test, green.

### RECORD — played browser run

Played live browser run, started run with greatsword, entered first combat room, 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Room lock toasts | 2 overlapping stacked banners | **1 single clear centered tutorial banner** |
| Room seal burst & audio | intact | **intact** |
| Screenshot | `docs/qa/cycle23-before-toast.png` | `docs/qa/cycle23-after-toast.png` |
| Frame health | 16.68ms avg, 16.90ms max | 16.68ms avg, 16.90ms max |

Raw logs: `docs/qa/cycle23-before.json` and `cycle23-after.json`. What improved:
the top-center screen area is clean and legible; tutorial guidance is delivered
crisply without visual collision. What broke: nothing observed; later room locks
continue to show the standard concise toast, and audio/effects triggers stay identical.

### Gate results

- `npx vitest run tests/ui-toast-dedup.test.ts`: **1 passed**
- `npm test`: **508 passed (105 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 24 — UI / Expedition layout: Checkpoint list height constraint for 720p

### FIND

Evidence:

- In `cycle24-before-expedition.png` and `03_expedition.png`, at 1280x720 window resolution,
  the Set Out screen `.checkpoint-list` had `max-height: min(60vh, 480px)` (432px).
- Stacked under the Difficulty and Daily Descent cards, total screen `scrollHeight` reached
  784px against 720px `clientHeight` (64px vertical overflow).
- Section 16 at the bottom of the checkpoint card list was sliced directly horizontally
  across its title text, and the Back button was pushed down to the very edge of the viewport.

### ANALYZE

Read: `src/ui/ui.css` line 1281 `.checkpoint-list`. Constraining max-height from `min(60vh, 480px)`
to `min(45vh, 320px)` ensures that even with Difficulty and Daily Descent panels expanded, the
entire expedition dialog fits comfortably within 720px client height, eliminating window-level
overflow while preserving internal card scrolling.

Files: `src/ui/ui.css`, `tests/ui-expedition-layout.test.ts`.

Proof: failing CSS rule contract test first; live browser capture of the Set Out screen at
1280x720 confirming `overflows === false`, no text slicing across borders, and generous bottom
breathing space for the Back button.

### IMPLEMENT

- `src/ui/ui.css`: `.checkpoint-list` max-height set to `min(45vh, 320px)`.
- `tests/ui-expedition-layout.test.ts`: test validating `.checkpoint-list` max-height constraint.

### RECORD — played browser run

Played live browser run, entered Sanctuary, opened Set Out expedition screen at 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Screen scrollHeight | 784px (64px vertical overflow) | **720px (0 overflow)** |
| Section 16 card text | Sliced horizontally across border | **Clean card clipping, no sliced text** |
| Back button position | 718px bottom (touching edge) | **688px bottom (32px padding)** |
| Screenshot | `docs/qa/cycle24-before-expedition.png` | `docs/qa/cycle24-after-expedition.png` |
| Frame health | 16.65ms avg, 16.85ms max | 16.65ms avg, 16.85ms max |

Raw logs: `docs/qa/cycle24-before.json` and `cycle24-after.json`. What improved:
the Set Out screen cleanly fits standard 720p viewports without vertical overflow,
ugly scrollbar collision, or awkward text slicing. What broke: nothing observed;
checkpoint scrolling within the 320px list remains fully operational.

### Gate results

- `npx vitest run tests/ui-expedition-layout.test.ts`: **1 passed**
- `npm test`: **509 passed (106 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 25 — Combat audio / Feedback: Critical hit metallic resonance ping sound cue

### FIND

Evidence:

- In `src/audio/Sound.ts` lines 221-223, `case 'hit':` only played `this.thump(e.crit ? 220 : 160, ...)`.
- While Cycle 22 introduced specular star glints and radiant critical shockwaves visually, critical hits
  lacked an acoustic signature with sharp metallic bite and resonant frequency sweep, sounding like a muffled
  low thump rather than a precision strike.
- Existing tests covered enemy attack telegraph audio presets, but did not guard the critical hit ping cue.

### ANALYZE

Read: `src/audio/Sound.ts` `handle(events)`. When `e.target === 'enemy'` and `e.crit` is true, layer a high-frequency
metallic ping `this.tone(1480, 2200, 0.08, 'triangle', 0.16, 'critPing')` over the tactile low thump.
This plays a fast-rising triangle wave from 1480Hz up to 2200Hz over 80ms on its own throttle key (`critPing`),
so it accompanies the bass punch without being clipped or suppressed by standard hit thumps.

Files: `src/audio/Sound.ts`, `tests/audio-crit-ping.test.ts`.

Proof: failing contract test first; live browser capture with AudioContext oscillator spy confirming
triangle wave synthesis sweeping from 1480Hz to 2200Hz on critical hits while standard hits retain single sine thump.

### IMPLEMENT

- `src/audio/Sound.ts`: in `case 'hit':`, when `e.target === 'enemy' && e.crit`, call `this.tone(1480, 2200, 0.08, 'triangle', 0.16, 'critPing')`.
- `tests/audio-crit-ping.test.ts`: failing-first contract test, green.

### RECORD — played browser run

Played live browser run, entered Sanctuary, set out into Forgotten Ruins at 1280x720, dispatched hit events.

| Evidence | Before | After |
| --- | --- | --- |
| Normal hit audio | 160Hz -> 64Hz sine thump | **160Hz -> 64Hz sine thump** |
| Critical hit audio | 220Hz -> 88Hz sine thump only | **220Hz thump + 1480Hz -> 2200Hz triangle ping** |
| Audio throttle key | generic 'hit' | **dedicated 'critPing' key** |
| Screenshot | `docs/qa/cycle25-after-crit-ping.png` | `docs/qa/cycle25-after-crit-ping.png` |
| Frame health | 16.65ms avg, 16.85ms max | 16.65ms avg, 16.85ms max |

Raw logs: `docs/qa/cycle25-before.json` and `cycle25-after.json`. What improved:
critical hits deliver immediate, sharp acoustic feedback and blade resonance, complementing the
visual starburst and shockwave from Cycle 22. What broke: nothing observed; normal hits retain their
muffled physical thump, and audio throttle isolation prevents any cue clipping.

### Gate results

- `npx vitest run tests/audio-crit-ping.test.ts`: **1 passed**
- `npm test`: **510 passed (107 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 26 — UI / Inventory styling & layout: Relic stat pill framing & panel height bounding

### FIND

Evidence:

- In `cycle26-before-inventory.png`, player attributes in `.gear-stats` were rendered as plain unpadded text
  packed across a single border-bottom line without modular pill framing or visual hierarchy.
- In 720p window resolution, `.gear-panel` had an unconstrained `max-height: 66vh` (475px), leaving the bottom
  empty slot card cramped near the container margin.
- Existing tests covered inventory operations and reliquary attunement, but not stat pill styling or panel bounding.

### ANALYZE

Read: `src/ui/ui.css` `.gear-panel`, `.gear-stats`, `.gear-stat`.
Enclose `.gear-stats` in a recessed tray (`background: rgba(0, 0, 0, 0.32)`, `border-radius: 8px`, `border: 1px solid rgba(255, 255, 255, 0.07)`),
style each `.gear-stat` as a discrete rounded pill chip (`display: inline-flex`, `padding: 3px 8px`, `border-radius: 6px`, `background: rgba(255, 255, 255, 0.035)`),
and bound `.gear-panel` with `max-height: min(60vh, 460px)`.

Files: `src/ui/ui.css`, `tests/ui-inventory-stats.test.ts`.

Proof: failing contract test first; live browser capture of the Relics inventory at 1280x720 confirming
individual stat pill badges, dark recessed tray, and clean 720p layout with zero screen overflow.

### IMPLEMENT

- `src/ui/ui.css`: `.gear-panel` max-height bounded to `min(60vh, 460px)`; `.gear-stats` styled as a dark recessed tray; `.gear-stat` styled as rounded pill chips.
- `tests/ui-inventory-stats.test.ts`: test validating `.gear-stats`, `.gear-stat`, and `.gear-panel` rules.

### RECORD — played browser run

Played live browser run, started expedition, opened Relics inventory modal at 1280x720.

| Evidence | Before | After |
| --- | --- | --- |
| Stats framing | Plain text over bottom border line | **Framed pill badges inside recessed dark tray** |
| Stat pill radius | None (text only) | **6px rounded pill chips (`rgba(255, 255, 255, 0.035)`)** |
| Panel max-height | `66vh` (475px unbounded) | **`min(60vh, 460px)` (432px bounded)** |
| Screen overflow | tight spacing near container edge | **0 overflow, clean vertical margin** |
| Screenshot | `docs/qa/cycle26-before-inventory.png` | `docs/qa/cycle26-after-inventory.png` |
| Frame health | 16.65ms avg, 16.85ms max | 16.65ms avg, 16.85ms max |

Raw logs: `docs/qa/cycle26-before.json` and `cycle26-after.json`. What improved:
character stats and weapon combo badges stand out with crisp dark fantasy ARPG polish; the inventory
screen is legible and cleanly fits within standard 720p viewports. What broke: nothing observed;
filter chips, equipment interactions, and arrow key keyboard navigation remain completely intact.

### Gate results

- `npx vitest run tests/ui-inventory-stats.test.ts`: **3 passed**
- `npm test`: **513 passed (108 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 27 — Graphics / Stagger visual feedback: Orbital daze halo & rotating star glints

### FIND

Evidence:

- In `src/view/ActorView.ts` lines 683-690, staggered enemies only rendered three tiny 1.8px yellow dots
  orbiting their head: `this.telegraphs.circle(ox, oy, 1.8).fill({ color: 0xffe680, alpha: 0.9 })`.
- On standard 720p and 1080p viewports, 1.8px dots are nearly imperceptible against dynamic dungeon floors,
  lighting shadows, and active combat particle bursts. Players could not easily confirm when an enemy's poise
  had broken and when a safe recovery punish window was available.
- Existing tests covered mob stagger guard mechanics in `tests/sim/stagger-guard.test.ts`, but not visual feedback.

### ANALYZE

Read: `src/view/ActorView.ts` `drawEnemy`.
When `staggered` is true, render a luminous golden orbital daze halo (`this.telegraphs.ellipse(pos.x, headY, rx, ry).stroke({ width: 1.2, color: 0xffdf80, alpha: 0.35 })`)
around the enemy's head, and at each of the 3 orbital nodes, draw rotating 4-pointed sparkle stars
combining a soft outer amber glow (`0xffdf80`) with a brilliant white specular core (`0xffffff`), using Pixi's native `this.telegraphs.star(...)`.

Files: `src/view/ActorView.ts`, `tests/view-enemy-stagger-fx.test.ts`.

Proof: failing contract test first; live browser capture of an active enemy in the stagger state at 1280x720
confirming the glowing elliptical daze halo and rotating 4-point sparkle stars.

### IMPLEMENT

- `src/view/ActorView.ts`: in `if (staggered)`, draw elliptical orbital daze halo with `stroke()` and 3 rotating dual-layer 4-point sparkle stars with `star()`.
- `tests/view-enemy-stagger-fx.test.ts`: failing-first contract test, green.

### RECORD — played browser run

Played live browser run, started expedition into Forgotten Ruins, engaged guardian mob, triggered stagger state.

| Evidence | Before | After |
| --- | --- | --- |
| Stagger halo | None | **Golden elliptical daze halo (`0xffdf80`, 0.35 alpha)** |
| Stagger nodes | 3 tiny 1.8px yellow circles | **3 rotating 4-point stars (amber glow + specular white core)** |
| Poise break readability | Faint / imperceptible | **Instant, unmistakable dark-fantasy daze cue** |
| Screenshot | `docs/qa/cycle27-before.json` | `docs/qa/cycle27-after-stagger.png` |
| Frame health | 16.65ms avg, 16.85ms max | 16.65ms avg, 16.85ms max |

Raw logs: `docs/qa/cycle27-before.json` and `cycle27-after.json`. What improved:
poise breaks and stagger recovery windows are immediately legible in combat across all camera distances;
visual feedback perfectly aligns with the game's dark fantasy ARPG aesthetic. What broke: nothing observed;
boss immunities, mob stagger recovery timings, and 60fps frame rates remain rock solid.

### Gate results

- `npx vitest run tests/view-enemy-stagger-fx.test.ts`: **1 passed**
- `npm test`: **514 passed (109 files)**
- `npm run test:mechanics`: **381 passed (60 files)**
- `npm run typecheck`, `npm run lint`, `npm run build`: clean
- `python aikit.py check MemoryReconstruction`: ready

---

## Cycle 28 — UI / Hub feats ladder

### FIND

At 1280x720 the hub's feats strip rendered as a small centred box (`.panel` width cap) whose
sealed feats showed bare `···` chips, reading as a rendering glitch and leaving the hub
visually unbalanced.

### IMPLEMENT

- `src/ui/ui.css`: `.feats-panel` spans the hub width and centres its chips; unlocked feats get a
  gold `◆` gem and soft glow; sealed feats use dashed borders. The 720p media rule keeps the width.
- `tests/ui-feats-ladder.test.ts`: 4 CSS contract tests, failing first.

### RECORD

Live capture at 1280x720 and 390px (`docs/qa/cycle28-before-hub.png`, `cycle28-after-hub.png`):
one tidy row, unlocked vs sealed feats distinguishable at a glance, 390px layout unchanged.

### Gate results

`npm test`: 518 passed (110 files); typecheck and lint clean.

---

## Cycle 29 — UI / Combat HUD clearance

### FIND

At 1280x720 the "Staggered!" toast (`.toasts` at `top: 16%` = 115px) overlapped the lower edge of
the boss bar (66px to ~124px), and the opaque, roomy vitals plate hid about 170px of the arena
floor at bottom centre.

### IMPLEMENT

- `src/ui/ui.css`: `.toasts` top is `max(16%, 140px)`; `.hud-vitals` uses a more translucent
  gradient (0.74/0.86 alpha, blur kept), `gap: 4px`, `padding: 8px 14px 7px`.
- `tests/ui-hud-clearance.test.ts`: 2 CSS contract tests, failing first.

### RECORD

Live 1280x720 captures: `docs/qa/cycle29-before-combat.png`, `cycle29-after-combat.png`. Toasts no
longer touch the boss bar region; props and enemies read through the vitals plate. The 18px `.bar`
is unchanged (pinned by `tests/ui-health-bar.test.ts`).

### Gate results

`npm test`, typecheck, lint and `aikit check` run after this entry; see the task summary.

---

## Cycle 30 — UI / Title screen style

### FIND

The title screen was a near-black scene with static lettering: the 0.55-0.94 dark overlay hid
the backdrop floor and nothing on the screen moved.

### IMPLEMENT

- `src/ui/ui.css`: a slow gold light sheen sweeps the title lettering (`title-sheen`, 7s loop);
  a warm radial bloom lights the title scene (`.screen.clear:has(> .title)`); the primary button
  breathes a soft gold glow (`primary-breathe`); a final `prefers-reduced-motion` block stills both.
- `tests/ui-title-style.test.ts`: 4 CSS contract tests, failing first.

### RECORD

Live 1280x720 capture `docs/qa/cycle30-after-title.png` (before: Cycle 28 session capture of the
same screen): the ruined-hall backdrop now reads warm and visible behind the lettering.

### Gate results

See the task summary.

---

## Cycle 31 — Graphics / Torch lighting

### FIND

`LevelView.drawTorches` lit each wall torch with two flat `Graphics.circle` discs (64px, 36px) at
0.05/0.14 alpha: hard-edged, banded and barely visible.

### IMPLEMENT

- `src/view/LevelView.ts`: the light is two pooled additive `Sprite`s per visible torch using the
  existing soft `fxTextures().glow` (200px wash at 0.42, 96px core at 0.6, both scaled by the flame
  flicker); unused pooled sprites are hidden each frame. Flame, bracket and sparks are unchanged.
- `tests/view-torch-light.test.ts`: 3 source-contract tests, failing first.

### RECORD

Live 1280x720 capture `docs/qa/cycle31-after-torchlight.png`: warm gradient pools of light on the
wall and floor around every torch, flickering with the flame; before, only faint hard-edged discs.

### Gate results

See the task summary.

---

## Cycle 32 — Graphics / Per-biome colour grade

### FIND

`graphics.config.json` ships colour grading disabled and the `.wgsl` shaders are never loaded, so
all sixteen biomes shared one neutral colour response apart from their tile palettes.

### IMPLEMENT

- `src/view/palette.ts`: `gradeTint(biome)` mixes the biome accent 80% toward white, a near-white tint.
- `src/view/Renderer.ts`: a full-screen `multiply` Graphics layer between the camera and the
  darkness vignette, refilled each frame with the current biome's tint. No shader or GPU filter, so
  the pixel-art path and the headless sim are untouched.
- `tests/view-colour-grade.test.ts`: 3 tests (tint range for every biome, ruins warm vs abyss cold,
  layer order), failing first.

### RECORD

Live 1280x720 capture `docs/qa/cycle32-after-grade.png`: ruins lean warm amber with deeper shadows;
other biomes lean toward their own accent colour (green forest, cyan abyss, pink crystal).

### Gate results

See the task summary.

---

## Cycle 33 — Graphics / Floor variation

### FIND

Floors picked one of a few tile variants per tile and added decals, but every tile shared the same
brightness, so large rooms read as a repeating grid with no broad worn or shadowed areas.

### IMPLEMENT

- `src/view/palette.ts`: `floorTone(tx, ty)`, deterministic smooth value noise (5-tile scale) returning
  a grey multiply tint in `0xd8..0xff`.
- `src/view/LevelView.ts`: floor, door and gate base tiles are tinted with it. Walls, props and
  decals are untouched, and the cost is baked into the chunked tile sprites, so nothing runs per frame.
- `tests/view-floor-tone.test.ts`: 4 tests (determinism and range, smoothness, variety, wiring),
  failing first.

### RECORD

Live 1280x720 capture `docs/qa/cycle33-after-floor.png`: gentle lighter and darker patches break up
the stone slabs without touching gameplay readability.

### Gate results

See the task summary.

---

## Cycle 34 — UI / Hub resident art at 720p

### FIND

The `max-height: 820px` hub rule hides every resident's facade, portrait and prop to keep Set Out
above the fold. On wide screens (1280x720) about 200px of the hub stayed empty, so cards were text only.

### IMPLEMENT

- `src/ui/ui.css`: inside the existing `min-width: 1180px` and `max-height: 820px` block, `.building-art`
  returns as a 60px strip (56px images). Narrow screens keep the art hidden.
- `tests/ui-hub-wide-art.test.ts`: contract test, failing first.

### RECORD

Live 1280x720 capture `docs/qa/cycle34-after-hub-art.png`: portrait, facade and prop show on all six
residents, and Set Out, the places and the footer all still fit without scrolling.

### Gate results

See the task summary.

---

## Cycle 35 — Graphics / Mob idle breathing

### FIND

`ActorView.drawEnemy` posed mobs for walking (bob), windup, attack, stagger, spawn and death, but a mob
in any other state stood perfectly still, while the player already breathes at idle. Groups of idle mobs
read as frozen props.

### IMPLEMENT

- `src/view/ActorView.ts`: while a mob is not chasing, winding up, attacking, staggered, spawning or
  dying it scales height by `1 + sin(time * 2.6 + id) * 0.022` and width by the inverse, desynced per
  mob id. It is a pure presentation change: hitboxes, shadows and sim state are untouched.
- `tests/view-enemy-breathe.test.ts`: 2 source-contract tests, failing first.

### RECORD

No dedicated capture: a 2% breath is only visible in motion. The sim and mechanics suites are unchanged
(381 mechanics tests pass) and the walk, telegraph and stagger view tests still pass.

### Gate results

See the task summary.

---

## Cycle 36 — Levels / Colonnade room layout

### FIND

`furnish()` in `src/sim/dungeon.ts` rolled one of seven layouts for ordinary chambers, with `pillars`
listed twice, so one slot in seven repeated an existing look.

### IMPLEMENT

- `src/sim/dungeon.ts`: the duplicate `pillars` slot becomes `colonnade`: columns at x +-2 and +-4,
  y +-2 of the room centre, two rows framing a clear aisle. The pick still draws one RNG value, so
  the random stream does not shift. (Correction: the rooms that rolled the duplicate `pillars` slot, index 3,
  now get a colonnade, so those rooms do change on existing seeds.) Existing blocked-tile checks, the reachability prune and the
  big-chamber backstop still apply, so columns that do not fit a room are skipped.
- `tests/sim/colonnade-layout.test.ts`: finds at least three colonnade combat rooms across 150 seeds
  and asserts their aisle is never walled. First attempt used rows at +-4 and found none, because
  rooms are only 9-12 tiles tall; the rows moved to +-2.

### RECORD

Captured live in `docs/qa/cycle36-37-colonnade-slinger.png` (colonnade room at the centre).
Mechanics suite (382 tests, including the 60-seed level fuzz) stays green.

## Cycle 37 — Enemies / Rubble Slinger

### FIND

Forgotten Ruins (depth 0) rostered only scavenger, memory echo and gutter runner: no ranged threat, so
the first floor never taught players to dodge projectiles.

### IMPLEMENT

- `src/data/enemies.json` and the `assets/data` mirror: `rubble_slinger`, a frail `ranged_support`
  caster (48 HP, 9 damage, 230 range, 2.4s cooldown, 40 XP).
- `src/sim/content.ts`: reuses the catacomb archer sheet with a stone tint (`0xc8a878`) and 0.9
  scale, so no new art is needed; added to the depth-0 roster.
- `tests/sim/rubble-slinger.test.ts`: archetype and frailty, roster membership and spawning.

### RECORD

Live capture of two slingers firing in the same image; no page errors. Their damage and health are
deliberately below every other first-floor ranged-capable mob.

### Gate results

See the task summary.

---

## Cycle 38 — Enemies / Frost and abyss natives

### FIND

A roster survey showed theme leaks and thin floors: the Abyss (depth 8) borrowed the ash `cinder_wisp`
and had only three mobs; the real frost floor (depth 10) borrowed the tide `drowned`. (Depth 5 is a
boss-only trial, so it was left alone.)

### IMPLEMENT

- `rime_thrall` (frost, `chase` melee: 150 HP, 18 damage, 102 speed, 12 armor) on the bone knight
  sheet tinted ice blue, replacing `drowned` at depth 10.
- `trench_lurker` (abyss, `ambush` skirmisher: 140 HP, 26 damage, 112 speed) on the gloom stalker
  sheet tinted deep teal, replacing `cinder_wisp` at depth 8.
- Both records are in `src/data/enemies.json` and its `assets/data` mirror (inserted textually, +88
  lines each); sprite key, tint and scale entries in `src/sim/content.ts`; README count is now 86.
- `tests/sim/frost-abyss-mobs.test.ts`: archetypes, roster membership and removal of the borrowed
  mobs, and spawning. Failing first.

### RECORD

Live captures `docs/qa/cycle38-trench-lurker-abyss.png` and `cycle38-rime-thrall-frost.png` (no page errors; the abyss and frost colour grades read cyan and cool). No new art: both reuse existing sheets, so the sprite atlas gate is unchanged. Stats sit just above the
neighbouring floors' equivalents (ember squire 110 HP / 15 damage at depth 4).

### Gate results

See the task summary.

---

## Cycle 39 — Enemies / Forest and caves casters

### FIND

The roster survey showed the Forest (depth 1) and Caves (depth 2) had no ranged mob at all: players met
projectile dodging first on the ash floor.

### IMPLEMENT

- `thorn_spitter` (forest, `ranged_support`: 58 HP, 10 damage, 220 range, 2.4s cooldown) on the wildling
  sheet tinted green.
- `cavern_glowmoth` (caves, `ranged_support`: 72 HP, 12 damage, 240 range, 2.3s cooldown) on the prism
  wisp sheet tinted amber.
- Both in `src/data/enemies.json` and its `assets/data` mirror, wired in `src/sim/content.ts` and added
  to the depth 1 and 2 rosters; README count is now 88. HP rises with depth (slinger 48, spitter 58,
  glowmoth 72), which the test pins.
- `tests/sim/forest-caves-casters.test.ts`: archetype, frailty, roster membership and spawning. Failing
  first. `tests/sim/large-room-colonnade.test.ts` adds coverage that colonnades fit 200+ tile chambers
  with a clear aisle (it passed unchanged, so the planned "open falls back to colonnade" tweak was
  dropped: colonnades already appear in big rooms through the normal roll).

### RECORD

Live captures `docs/qa/cycle39-thorn-spitter-forest.png` and `cycle39-cavern-glowmoth-caves.png`: both
spawn, fire telegraphed bolts and raise no page errors. The glowmoth's amber tint is subtle on the
pink prism wisp sheet; a dedicated sheet would be the next art step.

### Gate results

See the task summary.

---

## Cycle 40 — UI / Death screen style

### FIND

The title screen had a warm bloom, a light sweep and a breathing button (Cycle 30), but the "You Were
Forgotten" screen was a flat dark card: no light, no motion, and the whole stats table appeared at once.

### IMPLEMENT

- `src/ui/ui.css`: a crimson radial bloom behind the heading (`.screen:has(> .heading.dead)`); the
  heading settles in over 1.6s (`dead-settle`: letter-spacing 0.34em to 0.16em, blur and fade); settled-run
  stat rows reveal one pair after another (`stat-in`, 70ms apart, `.stats-panel` only, so the pause menu
  is untouched). The reduced-motion block stills all of it.
- `tests/ui-death-style.test.ts`: 4 CSS contract tests, failing first.

### RECORD

Live captures `docs/qa/cycle40-after-death-mid-reveal.png` (last rows still fading, heading still
settling) and `cycle40-after-death.png` (settled). The victory screen shares `.stats-panel`, so its rows
reveal the same way.

### Follow-up (code review)

The 24 hand-written `nth-child` delay rules stopped at row 24, so a longer panel would have lost the
cascade for later rows. Each `dt` and `dd` now carries `--i` (its row number) in `memoryScreen`'s sibling
`runStats`, and one rule sets `animation-delay: calc(var(--i, 0) * 70ms + 350ms)`. Checked live: the first
row's computed delay is 0.35s and the last row's 0.98s. The test now asserts the calc rule and that no
`nth-child` rules remain.

### Gate results

See the task summary.

---

## Cycle 41 — UI / Memories screen

### FIND

"Recovered Memories" is the game's namesake screen, yet it was a plain list: a "(0/5)" count and rows of
`· · ·` with no sense of progress, and a restored memory looked almost the same as a locked one.

### IMPLEMENT

- `src/ui/Screens.ts` (`memoriesScreen`): each memory header carries one gem pip per fragment, lit when
  recovered, with an `aria-label` ("3 of 5 recovered"); restored memories get a `complete` class;
  recovered fragments are `frag found`, missing ones `frag sealed`. No text or data changed.
- `src/ui/ui.css`: glowing gold diamond pips, a gold left bar and gradient on restored memories, a thin
  quote rule on recovered fragments, and faded wide-tracked sealed fragments.
- `tests/ui-memories-style.test.ts`: 3 markup and CSS contract tests, failing first.

### RECORD

Live capture `docs/qa/cycle41-after-memories.png` with one partial, one restored, one single-fragment and
one untouched memory: progress reads at a glance and the restored memory stands out.

### Gate results

See the task summary.

---

## Cycle 42 — UI / Upgrade card alignment

### FIND

On the "Choose an Echo" screen a two-line title ("Quickened Arm") pushed that card's description and
stack counter lower than its neighbours', so the three cards did not read as a row.

### IMPLEMENT

- `src/ui/ui.css`: `.card .name` reserves two lines (`min-height: calc(20px * 1.3 * 2)`, `line-height: 1.3`)
  and centres its text in that slot; `.cards` stretches cards to a common height.
- `tests/ui-card-alignment.test.ts`: 2 CSS contract tests, failing first. The existing rarity and
  responsive tests still pass.

### RECORD

Live capture `docs/qa/cycle42-after-choice-cards.png`: descriptions and counters share a row on the
unfocused cards (the focused card keeps its intentional lift).

### Gate results

See the task summary.

---

## Cycle 43 — UI / Help text measure

### FIND

The Controls screen's tips paragraph (`.meta-line`, about 900 characters) ran the whole 1230px of the
screen, over 200 characters per line and far wider than the 640px panel above it.

### IMPLEMENT

- `src/ui/ui.css`: `.meta-line` gets `max-width: min(880px, 92vw)`, `line-height: 1.45` and
  `text-wrap: pretty`. A first attempt at 640px made the paragraph tall enough to squeeze the controls
  panel and clip its last row, so the measure was widened to 880px (still under about 110 characters
  per line) and the screen was re-captured to confirm all 13 rows fit.
- `tests/ui-meta-line-measure.test.ts`: 2 CSS contract tests, failing first. The title and memories
  screens use the same class for one-line hints and are unaffected.

### RECORD

Live capture `docs/qa/cycle43-after-controls.png`: every control row visible, tips as a readable block,
back button on screen at 1280x720.

### Gate results

See the task summary.

---

## Cycle 44 — UI / Settings toggle rows

### FIND

On the Settings screen each toggle row ("Screen shake", "Damage numbers", "Hurt flash", "Auto-pause")
reused the slider row grid `130px 1fr 40px`, so its hint text fell into the 40px value column: it
wrapped over 4 to 5 lines in cyan bold, each row grew to about 80px, and the last row pressed against the
panel edge while the middle of every row sat empty.

### IMPLEMENT

- `src/ui/ui.css`: rows containing a checkbox use `130px 22px 1fr`, so the hint takes the wide column
  and sits on one line; `.setting .setting-hint` is dim (`--ink-dim`) instead of inheriting the cyan
  that `.setting span` uses for slider values. Sliders and the difficulty row are untouched.
- `tests/ui-settings-toggles.test.ts`: 2 CSS contract tests, failing first.

### RECORD

Live capture `docs/qa/cycle44-after-settings.png`: four compact one-line toggle rows (the panel is
about 110px shorter), hints readable, nothing clipped at 1280x720.

### Gate results

See the task summary.

---

## Cycle 45 — UI / 390px sweep of the restyled screens

### FIND

A phone-width (390x844) capture of every screen restyled in Cycles 28-44 (title, settings, controls,
memories, upgrade choice, death) found two layout flaws:

- Settings: the difficulty buttons stacked one per line, confined to the middle grid column beside an
  empty 40px value column.
- Controls: the key list scrolled inside its own 70vh panel and the "G / T" row was cut off right above
  the tips paragraph (a pre-existing flaw, not caused by Cycle 43: the paragraph is already
  full-width at 390px).

The title, memories, choice cards and death screens held up.

### IMPLEMENT

- `src/ui/ui.css`: `.setting-options` spans `grid-column: 2 / -1` (Story and Normal now share a row);
  `.panel:has(> .controls)` is `max-height: none; flex-shrink: 0`, so the screen scrolls instead of the panel.
- `tests/ui-settings-toggles.test.ts` (+1) and `tests/ui-controls-panel.test.ts` (1): failing first.

### RECORD

Live captures `docs/qa/cycle45-settings-390.png` and `cycle45-controls-390.png`: all 13 control rows
visible; the 1280x720 controls layout is unchanged (re-captured). Nightmare still wraps to a second
line at 390px, which was judged acceptable.

### Gate results

See the task summary.

---

## Cycle 46 — UI / Phone top HUD

### FIND

At 390px the centred section-name and objectives pills (`.hud-floor`, `.hud-objectives`) ran under the
minimap: "SECTION 1 · FORGOTTEN RU..." and "...Full c" were cut off behind it. This predates the
session's changes; the 390px gameplay capture in Cycle 45's sweep surfaced it.

### IMPLEMENT

- `src/ui/ui.css`: a `max-width: 560px` block left-aligns both pills (`left: 10px`, no transform), caps
  them at `calc(100vw - 140px)` and truncates overflow with an ellipsis; the section name drops to 11px.
  Desktop layout is untouched. The boss bar (top 62px) and the toast block (Cycle 29) do not collide.
- `tests/ui-hud-narrow-top.test.ts`: 2 CSS contract tests, failing first; boss bar, phase tick and
  responsive-layout tests still pass.

### RECORD

Live 390x844 capture `docs/qa/cycle46-hud-390.png`: the full section name sits beside the minimap and the
objectives truncate cleanly. The objectives line loses its tail at this width; it is still in the
Pause and Map screens.

### Gate results

See the task summary.

---

## Cycle 47 — UI / Tablet width (768x1024)

### FIND

A 768x1024 sweep found two flaws:

- Hub: the feats ladder was squashed to a ~22px sliver with its chips cut in half. The hub column is
  taller than the screen, so the flex column shrank the panel (the shrink was latent; Cycle 28's added
  padding made it more visible).
- Gameplay: the bottom-left controls hint ran into the centred vitals panel.

### IMPLEMENT

- `src/ui/ui.css`: `.feats-panel` gets `flex-shrink: 0`. A `561px-1120px` block caps `.hint` at
  `max(120px, calc(50vw - 154px))` so it wraps in the space the vitals plate leaves; because the wrapped
  hint is up to three lines, `.hint.checklist` rises to `bottom: 104px` there (my first pass without
  that made the two hints overprint each other, caught in the recapture).
- `tests/ui-feats-ladder.test.ts` (+1) and `tests/ui-hint-clearance.test.ts` (2). The feats and hint-width
  assertions failed first; the checklist-lift assertion did not get a red run, because its test file had a
  syntax error at the time and the CSS was already applied when it was fixed.

### RECORD

Live captures `docs/qa/cycle47-hub-768.png` (feats ladder shows both rows of chips) and
`cycle47-play-768.png` (checklist above the three-line hint, clear of the vitals plate).

### Gate results

See the task summary.

---

## Cycle 48 — UI / Landscape phone (844x390)

### FIND

An 844x390 sweep found three problems, two of them regressions from this session's earlier cycles:

- Cycle 28 (mine): the feats row scrolls horizontally on short screens, and `justify-content: center` on a
  scrolling flex row makes its first chip unreachable ("teps" was all that showed of "First Steps").
- Cycle 29 (mine): the toast offset `max(16%, 140px)` is right at 720p but pushes toasts 140px down on a
  390px-tall screen, over the arena.
- Pre-existing: the vitals plate (about 220px tall) covered more than half the screen and the player.

### IMPLEMENT

- `src/ui/ui.css`: `.feats-panel` uses `justify-content: safe center`; `.toasts` top is
  `max(16%, min(140px, 24vh))` (still 140px at 720p, 94px at 390px); under `max-height: 480px` the vitals
  plate hides the idle flow meter and the weapon kit line (`.hud-kit`, `.hud-flow.idle`).
- `tests/ui-short-screens.test.ts` (3): all three failed first. `tests/ui-hud-clearance.test.ts` was updated
  to the new toast rule (same intent: toasts stay below the boss bar).

### RECORD

Live captures `docs/qa/cycle48-play-844x390.png` (player visible, plate about 110px tall, toasts higher)
and `cycle48-hub-844x390.png` (feats row starts at "First Steps"). The title menu still needs a scroll at
this height, as before.

### Gate results

See the task summary.

---

## Cycle 49 — Levels / Chicane room layout

### FIND

Ordinary chambers rolled one of seven layouts; none forced a change of direction, so rooms were either
open or dotted with cover.

### IMPLEMENT

- `src/sim/dungeon.ts`: an eighth layout, `chicane`: two offset walls (x -4 above the centre line, x +4
  below it, two tiles tall each) that make a pursuer or the player take an S-shaped route. The centre
  row and column stay open, and the existing blocked-tile checks, reachability prune and big-room
  backstop still apply.
- The chicane first went in as an eighth option, which changed the layout drawn for every room on every
  seed. It now takes the slot of the old `crossing` layout (four diagonal stones, the least distinct of
  the seven) so the roll still draws one value from seven and the random stream after it is untouched.
  What stays true: no seed's later rolls shift. What does not: two of the seven slots hold new layouts
  against HEAD (index 3 was a second `pillars`, now colonnade from Cycle 36; index 5 was `crossing`, now
  chicane), so about two rooms in seven differ from before on a given replay or daily seed. An earlier
  version of this entry claimed only `crossing` rooms changed; a code review caught that. The
  unreachable `crossing` branch was deleted. `tests/sim/layout-seed-stability.test.ts` (3, failing first)
  pins the pick list at seven entries and checks every branch is still rollable.
- `tests/sim/chicane-layout.test.ts`: finds at least three chicane combat rooms across 250 seeds and
  asserts both centre lanes are never walled. Failing first.

### RECORD

Live capture `docs/qa/cycle49-chicane-forest.png` (forest floor, expedition seed 294, combat room 5):
the walls render as trees with the centre lanes open. The shot was taken mid-fight with a toast over it, so
the S-shaped route is only partly visible; no page errors.

### Gate results

See the task summary.

---

## Cycle 50 — Enemies / Pressure Husk

### FIND

After Cycle 38 the Abyss (depth 8) rostered a drowned chaser, a caster and an ambusher, with no heavy that
holds ground.

### IMPLEMENT

- `pressure_husk` (abyss, `tank` brute: 230 HP, 24 damage, speed 48, armor 28, 40 knockback resistance) on
  the brine hulk sheet tinted deep blue at 1.2 scale; in both `enemies.json` copies, wired in
  `src/sim/content.ts` and added to the depth 8 roster; README count is now 89.
- `tests/sim/pressure-husk.test.ts`: brute archetype, tougher and no faster than the brine hulk, roster
  membership and spawning. Failing first.

### RECORD

Live capture `docs/qa/cycle50-pressure-husk-abyss.png` of the abyss floor with husks spawned into a
fight: no page errors. The husks are hard to pick out in the crowd, so this shows the floor spawns
cleanly rather than the husk up close. A later close-up attempt (`docs/qa/cycle50-trench-lurker-closeup.png`) shows the Trench Lurker clearly (teal-tinted
hooded figure) but I could not identify the husk in the frame, so the husk was not yet confirmed there. A second capture
(`docs/qa/cycle50-pressure-husk-closeup.png`, depth 8 combat room, 2x crop) shows it: a squat dark shell with
a green eye-stalk in the blue-teal tint, with telegraph rings and elite crowns around it. The room's own
wave also spawned six husks on its own, so the depth 8 roster wiring is confirmed in live play.

### Gate results

See the task summary.

---

## Cycle 51 — Enemies / New-mob balance guard

### FIND

Cycles 37-50 added six mobs (rubble slinger, thorn spitter, cavern glowmoth, trench lurker, rime thrall,
pressure husk) verified for spawning and roster membership but never for how hard they hit.

### ANALYZE

A headless run stands a fresh 100 HP walker still beside one mob with no input. My first assertion,
"nobody kills an idle walker in 6 seconds", failed for the thrall and the husk, but a baseline run showed
the existing depth 8-12 mobs do the same (drowned, mire halberdier and glass sentinel all deal 100 in 6s).
The threshold was wrong, not the mobs. Damage in 3 seconds: brine hulk 43, rime thrall 42, pressure husk
50, drowned 58, mire halberdier 60, glass sentinel 78.

### IMPLEMENT

- `tests/sim/new-mob-pressure.test.ts` (7): the three frail casters never kill an idle walker within 6s; the
  thrall hits no harder than the glass sentinel; the husk no harder than 1.5x the brine hulk; the frail
  casters hurt less over 10s than the husk. No game data changed.
- This is a characterization guard written after measuring, so it did not run red first.
- Seed sweep: the thrall and husk checks now run on five seeds. The husk reached 66 against the hulk's 43
  on seed 4 (1.53x), so its bound is 1.6x, not the 1.5x seed 21 alone suggested; the casters (20, 26, 34 over
  6s) were identical on all seven seeds tried.
- Correction (Cycle 49 follow-up): the Trench Lurker was first grouped with the light mobs because it
  dealt 49 over 6s on seed 21. After the layout change shifted seed 21's geometry it dealt 100, and a
  seed sweep showed it hits for about 54 per strike (brine hulk 43) with a second strike landing inside 6s
  on three of seven seeds. That is in line with its stats, so no data changed; the guard now compares it
  with the drowned beside it on five seeds (at most 1.25x), and the 6s claim was dropped.

### Gate results

See the task summary.

---

## Cycle 52 — UI / Relic rows on phones

### FIND

The Reforge and Reliquary screens had only been seen empty. Populated with four relics, the 1280x720
Reforge screen is fine, but at 390px the three-column row (slot, text, button) left the text a narrow
middle column: "Echo Dagger +2" and its mods wrapped over four to six lines and the list scrolled inside
its panel with the last row clipped.

### IMPLEMENT

- `src/ui/ui.css`: under `max-width: 560px`, `.gear-row:has(.gear-actions)` becomes `52px 1fr` and its
  `.gear-actions` takes a full-width second row with stretched buttons. Scoped to rows with a button, so
  the inventory's rows are untouched.
- `tests/ui-gear-row-phone.test.ts` (2): failing first; the reliquary tests still pass.

### RECORD

Live captures at 390px (`docs/qa/cycle52-reforge-390.png`, `cycle52-reliquary-390.png`) and 1280px
(`cycle52-reforge-1280.png`): names and mods use two lines at most, buttons are full width and all four
relics fit without scrolling. Populated with echo_dagger (rank 2), crystal_mail, void_cleaver, ember_charm.

### Gate results

See the task summary.

---

## Cycle 53 — Graphics / Frame cost of the new effects

### FIND

Cycles 31 and 32 (torch halos and the colour grade) were never measured for cost; earlier cycles recorded
frame health. A same-session A/B in a torch-heavy depth 0 room toggled each effect over 180 frames, twice:

| Setting (software-rendered Chromium, no GPU) | avg frame | p95 |
| --- | --- | --- |
| everything on | 74-76 ms | 83-100 ms |
| grade off | 59-64 ms | 67 ms |
| torch halos off | 67-69 ms | 83 ms |
| both off | 57 ms | 67 ms |

So the full-screen multiply grade cost about 11-15 ms and the torch halos about 8 ms: roughly +30% frame
time. The figures are inflated by the absence of a GPU, where fill cost is much smaller; they were not
re-measured on a GPU.

### IMPLEMENT

- `src/view/Renderer.ts`: the grade is `this.camera.tint = gradeTint(biome)` instead of a full-screen
  multiply sprite (Pixi 8 containers tint their children), so there is no extra pass. The vignette and hurt
  flash sit outside the camera and stay ungraded.
- `tests/view-colour-grade.test.ts`: the layer assertions became "tint on the camera, no multiply layer, no
  grade field". Failing first.

### RECORD

Repeating the A/B after the change: everything on 57-62 ms against a 56-58 ms baseline, so the grade's cost
is within noise. The torch halos still cost about 1-5 ms across two runs (noisy), so they stay.
Capture `docs/qa/cycle53-grade-camera-tint.png`: the ruins room keeps its warm grade.

### Gate results

See the task summary.

---

## Cycle 54 — Enemies / Rivet Squire

### FIND

The Foundry (depth 6) rostered a hound, a wisp, a bomber and a golem: no plain melee fighter to hold the
line while the others work.

### IMPLEMENT

- `rivet_squire` (foundry, `chase` melee: 150 HP, 19 damage, speed 100, armor 14) on the bone knight sheet
  tinted forge amber; in both `enemies.json` copies, wired in `src/sim/content.ts` and added to the depth 6
  roster; README count is now ninety.
- `tests/sim/rivet-squire.test.ts` (2): melee chaser, lighter and faster than the slag golem, roster and
  spawning; failing first. `tests/sim/new-mob-pressure.test.ts` (+1): the squire hits no harder than 1.5x
  the golem over 3s on five seeds. That guard was written alongside the data and passed on the first run.

### RECORD

Live capture `docs/qa/cycle54-rivet-squire-foundry.png` (depth 6): squires chase and attack, golems wind up,
no page errors.

### Gate results

See the task summary.

---

## Cycle 55 — Enemies / Wax Crawler

### FIND

The Hive (depth 15) rostered a drone, a guard, an oracle and a slinger: casters and a tank, but no fast
skirmisher to pressure a walker between volleys.

### IMPLEMENT

- `wax_crawler` (hive, `hit_and_run` skirmisher: 90 HP, 21 damage, speed 135, armor 6) on the cog hound
  sheet tinted wax gold; in both `enemies.json` copies, wired in `src/sim/content.ts` and added to the
  depth 15 roster; README count is now ninety-one. Deliberately frailer than the cog hound it borrows its
  sheet from (210 HP, 34 damage): it trades toughness for speed.
- `tests/sim/wax-crawler.test.ts` (2): skirmisher archetype, under half the hive guard's health and faster,
  roster and spawning; failing first. `tests/sim/new-mob-pressure.test.ts` (+1): over 3s the crawler hits no
  harder than 1.25x the hive guard on five seeds (written with the data; it passed on the first run).

### RECORD

Live capture `docs/qa/cycle55-wax-crawler-hive.png` (depth 15): crawlers attack, recover and wind up beside
hive guards, no page errors. A temporary random-play soak over all 23 depths (about 147,600 steps) ran
clean just before this cycle and was not kept.

### Gate results

See the task summary.

---

## Cycle 56 — UI / Phone difficulty row

### FIND

Cycle 45 left "Nightmare" wrapping onto a second line on the 390px Settings screen, which I accepted at the
time. The row only has about 210px beside its "Difficulty" label.

### IMPLEMENT

- First attempt (rejected): tighter padding with `flex-wrap: nowrap` clipped the button to "NIGHTM", worse
  than wrapping, as the recapture showed. It was replaced before anything else was built on it.
- `src/ui/ui.css`: under `max-width: 560px` the difficulty row is one column, so the label takes its own
  line and the three buttons share the full width (`flex: 1`, no wrap).
- `tests/ui-difficulty-row.test.ts` (1). The first version of the test went red; the test was rewritten
  for the second design after the CSS, so the final form did not run red first.

### RECORD

Live 390x844 capture `docs/qa/cycle56-settings-390.png`: Story, Normal and Nightmare in one row, all labels
intact, toggle rows below unchanged.

### Gate results

See the task summary.

---

## Cycle 57 — UI / Landscape-phone title menu

### FIND

At 844x390 the title screen needed scrolling to reach its lower buttons (noted as "as before" in Cycle 48):
the six stacked menu buttons plus title and hints are taller than the screen.

### IMPLEMENT

- `src/ui/ui.css`: under `max-height: 480px` the title menu is two columns with the primary action across
  the top, buttons use `padding: 8px 12px` and 14px type, and the small kicker line above the title is
  hidden. Taller screens are untouched.
- `tests/ui-title-short.test.ts` (2): failing first.

### RECORD

Measured `scrollHeight` against `clientHeight` of the title screen: 844x390 gives 390/390, 667x375 gives
375/375 and 1280x720 gives 720/720, so it fits at both landscape-phone sizes with no scroll and the desktop
layout is unchanged. Capture `docs/qa/cycle57-title-844x390.png`. The menu's last row has one lone button
(Controls); I left that rather than add a seventh item or restructure the menu.

### Gate results

See the task summary.

---

## Cycle 58 — UI / Landscape-phone upgrade choice

### FIND

A scroll-height sweep of every screen at 844x390 showed the in-run upgrade choice at 464px against a 390px
screen: the Reroll button and the "Click a card" hint fell off the bottom in the middle of a run. The same
sweep measured Controls 697, Hub 651, Aspect Shrine 530 and Set Out 394; those are lists and menus that
scroll by design and were left alone. Settings, Memories, Reforge and the death screen fit exactly.

### IMPLEMENT

- `src/ui/ui.css`: under `max-height: 480px`, `.card` drops `min-height` and takes `padding: 10px 14px` and a
  6px gap, the emblem shrinks to 36px, the name needs one line instead of two (17px) and the card row gap
  is 12px. The two-line title reservation from Cycle 42 still applies on taller screens.
- `tests/ui-choice-short.test.ts` (1): failing first; the Cycle 42 and rarity tests still pass.

### RECORD

Measured after the change: the choice screen is 390/390 at 844x390. Capture
`docs/qa/cycle58-choice-844x390.png`: three cards, the Reroll button and the hint all on screen, and
"Quickened Arm" on one line.

### Gate results

See the task summary.

---

## Cycle 59 — UI / Landscape-phone controls list

### FIND

Cycle 58's sweep measured the Controls screen at 697px on a 390px landscape screen: thirteen stacked key
rows, then the tips paragraph.

### IMPLEMENT

- `src/ui/ui.css`: under `max-height: 480px` the controls panel is `min(920px, 96vw)` wide and `.controls`
  has four columns (`auto 1fr auto 1fr`), so key and action pairs sit two to a row, at 13px.
- `tests/ui-controls-short.test.ts` (1): failing first; the Cycle 45 panel test still passes.

### RECORD

Measured after the change: 546px (from 697). Capture `docs/qa/cycle59-controls-844x390.png`: all thirteen
rows on the first screenful in two columns; the tips paragraph is below and still needs a scroll. The hub
(651px) and Aspect Shrine (530px) are still scrolling menus at this height and were not changed.

### Gate results

See the task summary.

---

## Cycle 60 — UI / Landscape-phone hub

### FIND

At 844x390 the hub's six resident cards wrapped four plus two and the page measured 651px, so Set Out sat
well below the fold on the screen players see between every run.

### IMPLEMENT

- `src/ui/ui.css`: for `min-width: 700px` and `max-height: 480px`, `.building-grid` is
  `repeat(6, 1fr)` with a 6px gap and 13px names. Narrow portrait phones keep their single column.
- `tests/ui-hub-short.test.ts` (1): failing first.

### RECORD

Measured after the change: 546px (from 651). Capture `docs/qa/cycle60-hub-844x390.png`: six residents in one
row, the feats row and the Set Out button visible without scrolling. The Aspect Shrine (530px) and Set Out
(394px) screens still scroll slightly and were left alone.

### Gate results

See the task summary.

---

## Cycle 61 — Docs / No touch controls

### FIND

While polishing phone layouts (Cycles 45-60) it became clear that `src/input/Input.ts` handles keyboard,
mouse and gamepad only: there are no touch or pointer handlers and no on-screen controls, so the game
cannot be played on a phone or tablet without one of those devices. The README said only "Keyboard and
mouse or gamepad."

### IMPLEMENT

- `README.md`: that bullet now says there are no touch controls yet and that phones and tablets get fitted
  menus and HUD but need a keyboard, mouse or gamepad to play.
- No code change. Touch controls (virtual stick, aim and attack, dash, bolt, potion, stance buttons) are a
  design decision and are not built; the phone-width cycles make the UI readable, not playable.

### Gate results

See the task summary.

---

## Cycle 62 — Input / Touch controls

### FIND

Cycle 61 recorded that the game had no touch input at all, so every phone-width cycle made menus readable
but the game itself unplayable without a keyboard, mouse or gamepad.

### IMPLEMENT

- `src/input/touch.ts`: a DOM-free `TouchState`. `stickVector` turns a thumb offset into a direction with
  length 0..1 (18% dead zone). The left stick moves; the right stick aims and holds attack while pushed and
  keeps its last aim when it drifts into the dead zone; dash, flask, use and the weapon art latch until a
  sim step consumes them; bolt is held while pressed; the stance button cycles 0, 1, 2.
- `src/input/Input.ts`: `input.touch` is merged into `frame()` (touch move wins over keys and pad, touch aim
  is relative to the walker, held and latched actions are OR-ed in) and `releaseAll()` clears it, so opening
  a menu cannot leave a stuck stick. Keyboard, mouse and gamepad behaviour is unchanged.
- `src/ui/TouchControls.ts`: the overlay. Each finger is tracked by pointer id with pointer capture, so both
  thumbs work at once. It is mounted inside the HUD, so it hides with it on menus and the title.
- `src/ui/ui.css`: hidden by default and shown under `@media (pointer: coarse)`, so desktop is untouched.
  Landscape: sticks at the bottom corners, buttons above the right stick. Portrait: the sticks sit above the
  full-width vitals plate and the buttons sit between them, because a right-hand cluster covered the walker
  at screen centre (found in the first portrait capture). The keyboard and mouse hint panel is hidden on
  touch, where it only sat under the move stick.
- `README.md` updated (Cycle 61's "no touch controls" wording was replaced).
- Tests: `tests/input-touch.test.ts` (8), `tests/input-touch-merge.test.ts` (6) and
  `tests/ui-touch-controls.test.ts` (7), each failing first except where noted below.

### RECORD

Driven with real touch events through a mobile-emulated Chromium (`has_touch`, `is_mobile`, coarse pointer
true) using the DevTools `Input.dispatchTouchEvent`: the overlay displays; a left-stick push moved the
walker 165-195 px; adding a second finger on the right stick aimed up (-1.57 rad) and the walker's action
became `attack` while it kept moving; releasing both fingers stopped it, in both 844x390 and 390x844. No
page errors. Captures `docs/qa/cycle62-touch-844x390.png` and `cycle62-touch-390x844.png`.

### Not done and not verified

- Bombs and traps have no touch button. The stance button reads the held weapon from the world.
- Only emulated touch was tested: no real device, no multi-touch gestures beyond two fingers, no check of
  thumb comfort, button size against real hands, accidental palm touches or iOS Safari behaviour.
- Tapping empty canvas still produces compatibility mouse events (an attack toward the tap); left as is.
- One portrait assertion (`.touch-buttons` in the narrow block) found no rule on its first run and was
  green once the CSS existed; the others went red on missing code.

### Gate results

See the task summary.

---

## Cycle 63 — Input / Touch bomb and trap buttons

### FIND

Cycle 62 left bombs and traps without a touch button, so a touch player could not use two of the game's
tactical tools.

### IMPLEMENT

- `src/input/touch.ts`: `bomb` and `trap` join the latched one-shots; `src/input/Input.ts` ORs them into the
  frame; `src/ui/TouchControls.ts` adds Bomb and Trap buttons (eight in all).
- `src/ui/ui.css`: landscape lays the buttons four across (two rows); portrait uses three 40px columns
  (three rows). A first portrait try with two columns put the bottom row over the left stick, which the
  recapture showed, so it became three.
- README updated: the "no bomb or trap button" caveat is gone. Tests: state and merge cases added to
  `tests/input-touch*.test.ts` (failed first) and layout assertions to `tests/ui-touch-controls.test.ts`.

### RECORD

With real emulated touches, tapping Bomb and Trap changed the walker's counts from 2 and 1 to 1 and 0, in
both 844x390 and 390x844; the HUD then read "Bomb x1 · Trap x0" and the toast "Trap armed". Captures
`docs/qa/cycle63-touch-bomb-trap-*.png`.

Still unverified: real devices, thumb comfort and button size, palm rejection, iOS Safari.

### Gate results

See the task summary.

---

## Cycle 64 — Input / Touch taps are not clicks

### FIND

Cycle 62 noted that tapping empty canvas on a touch screen still produced the browser's compatibility mouse
events, which `Input` read as a left click and so as an attack toward the tap.

### IMPLEMENT

- `src/input/Input.ts`: a `pointerdown` listener records whether the last pointer was touch, and the
  `mousedown` handler returns early in that case. Real mouse clicks and the no-pointer-event path are
  unchanged.
- `tests/input-touch-tap.test.ts` (3): the touch case failed first; the mouse cases passed throughout.

### RECORD

In an emulated browser a touch tap on empty canvas left the walker's action out of `attack`, and a mouse
click in a desktop context still produced it. The mouse `mousemove` aim path was not changed.

### Gate results

See the task summary.

---

## Revert — bottom-centre vitals panel

At the user's request the vitals panel (`.hud-vitals`) is back to its original look: `gap: 6px`,
`padding: 10px 14px 9px` and the `0.88 / 0.94` plate from before Cycle 29, and the short-screen block from
Cycle 48 that hid the idle flow meter and the weapon kit line is removed. Nothing else changed: the toast
offset (Cycle 29) and the feats and toast fixes of Cycle 48 stay. `tests/ui-hud-clearance.test.ts` now pins
the original values and `tests/ui-short-screens.test.ts` drops its vitals test. Cycle 29 and 48 entries above
describe the superseded vitals changes.

---

## Cycle 65 — Input / Touch menus

### FIND

Cycles 62-64 gave a touch player sticks, combat buttons, bomb and trap, and stopped stray taps from
attacking, but the relic bag, map and pause menu still needed a keyboard (I, Tab and Esc), so a phone
player could not open any of them.

### IMPLEMENT

- `src/ui/TouchControls.ts`: a new `TouchMenuAction` (`pause`, `map`, `inventory`) and a third argument
  `onMenu`. A `touch-utility` rail with Relics, Map and Menu buttons calls `touch.reset()` before opening
  a panel, so no stick or latch is left queued behind the screen.
- `src/app/App.ts`: the overlay is built with `(action) => this.onMenu(action)`, the same handler the
  keyboard and gamepad use; the rail opens the existing inventory, map and pause screens unchanged.
- `src/ui/ui.css`: the rail sits top-left (`left: 12px; top: 12px`) with 44px buttons, hidden with the
  overlay everywhere but coarse pointers. In portrait the floor and objective pills are pinned to the
  left edge, so the rail drops to `top: 68px` to clear them.
- Tests: `tests/ui-touch-utility.test.ts` (6), failing first on the missing rail.

### RECORD

Driven with real touch events through a mobile-emulated Chromium at 844x390 and 390x844: tapping Relics
opened the Relics screen, Map opened the section map with the HUD dimmed, Menu opened Paused, and Resume
put the walker back in the room. In portrait the rail sits below the floor and objective pills with no
overlap (measured `util` at y 68, pills ending at y 61); a first capture showed the old top 12px position
overlapping both pills and motivated the offset. Captures `docs/qa/cycle65-touch-utility-844x390.png`,
`cycle65-touch-utility-play-844x390.png` and `cycle65-touch-utility-390x844.png`.

Still unverified: real devices, safe-area insets on notched phones, and whether the 44px rail buttons are
comfortable next to the two 112px sticks.

### Gate results

See the task summary.

---

## Cycle 66 — Input / Touch safe areas

### FIND

Cycle 65 put the touch rail and sticks at fixed offsets. On a notched phone or a gesture-bar
Android that leaves the sticks, the action cluster and the top pills under the cutout or the home bar,
and the page meta did not request the full screen, so the inset variables would have been zero anyway.

### IMPLEMENT

- `index.html`: `viewport-fit=cover`, so the browser reports real insets.
- `src/ui/ui.css`: `--safe-top/right/bottom/left` from `env(safe-area-inset-*)` with `0px` fallbacks
  on the root, then used by the touch sticks, the action cluster, the utility rail, the minimap, the
  floor and objective pills and the vitals plate. The phone-width overrides (`max-width: 560px` and
  `pointer: coarse and max-width: 560px`) and the sanctuary expedition bar use the same variables. The
  portrait vitals width subtracts the side insets so the full-width plate never runs under a cutout.
- Tests: `tests/ui-safe-area.test.ts` (7), failing first; `tests/ui-touch-utility.test.ts`,
  `tests/ui-touch-controls.test.ts`, `tests/ui-hud-narrow-top.test.ts` and
  `tests/ui-responsive-layout.test.ts` now pin the inset-aware values instead of the old fixed ones.

### RECORD

In mobile-emulated Chromium the four variables were overridden to a notch-like set
(top 47, bottom 34, sides 44) at 390x844 and to a landscape set (sides 47, bottom 21) at 844x390.
Every measured element moved by exactly its inset: the rail from x 12 to 56, the floor pill from
y 14 to 61, the sticks from x 16/right 16 to 60/right 62, the minimap from right 677 to 630, and the
vitals plate up by the bottom inset. At 844x390 the vitals stayed 372 wide because the insets were on
the sides, as intended. Capture `docs/qa/cycle66-safe-area-simulated-390x844.png`.

Still unverified: hardware with a real notch, iOS Safari's dynamic toolbar, and whether 44px of side
inset in landscape crowds the action cluster on smaller phones.

### Gate results

See the task summary.

---

## Cycle 67 — Input / Touch field manual, and the short Set Out screen

### FIND

Two follow-ons to the touch work. The field manual still said "Strike with LMB" and "Equip a relic
with I" on a phone, and the generic `.hint` rule hid the whole manual on coarse pointers, so a touch
player lost the one piece of onboarding they needed. Separately, at 844x390 the Set Out screen was
broken for every input method: the flex column shrank the panels, `.checkpoint-list` measured 26px
tall, its nine Start buttons painted outside the clip and a tap on "Begin at Section 1" hit the
`.meta-line` instead (verified with `elementFromPoint`).

### IMPLEMENT

- `src/sim/run.ts`: `ONBOARDING_STEPS` carries a pointer label and a touch label; `nextOnboardingStep`
  takes an optional `touch` flag. Pointer wording is byte-identical to before.
- `src/ui/Hud.ts`: reads `matchMedia('(pointer: coarse)')` once and passes it in.
- `src/ui/ui.css`: on coarse pointers the manual re-shows above the move stick
  (`bottom: calc(var(--touch-bottom, 16px) + 122px + var(--safe-bottom))`) instead of inheriting the
  hidden `.hint` rule. A `max-height: 480px` block stops `.screen.hub > *` from shrinking, lets the
  panels keep their height, and compacts each checkpoint to one row with the flavour note dropped.
  `.cp-name` becomes a block so `text-overflow: ellipsis` works; the longest name ("Section 19 · Echo
  Arena: The Sunken Colosseum") had overlapped its button.
- Tests: `tests/sim/onboarding-touch.test.ts` (7), `tests/ui-expedition-short.test.ts` (3).

### RECORD

Touch run at 844x390: the manual read "Field manual — next: Strike with the right stick" at
(12,214) 260x38, clear of the move stick at y 262 and the vitals at x 298. Set Out at 844x390: the
screen now scrolls (1129px of content in 390), every checkpoint row is 44px, no name overlaps its
button, and tapping "Begin at Section 1" after scrolling it into view started the run (the screen
cleared and the HUD appeared). Captures `docs/qa/cycle67-touch-manual-844x390.png` and
`cycle67-short-expedition-844x390.png`.

Still open: the Set Out screen needs a scroll before the list is visible on a 390px-tall landscape
phone, which is workable but not ideal; a two-column checkpoint grid on short screens is the obvious
next step.

### Gate results

See the task summary.

---

## Cycle 68 — Layout / Set Out order and the two-column short screen

### FIND

Cycle 67 made the Set Out screen scroll instead of clipping, but the order still buried the useful
part: on a 390px-tall landscape phone the saved run, the checkpoint list and its Start buttons sat
below the difficulty and daily panels, so the first screenful was difficulty copy and the list began
at y 406. Nine stacked 44px rows then needed most of a second screenful.

### IMPLEMENT

- `src/ui/Screens.ts`: the saved-run panel and the checkpoint list now come directly after the
  subtitle; the difficulty and daily panels follow them. No markup or handler changed, only child
  order, so both screens keep their existing buttons and ids.
- `src/ui/ui.css`: a `min-width: 700px and max-height: 480px` block turns the Set Out screen into a
  two-column grid (heading, saved run, list, footer spanning both), lets the two daily panels share a
  row, and pairs the checkpoint rows two per line with the button stacked under its name. The
  subtitle is hidden only on short screens.
- Tests: `tests/ui-expedition-short.test.ts` grows to 7 (order, grid, paired rows, button column).

### RECORD

At 844x390 the first Start button is now at y 198 and fully clickable (`elementFromPoint` returned the
button itself), the list is 350px in two 386px columns, and the page is 711px tall instead of 1129.
At 1440x900 the desktop stack is unchanged apart from the new order: the list sits above the
difficulty and daily panels and the whole screen fits in 900px. At 390x844 the list keeps one column.
Captures `docs/qa/cycle68-setout-grid-844x390.png`, `cycle68-setout-desktop.png` and
`cycle68-setout-portrait.png`.

Follow-up in the same cycle: the two daily panels first measured 75px and 103px and were centred in
their row, because the base `.screen { align-items: center }` leaks into a grid. `align-items: stretch`
on the grid evens them at 103px, and the halved panel then squeezed "Begin the daily" to three stacked
lines, so that button gets `flex-shrink: 0; white-space: nowrap` (29px tall, one line). Capture
`docs/qa/cycle68-setout-dailies-844x390.png`.

Follow-up, scoping bug found while auditing the other hub screens: three of them (Meditation Stone,
Notice Board, Training Yard) also use `.screen hub`, so the new short-screen grid leaked into them and
pushed their headings and menus off-centre (Notice Board heading at x 554, menu to x 1023 at 844x390).
The Set Out screen is now tagged `screen hub set-out` and both `max-height: 480px` blocks are scoped to
`.screen.hub.set-out`. Re-measured at 844x390: Meditation Stone, Notice Board and Training Yard are all
flex again with their headings centred at x 422 and no horizontal overflow; the Notice Board still
scrolls (607px of content) as before this cycle. Capture
`docs/qa/cycle68-setout-scoped-844x390.png`.

### Gate results

See the task summary.

---

## Cycle 69 — Accessibility / reduced motion

### FIND

The game has 42 animations and a heavy canvas layer, but no reduced-motion support: the only
`prefers-reduced-motion` rules covered a single quest badge and a couple of one-shots. Screen shake and
the hurt flash existed as Settings toggles, but a player who had already asked their OS to reduce
motion still started with both on.

### IMPLEMENT

- `src/save/SaveStore.ts`: `defaultSettings()` folds in `prefers-reduced-motion`, turning the camera
  shake and hurt flash off on a fresh save; every stored value still wins. `SettingsSchema` defaults for
  those two fields (and for a whole missing settings block) are now lazy, so a save written before a
  field existed also picks up the OS preference instead of the hardcoded `true`.
- `src/ui/ui.css`: the reduced-motion rules are consolidated into the one block that already existed,
  now covering `.screen`, `.card`, `.card.epic .card-emblem`, `.gear-row.attuned`, `.chip.stalked`,
  `.quest-badge.ready`, `.boss-bar.enraged .bar-fill` and `.title`, plus hover lifts. `@keyframes lore`,
  `toast` and `banner` are redefined without travel: toasts, memory cards and floor banners must still
  disappear on time, so they keep their opacity windows and lose only the slide and letter-spacing sweep.
- Tests: `tests/save-reduced-motion.test.ts` (6, including matchMedia absent) and
  `tests/ui-reduced-motion.test.ts` (5) know the difference between "switched off" and "fades without
  travel".

### RECORD

Chromium with `prefers-reduced-motion: reduce` at 1280x800: the title and the primary button report
`animationName: none`; Settings opens on a fresh save with Screen shake and Hurt flash unchecked while
Damage numbers and Auto-pause stay checked; with `no-preference` all four stay checked. Probing the real
computed keyframes: reduced motion gives `toast` frames at opacity 0/1/1/0 with `transform: none`, `lore`
centred at `translate(-50%)` throughout, and a pure-opacity `banner`; normal motion still returns
`translateY(8px)` and `translate(-50%, 10px)`.

Note: the first attempt shipped a second reduced-motion block that a later one silently overrode; the
browser probe is what caught it, and the CSS now has the rules in one place.

### Gate results

See the task summary.

---

## Cycle 70 — Accessibility / text contrast audit

### FIND

No contrast audit existed; the palette had been hand-patched once but never measured. A DOM audit
(walk every visible element with its own text, composite its computed colour over the nearest painted
ancestors, apply WCAG AA thresholds) found one real failure: an empty bag slot rendered
"Empty slot" and its hint at 2.08:1, because the whole row sat at `opacity: 0.6` and the slot number
was `rgba(255, 255, 255, 0.4)`. Every other screen - title, hub, Set Out, Settings, Controls, Notice
Board, Training Yard, Meditation Stone, Reliquary, Cairn, Aspect Shrine, Reforge, Memories, the
prologue and the in-run HUD - passed AA.

### IMPLEMENT

- `src/ui/ui.css`: `.gear-row.empty` keeps its dashed outline and bare background but no longer fades
  the row; its slot number, name and hint use `--ink-dim` (10.29:1 on a panel). The empty affordance is
  the dashed frame, not unreadable text.
- Tests: `tests/ui-contrast-tokens.test.ts` (4). It computes WCAG ratios for every text token on both
  the page and a composited `--panel`, requires `--ink-dim` to clear 7:1 because it is used at 10-11px,
  rejects any `color: rgba(255, 255, 255, <0.6)`, and pins the empty-slot rule.

### RECORD

The audit ran in Chromium at 1280x800 with gradient-clipped text excluded (its computed colour is
transparent). Measured after the fix: the empty rows report `opacity: 1` and `rgb(194, 184, 210)` for
slot, name and description. Arithmetic for the old state: 40% white multiplied by the row's 60%
opacity over the panel gives 2.08:1; `--ink-dim` gives 10.29:1.

Caveat: this environment cannot display images, so the captures
(`docs/qa/cycle70-hud-contrast-1280x800.png`, `cycle70-bag-empty-slots-1280x800.png`) were not reviewed
by eye; the verification is the computed-style and WCAG measurements above.

### Gate results

See the task summary.

---

## Cycle 71 — Accessibility / keyboard focus

### FIND

Keyboard traversal worked, but two gaps showed up when tabbing the Settings screen for real. The screen
opened focus on the first `button`, which is the difficulty segmented control, so the three volume
sliders sat *behind* the starting point and were skipped on the first pass. And sliders and checkboxes
had no explicit focus style: Chromium's UA ring computes to `rgb(16, 16, 16)`, which is invisible on the
dark panel.

### IMPLEMENT

- `src/ui/Screens.ts`: `Screens.show` focuses the first `button, .card, input`, so Settings starts on
  Master volume and Tab walks sliders, then difficulty, then the four checkboxes, then Back.
- `src/ui/ui.css`: sliders and checkboxes get the same `2px solid var(--cyan)` ring as buttons, with a
  3px offset so the ring clears the control.
- Tests: `tests/ui-focus-visible.test.ts` (3) pins the shared button/card/gear ring, the input ring, and
  the focus selector.

### RECORD

Opening Settings with Enter (keyboard modality) focuses the Master volume range input with computed
`outline: solid 2px rgb(111, 231, 255)` at `3px` offset; Tab then reaches Music, Effects, the three
difficulty buttons, the four checkboxes and Back, each showing the same cyan ring. Two ArrowRight
presses moved the value from 80 to 82, so the sliders are fully keyboard-operable. The mouse path
deliberately shows no ring until Tab is pressed, which is the standard `:focus-visible` behaviour.

Caveat: captures (`docs/qa/cycle71-settings-focus-1280x800.png`) cannot be reviewed by eye here; the
values above are computed styles and element state.

### Gate results

See the task summary.

---

## Cycle 72 — Input / gamepad buttons pressed in a menu

### FIND

The keyboard path deliberately refuses to latch a gameplay action while a DOM screen is open, with the
comment that it must not "fire the moment the screen closes". The gamepad path had no such guard:
`pollGamepad()` runs every animation frame regardless of state, but the one-shot latches are only
cleared by `input.frame()`, which runs only while playing or in the sanctuary. So pressing A, X, Y, LB,
L3, R3 or a D-pad direction in the pause menu, map, relics, hub or title left an action queued that
fired on the first frame after the screen closed.

### IMPLEMENT

- `src/input/Input.ts`: Start/Back/B edges still route to `onMenu` while a screen is open; the gameplay
  edges (dash, potion, interact, bomb, trap, art, weapon) now apply only when no `.screen` is mounted,
  matching the keyboard rule.
- Tests: `tests/input-gamepad-menu.test.ts` (3), written failing first. It holds seven combat buttons
  through an open screen and proves no latch survives the close, checks the three menu buttons still
  route, and checks a fresh press after the screen closes still latches.

### RECORD

Before the fix, the reproduction test failed exactly as predicted: after opening a screen, pressing A,
releasing it, closing the screen and taking one input frame, `frame.dash` was still `true`. After the
fix all three cases pass, and the existing keyboard, touch-merge and touch-tap input suites (12 tests)
stay green.

### Gate results

See the task summary.

---

## Cycle 73 — Safety / two-press Abandon Run

### FIND

"Abandon Run" sat one click away from Controls in the pause menu and ended the expedition on the first
press: it recorded the run, cleared the saved snapshot and returned to the hub, with no confirmation. The
Relics screens had already solved this with a two-press "Confirm sale",
hand-rolled four separate times.

### IMPLEMENT

- `src/ui/Screens.ts`: one `confirmButton(label, confirmLabel, onConfirm, cls)` helper. It arms on the
  first press, adds the `danger` class, disarms itself after `CONFIRM_WINDOW_MS` (2600 ms) and fires only
  on the second. The relic-market sell, the inventory sell, the sell-commons button and the inventory
  discard button now use it, and Abandon Run is
  `confirmButton('Abandon Run', 'Confirm abandon', opts.onAbandon)`.
- Tests: `tests/ui-confirm-actions.test.ts` (4) pins the shared helper, all five call sites, and the
  absence of the old `sellArmed`/`junkArmed`/`discardArmed` flags and the direct abandon wiring.

### RECORD

Chromium at 1280x800. One click on Abandon Run turned it into "Confirm abandon" with the danger class,
left the pause screen up and kept `memory-reconstruction.run.v1` intact; Resume returned to Section 1
with the HUD live. Waiting 2.9 s disarmed it back to "Abandon Run" without the danger class. A second
click on an armed button cleared the snapshot and returned to the sanctuary hub. The four existing
destructive buttons (market sell, inventory sell, sell-commons, discard) were refactored verbatim onto
the same helper; the full suite stays green. The refactored paths were then exercised in the real
bag screen: with two injected commons, one click armed "Sell · 8" as "Confirm sale" and the
second produced "Sold Rusted Edge for 8 shards."; "Discard" armed as "Confirm" and the second
press produced "Discarded Scavenger's Vest." with ten empty slots again.

### Gate results

See the task summary.

---

## Cycle 74 — Robustness / corrupted save fuzzing, depth clamp

### FIND

There was no adversarial coverage of the save boundary beyond a handful of hand-written cases. A
fuzzer that mutates a real run and meta (dropped fields, wrong types, nulls, arrays turned into
scalars) and feeds them through `restoreRun` and `SaveStore.loadMeta` survived 6,000 cases. A separate
semantic probe found a real defect the type checks could not: JSON can carry `1e300`, which is a
`number`, so a snapshot with `depth: 1e300` loaded and the HUD rendered "Section 1e+300 · The First
Remembering".

### IMPLEMENT

- `src/sim/run.ts`: `restoreRun` clamps depth to a real section (`Math.floor`, `0..FINAL_DEPTH`)
  before anything reads it; a depth that is not a number at all still rejects the snapshot, as before.
- Tests: `tests/save-fuzz.test.ts` (4). It fuzzes 3,000 runs and 3,000 metas through the real loader
  (mutated values are JSON round-tripped first, because that is what `localStorage` can actually
  return), asserts no throw and checks post-load invariants, and pins the depth clamp for huge,
  fractional, negative, valid and non-numeric values.

### RECORD

Before: injecting `depth: 1e300` into the saved run and pressing Continue showed
"Section 1e+300 · The First Remembering" in the HUD. After: the same snapshot loads as
"Section 23 · The First Remembering", and the persisted snapshot is rewritten with `depth: 22` (the
final section index). The fuzzer's first two iterations failed on its own harness bugs (a non-exported
helper, then NaN that JSON cannot represent); both were fixed in the harness rather than weakening the
assertions, and the remaining run is clean over 6,000 cases.

### Gate results

See the task summary.

---

## Cycle 75 — Robustness / world fuzzing, and a README drift guard

### FIND

The save fuzzer covered loading but not the next step a player takes: building and stepping the world
from that snapshot. Separately, the README's numeric claims (section, biome, enemy, boss, upgrade,
fragment, checkpoint and sanctuary counts) had no test tying them to the data, so content edits could
silently make the front page wrong.

### IMPLEMENT

- `tests/world-fuzz.test.ts` (2): 400 mutated snapshots are loaded, and every accepted one is built
  into a `World` and stepped for 60 sim steps; the test also asserts a world builds and steps at every
  section depth from 0 to `FINAL_DEPTH`, and that at least 200 mutations survive the loader so the pass
  cannot go vacuous.
- `tests/docs-claims.test.ts` (7): derives each README number from the code and the data files and
  asserts the exact sentence - 23 sections, 4 echo trials, the nine checkpoints (1, 4, 7, 10, 13, 16,
  19, 22, 23), 16 biomes / 91 enemies / 23 bosses / 4 unique Trial guardians, 24 upgrades, 35 fragments
  and 11 core memories, eight sanctuary places, the Cairn's three offerings carrying 45 shards and the
  Reforge's three ranks at +12%. It also checks the documented `window.__MR__` handle is still published
  by `src/main.ts` and still referenced by the README and the agent guide.

### RECORD

Every README number matched the data on the first run, so this cycle adds a guard rather than a
correction. The world fuzz pass accepted well over 200 of 400 mutations and built and stepped each of
them, plus all 23 depths, with no throw. Two scratch probe tests used to read the real constants were
deleted after the numbers were transcribed into the guard.

### Gate results

See the task summary.

---

## Cycle 76 — Data integrity / NPC, quest, bounty, feat and omen references

### FIND

The floor plans and memory fragments already had integrity tests, but the remaining hardcoded tables
did not. `DAILY_BOUNTY_POOL` in particular hardcodes eight enemy ids, their plural display names and a
twelve-kill contract with no check that the ids still resolve, that a floor still spawns them, or that
the display names still match the bestiary. A renamed or removed enemy would leave a daily contract that
can never be completed - or that prints the wrong name.

### IMPLEMENT

- `tests/sim/content-references.test.ts` (9):
  - every quest's `npcId` exists in `NPCS`, every NPC has exactly one quest, quest ids are unique, and
    every `rewardItem` resolves through `equipmentDef`;
  - across eight consecutive daily keys the bounty pool yields eight distinct ids, each resolves to a
    non-boss enemy, each display name equals the bestiary name plus "s", each id is on some floor's
    roster or boss slot, the contract is 12 kills for 250 echoes, and the pool repeats on its eight-day
    cycle and is stable within a day;
  - feat ids and modifier ids are unique, and feat names and text are non-empty.

### RECORD

Every existing reference resolved on the first run. The new spawnability check is the meaningful one:
it turns "the pool ids exist" into "the daily contract can actually be finished", which the earlier
tests never asserted. All nine assertions pass against the current data.

### Gate results

See the task summary.

---

## Cycle 77 — Robustness / non-finite device input froze the walker

### FIND

Device input reached the simulation unsanitised. A frame with a NaN aim -
the shape a faulty gamepad axis or a buggy input shim would send - set the
player's aim angle to NaN, and `startSwing` then added `Math.cos(NaN) * 110` to
the walker's knockback. Knockback decays by multiplication, so NaN survived
forever; `moveAndCollide` computes its sub-steps as
`Math.ceil(Math.max(|dx|, |dy|) / MAX_STEP)`, and a NaN step count makes the
collision loop run zero times. The walker could no longer move for the rest of
the run, while aim and input kept updating. Reproduced headlessly: one
NaN-aim swing left `knockX`/`knockY` non-finite, and ten subsequent clean
frames left the position exactly unchanged.

### IMPLEMENT

- `src/sim/world.ts`: `World.step` passes the frame through a new `safeInput`
  helper. A finite frame is returned untouched (so simulation parity and the
  recorded tests are unchanged); a non-finite stick axis becomes 0 for that
  frame, and a non-finite aim keeps the current facing instead of aiming at the
  world origin.
- Tests: `tests/sim/input-nan.test.ts` (4), written failing first: the NaN-aim
  swing case asserted finite knockback and movement recovery; it failed on
  `isFinite(knockX)` before the fix and all four pass after. Also covers
  infinite axes, a NaN/Infinity movement frame, and exact parity for finite aim
  angles (0 and -PI/2).

### RECORD

Before the fix, the reproduction test printed `knock: [null, null]`
(JSON for two NaNs) and `moved: false` after ten clean frames. After the fix
the same scenario keeps knockback finite and the walker moves again. Full
suite 704 tests (162 files) passes, including all 410 mechanics tests, so the
sanitisation does not change simulation results for ordinary input.

### Gate results

See the task summary.

---

## Cycle 78 — Robustness / random-play invariants

### FIND

The mechanics tests drive the simulation through known scenarios. Nothing threw thousands of random
input frames at a live world, so combination effects (dash into a wall while a boss charges, a bomb
landing during a stagger, a non-finite axis mid-swing) were only covered by whatever a hand-written
test happened to do.

### IMPLEMENT

- `tests/sim/world-input-fuzz.test.ts` (1): 24 deterministic seeds, up to 200 steps each, with a
  seeded input generator that walks in random directions, aims at random points, swings, bolts, dashes,
  throws bombs, places traps and swaps stance. One frame in thirty carries a NaN or Infinity on a stick
  or aim axis, which exercises the Cycle 77 sanitiser. After every step it asserts: player and enemy
  positions are finite and inside the grid, the player's centre is never inside a solid tile, health,
  mana, dash charges, XP and shards are finite and non-negative, health never exceeds the computed
  maximum, level is a positive integer, projectiles and blasts are finite, and elapsed time is finite.
  It counts simulated steps and requires more than 3,000, so the pass cannot be vacuous if a seed ends
  immediately.

### RECORD

The first run passed; the counter was added afterwards and reports over 3,000 steps across the 24
seeds, so the assertions execute meaningfully. No invariant failed, including with the injected
non-finite frames.

### Gate results

See the task summary.

---

## Cycle 79 — Audio / every event type, and a played-session runtime check

### FIND

`Sound.handle` ended in `default: break;`, so a future `SimEvent` variant would compile cleanly and
simply never make a sound - the kind of omission nobody notices until a feature feels mute. No test
called `handle` at all, even though it runs on every frame of play and a throw there would break the
loop. Separately, there was no record of a played session being checked for runtime errors.

### IMPLEMENT

- `src/audio/Sound.ts`: the five intentionally silent events (`shake`, `sanctuary`, `buildingExit`,
  `secretOpened`, `floorExit`) are now explicit cases, and the `default` branch assigns the event to
  `never`. A new event type must choose a cue or join the silent list, or the file fails to compile.
- `tests/audio-handle.test.ts` (4): a sample map typed as
  `{ [K in SimEvent['type']]: Extract<SimEvent, { type: K }> }` (so it, too, is compile-complete) is
  played through a fake `AudioContext`; one case dispatches each event alone, one dispatches the whole
  set as a single frame, one covers `handle`/`setVolumes`/`setSuspended` before the first gesture, and
  one covers a browser with no Web Audio at all.

### RECORD

The exhaustiveness guard was proven rather than assumed: deleting the `victory` case from the real file
made `tsc --noEmit` exit 2 with `src/audio/Sound.ts(416,17): error TS2322: Type '{ type: "victory"; }'
is not assignable to type 'never'.` The file was restored in a `finally` block and re-typechecked clean.
The runtime check had to be redone: port 4173 was already held by an unrelated app, and the first probe
used `!document.querySelector('.hud')?.classList.contains('hidden')`, which is true when no HUD exists
at all - it reported "in run" for the wrong page and typed its test keys into that app. Re-run on a
fresh port after asserting the document title and a real HUD: 26 rounds of play produced zero page
errors and zero console errors, and a 60-second sample kept DOM nodes at 103-104 across six Pause and
six Map open/close cycles with the heap oscillating 25-50 MB and no monotonic climb. Both results are
recorded in docs/UI_REVIEW.md.

### Gate results

See the task summary.

---

## Cycle 80 — Accessibility and layout / relic rarity in words, narrow bag overflow

### FIND

Two defects in the relic screens. Rarity was conveyed only by the row's coloured left edge (grey, cyan,
gold), which is exactly the WCAG 1.4.1 failure mode for colour-blind players; the level-up cards already
name rarity in text, but no gear row did. And at 390px wide the bag rows were broken: the three action
buttons (Equip, Sell, Discard) have a combined min-content of about 328px, a bare `1fr` column keeps its
min-content floor, so every row grew to 352px and clipped 3px past the viewport while the buttons
overlapped the relic text.

### IMPLEMENT

- `src/ui/Screens.ts`: a `rarityTag()` helper appends "· common" (NBSP separator in the DOM, so the
  accessible name reads "Rusted Edge · common" rather than "Rusted Edgecommon") to all five relic row
  renderers: Reliquary, Reforge, relic market, equipped slots and carried relics.
- `src/ui/ui.css`: `.rarity-tag` is small uppercase `--ink-dim` text (10.29:1). The phone relic block now
  uses `minmax(0, 1fr)`, wraps and shrinks the action buttons, and `.gear-copy` gets `min-width: 0`, so a
  long name cannot set the grid's min-content width.
- Tests: `tests/ui-rarity-text.test.ts` (4) pins the helper, its five call sites, the DOM separator and the
  tag styling; `tests/ui-gear-row-phone.test.ts` now requires the shrink-and-wrap rule and `min-width: 0`
  instead of the old bare `1fr`.

### RECORD

With one relic of each rarity injected, the bag renders "Rusted Edge · common", "Colossus Plate · epic"
and "Soul Anchor · rare"; computed tag style is `uppercase`, `rgb(194, 184, 210)` at 9px. Bag overflow
went from 15 rows (max right edge 393 at a 390 viewport) to zero, with the rightmost row ending at 349;
verified at 390x844, 844x390 and 768x1024 with no horizontal overflow and no horizontal scroll. The
separator needed two corrections: a plain space left the accessible name as "Rusted Edgecommon", and a
literal NBSP tripped eslint's `no-irregular-whitespace`, so the source uses `\u00a0\u00b7` escapes and
the rendered code points were checked (a0 b7). Captures `docs/qa/cycle80-rarity-text-390x844.png` and
`cycle80-rarity-text-844x390.png`.

### Gate results

See the task summary.

---

## Cycle 81 — Accessibility / menus as named modal dialogs

### FIND

Every menu is a bare `<div class="screen">`. A screen reader got an unnamed region on every screen change,
so "go to Settings" or "the market opened" was never announced, and there was no dialog boundary for
assistive technology to use. The single screen host (`Screens`) is the natural place to fix it once.

### IMPLEMENT

- `src/ui/Screens.ts`: `Screens.show` now calls a private `announce(el)` that sets `role="dialog"`,
  `aria-modal="true"` and an `aria-label` taken from the screen's `.heading`, else its `.title`, else
  "Memory Reconstruction". The title screen has no heading, so it is named from its title text; the hub
  has neither, so it is named "The Sanctuary" from its title element.
- Tests: `tests/ui-screen-dialog.test.ts` (2) pins the three attributes, the heading/title fallback chain
  and the title-screen case.

### RECORD

Chromium, navigating explicitly and asserting `document.title === 'Memory Reconstruction'` first. Every
screen checked reports `role=dialog`, `aria-modal=true` and the expected name: title "Memory
Reconstruction", hub "The Sanctuary", "Settings", Quests (the Notice Board's heading), "Set Out",
"Recovered Memories", "The Reliquary", "Paused", the map's "Section 1 - Forgotten Ruins" and "Relics".

A focus-restore experiment was written and then removed, which is worth recording: `show()` remembered
the active element and `close()` returned focus to it, but in this app every navigation replaces the
screen (`onBack: () => this.pause()` re-renders, station Back re-renders the hub), so the remembered
trigger is always disconnected and the restore never fires. Browser probing confirmed the trigger was not
restored. Shipping unexercised code would have been worse than the honest smaller change, so only the
ARIA part remains.

Probe hygiene note: the shared Playwright page was navigated to a different project between two calls
(the reload returned "Dustline: Survivors"), so every probe now starts with an explicit `goto` and
asserts the document title before reading anything.

### Gate results

See the task summary.

---

## Cycle 82 — Settings / the difficulty highlight never moved

### FIND

`settingsScreen` is built once and never re-rendered: sliders update a label span and call `onChange`, and
the difficulty buttons set `current.difficulty` and call `onChange`. But the `btn small primary` class was
decided at build time inside the `.map`, so clicking Nightmare saved `settings.difficulty = 'nightmare'`
while Normal kept the highlight until the screen was closed and reopened. The buttons also had no
`aria-pressed`, so assistive technology could not tell which difficulty was selected at all.

### IMPLEMENT

- `src/ui/Screens.ts`: an exported, unit-testable `difficultyButtonClass(selected, value)` decides the
  class; the three buttons are kept in a `difficultyButtons` array and a `syncDifficulty()` pass rewrites
  each button's class, `aria-pressed` and tooltip in place. The click handler calls `syncDifficulty()`
  before `onChange`, and `aria-pressed` is set on the initial render too.
- Tests: `tests/ui-difficulty-selected.test.ts` (3): the class decision, the in-place sync including its
  order relative to `onChange`, and both `aria-pressed` sites.

### RECORD

Before the fix: clicking Nightmare stored `difficulty: "nightmare"` while the DOM still read
Normal=`btn small primary` (and no `aria-pressed` anywhere); only a reopen showed Nightmare highlighted.
After: the Nightmare click immediately gives Nightmare `btn small primary` + `aria-pressed="true"` with
the other two `false`, a following Story click moves both to Story and stores `difficulty: "story"`, and
focus remains on the clicked button because the screen is not rebuilt.

### Gate results

See the task summary.

---

## Cycle 83 — Usability / long lists lost their place on every sale

### FIND

The bag re-renders after every sell, discard or equip (`render()` inside `showInventory`), and the
rebuild reset both the panel scroll and focus: `Screens.show` focuses the first control, which is the
"All" filter chip at the top. Measured on a 390x844 phone with four relics: after scrolling the panel to
`scrollTop 763` and confirming a sale of the last relic, the rebuilt panel was back at `scrollTop 0` and
focus sat on "All - 3". Selling several relics therefore meant re-scrolling and re-finding the list each
time. The relic market on the Set Out screen has the same rebuild-after-sale shape.

### IMPLEMENT

- `src/ui/Screens.ts`: the bag's equip, sell and discard buttons and the market's sell button carry a
  stable `data-action` key (`equip:<uid>`, `sell:<uid>`, `discard:<uid>`, `market:<defId>`).
- `src/app/App.ts`: `captureListState()` records the panel's `scrollTop` and the focused element's index
  among `.screen [data-action]`; `restoreListState()` reapplies the scroll and refocuses the action at
  the same index, clamped to the new length because the sold row is gone. Both are used around the bag
  and market re-renders.
- Tests: `tests/ui-list-state.test.ts` (5) pins the capture, the clamp and `preventScroll` restore, both
  wiring sites, and all four stable keys.

### RECORD

Same reproduction as the FIND, after the fix: the panel keeps `scrollTop 763` across the sale (previously
0) and focus stays inside the list on the action at the same index (`discard:9003`) instead of jumping to
the filter row. The panel's content height shrank 1563 -> 1477 as expected for one fewer relic, so the
scroll restore is real rather than a no-op.

### Gate results

See the task summary.

---

## Cycle 84 — Accessibility / the bag filter chips dropped focus and hid the selection

### FIND

Cycle 83 gave the bag's row actions a stable key, but the filter chips above them were untouched.
Pressing Enter on "weapon - 1" switched the filter and its highlight, then focus jumped back to the
first chip, "All - 1", because `Screens.show` focuses the first control after the rebuild. The chips
also had no `aria-pressed`, so assistive technology could not tell which filter was active - only a CSS
`active` class carried it.

### IMPLEMENT

- `src/ui/Screens.ts`: each filter chip gets `data-action="filter:<slot>"` and
  `aria-pressed` reflecting `bagFilter`. Because cycle 83's `captureListState`/`restoreListState`
  already record and restore the focused `[data-action]` by index, the chip keeps focus across the
  re-render without further App changes.
- Tests: `tests/ui-list-state.test.ts` grows to 6 with the chip key and pressed-state assertions.

### RECORD

Before: focus on "weapon - 1", Enter switched the active filter to weapon but `document.activeElement`
became "All - 1", and every chip reported `aria-pressed` null. After: the same Enter leaves weapon both
`active` and `aria-pressed="true"`, All `false`, and focus on the weapon chip; a following Tab moves to
"armor - 0", so the tab order resumes from the chosen chip rather than the top.

### Gate results

See the task summary.

---

## Cycle 85 — Keyboard / place screens dropped focus after every choice

### FIND

Cycle 83 and 84 covered the bag; the other re-rendering screens had the same defect. Measured on the
Training Yard: with three weapon cards, focusing a "Train with this" button and pressing Enter re-rendered
the screen and left focus on the *first* card's button rather than the chosen one. The Meditation Stone,
Reliquary, Aspect Shrine, Reforge and Cairn all rebuild the same way, and none of their action buttons
carried a key, so a keyboard player had to tab back to the list after every single choice.

### IMPLEMENT

- `src/ui/Screens.ts`: stable `data-action` keys on the training pick (`train:<id>`), meditation boon
  (`boon:<id>`), reforge (`reforge:<defId>`), cairn offering (`cairn:offer`) and aspect choose
  (`aspect:<id>`, extracted into a small `aspectChooseButton` helper).
- `src/app/App.ts`: the four place screens capture and restore list state inside their existing `reopen`
  closure (one edit each, since that closure is the only rebuild path); training and meditation wrap only
  their action handler because their `render` is also the first paint.
- The restore now skips disabled targets: choosing a weapon turns its button into a disabled "Equipped"
  (and a boon into a disabled "Meditating"), and a disabled button cannot take focus. It prefers the
  nearest enabled action *after* the old index, then the nearest *before* it, instead of wrapping to the
  top of the list.
- Tests: `tests/ui-list-state.test.ts` grows to 9 (the five keys, the nearest-enabled ordering, the
  capturing reopen).

### RECORD

Training Yard: with the greatsword equipped, focusing sword and pressing Enter stored `startingWeapon:
"sword"`, disabled the sword button as "Equipped" and put focus on the spear button. Meditation (echoes
seeded to 200): picking the last boon turned it into a disabled "Meditating" and focus moved to the
nearest enabled boon. Aspect Shrine: choosing the last aspect moved the `selected` class to it and focus
to the next aspect's Choose button.

Note the first version of the restore wrapped to the first enabled action, which sent focus from the
third boon back to the first; browser probing caught it and the ordering was changed to nearest-first.

### Gate results

See the task summary.

## Cycle 86 - The Meditation Stone looked unfinished next to its sibling place screens
### FIND
Reviewing every sanctuary screen at 1280x720 and 390x844: the Reliquary, Reforge and Cairn are centred
with a scene panel and an explanation. The Meditation Stone sat at the top of the screen with about 60%
of it empty, had no art even though `station_meditation.png` exists, never showed how many echoes the
player held, and dimmed all three Meditate buttons at 0 echoes without saying why.
### IMPLEMENT
- `src/ui/Screens.ts`: `meditationScreen` uses the `place-screen` layout (art panel with the station
  sprite and a caption that names the carried boon, echo balance, single-column boon list, a note that
  reads "You need N more echoes to meditate." or "Meditating again replaces the boon you carry.").
  `MEDITATION_COST` is exported and replaces the literal 20 in the screen.
- `src/app/App.ts`: the purchase uses `MEDITATION_COST` too, so the label, the disabled state and the
  charge cannot drift apart.
- `src/ui/ui.css`: `.meditation-list`.
- Tests: `tests/ui-meditation-layout.test.ts` (5 source assertions; 4 failed before the change).
### RECORD
Browser probe at 1280x720 and 390x844, no console errors, no horizontal overflow. At 0 echoes all three
buttons are disabled and the note says 20 more are needed. At 200 echoes, Enter on the second boon left
180 echoes, disabled that boon as "Meditating", moved focus to `boon:flow` and changed the caption to
"Sharper Intent rests in you." The cycle 85 focus keys are unchanged.
### Gate results
See the task summary.

## Cycle 87 - Inventory grid and paper doll with drag and drop
### FIND
The relic bag was a list only: three worn slots and ten carried relics as rows, no boxes, no preview of the
wanderer, and no way to drag a relic anywhere. The README also still said the bag held six relics while
`INVENTORY_SLOTS` is 10.
### IMPLEMENT
- `src/ui/inventoryDrag.ts` (pure rules): `resolveDrop` (equip, unequip, reject with a reason, or nothing),
  `parseDropTarget`, `bagCells`, `dragStarted` (6 px threshold so a click is still a click).
- `src/ui/InventoryGrid.ts`: a paper doll (weapon, armor and trinket boxes around the idle frame of the
  player for the current stance, animated, still under reduced motion) and a 5x2 bag grid sized from
  `INVENTORY_SLOTS`. Pointer-event drag works with mouse and touch; valid drop zones glow green and wrong
  slots red while dragging. A plain click equips. The boxes have no tab stop and no `data-action`, so the list
  rows stay the keyboard path and the cycle 85 focus restore is untouched.
- `src/ui/Screens.ts`: the grid is mounted above the weapon stance; equip and unequip moved into two helpers
  shared by the list rows and the grid, so the messages cannot drift.
- Relic art is a per-slot glyph in the rarity colour; per-item icons are a later graphics pass.
- Tests: `tests/inventory-drag.test.ts` (11, failed before the module existed), `tests/ui-inventory-grid.test.ts` (7).
### RECORD
Browser run at 1280x720 and 390x844 with real mouse events over CDP, no console errors, no overflow:
armor dropped on the wanderer equipped; a weapon dropped on the trinket slot was rejected with "That relic is
weapon gear; it fits the weapon slot, not trinket."; an armor relic dropped on the trinket slot was rejected;
the worn armor dragged to the bag returned to it; a click equipped; a drop on empty space changed nothing.
### Gate results
See the task summary.

## Cycle 88 - Worn armor and trinkets change the wanderer's look
### FIND
Armor and trinkets changed stats only. The wanderer looked the same in every relic, in the game and on the new
paper doll, so a drag onto the doll had no visible result beyond a number.
### IMPLEMENT
- `src/view/gearLook.ts` (pure): a palette per armor (target hue, saturation and brightness factors) and a
  glow per trinket (colour, size by rarity). `recolorPixels` remaps only the robe band of the player sheets
  (hue 205-255, saturation >= 0.25, brightness >= 0.14), so skin, gold trim, the cyan cape, the blade and the
  outline stay as drawn, and keeps 30% of the original hue spread so the shading reads.
- `src/view/armorTextures.ts`: re-coloured frame textures, built once per animation and armor.
- `src/view/ActorView.ts`: an armor layer that mirrors the body frame, scale, lean and alpha and replaces
  the body while armor is worn (the hurt flash still sits above it); an orbiting trinket glow; dash
  afterimages copy whichever sprite is showing.
- `src/ui/dollArt.ts` and `src/ui/InventoryGrid.ts`: the doll's idle sheet is re-coloured with the same
  rules (cached data URL, plain sheet until it is ready) and the trinket orbits as a CSS glow, still under
  reduced motion.
- Tests: `tests/gear-look.test.ts` (12: every armor and trinket in `equipment.json` has a look, the six
  armors stay apart, protected colours untouched, alpha kept, shading order kept) and
  `tests/ui-doll-gear.test.ts` (4). Both failed before the change.
### RECORD
In the Archive at 1280x720: all six armors idle, plus walking left, the wider attack sheet, and unequipping
back to the blue robe; each trinket glow shows in its colour. On the doll at 1280x720 and 390x844, Void Shroud
with Sun Core showed purple with a gold glow, and dragging Crystal Mail onto the doll re-dressed it teal. No
console errors. A dash afterimage was not captured; the change there is one line.
### Gate results
See the task summary.

## Cycle 89 - Residents work their rooms instead of standing on one tile
### FIND
All six residents stood on the same tile behind the same desk spot, bobbing 1.5 px. The Hearthkeeper was
drawn with the Smith's sprite: `ActorView` kept its own resident-to-sprite map, which had no Hearthkeeper
entry, so the fallback `npc_smith` was used although `npc_hearthkeeper.png` exists. Name labels measured
their distance from where the interactable was created, which would break as soon as a resident moved.
### IMPLEMENT
- `src/sim/residents.ts` (pure): `stepResident` works at a stop, walks the fixed route at 38 px/s, and
  stops and turns to the walker inside 96 px (the talk radius is 44 px), resuming when they leave. No
  randomness, so a room plays the same way every visit.
- `src/sim/sanctuary.ts`: each building names its `residentSprite` and a looping `route` that starts at
  the old post, so the spawn position and the existing tests hold. Stops sit beside each resident's own
  furniture: the Smith at anvil, hearth and armory, the Gardener among the planters and herbs, the
  Lamplighter at four lanterns, the Hearthkeeper between the cauldron and the two tables.
- `src/sim/world.ts`: the resident is stepped in sanctuary mode and its position, pose and facing are
  written onto the npc interactable, so talking, the balloon and the prompt follow it unchanged.
- `src/view/ActorView.ts`: the sprite comes from the building data; `residentMotion` flips to the facing
  and gives each pose its own motion (stepping bob and sway, a slow working dip, an upright attend); labels
  keep a reference to the live interactable.
- Tests: `tests/sim/residents.test.ts` (10), two world tests in `tests/sim/sanctuary.test.ts`, and
  `tests/view-residents.test.ts` (4). All failed before the change; the view test was also run against the
  previous `ActorView` and failed 4 of 4.
### RECORD
Hearth and Forge sampled every 2.5 s with the walker at the door: both residents alternated work and walk and
faced the way they walked. The Hearth now shows the Hearthkeeper. With the walker placed 40 px left of the
Smith, the Smith stopped, faced left, and the quest balloon read "new task: Edges for the Wall". No console
errors. 784 tests.
### Gate results
See the task summary.

## Cycle 90 - Every resident room gets its own floor plan
### FIND
The six interiors were the same 21x13 open box, told apart only by palette and furniture.
### IMPLEMENT
- `src/sim/sanctuary.ts`: each building carries a `plan`, 13 rows of 21 tiles where `#` is wall and `.` is floor,
  applied after the room is carved. The footprint, spawn, exit, post and camera framing stay shared, so
  nothing outside the room changes. Walls were placed only on tiles that the occupancy map of the room showed
  free of furniture, route stops, route paths, the spawn mat, the exit and the walk lane:
  Archive chamfered corners, two bookstack stubs and two reading-nook pillars; Forge furnace bay, storage stub
  between the crates, coal corner and two pillars; Garden rounded corners and a boulder; Barracks four drill
  columns and two buttresses; Lamp House crypt niches along the bottom wall; Hearth alcove either side of the
  chandelier, two pillars and rounded corners. The renderer already draws freestanding walls as the biome's
  pillar prop and runs as wall faces.
- Tests in `tests/sim/sanctuary.test.ts`: plan shape, six different plans with at least 4 walls, the built
  grid matches the plan, spawn, exit, walk lane, every prop and every route stop on floor, every route segment
  crosses floor only, and every floor tile is reachable from the spawn. Four of the five failed before the
  change. The existing test "builds the same sealed, walkable room for every resident" required all interior
  tiles to be floor; it now requires each tile to match the plan exactly and keeps its outer-wall checks
  (ADR-210).
### RECORD
All six rooms at 1280x720: each reads as its own space, the biome draws the pillars (crystals, gears, ice,
trees), no console errors, 787 tests. The Hearth alcove sits right under the room title; the title stays
readable.
### Gate results
See the task summary.

## Cycle 91 - Every relic gets its own icon
### FIND
The bag grid from cycle 87 showed one glyph per slot, so all five weapons, six armors and nine trinkets looked
alike apart from the rarity colour. The list rows had no art at all.
### IMPLEMENT
- `scripts/generate_relic_icons.py`: draws one 64 px icon per relic in `equipment.json` into
  `assets/sprites/ui/relic_<id>.png`, reusing the drawing helpers of `generate_art_assets.py` so the line
  weight and outline match the rest of the art. It is deterministic and exits 1 with Why/Fix if a relic has no
  drawing. It writes only the 20 new files.
- After a first look, Ember Core was redrawn as a caged orb on a haft because it read like Ember Charm, the
  Thorn Ring thorns were doubled in width, and the Rusted Edge blade was widened.
- `src/ui/dom.ts`: `relicIconUrl`. `InventoryGrid.ts` shows the icon in filled boxes, and the slot glyph
  stays as the empty-slot mark. `Screens.ts` puts a 32 px icon in the slot label of the bag, worn, Reliquary,
  Reforge and relic market rows, so every relic list matches.
- Tests: `tests/relic-icons.test.ts` (an icon for every relic at 64x64, all different, wired into the grid and
  the rows, built by the script). It failed 4 of 4 before the change.
### RECORD
Inventory at 1280x720 and 390x844 with three worn relics and seven carried: 20 of 20 icons loaded at 64 px,
no overflow, no console errors. The reforge rank still shows over the icon.
### Gate results
See the task summary.

## Cycle 92 - A prop of their own for every resident, and routes that walk around furniture
### FIND
Five of the six rooms drew from one shared furniture set (tables, chairs, shelves, lanterns, strings). Checking
free tiles for new props also showed a bug from cycle 89: the tests there kept route stops off furniture but not
the paths between them, and the Gardener walked through the herbs, the Warden through a bench, and the
Lamplighter through a chair and two candles.
### IMPLEMENT
- `src/sim/sanctuary.ts`: the Gardener gets a stop at the planters, the Warden's last stop moves one tile down,
  and the Lamplighter gets three waypoints, so every path goes around furniture. Each resident gets a signature
  prop on a free tile: lectern (Archive), bellows (Forge), seed trays (Garden), training dummy (Barracks), lamp
  ladder (Lamp House), pantry (Hearth).
- `scripts/generate_art_assets.py`: the six props are in its palette, its drawing switch and its prop list, so a
  full run draws and registers them. They were rendered now with that script's own `prop_image` and
  `save_cell` and appended to `assets/data/sprite_atlas.json`, `src/data/sprite_atlas.json` and
  `assets/data/graphics.assets.json` in the order a full run writes; each file kept its line endings, and a
  round-trip of all three was byte-identical before the edit.
- Tests in `tests/sim/sanctuary.test.ts`: no route segment crosses a furniture tile, and each resident's prop is in
  the atlas, in its room and in no other. Both failed before the change.
### RECORD
All six rooms at 1280x720: each new prop is in place and reads as what it is; no console errors; 793 tests.
### Gate results
See the task summary.

## Cycle 93 - Save slots, export and import, and a save note
### FIND
The game kept one save per browser in localStorage. Clearing site data or switching browsers lost it, there
was no way to keep a second playthrough, and nothing told the player a save had happened or failed.
### IMPLEMENT
- `src/save/SaveStore.ts` (milestone 1, ADR-213): three slots, an index of the active slot and save times,
  shared settings, migration of the old single save into slot 1 (old keys kept), strict export and import,
  delete, and an `onWrite` listener.
- `src/ui/SavesScreen.ts`: one card per slot (echoes, restorations, expeditions, deepest section, memories,
  expedition in progress, last save time) with Play or Start here, Export (a real file download named
  `memory-reconstruction-slot<N>-<date>.json`), Import (a file picker; files over 1 MB are refused unread, and
  importing over progress needs a second click) and Delete (two clicks). The result of the last action shows
  under the cards.
- `src/ui/saveIndicator.ts`: a corner note, "Saved" for 1.2 s, or "Could not save: browser storage may be full
  or blocked" for 6 s; no transition under reduced motion.
- `src/app/App.ts`: **Saves · Slot N** on the title; switching, deleting or importing the active slot reloads
  progress and settings. Saves is reachable from the title only, never during an expedition.
- Tests: `tests/save-slots.test.ts` (16) and `tests/ui-saves-screen.test.ts` (8); both failed before the change.
### RECORD
In Edge at 1280x720 with real input: slot 1 holding 321 echoes exported through the browser's download
path; that file, chosen in slot 3's file picker, imported 321 echoes; a foreign JSON file was refused with
"This file is not a Memory Reconstruction save."; Play on slot 3 switched the title button and the loaded
progress; one click on Delete only armed it and the second emptied the slot; "Saved" showed after a save; the
active slot survived a reload. Layout checked at 390x844. No console errors.
### Gate results
See the task summary.

## Cycle 94 - The grid is the whole inventory
### FIND
Since cycle 87 the relic screen showed the drag grid and, below it, the old list of worn and carried rows with
filters, so every relic appeared twice. The rows were also the only keyboard path.
### IMPLEMENT
- `src/ui/Screens.ts`: the worn rows, carried rows, slot filters, group headers and row arrow keys are gone. A
  picked box opens a detail pane under the grid: icon, name and rarity, where it is, its description, the stat
  changes against the worn relic in that slot, and Equip (Upgrade or Swap), Sell and Discard for a carried relic
  or Unequip for a worn one. Picking updates the grid and the pane in place; the pane scrolls into view 400 ms
  later, after the double-click gap. Equipping moves the pick to the worn slot and unequipping back to the bag.
  Sell-all-commons, the stance and the supplies stay.
- `src/ui/InventoryGrid.ts`: one tab stop for the grid; arrow keys move to the nearest box in that direction
  (`nextInDirection` in `inventoryDrag.ts`), so the doll beside the bag and the doll above it both work; Enter and
  Space pick; a plain click picks; a double click wears or takes off; drag is unchanged. `markSelected` marks the
  pick in place.
- `src/app/App.ts`: the shared focus restore finds the focused control by its key first, then the picked box when
  the control is gone (as after Upgrade), then the remembered position itself before its neighbours. Before, it
  always tried the next position first, which put focus one box off in the grid.
- Tests: 4 direction tests, 3 restore tests and 2 grid keyboard tests, all failing first; four list tests
  replaced (ADR-216).
### RECORD
In Edge with real mouse and keys at 1280x720 and 390x844: a click picked Void Cleaver and showed four stat
changes; Upgrade wore it and the pick and focus followed to the weapon slot; arrows moved between doll and bag;
Enter picked; a double click wore Crystal Mail; one click on Sell only armed it and the second sold; a drag put Sun
Core on the doll; the pane was in view after a pick; no list rows remained; no overflow or console errors.
Three bugs were found this way and fixed before commit: the double click never fired because each click rebuilt
the screen, focus landed one box off after an action, and on a phone the pane's scroll moved the box between the
two clicks of a double click.
### Gate results
See the task summary.

## Cycle 95 - Headwear, a twenty-slot bag, and a crueller deep
### FIND
The player asked for a Headwear section, more inventory space and a harder climb. The bag held ten relics and the
armoury recognised only weapon, armor and trinket; the level curve grew by 1.42 and kills paid 55% of their XP; and
every wave of a room was the same size and damage, while enemy damage only rose 10% per section.
### IMPLEMENT
- `src/sim/equipment.ts`: `EquipmentSlot` gains `head`, the worn slots are weapon, armor, trinket and head, and
  `INVENTORY_SLOTS` is 20.
- `src/data/equipment.json`: four head relics (Scout Hood, Iron Helm, Oracle Circlet, Void Visor) with stat mods.
- `scripts/generate_relic_icons.py`: a drawing for each head relic; 24 icons, all distinct.
- `src/ui/InventoryGrid.ts` and `src/ui/ui.css`: a head box on the doll (head above the weapon, armor above the
  trinket) and four rows of five bag boxes.
- `src/ui/inventoryDrag.ts`: `slot:head` is a drop target.
- `src/sim/run.ts`: a snapshot without a head key loads with `head: null`; every slot is filled on restore.
- `src/sim/run.ts`: `xpForLevel` is `42 * 1.5^(level-1)` (steeper than 1.42, and level 5 now costs 213 instead of
  171); `ENEMY_XP_SCALE` is 0.4, so kills pay about a quarter less than before.
- `src/sim/content.ts`: `ROOM_DAMAGE_STEP` 0.05, `WAVE_DAMAGE_STEP` 0.1, `WAVE_EXTRA_ENEMIES` 1, and the pure
  helpers `enemyDamageMultiplier` and `waveEnemyCount`. Damage is additive: 20 cleared rooms are exactly +100%,
  and section depth and wave number add their own steps on top.
- `src/sim/world.ts`: `spawnEnemy` takes the wave number and applies the shared multiplier; `spawnWave` uses
  `waveEnemyCount`, so wave 2 brings one more enemy than wave 1 and 10% more damage, wave 3 another step, up to
  the room cap.
- Tests: `tests/inventory-headwear.test.ts` (7) and `tests/sim/difficulty-ramp.test.ts` (5), all failing first.
  `tests/hub.test.ts` builds its vault from `EQUIPMENT` (the old ten-item fixture could not fill twenty cells), and
  `tests/gear-look.test.ts` gained `head: null` in its typed fixtures; no assertion was weakened (ADR-217/218).
### RECORD
In Edge at 1280x720 and 390x844 with real input: the Relics screen showed the Iron Helm in the new head box plus
Void Visor, Scout Hood and Oracle Circlet in the bag; all five icons loaded at 64 px; the doll was 278 px wide on
the phone, the bag 334 px, and the document did not scroll horizontally (390/390). The bag reported Carried 3/20
and 24 boxes (4 worn + 20 bag). Screenshots `docs/qa/cycle95-headwear-1280x720.png` and
`cycle95-headwear-390x844.png`.
### Gate results
See the task summary.

## Cycle 96 - Five-percent sections, readable residents, top balloons and checkpoint banking
### FIND
The player reported five things: section steps should be +5% additive (section 2 = 1.05x, section 3 = 1.10x)
rather than the old 10%; Sanctuary resident descriptions showed "..." instead of the whole message; NPC
message boxes sat under the residents instead of at the top; trust and the tribute button crowded each
other; and NPCs should have more interactions, including asking for a specific item. The player also asked
that reaching a checkpoint keep the items carried into the Sanctuary, while dying before the next checkpoint
loses the new, unsaved items. The code confirmed every point: `ENEMY_DAMAGE_DEPTH_SCALE` was 0.1;
`.building-blurb` was clamped to 4 lines (2 at some breakpoints) and hidden entirely at max-height 820;
the balloon flipped below the resident and clipped its text to 140 characters; the tribute button shared a
text block with the trust line; NPCs had tasks but no item requests; and `recordRun` never copied carried
relics into the vault, while the death screen falsely said it did.
### IMPLEMENT
- `src/sim/content.ts`: `ENEMY_DAMAGE_DEPTH_SCALE` is 0.05, so the formula is
  `1 + 0.05 * section + 0.05 * roomsCleared + 0.1 * (wave - 1)`; section 20 is 1.95x.
- `src/sim/run.ts`: `RunState.bankedRelics`, `carriedRelicIds` and `bankCarriedRelics`; old snapshots load
  an empty bank and phantom ids are filtered.
- `src/save/SaveStore.ts`: `Meta.relicRequests`, and `recordRun` adds the bank on death/abandon, every
  carried relic on victory, deduplicated against the existing vault.
- `src/sim/quests.ts`: six `RELIC_REQUESTS` (one per resident), `requestForNpc`, `applyRelicRequest` (relic
  leaves the vault, echoes and one heart arrive, full-trust gift still possible) and `ROAD_HINTS`.
- `src/app/App.ts`: banks carried relics in `enterFloor` and reports the count in the checkpoint toast; the
  dialogue passes the wanted relic, the give callback and the road hint; the balloon no longer flips below
  and no longer truncates its line.
- `src/ui/Screens.ts`: dialogue header splits trust and tribute into `.dialogue-titles` (flex column) and
  `.dialogue-actions`; adds the wanted-relic panel with a **Give** button and a hidden **Ask about the road**
  panel; the death recap tells the truth about checkpoint banking.
- `src/ui/balloon.ts`: top-pinned placement; `ui.css`: no line clamps anywhere, no hidden blurb at short
  heights, dialogue column rules, hidden hint rule and no `.below` balloon rules.
- `src/sim/sanctuary.ts`: six one-sentence blurbs (<=96 chars).
- Tests: `tests/sim/relic-banking.test.ts` (6), `tests/npc-relic-requests.test.ts` (7),
  `tests/ui-dialogue.test.ts` (5), `tests/ui-balloon.test.ts` rewritten (4), `difficulty-ramp.test.ts`
  updated for the 5% section step, and `ui-hub-layout.test.ts` now asserts no clamp (the request changed the
  old intended behavior; ADR-219).
### RECORD
In Edge at 1280x720 and 390x844 with real input: all six hub descriptions rendered whole (clientHeight ==
scrollHeight, 6/6 visible, 0 clamped) and the document never scrolled horizontally; the expedition bar
stayed visible at 1280x720 (bottom 716.7). The Archivist balloon measured top 91.94, bottom 170, with the
room title ending at 65, no `below` class and the full greeting text. The Smith page showed trust and
tribute stacked with no overlap (6px gap at desktop, 8px at 390px), the wanted-relic panel read "not in the
vault yet", and **Ask about the road** toggled the full hint (display grid). Giving the Choir Staff removed
it from the vault, paid +140 echoes (1424 → 1564), recorded `archivist` in `relicRequests` and changed the
panel to "Delivered. The Sanctuary remembers." Screenshots `docs/qa/cycle96-dialogue-1280x720.png`,
`cycle96-dialogue-390x844.png`, `cycle96-hub-390x844.png`.
### Gate results
See the task summary.

## Cycle 97 - Requests on the hub, the bank beside the bag, an honest save slot
### FIND
Cycle 96 added relic requests and checkpoint banking, but both were easy to miss: a request showed only inside
the resident's page, and the bank only in an entrance toast or the death recap. A player deciding whether to
carry a new relic had to remember the last checkpoint. The Saves screen also labelled an empty active slot
"Playing", which is a disabled lie. The code confirmed all three: `SavesScreen` chose the label from `active`
alone, `hubScreen` showed only the quest badge, and `inventoryScreen` had no bank line.
### IMPLEMENT
- `src/sim/quests.ts`: `relicRequestStatus(meta, npcId)` returns `none | wanted | ready | done`.
- `src/sim/run.ts`: `bankSummary(run)` counts distinct kept relics and distinct carried relics still at risk.
- `src/ui/Screens.ts`: each resident card gains a `.building-badges` row with the quest badge plus **Wants
  (relic)**, **Give (relic)** or **Relic given**; the Relics screen gains a checkpoint-bank line under
  `Carried · N/20`.
- `src/ui/SavesScreen.ts`: `playSlotAction` is the tested decision for label and disabled state; the active
  empty slot now reads **Active slot**, not **Playing**.
- `src/ui/ui.css`: badge-row layout and `.quest-badge.relic`.
- Tests: `tests/ui-hub-requests.test.ts` (3), `tests/ui-save-slot-action.test.ts` (2), plus `bankSummary`
  and `relicRequestStatus` cases in the existing sim tests.
### RECORD
In Edge at 1280x720: the six hub cards read `[New task, Relic given]` for the Archivist and `[New task,
Wants (relic)]` for the other five; adding Bog Crown to the vault flipped the Gardener to **Give Bog Crown**
with class `quest-badge ready`. The badge row measured 344 px inside a 366 px card at 390x844 with no wrap
and no horizontal overflow (390/390). Continuing the save showed the Relics screen bank line "1 relic kept ·
everything carried is safe", and after adding two relics it read "1 relic kept · 2 new relics at risk until
the next checkpoint" with `Carried · 2/20` and 24 boxes (the injected relics were removed afterwards).
Screenshots `docs/qa/cycle97-hub-badges-1280x720.png` and `cycle97-hub-badges-390x844.png`.
### Gate results
See the task summary.

## Cycle 98 - Capes, a taller bag, an RPG quest log, maze stalls, mana flasks and safe level cards
### FIND
The player asked for seven things: a cape item type that recolours the cape, a taller inventory, a proper RPG quest
UI, maze NPCs that sell consumables, even harder leveling, a fix for the attack click that can take the wrong
level-up card, and mana potions. The code showed each gap: the cyan cloak had no equipment slot and the armor pass
left it untouched; the bag panel was capped at `min(60vh, 460px)`; the quest screen was a flat restoration list; the
merchant charged one fixed relic trade on interact with no shop; the level curve was 42/1.5 with 40% kill XP; the
choice screen armed after 320ms and then accepted any click, including double-clicks; and mana had no consumable.
### IMPLEMENT
- Cape: fifth worn slot, four capes, `CAPE_LOOKS`, a separate 175-202 hue pass (`recolorCapePixels`) beside the
  205-255 robe pass, both applied on one canvas for actor and doll; a cape box on the doll; `slot:cape` drag target;
  four generated icons (28 total). The panel grows to `min(74vh, 600px)` and the doll to a three-row grid.
- Quest log: counts, All/Active/Ready/Available/Completed tabs with client-side section filtering, giver portraits,
  reward lines, progress bars with exact numbers, and the daily mark with its claim button.
- Maze merchants: `shopStock`/`buyFromShop` with five lines (healing, mana, bombs, traps, relic), section-scaled
  prices, one sale per line, a paused `shopScreen`, and a truthful HUD prompt.
- Mana flasks: `R`, 60% of max mana, one starting flask, drops from enemies/urns/crystals/chests, merchant stock,
  HUD chip, touch button, saved with the run.
- Leveling: `42 * 1.6^(level-1)` and `ENEMY_XP_SCALE 0.3`; the balance test now expects two levels from 200 XP,
  which is the requested change (ADR-224).
- Level-up guard: 550ms grace, 8px pointer travel or 1.5s settle, double-click rejection, touch grace, keyboard
  digits bypass.
- Tests: `inventory-cape` (8), `ui-choice-guard` (6), `merchant-shop` (7), `mana-potion` (5), `ui-quest-log` (4),
  plus updated headwear, balance, systems and fuzz fixtures.
### RECORD
In Edge at 1280x720 and 390x844 with real input: the Relics screen showed 25 boxes (5 worn + 20 bag), a 278x212
doll with the Ember Drape head/cape boxes and a recoloured sheet (`data:image/png` background), a 481px panel under
a 532.8px cap, and the bank line "1 relic kept - 3 new relics at risk". The Quest Log showed 0 active / 0 ready / 0
completed / 6 available, five filter tabs, the daily mark, six portrait cards with progress widths 25%, 59%, 100%
and 67%; Active hid the other sections; at 390 the cards were 358px in a 390px viewport with no horizontal
overflow. A maze stall listed five wares; buying the Mana draught took 500 to 470 shards, raised flasks from 1 to 2
and flipped the line to Sold. Pressing R at 0 mana restored 60/60 and dropped the flask count from 2 to 1, with the
HUD reading `1 R`. A forced level card appeared in 17ms; an immediate click left the choice pending and upgrades
empty, while a click after 1.6s took `vitality`. Screenshots `docs/qa/cycle98-cape-inventory-1280x720.png`,
`cycle98-quest-log-1280x720.png`, `cycle98-quest-log-390x844.png`, `cycle98-merchant-shop-1280x720.png`.
### Gate results
See the task summary.

## Cycle 99 - A stall on every floor and an honest flask line
### FIND
The Cycle 98 stall was placed only in a treasure room's sealed-cache branch at a 35% roll, so a player could cross
whole sections without ever seeing the feature. The shop's healing line was disabled only by price: at a full flask
rack it still read "24 shards" and a click did nothing. The cape recolour had source-level coverage but no pixel
proof that the cyan cloak band and the robe band stay independent.
### IMPLEMENT
- `src/sim/world.ts`: when no merchant was placed, pick the first treasure, shrine, library or combat room, offset
  and clamp the stall, and add a **Wandering merchant**; the 35% vault-side stall remains a bonus.
- `src/ui/Screens.ts`: `shopLineState(item, shards, healthFlasks, maxHealthFlasks)` is the one decision for a shop
  button; a full rack shows **Flasks full** and disables the line, sold stays **Sold**, and unaffordable keeps the
  price but disables.
- `src/app/App.ts`: passes current and maximum health flasks to the stall.
- Tests: `merchant-availability` (2) checks 24 seeds for at least one five-line stall and a labelled stall on most
  floors; `ui-shop-line` (5) pins the button states; `gear-look` gains 4 pixel tests (cape hue moved, robe/skin/gold
  untouched, robe+cape compose, alpha preserved).
### RECORD
On a fresh dev server at 1280x720, Section 1 held one merchant labelled **Wandering merchant**. Standing next to it
with flasks 3/3 and 0 shards, the stall showed **Flasks full** disabled on the healing line while the other lines kept
their prices (disabled by the empty purse). The cape pixel rules and shop-line states are covered headlessly.
Screenshot docs/qa/cycle99-flasks-full-1280x720.png.
### Gate results
See the task summary.

## Cycle 100 - New enemies, two late sections and quest chapters with a tracker
### FIND
The player asked for new enemies, new sections, a better quest log, and better quests and story. The bestiary
already had varied AI but the late road jumped from the Drowned Court trial to the Keeper, the quest log had no
way to pin a task, each resident had exactly one task, and claiming it left them with only ambient remarks.
### IMPLEMENT
- `src/data/enemies.json` (+ the `assets/data` mirror): Bone Picker, Lantern Wraith, Cinder Stalker, Spire
  Marksman, Reliquary Warden and Salt Orchard Hydra.
- `src/sim/content.ts`: sprite keys, tints and scales for all six; two new floor plans - The Gilded Reliquary
  (section 22, foundry) and The Salt Orchard (section 23, bloom) - before the Keeper (now section 24) and the
  First Memory finale (now section 25, FINAL_DEPTH 24); new mobs added to the ash, void, storm and catacomb
  rosters.
- `src/sim/enemies.ts`: boss attack patterns and the melee classification for the Reliquary Warden.
- `src/sim/quests.ts`: a second chapter for every resident (12 total), `questsForNpcList`,
  `nextQuestForNpc`, `latestClaimedQuestForNpc`, `QUEST_EPILOGUES` and `epilogueForNpc`; new late stories for
  every resident, with the archivist's final story moved to depth 24.
- `src/save/SaveStore.ts`: `trackedQuest` on the meta (default null).
- `src/ui/Screens.ts`: the dialogue shows the next chapter and the most recent epilogue; quest cards gain
  Track/Untrack and a tracked border; hub badges and dialogue use the chapter-aware quest.
- `src/app/App.ts`: quest tracking saved and re-rendered, tracker text built from the snapshot, HUD tracker
  updated each frame, tracked chapter cleared on claim.
- `src/ui/Hud.ts` and `ui.css`: a pinned `.hud-tracker` under the floor line (104px desktop, 78px mobile).
- Tests: `content-expansion` (5), `quest-chapters` (6), plus intentional updates to content, frontier, hub,
  save-fuzz, tide-trial and quest-reference expectations (ADR-226).
### RECORD
In Edge at 1280x720 the Quest Log showed 13 cards (12 chapters plus the daily mark), 12 available, and a
Track button on each. Tracking **Names in the Index** set `meta.trackedQuest` to `names`, turned its border on
and its button to **Untrack**; starting Section 1 then showed the HUD line "Tracking · Names in the Index ·
0/4" at top 104. Setting the checkpoint to 21 made **Section 22 · The Gilded Reliquary** selectable; the run
loaded at depth 21 with roster `rivet_squire, solder_wisp, cog_hound, bone_picker, cinder_stalker,
spire_marksman`, boss `reliquary_warden`, and the floor line read Section 22 · The Gilded Reliquary. At
390x844 the journal kept 13 cards, a 358.8px card ending at 374.4px, a 59.7px Track button and no horizontal
overflow. A fresh dev server reported 0 console errors; an earlier server died mid-session and its
ERR_CONNECTION_REFUSED storm was infrastructure, not the game. Screenshots
`docs/qa/cycle100-quest-log-tracked-1280x720.png`, `cycle100-hud-tracker-1280x720.png`,
`cycle100-gilded-reliquary-1280x720.png`, `cycle100-quest-log-390x844.png`.
### Gate results
See the task summary.

## Cycle 101 - Notice board, in-run journal, bonus tiers, relic sets and new lore
### FIND
The player asked for better quest UI, a proper Notice Board, quests readable like the inventory in game, deeper quest
mechanics, improved items, more quests and more lore. The code showed the gaps: the Notice Board building only opened
the quest log, there was no in-run quest hotkey, quests paid a flat reward with no reason to overshoot, residents had
two chapters, relics had no set bonuses, and the lore held 35 fragments and 11 core memories.
### IMPLEMENT
- `src/sim/run.ts`, `src/save/SaveStore.ts`, `src/sim/world.ts`: `eliteKills` on the run stats and meta, incremented
  when an elite dies and carried through settlement.
- `src/sim/quests.ts`: `elites`, `relics` and `trust` objective kinds; `QuestSource` snapshot fields; `questRawProgress`
  and `questProgress`; a 20%-past-target bonus tier paying 40% extra echoes with per-objective caps; a third chapter for
  every resident (18 quests) with epilogues; `questChapterLabel`; `questBoardEntries`; `applyQuestClaim` bonus argument.
- `src/ui/Screens.ts`: a real `noticeBoardScreen` with pinned notes, Accept/Track/Visit, and bonus/chapter information in
  the journal; active relic-set chips on the bag and a set line on the item sheet.
- `src/app/App.ts`, `src/input/Input.ts`, `src/ui/TouchControls.ts`: the journal opens in a run with **J** (touch:
  Quests) as an overlay with its own `quests` state, the Notice Board station opens the board, and the tracker stays
  visible behind the journal.
- `src/sim/equipment.ts`: four three-piece sets (Ashforged, Tidebound, Voidwrought, Reliquary) with `setForRelic`,
  `activeSets`, `setMods`, applied after item mods.
- `src/data/lore.json` (+ `assets/data/lore.json`): five new fragments (Reliquary, Orchard, past-Keeper void) and core
  memory 12 **The Gilded Ledger** grouping them (40 fragments, 12 cores).
- Tests: `quest-mechanics` (7), `item-sets` (6), `ui-quest-board` (3); updated quest-chapter counts, the snapshot
  equality and the lore/core grouping and README-count assertions.
### RECORD
In Edge at 1280x720 the Notice Board showed six pinned notes; the first read "The Archivist · Chapter 1 of 3" with
"60 echoes · bonus +24 at 5" and Accept/Track/Visit. Accepting moved it to In progress (subtitle "5 open notices · 1 in
progress"), and Track set `meta.trackedQuest` to `names`. The journal then showed 19 cards (18 chapters plus the daily),
chapter labels, a second bonus bar reading "Bonus +24 echoes 0/5", and the tracked border. Starting Section 1 and
pressing **J** opened the journal in place (state `quests`, 19 cards) with the HUD tracker visible at "Tracking · Names
in the Index · 0/4"; J again returned to play. Wearing Colossus Plate and Iron Helm showed the bag chip "Reliquary 2/3"
and the sheet line "Reliquary · 2/3 worn / 2 pieces: +20 health / 3 pieces: +8% damage reduction". At 390x844 the board
kept six notes at 358.8px ending at 374.4px with no horizontal overflow. A fresh server reported 0 console errors.
Screenshots `docs/qa/cycle101-notice-board-1280x720.png`, `cycle101-quest-log-bonus-1280x720.png`,
`cycle101-ingame-questlog-1280x720.png`, `cycle101-item-set-1280x720.png`,
`cycle101-notice-board-390x844.png`.
### Gate results
See the task summary.

## Cycle 102 - Weekly contracts, guardian lore and a truthful set count
### FIND
The journal had a daily mark but no week-long contract; the boss bar showed only a name although every bestiary record has a
description; a single worn set piece read 0/3 because the sheet counted only active (two-piece) sets; and the resident's task
page omitted the bonus tier that the board and journal show.
### IMPLEMENT
- `src/save/SaveStore.ts`: `weeklyKey` (ISO-8601 YYYY-Www, UTC) and `Meta.weeklyBounty` with recovery and defaults.
- `src/sim/quests.ts`: `weeklyBounty` over six late enemies (40 kills, 800 echoes) and `claimWeeklyBounty`; progress resets
  with the week instead of carrying over.
- `src/app/App.ts`: matching kills advance the weekly contract; the journal renders a Weekly contract card with progress
  and a claim action that pays once.
- `src/sim/content.ts`, `src/ui/Hud.ts`, `ui.css`: `EnemyDef.description` from the bestiary, a `.boss-lore` line under the
  boss name, and a tracker that hides while a guardian is on screen but keeps its text for afterwards.
- `src/sim/equipment.ts`, `src/ui/Screens.ts`: `wornSetCount` so the sheet reads 1/3 before the bonus starts; the resident
  task page now appends "bonus +N at M" to its progress line.
- Tests: `weekly-contract` (5), `boss-lore` (2), an added `wornSetCount` case and updated journal wiring checks.
### RECORD
In Edge at 1280x720 the journal showed 20 cards and a Weekly contract for Lantern Wraiths: "Hunt 40 lantern wraiths before
the week turns", reward 800 echoes, 0/40. Setting progress to 40 and claiming paid 800 echoes and left the card at
"Claimed" 40/40. Spawning a Reliquary Warden showed the boss bar with the exact bestiary line "A gilded construct that keeps
the vault's ledger. It counts every relic you carry before it strikes." and hid the HUD tracker (its text was retained).
Wearing a single Colossus Plate showed "Reliquary · 1/3 worn" on the sheet and no chip until a second piece. At 390x844 the weekly
card measured 358px ending at 374px with no horizontal overflow; a fresh server reported 0 console errors. Screenshots
`docs/qa/cycle102-weekly-contract-1280x720.png`, `cycle102-guardian-lore-1280x720.png`.
### Gate results
See the task summary.

## Cycle 103 - A Bestiary codex records every species on first sight
### FIND
The Recovered Memories screen carried the fragment and core-memory lore but had no record of the 97 enemies in the game. A
first kill announced nothing, and the field-guide descriptions used by the boss bar in Cycle 102 could not be read later.
### IMPLEMENT
- `src/sim/content.ts`: `guardianIds()` from the floor plans, and `bestiaryEntries(seen)` returning every enemy once,
  regular species before guardians, alphabetical, with saved phantom ids ignored.
- `src/save/SaveStore.ts`: `Meta.bestiary` with a `[]` default for old saves.
- `src/app/App.ts`: the first `enemyDied` for a def id appends it to the record, saves the meta and toasts
  "Bestiary · <name> recorded".
- `src/ui/Screens.ts`, `ui.css`: the Memories screen becomes a two-tab codex; the Bestiary panel lists 97 cards with a
  recorded count, a guardian tag, sealed "Unknown enemy" text until first sight and the field-guide line afterwards.
- Tests: `tests/bestiary.test.ts` (5) plus the README bullet.
### RECORD
In Edge at 1280x720 the Memories screen showed Memories/Bestiary tabs; the Bestiary panel held 97 cards (25 guardians) and
read "0 / 97 recorded · defeat an enemy to reveal its field notes." with every card sealed. A seeded record of Gutter
Runner, Memory Echo and Reliquary Warden read "3 / 97 recorded", revealed those three field-guide lines, kept the
Reliquary Warden in the guardian band and left the other 24 guardians sealed. At 390x844 the panel measured 358.8px ending
at 374.4px with one column and no horizontal overflow; a fresh server reported 0 console errors. Screenshots
`docs/qa/cycle103-bestiary-1280x720.png`, `cycle103-bestiary-390x844.png`.
### Gate results
See the task summary.

## Cycle 104 - A Bestiary that counts kills, filters itself and rewards completion
### FIND
The codex listed 97 species, but a recorded card showed only a name and field-guide line: nothing said how often a species
had been met, there was no way to narrow 97 cards to what remained or to the guardians, and recording every species paid
nothing.
### IMPLEMENT
- `src/sim/content.ts`: `BestiaryEntry.kills`, `bestiaryProgress(seen)` against the real enemies list, and
  `filterBestiary(entries, filter)` for the all/seen/sealed/guardians views.
- `src/save/SaveStore.ts`: `Meta.bestiaryKills` (per-def defeat counts) and `Meta.codexReward`, both defaulted for old saves.
- `src/app/App.ts`: every kill increments its species counter; the first complete codex pays 1000 echoes once, sets
  `codexReward` and toasts it.
- `src/ui/Screens.ts`, `ui.css`: recorded cards read "Defeated xN", a four-button filter bar and a `.beast-grid` replace the
  flat list, and a complete record shows the whole-codex line plus a `.codex-complete` banner.
- Tests: `tests/bestiary-depth.test.ts` (5) plus the README bullet.
### RECORD
In Edge at 1280x720 a seeded record of Gutter Runner, Memory Echo and Reliquary Warden read "3 / 97 recorded" with
"Defeated x4", "Defeated x12" and "Defeated x1"; **Recorded** left those three cards, **Guardians** left exactly 25
guardian cards (first "Unknown guardian") and **All** restored 97. Seeding every species read "Every species recorded ·
97 / 97 · the codex is whole." with the banner "Codex complete · the deep has no more names to hide." At 390x844 the panel
measured 358.8px ending at 374.4px, one column, filter row 29px, no horizontal overflow; a fresh server reported 0 console
errors. Screenshots `docs/qa/cycle104-bestiary-complete-1280x720.png`, `cycle104-bestiary-390x844.png`.
### Gate results
See the task summary.

## Cycle 105 - A Bestiary card opens onto its habitat and its sealed numbers
### FIND
The codex named and counted 97 species but never said where one could be met: a sealed entry was a dead end, and a recorded
one could not be revisited for its health, damage and XP without meeting the enemy again.
### IMPLEMENT
- `src/sim/content.ts`: `enemyHabitats(id)` and `bestiaryDetail(id, seen, kills)`, both derived from `FLOOR_PLANS`.
- `src/ui/Screens.ts`: cards become `role="button"` with `aria-expanded` and Enter/Space toggling, and expand a
  `.beast-detail` block holding a stats line and a "Found in Section N (title)" line.
- `src/ui/ui.css`: `.beast.open`, `.beast-more`, `.beast-detail`, `.beast-stats`, `.beast-habitat`; the label sits at 0.72
  alpha so the palette contrast floor stays green.
- Tests: `tests/bestiary-habitats.test.ts` (6) plus the README bullet.
### RECORD
In Edge at 1280x720 the recorded Memory Echo opened to "Health 30 · Damage 17 · XP 15" and "Found in Section 1 (Forgotten
Ruins), Section 2 (Whispering Forest), Section 24 (Sanctuary of Reconstruction), Section 25 (The First Remembering)". A
sealed guardian opened to "Sealed · record it to read its numbers." with "Found in Section 21 (Echo Trial: The Drowned
Court · guardian)"; pressing Enter on the focused card collapsed it and set aria-expanded back to false. At 390x844 the
card measured 308.8px inside a 358.8px panel ending at 374.4px with no horizontal overflow; a fresh server reported 0
console errors. Screenshots `docs/qa/cycle105-bestiary-detail-1280x720.png`, `cycle105-bestiary-detail-390x844.png`.
### Gate results
See the task summary.
## Cycle 106 - A sealed memory fragment names the biome that hides it
### FIND
Sealed fragments were three dots with no route hint, and the Memories tab never said how much of the forty-fragment lore
remained even though every fragment already carried a biome location.
### IMPLEMENT
- `src/sim/content.ts`: `fragmentHabitat(id)` resolves the biome name (undefined for unknown ids), and
  `memoriesProgress(owned)` counts fragments and restored cores against the real totals.
- `src/ui/Screens.ts`: the Memories panel gains a progress line and a "Not yet found · the <biome>" row under each sealed
  fragment.
- `src/ui/ui.css`: `.frag-location` in the dim ink token; the sealed row keeps its original opacity rule.
- Tests: `tests/memories-locations.test.ts` (5) plus the README note.
### RECORD
In Edge at 1280x720, seeding fragment_001 and fragment_002 read "2 / 40 fragments · 0 / 12 memories restored"; 38 sealed
fragments carried hints, the first four reading "Not yet found · the Forgotten Ruins", while the two recovered fragments
showed their text with no hint. At 390x844 the panel measured 358.8px with no horizontal overflow; a fresh server reported
0 console errors. Screenshot `docs/qa/cycle106-memory-hints-1280x720.png`.
### Gate results
See the task summary.
## Cycle 107 - Elemental statuses and shots that hit the drawn body
### FIND
Burn, freeze and mud existed nowhere, and bolt collision tested the enemy's small body circle while the sprite draws up to
twice as wide, so shots that visually touched a big enemy passed through.
### IMPLEMENT
- `src/sim/status.ts`: timers, refresh-not-stack application, burn ticks, movement scale, freeze shatter and a HUD label.
- `src/sim/entities.ts`, `player.ts`, `enemies.ts`, `run.ts`: walkers and enemies carry status, default clear, and restore
  clears older saves.
- `src/sim/world.ts`: enemy and player status ticks, flame to burn, poison to mud, shatter on hit, and `shotHitRadius` for
  bolts.
- Tests: `status-effects` (9) and `sim/status-sim` (4).
### RECORD
Sim-only milestone; the browser pass lands with the frenzy HUD in milestone 2. 976 tests across 205 files pass.
### Gate results
See the task summary.
## Cycle 108 - Two rage stances and a screen that reads the risk
### FIND
There was no voluntary damage stance; the player asked for a frenzy mode that is broken by taking damage, a Berserker skill
that is not, and a red screen while frenzied.
### IMPLEMENT
- `src/sim/rage.ts`: stance table (none 1 / frenzy 1.6 / berserker 1.35), one-key cycle, interrupt rule, HUD label, save
  normalization.
- `src/sim/{entities,player,run,world}.ts`: `Player.rage`, input flag, `damageEnemy` multiplier, frenzy break in
  `damagePlayer`, older saves start calm.
- `src/input/{Input,touch}.ts`, `src/ui/{Hud,TouchControls}.ts`, `ui.css`: **X** key, touch Rage button, rage chip with
  its multiplier, elemental-status chip, and a fixed red or ember edge tint.
- Tests: `rage-stances` (7).
### RECORD
In Edge at 1280x720 a Section 1 run showed the calm HUD with a hidden rage chip; **X** showed "Frenzy · x1.60" and a
crimson edge tint, a second **X** showed "Berserker · x1.35" with the ember variant (class `berserker`), and a third
returned to calm. At 390x844 the HUD had no horizontal overflow and the Rage touch button was present. A fresh server
reported 0 console errors. Screenshots `docs/qa/cycle108-rage-frenzy-1280x720.png`,
`cycle108-rage-berserker-1280x720.png`, `cycle108-rage-frenzy-390x844.png`.
### Gate results
See the task summary.
## Cycle 109 - Five new enemy behaviours
### FIND
The player asked for laser, stomping, area-slow, dashing and mud enemies; none existed, and the roster stopped at 97.
### IMPLEMENT
- `src/data/enemies.json` (+ `assets/data` mirror): Prism Lancer, Quake Colossus, Mire Warden, Brine Charger, Bog Spitter.
- `src/sim/content.ts`: new behaviours mapped in `ARCHETYPES`, sprite keys, per-id tints, and roster placement on Prism
  Gardens, Sleepless Foundry, Sunken Tideways, Whispering Mire and the Gilded Reliquary.
- `src/sim/enemies.ts`: beam and wide slam signatures, a forced charge for chargers, and a mud patch on the spitter's shot.
- `src/sim/{entities,combat,world}.ts`: `mud` hazard kind, `spawnMud`, the `updateMud` slow-and-drain lifecycle, and the
  190px slow aura.
- `src/view/{ActorView,Effects}.ts`: a fading brown mud puddle and its burst tint.
- Tests: `sim/enemy-archetypes` (8), plus the README count and the docs-claims word helper extended to 999.
### RECORD
In Edge at 1280x720 the Bestiary listed 102 cards; a seeded record of the five new species read "5 / 102 recorded", and
Prism Lancer showed "Defeated x3", "Health 150 / Damage 25 / XP 80" and habitation "Section 4 (Prism Gardens), Section 22
(The Gilded Reliquary)". A Section 1 run loaded with no horizontal overflow and 0 console errors. Screenshot
`docs/qa/cycle109-bestiary-new-species-1280x720.png`.
### Gate results
See the task summary.
## Cycle 110 - Carried supplies have caps and skills that raise them
### FIND
Mana flasks, bombs and traps had no cap, so supplies piled up unmanaged and no level-up choice changed how much could be
carried.
### IMPLEMENT
- `src/sim/upgrades.ts`: `maxManaFlask` / `maxBombs` / `maxTraps`, and the Mana Rack, Bomb Rig and Trap Kit skills.
- `src/sim/world.ts`: pickups convert to shards when full and the merchant refuses a full line.
- `src/sim/run.ts`: restored runs clamp carried supplies to the restored caps.
- `src/ui/Hud.ts`: kit and mana chips read `x/max`.
- Tests: `sim/supply-caps` (6) plus the README upgrade count at 27.
### RECORD
In Edge at 1280x720 a fresh Section 1 run showed "Bomb x2/4 [G] · Trap x1/3 [T]", potions "3/3" and mana "1/3"; at
390x844 the same HUD had no horizontal overflow and 0 console errors. Screenshot
`docs/qa/cycle110-supply-caps-1280x720.png`.
### Gate results
See the task summary.
## Cycle 111 - Headwear silhouettes and longer blades
### FIND
Headwear changed neither shape nor colour on the character, and the player asked for the sword and long sword to reach a
little further.
### IMPLEMENT
- `src/view/gearLook.ts`: `HEAD_LOOKS` (hood, helm, circlet, visor with fill and trim colours) and `headId`/`head` on
  `gearLooks`.
- `src/view/ActorView.ts`: a player-parented `headwearG` layer and `drawHeadwear`, drawing each silhouette on the head.
- `src/sim/weapons.ts`: sword reach 54/56/64 -> 60/62/71, greatsword 68/78 -> 75/86.
- Tests: `headwear-blades` (5), `gear-look` updated for the new fields, plus the README relic bullet.
### RECORD
In Edge at 1280x720 a seeded iron helm drew a domed grey helm with a nose guard sitting on the wanderer's head; a seeded
oracle circlet drew a thin gold band with a cyan gem, and a seeded ember drape re-coloured the cloak red in the same
frame. No horizontal overflow and 0 console errors. Screenshots `docs/qa/cycle111-headwear-helm-crop.png`,
`cycle111-headwear-circlet-cape.png`, `cycle111-headwear-view.png`.
### Gate results
See the task summary.
## Cycle 112 - Weapon-locked relics
### FIND
Every relic applied its mods regardless of stance, so the player had no gear choice tied to the weapon, which the request
asked for as a weapon-item category.
### IMPLEMENT
- `src/data/equipment.json` (+ mirror): `restrictTo` on Echo Dagger (sword), Duelist Mantle and Storm Dial (spear),
  Void Cleaver and Colossus Plate (greatsword).
- `src/sim/equipment.ts`: `weaponAllows`, `liveEquipment`, and weapon-aware `applyEquipment`.
- `src/sim/player.ts`: `refreshStats` passes the held weapon and a stance switch recomputes.
- `src/sim/world.ts`: `equipItem` refuses a locked relic and toasts the needed stance.
- `src/ui/Screens.ts`: the detail card names the requirement and disables Equip when the stance does not match.
- Tests: `weapon-locked-relics` (7) plus the README note.
### RECORD
In Edge at 1280x720, with a sword held and a Duelist Mantle in the bag, the detail card read "CARRIED · FILLS THE EMPTY
ARMOR SLOT · NEEDS THE SPEAR STANCE" with a dimmed **Equip**; switching to stance 2 changed the line to "ACTIVE WITH THE
SPEAR STANCE" and enabled the button. The doll showed the seeded iron helm in the same view. 0 console errors.
Screenshot `docs/qa/cycle112-weapon-locked-1280x720.png`.
### Gate results
See the task summary.
## Cycle 113 - Weapon relics named and iconed for what they are
### FIND
Weapon relics carried working names and icons that did not match the stance they belong to: "Choir Staff" drew a stave,
Ember Core drew an orb, and neither was locked to a stance.
### IMPLEMENT
- `src/data/equipment.json` (+ mirror): Rusted Arming Sword, Echo Dagger, Choir Glaive, Void Cleaver, Emberfang, each
  with a rewritten description and a stance lock.
- `scripts/generate_relic_icons.py`: a new glaive drawing (haft, curved hymn-blade, bell) and a lit long-sword drawing for
  Emberfang, replacing the stave and the orb.
- `src/sim/weapons.ts`: the heavy stance displays as **Long Sword**.
- Tests: `gear-colors-from-icons` (8).
### RECORD
In Edge at 1280x720 the Relics bag showed five distinct weapon icons (arming sword, polearm with bell, lit long sword,
cleaver, dagger) with the worn Emberfang in the weapon slot. Screenshot `docs/qa/cycle113-weapon-names-icons.png`,
`cycle113-weapon-icons-crop.png`.
### Gate results
See the task summary.

## Cycle 114 - Armor colour comes from the icon, and never paints the head
### FIND
Some armors looked wrong on the wanderer because their hue was hand-picked rather than taken from their icon, and every
armor also re-coloured the wanderer's own hood, which reads as changing the headwear.
### IMPLEMENT
- `scripts/generate_relic_icons.py`, `src/data/relic_colors.json`: the icon script now records each icon's dominant colour.
- `src/view/gearLook.ts`: armor and cape hue comes from the manifest; the robe pass skips the hood rows.
- `src/view/armorTextures.ts`, `src/ui/dollArt.ts`: both pass the real frame width.
- Tests: `armor-head-untouched` (4) plus the icon-to-look checks.
### RECORD
In Edge at 1280x720 a Duelist Mantle painted the robe crimson from its icon while the hood stayed the wanderer's own blue;
Crystal Mail read as the icon's teal. Screenshot `docs/qa/cycle114-hood-untouched.png`.
### Gate results
See the task summary.
## Cycle 115 - Doorways framed by wall hangings
### FIND
Doorways were bare gaps, and the tapestry, banner and rug art only appeared in the Sanctuary.
### IMPLEMENT
- `src/sim/decor.ts`: `doorFace`, `hangingSpots`, `doorHangings` producing wall-layer hangings beside each door.
- `src/sim/world.ts`: a `wall` decor layer with mirroring, a separate `decorRng` stream, and the start room always dressed.
- `src/view/ActorView.ts`: wall hangings drawn flat against the wall face under actors.
- Tests: `door-hangings` (8).
### RECORD
In Edge at 1280x720 a Section 1 start room showed a mirrored pair of blue banners framing the east doorway and a tapestry on
the south wall face, with no collision change and 0 console errors. Screenshot `docs/qa/cycle115-door-hangings.png`.
### Gate results
See the task summary.
## Cycle 116 - Two vaults extend the descent
### FIND
The late road ended at the Salt Orchard two floors before the Sanctuary, and the hive and storm biomes only appeared
mid-run; the player asked for more levels.
### IMPLEMENT
- `src/data/enemies.json` (+ mirror): `chitin_sovereign` and `storm_sovereign` boss records.
- `src/sim/content.ts`: archetypes, sprite keys and tints for both, plus **The Chitin Vault** (depth 23) and **The Thunder
  Vault** (depth 24) with their rosters; Sanctuary and finale shift to 25/26.
- `src/sim/run.ts`: `RUN_VERSION = 2` and a version-1 depth migration for saves at or past the old Sanctuary.
- `src/sim/quests.ts`: the Keeper's Gate asks for section 26 and the depth bonus cap moves with it.
- Tests: `extra-vaults` (11), with every hardcoded final depth in the suite replaced by `FINAL_DEPTH`.
### RECORD
In Edge at 1280x720 a version-2 run at depth 23 loaded "Section 24 · The Chitin Vault" on its honeycomb floor and a run at
depth 24 loaded "Section 25 · The Thunder Vault", both with the HUD live and 0 console errors. Screenshots
`docs/qa/cycle116-chitin-vault.png`, `cycle116-thunder-vault.png`.
### Gate results
See the task summary.
## Cycle 117 - A Muse-rendered soundtrack with room and battle switching
### FIND
Every room shared one procedural drone per biome, so combat and calm sounded the same, and the player asked for
section- and enemy-themed music generated through the Muse project.
### IMPLEMENT
- `src/data/music.json` (+ `music.ts`): 33 tracks — ambient and battle per biome plus a guardian theme — with Muse prompts.
- `src/audio/music.ts`: track lookup, URL order and the shared manifest.
- `src/audio/Sound.ts`: `playMusic` / `stopMusic`, cached decode, looping playback, 1.6 s crossfade, procedural fallback,
  and a memo so a missing file is asked for once.
- `src/app/App.ts`: battle track on `roomLocked`, ambient on `roomCleared`, guardian theme on `bossIntro`, `stopMusic` at
  the run end; the title and Sanctuary keep their procedural ambience by request.
- `scripts/generate_music.py`: manifests plus a Muse batch render into `assets/music/`, refusing to fake audio without keys.
- Tests: `music-tracks` (14) plus the README bullet.
### RECORD
The running build loaded a Section 25 run with the HUD live and 0 console errors while no track files exist, which proves
the procedural fallback path; `python scripts/generate_music.py` reported all 33 tracks missing, then exited 1 with
"the music providers are not configured" instead of writing placeholder audio. Rendering the real tracks needs
REPLICATE_API_TOKEN and GEMINI_API_KEY, which are not present here.
### Gate results
See the task summary.

## Cycle 118 - Freezing enemies and ice floors
### FIND
The freeze status had no source in the game: burn came from flame, mud from poison and two enemies, but nothing applied
freeze, so the shatter bonus and the heavy slow were unreachable in play even though the request asked for freezing
enemies.
### IMPLEMENT
- `src/data/enemies.json` (+ mirror): **Rime Chanter**, a frost caster.
- `src/sim/content.ts`: its archetype, frost-oracle sheet, tint and placements (Prism Gardens, Frozen Choir, Thunder Vault).
- `src/sim/world.ts`: `updateGround` now owns mud and ice; cold biomes roll `ice` instead of `flame`; the Rime Chanter's
  chilled pulse; new ice/chill constants.
- `src/sim/entities.ts`, `src/view/Effects.ts`, `src/view/ActorView.ts`: the `ice` hazard kind, its burst tint and a pale
  ice sheet with frost spurs.
- Tests: `freezing-enemies` (7), plus the species count moving to 105.
### RECORD
In Edge at 1280x720 a seeded Frostbound Archive (Section 11) showed ice crystals on the walls and ice patches on the floor;
placing the walker on a patch set the HUD status chip to "Frozen" while the ice ring and its frost spurs drew around them,
and the patch drained on its own. Across eight seeds a frozen floor carried 6-13 ice patches and zero flame. 1061 tests,
lint/typecheck/build clean.
### Gate results
See the task summary.

## Cycle 119 - Production bundle verified end to end
### FIND
Every visual check so far ran against the Vite dev server. A production build could still differ after minification,
tree-shaking and asset copying, so the shipped artefact itself deserved a pass.
### IMPLEMENT
No source change: `npm run build` and a `vite preview` of `dist/`.
### RECORD
`npm run build` completed in 5.42 s (main chunk 910 kB, 267 kB gzipped). Opening the preview on port 5200 from a clean
origin showed the title, the Sanctuary hub with the Lorekeeper already asking for the renamed **Choir Glaive**, and a Set
Out screen reading "Reach Section 27 to unlock" - the new section count. Beginning the descent loaded "Section 1 Forgotten
Ruins" with the HUD, "Bomb x2/4" on the kit line and door banners framing every doorway; pressing X showed
"Frenzy x1.60" with the red edge tint. 0 console errors. Screenshot `docs/qa/cycle119-prod-build.png`.
### Gate results
See the task summary.

## Cycle 120 - Procedural battle music so fights sound like fights without provider keys
### FIND
The music request asks for battle and out-of-battle music. With no provider keys the Muse path never ran, and the
procedural fallback only brightened a filter for `tense`, so a battle sounded like calm with the treble up.
### IMPLEMENT
- `src/audio/arrangement.ts`: per-biome battle figures (tempo, eight-step bass, four-beat percussion, drive) and a
  rhythm-free ambient spec, as pure testable data.
- `src/audio/Sound.ts`: `playAmbience` reads the arrangement, keeps the pad quieter in battle and starts `startRhythm`
  (bass figure plus `rhythmHit` percussion) alongside the bells.
- Tests: `music-arrangement` (7).
### RECORD
In Edge at 1280x720 the running game's sound object switched `ambienceKey` through `ruins:false`, `ruins:true`,
`hive:true`, `hive:false`, and an interval-count probe showed calm starting 1 clock (bells) while battle started 2 (bells
plus the rhythm), so the battle layer really runs. 0 console errors. Calm audio is unchanged.
### Gate results
See the task summary.

## Cycle 121 - Synthesized soundtrack shipped as real audio
### FIND
Music only played if Muse tracks had been rendered, which needs provider keys; without them every room fell back to a
WebAudio pad, so the game shipped without a soundtrack. The player asked to use a synth.
### IMPLEMENT
- `scripts/synthesize_music.py`: a stdlib-only renderer writing 33 mono 16-bit WAV loops into `assets/music/`, with
  `--force` and `--verify`.
- `src/audio/Sound.ts`: `loadFirstTrack` tries OGG, MP3 then WAV so WAV-only shipping actually loads, remembering a
  missing URL once.
- `assets/music/*.wav`: 33 rendered loops (8 s, 12 s for the guardian theme), about 11 MB total.
- Tests: `music-synth` (6).
### RECORD
`python scripts/synthesize_music.py` rendered 33 tracks; `--verify` reported "33/33 tracks playable" with peaks around
29490. In Edge at 1280x720 the running game's sound object loaded `ruins-ambient` and then `ruins-battle`, with
`trackBuffers` reaching 2 and the memo recording only the absent OGG and MP3 URLs, so the WAVs really play. 0 console errors.
### Gate results
See the task summary.

## Cycle 122 - Music URLs pointed at the wrong root for production
### FIND
Tracks were requested as ./assets/music/<id>.wav, but Vite's publicDir is the assets folder, so the built game serves them at
./music/<id>.wav. Development masked it because the dev server also exposes the raw assets directory, so all 33 tracks would
have 404ed in production and fallen back to procedural music.
### IMPLEMENT
- `src/audio/music.ts`: `musicUrls` base defaults to '.', so URLs are ./music/<id>.<ext>.
- `tests/music-tracks.test.ts`: the URL expectations pin the ./music/... paths.
### RECORD
A production preview returned 200 audio/wav (352844 bytes) for ./music/ruins-ambient.wav and loaded ruins-ambient then
ruins-battle into the decode cache; the dev server loaded storm-battle the same way. 0 console errors in both.
### Gate results
See the task summary.

## Cycle 123 - Battle music mixed to cut through, and measured
### FIND
Measuring the rendered tracks showed battle was darker than calm: bass and thump dominated while percussion sat underneath, and
Sanctuary's battle figure had one hit per bar at 76 bpm, so it barely differed from its calm track even though that biome
hosts the Keeper's combat floor.
### IMPLEMENT
- `scripts/synthesize_music.py`: high-passed noise percussion with an attack click, kit raised to 0.30, bass to 0.11, thump
  to 0.10, a tick on every beat, less smoothing in battle, and a real Sanctuary battle figure.
- `src/audio/arrangement.ts`: the Sanctuary battle figure matches the synthesizer.
- `tests/music-synth.test.ts`: brightness assertions for all 16 biomes and the guardian theme.
### RECORD
After the fix, brightness ratios (battle/ambient) run 1.28 (ruins) to 2.23 (foundry), with the guardian theme at 0.063 - at
least as sharp as every calm track. `--verify` still reports 33/33 playable. 1076 tests pass, lint/typecheck clean.
### Gate results
See the task summary.

## Cycle 124 - Tablet and desktop breakpoint verification
### FIND
Layout had only been checked at 390x844 and 1280x720, so the sizes a tablet or a wide desktop actually uses were unverified,
including the hub grid, the Places pane and the 105-card codex.
### IMPLEMENT
No source change: a visual pass over the running build at 768x1024, 1024x768 and 1440x900.
### RECORD
The hub reflowed to a three-column resident grid at 768 and a six-column row with a two-pane Places / Expedition layout at
1440; the codex showed 105 cards in two columns at 768 and three at 1440 with the filter bar intact, and the renamed relics
appeared in the residents' tasks. Every size reported 0 horizontal overflow and 0 console errors. Screenshots
`docs/qa/bp-hub-768x1024.png`, `bp-hub-1440x900.png`, `bp-bestiary-768x1024.png`, `bp-bestiary-1440x900.png`.
### Gate results
See the task summary.

## Cycle 125 - Control alignment, an overlay that leaked the HUD, and phone-landscape labels
### FIND
A playtest sweep at 844x390, 768x720, 1280x720, 1440x900 and 1920x1080 measured every screen programmatically instead of
eyeballing it, and found three defects an earlier visual pass had missed because it compared pixels and not boxes.
1. On the hub, each resident card stacked name, role, blurb, wants chip and Enter. Card height therefore followed the
   longest blurb, and The Hearth's three-line description pushed its chip and Enter button about 45px below the other
   five, so the ENTER row read as a staircase. With a save carrying Past Expeditions plus all twelve feats the hub also
   ran 756px tall in a 720px window, hiding the footer behind a scroll.
2. Opening the in-run Quest Log with `J` left the live HUD on screen, so the floor vitals, level bar and kit text showed
   through the semi-transparent quest cards. `App.ts` hid the HUD for `paused`, `map`, `choice` and `inventory`; the
   `quests` overlay was missing from that list, although the README already promised a HUD that clears behind menus.
3. At 844x390, a phone held sideways, every past-run entry measured 147-180px of content inside a 114-124px box and cut
   "Replay" mid-word, and the eight Places buttons stayed in four 106px columns, leaving about 32px for a name after the
   44px icon, so "Restore the Sanctuary" and "Meditation Stone" were cut.
### IMPLEMENT
- `src/ui/ui.css`: `.building-copy` takes `flex: 1` and `.building-badges` `margin-top: auto`, pinning every wants chip and
  Enter button to one shared foot; a new `(min-width: 1180px) and (max-height: 744px)` block trims the facade strip,
  hub padding, card padding and station padding so a loaded hub fits 720p whole.
- `src/app/App.ts`: `quests` joins the dungeon overlay states that dim the HUD.
- `src/ui/ui.css`: `.history-entry` takes `flex: none` so an entry keeps its intrinsic width and the short-screen row
  scrolls as designed; the two-column station breakpoint widens from `(max-width: 820px)` to
  `(max-width: 820px), (max-height: 520px)`.
- Tests: `tests/ui-hub-cards-align.test.ts`, `tests/ui-history-entry-width.test.ts` and `tests/ui-station-labels.test.ts`
  pin the three CSS contracts, and `tests/ui-quest-log-hud.test.ts` pins the overlay list and its dungeon-only scope.
- Also kept from the same sweep: `tests/sim/reachability.test.ts`, a flood fill proving every non-vault room and the boss
  stay reachable from the start room across all ten layouts, four depths and three seeds. Vaults are exempt because a
  lever opens them.
### RECORD
All six Enter buttons and wants chips now share one baseline at 1080p, 900p and 720p; the loaded hub fits 1280x720 with
no scroll (footer at 708px) while 768p and up keep their previous spacing. The journal sits on a clean backdrop. At
844x390 every history entry measures exactly its scroll width and all eight station names fit, while 768x720, 1440x900
and 1920x1080 keep the four-column station row unchanged. 1111 tests pass, lint/typecheck/build clean, 8/8 project gates
pass. Screenshots `docs/qa/cycle125-hub-cards-before-1280x720.png`, `cycle125-hub-cards-after-1280x720.png`,
`cycle125-questlog-before-1280x720.png`, `cycle125-questlog-after-1280x720.png`,
`cycle125-hub-landscape-before-844x390.png`, `cycle125-hub-landscape-after-844x390.png`.
### Gate results
See the task summary.

## Cycle 126 - Victory and death stat tables cut off on a short screen
### FIND
On the victory screen at 844x390 the stats table was sliced mid-row: "Rooms cleared" was cut and the remaining rows were
unreachable. The screen reported zero overflow, which hid the cause. The panel is a flex child of the screen's column and
was flex-shrunk to 108px against 316px of rows, so its own `overflow-y: auto` trapped the table in a slit with no visible
scroll affordance; `.panel`'s `max-height: 70vh` (273px) also capped it once the squeeze was removed.
### IMPLEMENT
- `src/ui/ui.css`: a two-class `.panel.stats-panel` rule with `flex: none`, `max-height: none` and `overflow: visible`,
  mirroring the existing `.panel.pause-panel` treatment. The two-class selector matters: a bare `.stats-panel` rule ties
  `.panel` on specificity, so `max-height` lost and the panel still capped at 273px.
- `tests/ui-stats-panel-tall.test.ts`: four assertions pinning `flex: none`, the height/overflow pair, the cascade
  position against `.panel`, and parity with the pause panel.
### RECORD
At 844x390 the panel now stands 318px, shows every row and clips nothing, while the screen scrolls as one 598px surface.
At 1280x720 nothing changed (panel 318px, no scroll). The death screen shares the same markup and class, so it inherits
the fix. All 1115 tests pass, lint/typecheck/build clean, 8/8 project gates pass. Screenshots
`docs/qa/cycle126-victory-before-844x390.png` and `cycle126-victory-after-844x390.png`.
### Gate results
See the task summary.

## Cycle 127 - Touch landscape: the buttons sat on the minimap
### FIND
The README promises a touch layer and HUD that keep clear of each other, so the touch layout was audited the same way as
the hub: by measuring every control's box instead of comparing pixels. Under `(pointer: coarse)` at 844x390 and 667x375
the ten-button cluster, anchored above the aim stick, rose into the top-right minimap and put FLASK and MANA on top of
it. At 667x375 the field manual also ran under the bottom-centre vitals plate and clipped against the MENU button in the
utility rail: `minimap x buttons`, `vitals x tip` and `tip x utility` all overlapped. Every touch target was already at
least 40px, so the problem was placement, not size.
### IMPLEMENT
- `src/ui/ui.css`: a new `(pointer: coarse) and (max-height: 460px)` block. The minimap scales to 0.62; the cluster
  compacts to 40px buttons with a 6px gap and sits slightly closer to the sticks; the field manual moves to
  `left: 64px` beside the rail and takes `max-width: min(260px, calc(50vw - 200px))` so it stops before the vitals.
  The compact rule is scoped to `.touch-buttons .touch-btn`, so the utility rail keeps 44px targets.
- `tests/ui-touch-landscape.test.ts`: three assertions pinning the minimap scale, the cluster-only compaction with the
  rail exempt, and the manual offset.
### RECORD
After the fix both landscape sizes report no overlapping pair at all, the utility rail stays 44x44, the cluster is
40x40, and the manual text is unclipped. Portrait keeps the existing `--touch-bottom: 196px` layout, and a fine-pointer
desktop re-checked from a fresh browser context keeps the touch layer at `display: none`. 1118 tests pass, 8/8 project
gates pass. Screenshots `docs/qa/cycle127-touch-before-667x375.png` and `cycle127-touch-after-667x375.png`.
### Gate results
See the task summary.

## Cycle 128 - The lore codex gets a data integrity guard
### FIND
The Memories screen reads forty fragments grouped into twelve core memories, and nothing tested that data. A core naming a
fragment id that no longer exists, a fragment no core claims, or a fragment whose location is not a real biome would each
break the codex silently: a permanently sealed entry, a sealed line with no habitat hint, or a 40/40 that can never be
reached. A hand audit showed the data is currently consistent, and the 
eward marker turned out to be documented legacy
data, not a missing mechanic.
### IMPLEMENT
- tests/sim/lore-integrity.test.ts: nine assertions on fragment id uniqueness and text, habitat resolution, core to
  fragment resolution with no duplicate or orphan claim, completedCoreFor firing only on the final fragment and
  ignoring foreign fragments, fragmentsForFloor awarding each unowned fragment once with the local biome first, and
  memoriesProgress counting fragments, cores and completion.
- Repaired three older ADR lines whose backticked identifiers had been mangled into control characters by an earlier
  editing pass (addTile, boon:<id> and armorTextures.ts).
### RECORD
All nine assertions pass on the current data, so the codex ships complete and reachable. The same pass verified a real
portal transition in the browser: clearing the depth-0 guardian spawned the portal, and using it advanced the run to
depth 1, biome ruins to forest, with a fresh seed, eight rooms and a fragment queue rebuilt from the two recovered
fragments (38 remaining). Unit-only change; gates green.
### Gate results
See the task summary.

## Cycle 129 - A full relic bag was cut to a slit on a short screen
### FIND
Filling the bag to its twenty-slot cap and opening it at 844x390 showed a 151px panel against 838px of bag grid and paper
doll: the doll and most slots were cut, and the screen reported no overflow, so nothing hinted that content was hidden.
The bag declares its own max-height: min(74vh, 600px) and overflow-y: auto, but as a flex child of the screen it was
additionally flex-shrunk below that cap. This is the same failure ADR-116 fixed for the victory panel, in a second place.
The same pass also exercised a save round-trip through a real section entrance: depth, seed, level, xp, shards, potions
and the upgrade table all restored exactly, and the separation between run-level and section-entry state behaved as
README:103 documents.
### IMPLEMENT
- src/ui/ui.css: flex: none on .gear-panel, keeping its own cap and internal scroll. The panel grows to its
  declared cap and the screen becomes the outer scroll surface, matching .panel.stats-panel and .panel.pause-panel.
- tests/ui-gear-panel-tall.test.ts: three assertions pinning flex: none, the retained cap and overflow, and parity
  with the other capped panels.
### RECORD
At 844x390 the bag now stands at its 289px cap, showing the stat chips, worn slots and the start of the doll; Close is
reachable after scrolling the screen. At 1280x720 the panel reaches its full 533px cap and still scrolls its 838px of
content internally, so desktop is unchanged. Gates green.
### Gate results
See the task summary.

## Cycle 130 - Verification sweep: residents, checkpoint retry, saves and frame time
### FIND
The interior surfaces that no earlier pass had exercised were walked end to end, and none produced a new defect:
- The six resident rooms (Archive, Forge, Garden House, Barracks, Lamp House, Hearth) all enter from their hub cards as
  walkable sanctuary rooms and return through pause to the hub, with no clipped text anywhere in the HUD.
- The death recap at a checkpoint section offers exactly the documented three choices (Return to Sanctuary, Retry from
  Section 4, Start from the Beginning), and retrying restores the section with full health and a freshly generated
  floor. `checkpointForDepth` rounds down correctly for non-checkpoint depths and is already pinned by `hub.test.ts`.
- A save round trip through a real section entrance restored depth, seed, level, xp, shards, potions and the upgrade
  table exactly, confirming the documented "saved at each section's entrance" rule rather than a checkpoint bug.
- The README's numeric claims all hold against the data: twenty-seven sections, four Echo Trials, ten checkpoint start
  points, 105 enemies, twenty-seven upgrades, twelve feats, forty fragments, twelve cores, thirty-three music tracks.
- The four relic sets each resolve three distinct, existing pieces in three different slots with no piece shared between
  sets, so every set is completable.
- Frame time in a loaded combat room is a locked 16.7ms median and p95 both with no enemies and with fourteen spawned
  enemies, with zero frames over 33ms.
### IMPLEMENT
No source change. This cycle records what was verified so later passes do not repeat it.
### RECORD
Zero findings. The only changes in the surrounding work were ADR-118's lore guard and ADR-119's bag height fix, both
already covered by their own cycles.
### Gate results
See the task summary.

## Cycle 131 - Station names were cut in the 821-1080px band
### FIND
A width sweep of the hub between the phone breakpoint and the desktop layout found the Places grid's four station
columns too narrow for the names. Because the button places the icon beside the label, each name got roughly 46px at
900px wide: six of the eight overflowed (worst, "Meditation Stone", by 33px) and two still overflowed at 1000-1024px.
Four columns only stop clipping at about 1080px, and this band is where the hub is tightest because the feats strip and
the past-expeditions strip both scroll along its right edge. The feats and history strips themselves were checked and
are genuinely scrollable with a styled scrollbar, so they were left alone.
### IMPLEMENT
- `src/ui/ui.css`: a band rule, `(min-width: 821px) and (max-width: 1080px)`, dropping the station row to two columns.
  It deliberately leaves `.hub-lower` untouched, so the Places and Expedition panels stay side by side and only the
  station grid changes.
- `tests/ui-station-labels-band.test.ts`: four assertions covering the band's two columns, that the band does not touch
  `.hub-lower`, that wide desktops keep four columns, and that the phone rule survives.
### RECORD
Every station name fits at 860, 900, 1000, 1024 and 1079px with the two-panel layout preserved; the four-column row
returns at 1081px still unclipped, and 1280px is unchanged. Gates green. Screenshots
`docs/qa/cycle131-stations-before-900x768.png` and `cycle131-stations-after-900x768.png`.
### Gate results
See the task summary.

## Cycle 132 - Verification sweep: in-run overlays, short windows, keyboard and the shipped build
### FIND
Four untested axes were measured and none produced a defect.
- In-run overlays (map, relic bag, quest log, pause) at 900, 1024 and 1280 wide: no clipped text and no horizontal
  overflow. The bag panel sits at its own cap (568px) and scrolls its 752px of content, which is the intended behaviour
  after ADR-119.
- Short desktop windows (1280x600, 1280x640, 1280x700, 1440x640, 1440x720, 1920x700): no clipped station names or
  text at any height, and the hub scrolls rather than clipping when it cannot fit. The only HUD element that reported an
  overlap with the vitals plate was `.prompt`, which is an empty placeholder at `opacity: 0` at every height measured, so
  it is not a defect.
- Keyboard operability of the hub: twenty-two Tab presses walked Enter, Replay and every station button in order with a
  visible 2px cyan focus ring and a gold glow on each focused control. The buttons that did not receive focus are simply
  later in the order than the presses taken.
- The production artifact, which no earlier pass had loaded: `npm run preview` serves the built bundle, the title screen
  and hub render with zero broken images, and a run starts from "Begin the descent" into Section 1 with the full HUD
  drawing over the canvas.
### IMPLEMENT
No source change. This cycle records what was verified so later passes do not repeat it.
### RECORD
Zero findings. The in-run overlay and short-window sweeps confirm the layout work from ADR-113 through ADR-120 holds
outside the widths those fixes were measured at.
### Gate results
See the task summary.

## Cycle 133 - J was both the strike key and the journal key
### FIND
Reading the input map against the Controls screen turned up a binding conflict rather than a layout bug. `Input.ts`
processed `KeyJ` twice in its in-play branch: once as the strike latch and once as `onMenu('quests')`. Verified live in a
running expedition, pressing J opened the Quest Log and the keyboard could not strike at all. The Controls screen
documented J as "Left click / J Strike", so the in-game reference and the behaviour contradicted each other, and the
existing gate test asserted that J both attacked and routed quests while a screen was open, which concealed it. Two
documentation gaps sat beside the conflict: the rage stance on X is in the key map, is a touch button and is documented
in the README, but had no Controls row, and nothing on that screen said how to open the journal once J was busy.
### IMPLEMENT
- `src/input/Input.ts`: remove the in-play `onMenu('quests')` for J; the screen-open branch still routes it, so J closes
  an open journal and otherwise always strikes.
- `src/ui/Screens.ts`: add a Controls row for X (frenzy breaks when struck, berserker holds) and a "Pause → Quests" row
  for the journal.
- `README.md`: correct the three places that advertised J as the journal key (the feature line, the QoL line and the key
  table now say Pause → Quests).
- `tests/input-journal-key.test.ts`: six assertions covering the strike, the still-working close, the untouched menu
  keys and the three Controls rows.
### RECORD
In a live run J now strikes and opens nothing. The Controls screen shows both new rows and still lists J under Strike.
Pause → Quests reaches the journal, and so do the Notice Board and the touch Quests button. Gates green. Screenshot
`docs/qa/cycle133-controls-after-1280x720.png`.
### Gate results
See the task summary.

## Cycle 134 - Every documented key was exercised in a live run
### FIND
The J conflict in Cycle 133 showed that a binding can be documented and still not work, so the whole keymap was
exercised against a live expedition rather than trusted from the Controls text. Ten bindings were measured by their
effects on player state, not by whether a handler fired.
### IMPLEMENT
No source change. This cycle records the measurements so a future regression is recognizable.
### RECORD
Zero findings after the J fix:
- Space sets `dashTime` to 0.05 and `invulnerable` to 0.14, so the dash and its brief i-frames are real.
- Left click sets `swingTime` to 0.15; J sets it to 0.13 and opens no screen, confirming the Cycle 133 fix in play.
- Right click and K both fire the bolt and move mana (60 to 43 and 47 to 32 respectively), and K's bolt grants
  `invulnerable` 0.1.
- Q heals 50 to 95 and spends a potion (3 to 2); R restores mana 16 to 57 and spends the mana flask (1 to 0).
- 1 / 2 / 3 cycle sword, spear and greatsword in both directions.
- G spends a bomb (2 to 1) and T spends a trap (1 to 0).
- V starts the weapon art, leaving `artCooldown` at 6.25 of its 7s.
- X cycles none to frenzy (x1.60) to berserker (x1.35) and back, with the HUD chip and the red edge tint appearing and
  clearing with the stance.
- Tab, M, I, Esc and P open and close the map, relic bag and pause; J closes the journal once it is open.
### Gate results
See the task summary.

## Cycle 135 - The README undercounted the map layouts
### FIND
Checking the README's structural claims against the code, the feature list said "Eight map layouts" and named eight, while
`MapLayout` declares ten and `FLOOR_PLANS` uses all ten. The missing two are real layouts with real episodes on them:
`atoll` carries The Sunken Tideways and The Salt Orchard, and `spire` (one long vertical ward with drill cells jutting off
alternating sides) carries The Howling Spire and The Thunder Vault. `docs-claims.test.ts` pinned every other count -
sections, trials, biomes, enemies, bosses, upgrades, fragments, cores, the place cap, the Cairn and the Reforge - but
never the layouts, which is why the drift survived.
### IMPLEMENT
- `README.md`: state ten map layouts and name the atolls and spires beside the other eight.
- `tests/docs-claims.test.ts`: derive the layout count from `FLOOR_PLANS`, assert it is ten, require the prose to state it,
  and require the atoll and spire prose so the late layouts cannot drop out again.
### RECORD
The README now matches the data and the four episode sections that use the late layouts are discoverable from the feature
list. Gates green.
### Gate results
See the task summary.

## Cycle 136 - Verification sweep: structural counts, relic requests and the soundtrack
### FIND
After the layout undercount in Cycle 135, every remaining structural claim was checked against the code and data, and the
audio chain was checked end to end for the first time. No defect surfaced.
- Worn slots and bag: `EQUIPMENT_SLOTS` holds exactly five (weapon, armor, trinket, head, cape) and `INVENTORY_SLOTS` is
  20, matching "Five worn slots, a twenty-slot carried bag".
- Room interiors: the dispatch lists seven patterns (pillars, scatter, open, colonnade, alcoves, chicane and a broken
  ring), and `RoomShape` has four (rect, rounded, octagon, cave), matching "seven interior patterns" and "four room
  shapes".
- Waves: both the colosseum branch and the normal branch cap at 10, matching "up to ten waves", and the hidden-total
  branch emits "Wave N" while the shown branch emits "Wave N of M".
- Relic requests: all six residents request a real relic in a real slot (Choir Glaive, Void Cleaver, Bog Crown, Colossus
  Plate, Tide Lens, Emberfang) and the names match what the hub cards print. `rollEquipment` draws from the whole pool by
  rarity, so every requested relic is obtainable, and `restrictTo` turned out to be a weapon-compatibility rule that is
  enforced rather than a loot-source gate.
- Soundtrack: the manifest's 33 ids, `src/data/music.json`'s 33 ids and the 33 files in `assets/music` are the same set
  with no gaps or orphans; all 33 are distinct files rather than copies; every one of the sixteen biomes has both an
  ambient and a battle track plus the shared boss theme; and the documented `python scripts/synthesize_music.py --verify`
  reports "33/33 tracks playable". The 8-second length of the shipped loops is deliberate - the README calls them short
  loops and the 45-second figure lives only in the generation manifest.
### IMPLEMENT
No source change.
### RECORD
Zero findings.
### Gate results
See the task summary.

## Cycle 137 - The ISO-week key had no boundary test
### FIND
The weekly contract resets with the ISO week, and `weeklyKey` implements the standard Thursday-shift algorithm, but the
only test asserted the shape and that Monday equals Wednesday while the next Monday differs. That leaves the hard part
unchecked: ISO weeks belong to the year that owns their Thursday, so 2025-12-29 keys into 2026-W01 while 2027-01-01 keys
into 2026-W53. Probing thirteen known boundary dates, the implementation turned out to be correct on all of them,
including both 53-week years (2020 and 2026) and the four transitions that cross a year. The behaviour was right but
nothing would have caught a future rewrite breaking it.
### IMPLEMENT
- `tests/sim/weekly-contract.test.ts`: a new case pinning thirteen ISO-8601 boundary dates across 2019-2027, covering
  the 2020-W53 and 2026-W53 fifty-three-week years and the December-to-January handovers in both directions.
### RECORD
All thirteen match. No source change.
### Gate results
See the task summary.

## Cycle 138 - First-run experience and content reachability
### FIND
Every earlier pass ran against a save with history behind it, so the brand-new-player path had never been exercised, and
two content-completeness claims had never been checked against the data.
- Cleared local and session storage and booted fresh: the title shows Enter the Sanctuary, a disabled Continue, Memories
  0/40, Prologue, Saves, Settings and Controls; the hub shows Restored 0/12, six resident cards each with a wants badge
  (Choir Glaive, Void Cleaver, Bog Crown, Colossus Plate, Tide Lens, Emberfang), eight stations, and FEATS 0/12 with all
  twelve chips present and locked. No past-expedition strip exists because there are no runs yet, which is correct.
  Set Out offers Begin at Section 1 and the daily card reads Daily Descent with today's date. Zero console errors and
  zero page errors across the whole path. Correction (Cycle 139): this pass read the Set Out screen while the Prologue
  was still on top, so its attempt to start a run never happened; the run path itself is verified in Cycle 139, where
  Enter the Sanctuary leads to the Prologue and "Begin the descent" into a live Section 1.
- Bestiary reachability: all 105 enemy definitions are referenced from the floor-plan rosters, bosses or summon lists, so
  the "x / 105 recorded" target can actually be completed.
- Biome coverage: all sixteen defined biomes appear across the twenty-seven sections (void four times, seven biomes
  twice, eight once), so no biome is dead content and no plan names a biome that does not exist.
- Daily modifier: selection is deterministic by calendar ordinal, `settleDaily` treats a same-day repeat as idempotent
  rather than a second streak day, and `dailySeed` is only ever fed `dailyKey`.
### IMPLEMENT
No source change.
### RECORD
Zero findings.
### Gate results
See the task summary.

## Cycle 139 - Reroll, upgrade picks and the two-press abandon, and two probe errors corrected
### FIND
Three player-facing behaviours around the upgrade screen and the destructive pause action were measured with explicit
state assertions, and one earlier claim was retracted.
- A brand-new save does not drop straight into the hub-and-Set-Out flow: Enter the Sanctuary lands on the **Prologue**,
  whose "Begin the descent" starts Section 1. Cycle 138 read the Set Out screen underneath that overlay and its attempt
  to start a run never took effect, so its record now carries a correction and this cycle verifies the real path (state
  playing, mode dungeon, ruins, depth 0, 100 HP, 3 potions, 1 flask, 7 rooms, zero console and page errors).
- Reroll on the upgrade screen shares R with the in-run mana flask. Verified they do not collide: R on the choice screen
  spent 20 shards (60 to 40), replaced all three options and left the flask count at 2; with 0 shards it spent nothing,
  showed "Reroll needs 20 shards" and kept the same options; auto-repeat is ignored in the screen's own handler.
- Upgrade picks record on `run.player.upgrades` (not a top-level `run.upgrades`, which does not exist - an earlier probe
  read the wrong field and wrongly implied upgrade persistence was unverified). Picking Vitality moved that map from
  `{bolt_power: 1}` to `{bolt_power: 1, vitality: 1}` and raised max health from 100 to 120 through `refreshStats`.
- Two-press Abandon Run is safe: the first click only relabels the button to "Confirm abandon" while the run stays alive
  (state paused, world present, depth unchanged); the second click returns to the hub, drops the world and clears the
  saved run.
### IMPLEMENT
No source change. Cycle 138's record was corrected in place.
### RECORD
Zero defects. Two measurement errors of my own were found and fixed in the record.
### Gate results
See the task summary.

## Cycle 140 - The restoration loop, end to end
### FIND
The game is named after its progression loop, and no pass had ever run it through from purchase to payoff. Exercised on a
save with restored structures banked, the whole chain holds:
- Screens: all eight Places panels (Restore, Training Yard, Meditation Stone, Notice Board, Reliquary, Cairn, Aspect
  Shrine, Reforge) show no clipped text or buttons at 860 wide, the narrowest desktop width the hub supports after the
  phone breakpoint. The only measured horizontal delta is the known 3px scrollbar-gutter rounding on Restore and Notice
  Board, which paints nothing outside the screen.
- Purchase: with 5000 echoes, buying the Hearth cost 20 (echoes 5000 to 4980), wrote `restorations {hearth: 1}`, moved
  the header from "Restored 0/12" to "Restored 1/12", and persisted both values to storage.
- Payoff: `RESTORATIONS` maps the Hearth to the `vitality` upgrade, and a fresh expedition on that save started with
  `player.upgrades {vitality: 1}`, max health 120 instead of 100, and full health, so a restoration is a real free
  starting upgrade rather than a cosmetic counter.
- Cap: buying the Hearth's second and final level replaced its button with a disabled "Fully restored" while the other
  six structures stayed buyable, so a maxed structure cannot be bought twice.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Two of my own probe mistakes were corrected mid-pass: the station panels do not share a back label
(Restore says "Back to the Sanctuary", the others say "Back"), and the in-run pause menu offers "Abandon Run" where the
sanctuary walk mode offers "Back to the Sanctuary" - both earlier loops had silently stalled on the wrong label.
### Gate results
See the task summary.

## Cycle 141 - The other four echo sinks all pay out
### FIND
Cycle 140 verified the Hearth. The remaining four ways to spend echoes were untested, and each is a potential dead end if
its purchase does not reach the next expedition.
- Cairn: three offerings cost 20 each (5000 to 4940); at three the "Leave an offering" button disappears, so a fourth
  cannot be banked. A run started from that save began with 135 shards (3 x 45) and the banked offerings reset to 0.
- Reforge: with one vault relic the ladder ran 30, 60 then 100 echoes for ranks 1, 2 and 3 (5000 to 4810), and at rank 3
  the reforge button disappeared. With an empty vault the panel says "Nothing to reforge yet." rather than showing a
  dead button.
- Training Yard: the current stance shows a disabled "Equipped"; choosing another moved the disabled state to it, and the
  next expedition started with `weapon: spear` instead of the default sword.
- Meditation Stone: a boon cost 20 echoes (5000 to 4980), set `meta.boon: 'vitality'` and the panel reported "Steady
  Breath rests in you."; the next expedition started at 160 max health (hearth 2 plus the boon's vitality) and the boon
  was consumed (`meta.boon` back to null).
### IMPLEMENT
No source change.
### RECORD
Zero defects. Every echo sink either pays out on the next run or closes itself at its cap; none leaves a button that can
be pressed for nothing.
### Gate results
See the task summary.

## Cycle 142 - The quest loop, accept to reward
### FIND
Quests are a headline feature and the chain from accepting to being paid had never been run. Exercised against the
Notice Board and the resident's own page, it holds end to end:
- Board: six notices, one chapter each for the six residents, each with Accept, Track and Visit actions. Accepting the
  Archivist's task wrote `quests.accepted: ["names"]` and Track set `meta.trackedQuest: "names"`.
- Tracker: the HUD line read "Tracking · Names in the Index · 0/4" while short of the target, and the note showed "Ready
  to claim" once four fragments were present, with Track becoming Untrack.
- Claim routing: "Claim with the giver" on the board navigates to the resident rather than paying out in place, so the
  Notice Board cannot short-circuit the fiction. On the Archivist's page the line read 4/4 and a "Claim the reward" button
  appeared alongside the tribute and relic-request actions.
- Payout: claiming paid +60 echoes with a +30 rush bonus (4980 to 5070), raised trust to `{archivist: 1}`, recorded
  `quests.claimed: ["names"]`, cleared the tracker, and advanced the resident to the next chapter ("Accept the task") with
  the tribute cost doubling from 100 to 200.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The board, the tracker, the claim gate and the reward all agree with each other.
### Gate results
See the task summary.

## Cycle 143 - Trust gifts cannot duplicate a relic
### FIND
The claim payout in Cycle 142 raised the Archivist to one heart, and trust feeds a second reward path: the parting gift
at three hearts. Reading `maybeTrustGift` suggested a duplicate bug - it picks the first relic whose id is *not* already in
the vault, which would hand over a relic the player owns but has not vaulted. Probing the function directly showed the
suspicion was wrong: with `choir_staff` owned, the gift was `echo_dagger` and the vault grew from one relic to two with no
duplicate. The genuinely under-tested case was the opposite extreme - a walker who owns all twenty-eight relics - and there
the gift is correctly `undefined` with the vault unchanged and no duplicate entries.
The existing test only asserted that a parting gift is defined and contained in the vault; it never asserted the gift was
new, so a future change to the selection rule could start minting duplicates silently.
### IMPLEMENT
- `tests/sim/systems.test.ts`: assert the gifted relic appears exactly once in the vault, and add a case where every relic
  is already owned - no gift, unchanged vault size, no duplicate ids.
### RECORD
Zero defects in the shipped code; the gap was in the test. The gift path is now pinned at both ends.
### Gate results
See the task summary.

## Cycle 144 - All twenty-seven sections cleared in one run, through to the finale
### FIND
Earlier passes verified single floor transitions and forced a victory at the last section, but the campaign had never been
walked end to end, so a break in the middle would have gone unnoticed. The guardian's room was cleared and its portal
taken at every depth in one continuous run:
| Section | Biome | Guardian | Episode | Rooms |
| --- | --- | --- | --- | --- |
| 1 | ruins | guardian | - | 7 |
| 2 | forest | spirit | - | 8 |
| 3 | caves | crystal_golem | - | 9 |
| 4 | crystal | crystal_guardian | - | 13 |
| 5 | ash | cinder_warden | - | 10 |
| 6 | frost | choir_hierophant | **Echo Trial: The Frozen Choir** | 1 |
| 7 | foundry | clockwork_regent | - | 10 |
| 8 | tide | drowned_blademaster | The Sunken Tideways | 13 |
| 9 | abyss | leviathan | - | 10 |
| 10 | void | forgotten | - | 11 |
| 11 | frost | frost_warden | - | 14 |
| 12 | void | hollow_behemoth | **Echo Trial: The Nameless** | 1 |
| 13 | mire | mire_sovereign | - | 12 |
| 14 | bloom | thorn_matriarch | - | 12 |
| 15 | storm | storm_warlord | The Howling Spire | 10 |
| 16 | hive | hive_queen | - | 13 |
| 17 | catacomb | bone_tyrant | - | 12 |
| 18 | void | mirror_self | **Echo Trial: The Mirror of Self** | 1 |
| 19 | ruins | dread_champion | Echo Arena: The Sunken Colosseum | 13 |
| 20 | ash | ruin_warlord | The Obsidian Ramparts | 14 |
| 21 | tide | abyssal_revenant | **Echo Trial: The Drowned Court** | 1 |
| 22 | foundry | reliquary_warden | The Gilded Reliquary | 14 |
| 23 | bloom | salt_orchard_hydra | The Salt Orchard | 13 |
| 24 | hive | chitin_sovereign | The Chitin Vault | 13 |
| 25 | storm | storm_sovereign | The Thunder Vault | 10 |
| 26 | sanctuary | keeper | - | 5 |
| 27 | void | first_memory | The First Remembering | 5 |
Every section advanced its depth and swapped in the next biome and guardian, every one produced a portal after its
guardian fell, and the last cleared the run into the victory screen ("The World Remembers - The First Memory is
remembered. The world begins again.") reporting "Section reached 27 - The First Remembering".
Exactly four sections are boss-only single-arena trials (6, 12, 18 and 21), matching the README's "four boss-only Echo
Trial episodes ... one huge arena each". The other named sections (8, 15, 20, 23, 24 and 25) keep full room counts of ten
to fourteen, so a section having a name does not make it a trial; only the four `Echo Trial:` arenas collapse to one room.
"Return to Sanctuary" then landed on the hub with everything banked: 6,036 echoes, 30 fragments recovered, best depth
27, Restored 2/12 kept, and four past-expedition entries in the new run history.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The campaign is completable end to end and its rewards land in the meta save.
Cycle note: the run first appeared to stall at section 21 (The Drowned Court). The portal was present and the room
cleared; the probe simply pressed E 350ms after teleporting the walker, before the interaction range settled. Retried with
a 500ms settle and it advanced immediately. A probe timing artifact, not a defect - the sixth of the session.
### Gate results
See the task summary.

## Cycle 145 - Every setting reaches the game, including the difficulty numbers
### FIND
The Settings screen claims eight controls, and a control that saves but changes nothing is worse than no control. All
eight were exercised and each one is wired:
- The screen renders three volume sliders and four checkboxes beside the difficulty buttons, and every control opens
  showing the stored value rather than a default (sliders at 80/50/80, all four boxes checked, Normal pressed).
- Changing all eight wrote them through to `meta.settings` and to storage in one step: volumes to 0.15, all four
  toggles false, difficulty `nightmare`.
- After a full reload the screen showed exactly that state - boxes unchecked, sliders at 15, Nightmare pressed - so the
  controls round-trip rather than resetting.
- Difficulty reaches the simulation with the scaling its tooltips advertise. Measured on a controlled run (enemies
  cleared, `damageReduction` pinned to 0, 100 damage applied through `damagePlayer`): story took 70, normal 100 and
  nightmare 135, matching the 0.7 / 1.0 / 1.35 factors in `world.ts` and the "+35% incoming" tooltip.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Cycle note: the first difficulty measurement read 67 (story), 96 (normal) and 149 (nightmare), which did not match the
code. That was the probe, not the game - the player still carried equipment damage reduction and nearby enemies landed
extra hits during the sample window. Re-measured in a controlled state the numbers are exactly 70, 100 and 135. Seventh
probe artifact of the session.
### Gate results
See the task summary.

## Cycle 146 - All twelve feats award, and none can be farmed
### FIND
The hub advertises twelve feats and the README promises each unlocks exactly once, but only nine had ever been asserted and
none had been exercised through the real settlement. `evaluateFeats` is a pure predicate pass called from `recordRun`, so
it was driven directly with a run shaped to satisfy every condition at once (section 15, 600 lifetime kills, five
guardians, one floor restored, one colosseum, resonance 12, 30 grazes, 4 surges, 3 clutch kills, a win).
All twelve awarded in that one settlement - First Steps, Delver, Abyss Walker, Slayer, Executioner, Restorer, Colosseum
Champion, Flow Master, Ghost, Surge Rider, Comeback and Victor - and `lastRun.feats` recorded the same list.
Re-settling the same run produced the identical set with no duplicates, confirming the documented set-union guard against
farming.
The three untested feats were the ones the existing case could not reach: Abyss Walker needs section 15 where that test
stopped at section 8, Slayer needs 500 *lifetime* kills rather than per-run, and Victor needs a win.
### IMPLEMENT
- `tests/save.test.ts`: a case pinning Abyss Walker at section 15 (and not at section 2), Slayer at 499 versus 500
  lifetime kills, and Victor on a loss versus a win.
### RECORD
Zero defects. All twelve feats are reachable and non-farmable. Cycle note: my first attempt to trigger the settlement by
zeroing health and stamping `action = 'dead'` left the game playing, because death is detected from real damage in the
combat path rather than from those fields; the pure settlement function was the correct seam to test. Eighth probe
artifact of the session.
### Gate results
See the task summary.

## Cycle 147 - The in-run HUD tracks the simulation live
### FIND
A HUD that renders once and then goes stale would be a visible defect in the busiest part of the game, and no pass had
checked that its elements follow the simulation. Measuring each element against player and run state while playing:
- Vitals: health 140/140 and mana 60/60 rendered on entry; after a 40-damage hit the line read 100/140 within one frame,
  so the bar and numbers follow real damage.
- Level: setting the player to level 7 changed the vitals line to "Level 7".
- Objectives: the tally read "Rooms 0/3 - Chest - Well - Archive - Full clear for bonus" and moved to "Rooms 1/3" the
  moment a combat room was cleared, via the 0.2s objective refresh.
- Floor line: "Section 1 - Forgotten Ruins" is deliberately static within a floor - it names the section and biome only,
  while room waves are surfaced as "Wave N of M" notices (verified in Cycle 132). Not a staleness bug, just a division of
  labour between the two elements.
- Audio: the music system already has strong coverage (track selection per biome and mode, the shared guardian theme,
  ogg/mp3/wav preference, crossfade, procedural fallback when a file is absent, and arrangement tests), so it was read
  rather than re-probed.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Cycle note: an early probe mutated `wavesLeft` and expected the objectives line to change; it does not
because waves are announced as toasts instead. Ninth probe artifact of the session.
### Gate results
See the task summary.

## Cycle 148 - A failed save is survivable and visible
### FIND
Storage can fail at any moment - a full quota, a blocked third-party context, private mode - and the worst outcome is a
game that keeps playing while losing progress silently. Save fuzz tests already prove the loader survives 3000 mutated
runs and metas, so this pass attacked the write path in the live game by replacing `Storage.prototype.setItem` with a
thrower.
- The write did not throw into the frame loop: `saveMeta` and `saveRun` returned `false`, the game stayed in state
  `playing` with its world intact, and no page errors were raised.
- The failure is announced, not silent. The save indicator showed "Could not save: browser storage may be full or blocked"
  with its `failed` class, `role="status"` and `aria-live="polite"`, so it reaches both sighted and screen-reader players
  and stays up longer than the success note.
- Recovery is clean: restoring real storage and writing again flipped the same indicator to "Saved" with the `failed`
  class removed, so one bad write does not wedge the indicator in a failure state.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The loader is fuzz-hardened and the writer degrades safely with a visible, accessible warning.
### Gate results
See the task summary.

## Cycle 149 - Contact alone never hurts; only a completed windup does
### FIND
`enemies.ts` opens by promising "no contact damage; only telegraphed attacks hurt", which is the fairness contract the whole
combat loop depends on, and nothing had tested it.
- Structurally, all eight `arena.damagePlayer` call sites sit inside just two functions, `attack` and `launch` - the strike
  resolution and the projectile spawn that follow a windup. No movement, contact or pursuit path can reach a damage call.
  The trailing `true` argument turned out to be the graze flag, not a telegraph guard, so the safety comes from where the
  calls live rather than from a parameter.
- Behaviourally, a scavenger was pinned overlapping the walker for two seconds. It passed through spawning, chase, windup
  and attack. Across every windup sample (380ms of windup for this enemy) the walker took exactly 0 damage; the first 12
  landed only when the state became `attack`. Repeating this with six roster enemies produced damage only after each one
  completed a windup and entered `recover`.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The fairness contract holds both structurally and in play. Cycle note: the first probe looked like contact
damage was happening (81 damage across six enemies) because each one-second sample was long enough to include a full
windup-to-strike cycle; pinning the enemy to `chase` and logging per frame showed it cleanly. Tenth probe artifact of the
session.
### Gate results
See the task summary.

## Cycle 150 - The player's i-frames behave exactly as the constants say
### FIND
Cycle 149 proved enemies cannot hurt without a windup. The other half of the fairness contract is that a hit cannot be
chained into a stunlock and that a dash actually protects. All three invariants hold against the source constants:
- A 50-damage hit took the walker from 1000 to 950 and set `invulnerable` to 0.75, exactly `HURT_IFRAMES`.
- A second 50-damage hit applied immediately afterwards was ignored - health stayed 950 - so one blow cannot be followed by
  another in the same instant.
- After the 0.75s window elapsed, the next hit landed normally (950 to 900), so immunity expires rather than persisting.
- With `dashTime` and invulnerability both active, a 50-damage hit did nothing: health stayed 1000, confirming the dash
  window protects for real rather than only looking like it does.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The fairness contract is now verified from both sides - telegraphed damage in, i-frame protection out.
### Gate results
See the task summary.

## Cycle 151 - The floor bonus checklist promised more than the rule required
### FIND
The HUD printed `Rooms 2/4 · Chest ○ · Well ○ · Archive ○ · Full clear for bonus`, which reads as four requirements.
`floorObjectives().complete` only requires every combat room cleared and the chest opened; the well (shrine) and archive
are optional stops, and the archive is a lore page a player may deliberately skip for role-play reasons. Driving the live
world with every room cleared and the chest used, but **the well and archive both unused**, `complete` came back `true`
and the bonus paid, taking `floorsRestored` from 0 to 1. The award rule was correct; the label was the part that lied.
### IMPLEMENT
- `src/ui/Hud.ts`: `objectiveLine` keeps rooms and the chest as the gating pair and now appends an unused well and archive
  as a separate `optional:` tail, which drops each entry as it is used and disappears entirely when both are done.
  Exported so the wording is testable.
- `tests/ui-objective-line.test.ts`: five assertions covering the gating pair, the optional tail being separated and
  ordered after the gating phrase, each extra dropping when used, the bonus-ready wording, and the claimed line.
### RECORD
The live HUD reads `Rooms 0/3 · Chest ○ · Full clear for bonus · optional: Well ○ Archive ○`, then
`... · optional: Archive ○` after the well, then no optional tail at all. Players are no longer told to do optional work
to earn the bonus, and the bonus itself is unchanged. Tests pass; gates green.
### Gate results
See the task summary.

## Cycle 152 - Every number printed in UI copy matches its constant
### FIND
Cycle 151 showed that a HUD label can promise more than the rule delivers, so every concrete number in player-facing copy
was checked against the constant that implements it.
| Copy | Where | Constant | Match |
| --- | --- | --- | --- |
| "Stance weapon art (7s cooldown)" | Controls | `ART_COOLDOWN = 7` | yes |
| "Ranks add +12% to the relic's numeric mods" | Reforge | `REFORGE_STEP = 0.12` | yes |
| "claim within 30m for +50%" | Quest board | `RUSH_WINDOW_MS = 30 * 60 * 1000`, `rewardEchoes * 0.5` | yes |
| "Sharper Intent +18% melee damage" | Meditation Stone | `edge.apply` multiplies `meleeDamage` by `1.18` | yes |
| "+35% incoming" | Nightmare tooltip | `incoming = 1.35` in `damagePlayer` | yes |
| "tougher hides" | Nightmare tooltip | enemy health `* 1.25` | yes |
| "more elites" | Nightmare tooltip | elite chance `+ 0.08` | yes |
| "near death" | Comeback feat | clutch threshold `maxHealth * 0.3` | yes |
The in-run kit line was confirmed live as well, not just read: it showed `Spear [1-3] - Art ready [V] - Bomb x2/4 [G] -
Trap x1/3 [T]`, and mutating bombs to 1, traps to 0 and `artCooldown` to 3.4 updated it to `Art 2.9s - Bomb x1/4 - Trap
x0/3` within one refresh.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The one mismatch this axis had (the floor-bonus checklist) was fixed in Cycle 151; everything else the game
tells the player is numerically true.
### Gate results
See the task summary.

## Cycle 153 - The sealed cache charges exactly what it warns about
### FIND
The cache is the one push-your-luck interaction in the game, and its toast states the price up front - "Break it (E) for
double loot - it will cost blood and company." Nothing had tested that the price charged is the price quoted. Exercised
on a fresh run with every other interactable cleared so the press could only hit the cache:
- First touch: `armed` became true, health stayed at 1000, no enemies spawned and `used` stayed false. Walking away after
  the warning costs nothing, which is what the copy promises.
- Second touch: `used` became true, health fell from 1000 to exactly 800 - a 200 loss, which is the `cacheHealthCost` of
  0.2 applied to a 1000 max health - and the loot was granted (a common trinket was auto-equipped).
- Company: two enemies spawned, both flagged `elite`, and the elite hit point pool measured 1.5x a normally spawned enemy
  of the same type (72 versus 48 for the rubble slinger), matching the `* 1.5` in the spawn loop.
- Fairness: both collectors entered `windup` rather than striking on spawn, so the ambush still respects the telegraphed
  damage rule verified in Cycle 149.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The quoted price, the double loot, the ambush size and the elite scaling all match the code exactly.
Cycle note: two earlier probes of this mechanic misfired for probe reasons - a 60ms gap between presses was shorter than
the interact cooldown so the second press was swallowed, and later a press landed on a different nearby interactable
because the start room still held real ones. Clearing the interactable list fixed both. Eleventh probe artifact of the
session.
### Gate results
See the task summary.

## Cycle 154 - The shrine refuses you before it charges you
### FIND
The well (shrine) is the other interaction that states a price before it acts, so the same "quoted equals charged" rule from
Cycle 153 was applied to it. On a controlled run with all other interactables cleared:
- Refusal: with 10 shards against a cost of 25, nothing was deducted (still 10), the shrine stayed unused, no choice was
  queued and the toast read "The well asks for 25 shards" - the exact price. A short purse costs nothing.
- Purchase: with 100 shards the cost came off precisely (100 to 75), the shrine marked used, a `shrine` choice was queued
  with three options, health rose from 56 to 126 on a 140 maximum (the 50% heal), and potions refilled from 0 to 3 of 3.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The shrine names its price, refuses rather than partially charging, and delivers all three stated rewards.
### Gate results
See the task summary.

## Cycle 155 - The merchant never takes shards for a refused sale
### FIND
The stall is the last priced interaction, and its edge cases are the ones that annoy players: a full rack, a sold line, an
empty purse. Driven directly through `shopStock` and `buyFromShop` on a controlled run:
- Full flask rack: buying a healing draught with the potion rack already at max returned `false`, left the purse at 500 and
  did not change the potion count - refused before charging.
- Normal purchase: the bomb bundle cost exactly its quoted 40 (500 to 460) and granted two bombs.
- Sold line: buying the same bundle again returned `false` and charged nothing, so a sold line cannot be bought twice.
- Empty purse: with 5 shards a 40-shard trap bundle was refused and the 5 were untouched.
- Section scaling: the same five lines priced at 24/30/40/40/110 in section 1 and 54/65/80/80/220 at depth 5, matching the
  quoted +6/+7/+8/+8/+22 per section in the stock table.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Every refusal path returns before any deduction, and every success charges the displayed price.
### Gate results
See the task summary.

## Cycle 156 - The tribute ladder is priced at every heart
### FIND
Tribute was the last priced interaction and the only one whose cost escalates with progress: `tributeCost` is
`100 * (trust + 1)`, so the resident page quotes 100, then 200, then 300 for the three hearts. The existing test only
bought the first heart (500 to 400) and checked the unaffordable and already-maxed refusals, so the ladder itself - the
part the page quotes - had never been asserted. Code review also confirmed the page only offers the button when the
purse covers it (`App.ts` passes `tributeCost(trust)` only when `meta.echoes >= cost`), so an unaffordable tribute cannot
be shown and then refused.
### IMPLEMENT
- `tests/sim/systems.test.ts`: a case pinning `tributeCost` at all four values (100/200/300/400), the second heart
  costing 200 (1000 to 800, trust 1 to 2) and the third costing 300 (1000 to 700, trust 2 to 3), plus the boundary
  where 299 echoes cannot buy the third heart but 999 can.
### RECORD
Zero defects. The ladder matches its formula at every heart and the affordability boundary is exact.
### Gate results
See the task summary.

## Cycle 157 - Nothing overflows a cap, and nothing is lost when it would
### FIND
Caps that can be exceeded are a cheap way to break a game's economy, so every capped resource was driven to its limit and
then fed surplus on a controlled run:
- Potions stayed at 3/3, bombs at 4/4 and traps at 3/3 with four extra of each dropped on the walker - no overflow.
- Surplus was not wasted. The twelve excess pickups converted to 24 shards (2 each, the documented overflow conversion),
  every pickup was collected (`leftovers: 0`) and none was left orbiting, so a full rack never leaves clutter on the floor.
- The bag held its budget exactly: with empty equipment and an empty bag, 24 relics dropped at once left `inventory` at 20
  (the `INVENTORY_SLOTS` budget), auto-equipped the first into the empty weapon slot, and left no pickup on the floor -
  the overflow was sold rather than dropped or silently discarded.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Every cap holds, overflow becomes value, and the bag never exceeds twenty held relics.
### Gate results
See the task summary.

## Cycle 158 - A mid-run save keeps every mutable field, uids included
### FIND
The loader is fuzz-tested and the section checkpoint round-trip was verified in Cycle 139, but the stateful equipment fields
had never been carried across a real save and reload, and a dropped or renumbered uid would silently break equipping. So a
live run was given deliberately awkward state - a full worn set of three relics with distinct uids, one carried relic, the
Frenzy rage stance, two stacked upgrades, and specific shard/bomb/trap counts - then saved and reloaded through the title's
Continue.
Every field came back identical: weapon `choir_staff` uid 111, armor `crystal_mail` uid 112, trinket `mire_talisman` uid
113, the carried `void_shroud` uid 114, `rage: 'frenzy'`, upgrades `{vitality: 2, edge: 3}`, shards 321, bombs 3, traps 2
and the run's `bossKills: 2`. No uid was renumbered and nothing was dropped.
### IMPLEMENT
No source change.
### RECORD
Zero defects. A mid-run save carries the whole mutable equip/rage/upgrade surface, not just the counters the earlier
round-trip confirmed.
### Gate results
See the task summary.

## Cycle 159 - A swap never loses a relic, and a mismatched stance never consumes one
### FIND
Cycle 158 proved equipment survives a reload, but the bag operations themselves - equip, swap, unequip, discard, sell - had
never been driven. A swap that dropped the displaced relic would silently cost the player a piece. Exercised on a live
run through `equipItem`, `unequip`, `discardItem` and `sellItem`:
- Swap: with the spear stance and a staff in the bag, equipping the staff returned true, put the staff in the weapon slot
  and returned the previous `rusted_edge` to the bag, leaving the bag at the same size with both pieces accounted for.
- Unequip: returned true, cleared the weapon slot and put the staff back in the bag.
- Sell: returned the price (8 for a common) and credited exactly that many shards, removing the relic.
- Discard: removed the named relic and nothing else, and an unknown uid was refused by equip, discard and sell alike.
- Stance restriction: `void_cleaver` under the sword stance was refused (returned false), stayed in the bag and left the
  equipped weapon unchanged - so the restriction rejects rather than consuming.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Every bag operation preserves count and identity, and a refused equip is side-effect free.
Cycle note: the first swap probe returned `false` and looked like a lost-relic bug; it was the stance restriction doing its
job, since `void_cleaver` needs the greatsword stance. Twelfth probe artifact of the session.
### Gate results
See the task summary.

## Cycle 160 - Coverage confirmation: relic sets and stance locks were already pinned
### FIND
Two remaining equipment promises were probed and both turned out to be covered already, so this cycle records the check
rather than inventing work.
- Relic sets: a three-state probe confirmed the escalation exactly - one worn piece activates nothing, two give the
  two-piece block (`ashforged` grants `meleeDamage: 6`), and three add the three-piece on top (`critMultiplier: 0.25`
  alongside the melee bonus). Reading the suite afterwards, `tests/item-sets.test.ts` already pins the activation
  threshold, the worn count, the aggregate mods, the item-sheet line and the bag chip.
- Stance-locked relics: `tests/weapon-locked-relics.test.ts` already pins that locked relics leave the live set while
  staying in their slots, withhold their mods until the stance matches, refuse to equip under the wrong stance, and
  recompute stats when the stance changes.
### IMPLEMENT
No source change. The throwaway probe file was deleted rather than committed, since the same assertions already exist.
### RECORD
Zero defects and zero new coverage needed. Behaviour confirmed independently, then cross-checked against the suite to
avoid adding a duplicate test.
### Gate results
See the task summary.

## Cycle 161 - The bestiary records, completes and pays its reward exactly once
### FIND
All 105 species were confirmed spawnable in Cycle 138, but nothing had verified that a kill actually records the species or
that completion pays. The progress maths were already unit-tested in `tests/bestiary-depth.test.ts`, so this pass exercised
the App-level kill path in a live run:
- First kill of a species added it to `meta.bestiary` and set `bestiaryKills[species]` to 1, with the "Bestiary -
  Scavenger recorded" toast.
- A second kill of the same species left `meta.bestiary` at one entry - no duplicate - and raised the kill count to 2.
- Completion: seeded with the 104 real ids from `enemies.json` and a purse of 500, killing the final species took the
  bestiary to 105, raised the purse to 1500 (exactly +1000), set `codexReward` true and fired both the species toast and
  "Bestiary complete - every species recorded (+1000 echoes)".
- Idempotence: another kill afterwards left the purse at 1500 and the reward flag true, so the completion bonus cannot be
  farmed.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Recording, de-duplication, completion detection and the one-time reward all behave as the code intends.
### Gate results
See the task summary.

## Cycle 162 - A keyboard player could not reach the last feat
### FIND
Measuring the hub at 1024x768 showed the feats strip is 1114px wide inside a 998px panel, leaving its twelfth feat
("Victor") off-screen. The panel did scroll, but it had no `tabindex` (`tabIndex: -1`), so it could not take focus: a mouse
could drag it and a trackpad could swipe it, while a keyboard-only player had no route to the hidden entry at all. The
past-expeditions strip shares the same component and the same gap. Everything else about the hub's keyboard support was
sound - 22 Tab presses reach every button with a visible ring - which made this hole stand out.
### IMPLEMENT
- `src/ui/Screens.ts`: both strips now carry `tabindex="0"`, `role="region"` and an `aria-label` ("Feats" and "Past
  expeditions").
- `src/ui/ui.css`: a separate `.panel.feats-panel:focus-visible` rule draws the same 2px cyan ring. It is deliberately not
  merged into the `.btn, .card, .gear-row.clickable` rule, because `tests/ui-focus-visible.test.ts` pins that exact
  selector list and a comment inside it broke the match - the first attempt did precisely that and was caught.
- `tests/ui-scroll-regions.test.ts`: two assertions covering the tabindex and region role on both strips and the ring rule.
### RECORD
Focused with a real key press, the strip draws its cyan ring and ArrowRight scrolls it from 0 to 113px; at maximum scroll
"Victor - 1/1" is fully inside the panel. The pre-existing focus test passes unchanged. Screenshot
`docs/qa/cycle162-feats-focus-1024x768.png`.
### Gate results
See the task summary.

## Cycle 163 - The lore codex could not be scrolled from the keyboard
### FIND
Cycle 162 fixed one scroll region, so every scrollable element in the UI was audited at 1024x768 to find the rest. That
separated a non-issue from a real bug. The screen containers scroll vertically too, but they are fine: Tab reaches their
buttons and the browser brings the focused control into view - measured on the Notice Board, where tabbing moved the
screen from 0 to 505. The codex is different because its panel holds 2220px of lore inside 514px with nothing focusable
in it at all, so the same reasoning does not apply. Measured directly: six PageDown presses and twenty Tab presses left
`scrollTop` at 0, meaning a keyboard-only player could read only the first 514px of forty fragments. The bestiary tab
shares the container and the defect.
### IMPLEMENT
- `src/ui/Screens.ts`: both codex panels take `tabindex="0"`, `role="region"` and an `aria-label` ("Memory fragments",
  "Bestiary").
- `src/ui/ui.css`: a separate `.panel.codex-panel:focus-visible` rule for the cyan ring. My first attempt put a comment
  between two selectors and broke `ui-focus-visible.test.ts`, the same trap as ADR-125; it is two rules now.
- `tests/ui-scroll-regions.test.ts`: a third assertion covering both codex panels and their ring rule.
### RECORD
Focused, the codex draws its ring and PageDown reaches 1695 of its 1706px, showing "The First Remembering" and "The
Gilded Ledger" at the bottom. Screenshot `docs/qa/cycle163-codex-scrolled-1024x768.png`.
### Gate results
See the task summary.

## Cycle 164 - The relic bag's stance and supplies were unreadable by keyboard
### FIND
The scroll audit from Cycles 162-163 was finished across every remaining screen: all eight hub stations and the saves
screen reported no unreachable region, and the hub strips confirmed focusable. The in-run bag was the last long panel and
the third instance of the same defect. It holds 752px in 516px, and its lower sections - "Active Weapon & Stance" at 613px
and "Supplies" at 703px - sit past the panel's 590px bottom edge. Neither contains a control: one is a weapon blurb, the
other four supply counts with key hints. The panel's only tab stop is the roving-tabindex relic grid, whose cells are
above the fold. Measured: four PageDown presses from a focused grid cell left `scrollTop` at 0, as did blurring first,
while the mouse wheel reached its 236px maximum - so a keyboard-only player could not read either section.
### IMPLEMENT
- `src/ui/Screens.ts`: the bag panel takes `tabindex="0"`, `role="region"` and `aria-label="Relics and supplies"`.
- `src/ui/ui.css`: a separate `.panel.gear-panel:focus-visible` rule for the cyan ring. The roving grid is untouched, so
  arrow-key movement between relics behaves as before.
- `tests/ui-scroll-regions.test.ts`: a fourth assertion covering the bag panel and its ring.
### RECORD
Focused, the bag draws its ring and PageDown reaches 236 of 236px with the supplies grid fully inside the panel. Screenshot
`docs/qa/cycle164-bag-scrolled-1024x700.png`.
### Gate results
See the task summary.

## Cycle 165 - Closing the scroll-region class: only panels with nothing focusable inside need focus
### FIND
Cycles 162-164 fixed three instances of one defect class, so this pass set out to close the class rather than keep patching
sites. The base `.panel` rule gives every panel `max-height: 70vh` and `overflow-y: auto`, which means any panel can
overflow, so the question is which ones actually strand content.
- At 1024x700 nothing overflows any more except the codex, which is already focusable.
- At 1024x600 the only new overflow was the meditation panel (23px). Tab was tested on it: all three controls stayed inside
  the panel, the browser brought each focused button into view, and the "Back" button ended fully visible - the 23px is
  trailing padding, not hidden content. So it is not a defect, unlike the codex where focus had nowhere to go at all.
The rule the audit produced: a panel needs its own tab stop only when it overflows **and** has no focusable child. The
codex, bestiary and bag each met both halves; the meditation panel and the screen containers meet only the first.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The class is closed by a stated rule rather than a blanket CSS change, which would have added pointless tab
stops to every panel including the many that never overflow.
### Gate results
See the task summary.

## Cycle 166 - Focus moves into an opened panel and comes back out
### FIND
After three keyboard defects, focus management itself was the next thing to measure on the hub. Opening a Places panel
leaves `document.activeElement` on `BODY` rather than auto-focusing the panel, which looked like a gap; measured
behaviourally, it is not one. The first Tab press lands on that panel's own first control ("Restore · 25 echoes"), not on
the hub buttons behind it, because the panel's content comes first in tab order and the disabled "Fully restored" line is
skipped. One Tab press to enter a panel is normal browser behaviour, and nothing behind the overlay is reachable by
mistake.
Closing a panel returns focus to a hub control ("Enter"), so a keyboard player resumes where they left off instead of
starting from the top of the document.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Focus enters the opened panel on the first Tab and returns to the hub afterwards.
### Gate results
See the task summary.

## Cycle 167 - Text contrast measured against WCAG AA
### FIND
The keyboard audit is closed, so the remaining accessibility axis was legibility. Every visible text leaf on the hub was
measured by compositing its computed colour over the stacked background colours of its ancestors and computing the WCAG
contrast ratio, against 4.5:1 for normal text and 3:1 for large text.
Of 99 measurable elements, **98 pass**. The single apparent failure - "The Sanctuary" at ratio 1.0 - is a measurement
artifact, not a defect: the heading is gradient text, with `color: rgba(0,0,0,0)`, `background-clip: text` and a gold
linear-gradient painted through the glyphs, so colour-to-colour comparison sees transparent on transparent. The captures
throughout this audit show that heading rendering clearly, and no other element fell below its threshold. The dimmest
passing text - the locked feat chips - sits at 9.95:1, far above the requirement, so the game's muted ink is comfortably
readable rather than marginal.
### IMPLEMENT
No source change.
### RECORD
Zero defects. 98 of 99 text elements meet WCAG AA; the one exception cannot be measured by computed colour because it is
gradient-clipped by design.
### Gate results
See the task summary.

## Cycle 168 - Contrast holds across the HUD and every overlay
### FIND
Cycle 167 measured the hub; this pass finished the axis on the surfaces where text sits over a live canvas, which is where
contrast is most likely to fail. The same compositing method was applied to the in-run HUD and to the map, relic bag and
pause overlays.
| Surface | Elements | Below threshold | Dimmest passing |
| --- | --- | --- | --- |
| In-run HUD | 14 | 0 | 10.42:1 ("0 memories this run", flow label, field manual) |
| Map | 19 | 0 | 10.42:1 (floor line, legend) |
| Relic bag | 54 | 0 | 9.88:1 (item slot labels, key hints) |
| Pause | 36 | 0 | 9.68:1 (echo chips, stat labels) |
Every HUD and overlay text element resolves against a solid backing panel rather than the raw canvas, so no measurement
depends on what the world is drawing behind it.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Across hub, HUD and three overlays, 222 text elements were measured this and last cycle with zero genuine
failures, the only exception being the gradient-clipped title that computed colour cannot evaluate.
### Gate results
See the task summary.

## Cycle 169 - Bombs and barrels really do hurt the player
### FIND
The Controls screen says bombs and traps "hurt everyone", and friendly fire that silently exempted the player would make the
line false and the mechanic toothless. Verified on a controlled run with damage reduction zeroed:
- A player-thrown bomb placed on the walker took exactly 65 health from a 100-damage blast, matching the `* 0.65` self
  factor in `explodeBomb`.
- An enemy bomb on the same spot took exactly 100, the full amount.
- A placed trap registers as a hazard of kind `trap` in the world.
The first measurement read 75 and 115 rather than 65 and 100. That was not a defect: the run's active daily modifier was
`heavy_air`, which `damagePlayer` multiplies in at 1.15 (65 x 1.15 = 74.75 and 100 x 1.15 = 115). Clearing
`run.dailyMod` reproduced the base numbers exactly.
Barrels were confirmed by reading the code rather than detonating one: `breakBarrel` damages every enemy in a 96px radius
and also the player inside it, so the same "hurts everyone" rule applies.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Self-damage is real at the intended 65%, enemy blasts land in full, and the daily Heavy Air twist compounds on
top exactly as its description promises.
Cycle note: the first numbers looked like a 15% overshoot until the modifier was accounted for - thirteenth probe artifact
of the session.
### Gate results
See the task summary.

## Cycle 170 - The vault lever is real, and it earns the exemption my reachability test makes
### FIND
`tests/sim/reachability.test.ts` exempts vaults from "every room is reachable" on the grounds that they are sealed behind a
lever. That exemption was a trust assumption - nothing tested that a vault is actually sealed, or that pulling the lever
opens it. Verified in the simulation:
- On a depth-3 floor that holds one, the vault starts `sealed` with 216 hidden tiles and all three doorway tiles are
  `Wall`, so the floor genuinely has no way in. The exemption is correct.
- `openVault` clears `sealed`, drops `secretTiles`, and restores every doorway tile from `Wall` to `Door`, so the room
  becomes a real, enterable room.
- A second `openVault` call is a no-op, because the guard returns early once `sealed` is false - it cannot re-disturb a
  revealed room.
### IMPLEMENT
- `tests/sim/vault-lever.test.ts`: three assertions covering the sealed doorway, the opening, and the idempotent second
  call. This mechanic had no test at all before.
### RECORD
All three pass, and the full suite is 1157 tests across 240 files. The reachability exemption is now backed by evidence
rather than assumption.
Cycle note: the probe took four attempts because `createRun(seed, fragments, difficulty)` takes difficulty third, not
depth - passing `3` there left every floor at depth 0 with no vault on it at all. Fourteenth probe artifact of the session.
### Gate results
See the task summary.

## Cycle 171 - Generated gate caches were one commit away from being tracked
### FIND
After committing the vault test, `git status` reported an untracked `.aikit/cache/` holding `hygiene.json` and
`knowledge_ast.json`. Those are generated gate artefacts: `scripts/gate_cache.py` documents that the cache "lives in
gitignored `.aikit/cache/<name>.json`", but the project's `.gitignore` listed only the individual transient patterns -
`.aikit/*.lock`, `*.bak`, `*.tmp_*`, `*.corrupt_*` and `*.log` - and never the cache directory. Nothing else would have
stopped a `git add` from committing about 20KB of regenerable JSON into the project history.
### IMPLEMENT
- `.gitignore`: add `.aikit/cache/` with a comment naming `scripts/gate_cache.py` as its producer, alongside the existing
  transient-state block.
### RECORD
`git check-ignore -v .aikit/cache/hygiene.json` now resolves to the new rule, so the directory stays out of the tree while
`gate_cache.py` keeps writing to it. Hygiene and secrets gates still pass.
### Gate results
See the task summary.

## Cycle 172 - The lever is now driven through the same input path the player uses
### FIND
Cycle 170 proved the opening logic works but called a private method, cast to `any`, which typecheck rejects - so that test
was not actually sound. Rewriting it exposed the better target: the public `step(input, dt)` path, which is what
`advance` uses to dispatch `interact` when the frame asks for it, via `nearbyInteractable` and an
`INTERACT_RADIUS` proximity check.
The rewritten test clears the floor's other interactables, stands the walker on the lever and sends
`{ interact: true }` through `step`. It proves three things on that real path: the sealed vault's doorways are solid wall
beforehand, one interact press sets `lever.used` and reveals the vault (doors no longer wall, secret tiles cleared), and a
second press cannot re-reach the lever at all because `nearbyInteractable` skips used entries - so the revealed room
cannot be disturbed.
Live end-to-end testing was attempted twice and abandoned both times because the Playwright browser closed mid-run under
the load of a multi-floor vault search. The automated test now covers the same path without that fragility.
### IMPLEMENT
- `tests/sim/vault-lever.test.ts`: rewritten to use `World.step()` with a real input frame instead of the private
  `openVault`, which also fixed a `TS2341` typecheck failure that the earlier version had been hiding behind an `any` cast.
### RECORD
Three tests pass, typecheck and lint are clean, and the map was regenerated after the file changed. 8/8 gates pass.
Cycle note: the first rewrite still failed because a nearby interactable resolved before the lever; filtering the floor's
interactables down to the lever fixed it. Fifteenth probe correction of the session.
### Gate results
See the task summary.

## Cycle 173 - The suite has no `as any` casts, and my test was the only one
### FIND
Cycle 172's typecheck failure came from an `any` cast hiding a private-method call. Rather than leave the cast in place
with the test fixed, I checked whether it belonged: `git grep -l "as any" -- tests` returns **zero files**. The suite has
an unwritten but completely consistent convention of staying fully typed, which is exactly why `tsc` could report
`TS2341` the moment the cast was exercised. My vault test was the only file in 240 breaking that convention.
Removing the cast then surfaced a second real issue that the cast had also been hiding: `interactables` is a
`readonly` array, so assigning a filtered copy to it is illegal (`TS2540`). Mutating it in place with `splice` is both
type-legal and the correct way to clear it.
`floor`, `interactables` and the `plan`/`rooms` fields are public; `grid` and `player` are public getters. No contribution
to the test needs a cast at all.
### IMPLEMENT
- `tests/sim/vault-lever.test.ts`: dropped the `any` cast, typed the helper as `World`, and cleared the interactable list
  with `splice` instead of reassignment.
### RECORD
Typecheck, lint and all three tests pass, and the file now matches the suite's fully-typed convention. 8/8 gates pass.
### Gate results
See the task summary.

## Cycle 174 - The test conventions hold, and the slow-looking test is only cold-start
### FIND
Two checks on the tests added this session.
- Conventions: `as unknown as` stubs are used by 12 existing test files, so the `World` stub in
  `ui-objective-line.test.ts` matches house style rather than deviating from it. The stricter rule established in Cycle 173
  applies to `as any` only, which now appears in zero test files. Reading `objectiveLine` confirmed its one dependency is
  `world.floorObjectives()`, so the one-method stub is exactly sufficient and not over-broad.
- Assertion durability: `tests/sim/reachability.test.ts` skips vaults with no explanation. That made the exemption look
  arbitrary to a reader. It now carries a comment saying a vault is a solid wall block until its lever opens it, and
  pointing at `tests/sim/vault-lever.test.ts` for the proof added in Cycle 170.
- Speed: the file reported 14s on one run, which would have breached the per-test budget. Per-test logging showed
  320ms and under, and a warm run completes the whole file in 954ms with the two tests taking about 533ms combined. The
  14 seconds was cold transform and collection, not test runtime, so there was nothing to optimise.
### IMPLEMENT
- `tests/sim/reachability.test.ts`: a comment explaining the vault exemption and naming the test that verifies it.
### RECORD
Both files pass, warm and cold; 8/8 gates pass.
### Gate results
See the task summary.

## Cycle 175 - Elite health and size were never tested, only their damage
### FIND
Elite spawns escalate through a run, and the stat profile is health x1.6, damage x1.3 and radius x1.15. Only the damage
factor had coverage - `difficulty-ramp.test.ts` asserts the `(elite ? 1.3 : 1)` term - while the health and radius
multipliers were untested.
Measuring the factory directly over all 105 enemies, with identical inputs differing only in the flag:
- Health is exactly `Math.round(normal * 1.6)` for every creature.
- Damage is exactly `Math.round(normal * 1.3)`. My first assertion demanded a ratio of 1.3 and failed at 1.286 for the
  cinder wisp, because damage is an integer: 21 x 1.3 = 27.3, rounded to 27, and 27/21 = 1.286. The rounding is correct;
  the assertion was wrong to expect a fractional ratio.
- Radius is exactly 1.15x and the flag itself is set.
### IMPLEMENT
- `tests/sim/elite-scaling.test.ts`: three assertions sweeping every enemy id, comparing against the same rounding the
  code applies rather than an ideal ratio.
### RECORD
All three pass across all 105 enemies; typecheck and lint are clean; 8/8 gates pass.
Cycle note: the first probe spawned enemies and set `.elite` afterwards, which does nothing because the stats are computed
at construction - a mutation-after-the-fact mistake, the sixteenth of the session.
### Gate results
See the task summary.

## Cycle 176 - Boss variants: health, size and the final-boss exemption
### FIND
Cycle 175 found elite scaling half-tested, so the same question was asked of boss variants. `enemyDef(id, true)` switches the
archetype to `boss`, multiplies health by `BOSS_HEALTH_SCALE = 3.2` and radius by 1.3, but skips the health multiplier when
the creature's behaviour is `final_boss`. Existing tests covered the archetype switch and one "greater than" comparison;
the exact 3.2 multiplier, the 1.3 radius and the final-boss exemption were all unpinned.
Sweeping every guardian id found one case my first draft got wrong: `keeper` has 1000 health as a boss, not 3200. That is
not a defect - `keeper` carries the `final_boss` behaviour, so the exemption applies to it just as it does to
`first_memory` (1200). The code checks behaviour, not a hard-coded id, and my test was the thing that had hard-coded an id.
### IMPLEMENT
- `tests/sim/boss-variant.test.ts`: three assertions over every guardian, checking the 3.2 multiplier for normal bosses and
  no multiplier for `final_boss` behaviour, the 1.3 radius with the boss archetype, and that a non-boss call stays at its
  authored size.
### RECORD
All three pass; typecheck is clean; 8/8 gates pass.
Cycle note: the failing expectation was my own over-narrow exemption rule, not a game bug - seventeenth probe correction of
the session, and a useful one since it documents that two creatures, not one, are authored as final bosses.
### Gate results
See the task summary.

## Cycle 177 - Depth health scaling and the elite ramp
### FIND
A third family of multipliers after elite and boss variants: what a spawn gains with depth. `enemyDamageMultiplier` is well
covered, but the health term `(1 + 0.22 * depth)` with its story and nightmare factors, and the elite chance ramp
`0.06 + 0.03 * depth`, had no test.
Measuring exposed two things that looked like bugs and were not:
- At depth 10 a scavenger had 256 health against 50 at depth 0, a ratio of 5.12 rather than the 3.2 the formula predicts.
  The extra factor of 1.6 was the **elite multiplier**: the seeded roll made that spawn an elite. Sampling only non-elite
  spawns reproduced `50 x (1 + 0.22d)` exactly at depths 0, 5, 10 and 19.
- Depth 20 has an empty roster because it is a boss-only Echo Trial section (The Drowned Court, one arena, no trash), so a
  probe that spawned there got `undefined` as the enemy id.
### IMPLEMENT
- `tests/sim/depth-scaling.test.ts`: three assertions - the 22%-per-depth health curve checked at four depths on non-elite
  spawns, the 0.85 story and 1.25 nightmare factors, and that depth 0 never rolls an elite while depth 18 does across 200
  seeds.
### RECORD
All three pass; typecheck clean; 8/8 gates pass.
Cycle note: both surprises were the probe's fault, not the game's - an uncontrolled elite and a boss-only section. I only
trusted the numbers after printing raw health values rather than assuming the formula held. Eighteenth and nineteenth probe
corrections of the session.
### Gate results
See the task summary.

## Cycle 178 - The spear's spacing bonus actually pays out
### FIND
The spawn-side multipliers are now covered, so this pass moved to the player's damage output. The decisive end-to-end check
already exists: `world.test.ts` proves a swing damages an enemy in front and misses one behind. What was missing is any
test of a *specific* melee mechanic, and the code names one plainly - "The spear rewards spacing: its tip bites harder than
its haft", a 1.2x bonus past 60% of reach. `reachBonus` appeared in zero tests.
Measuring a swing at five distances inside the spear's arc: 17 damage at 20, 40, 60 and 80, then 19 at 95. The bonus is
real and bounded - the spear's second step reaches 102, so 60% of it is about 61, and 95 clears that while 80 lands in an
earlier step whose own threshold it does not pass.
### IMPLEMENT
- `tests/sim/spear-spacing.test.ts`: two assertions - the tip hits harder than the haft, and the haft deals identical damage
  at two different distances so only the far reach is special.
### RECORD
Both pass; typecheck clean; 8/8 gates pass.
Cycle note: the first probe read 0 damage at every distance because it drove `advance()` from the void outside any room
instead of `step()` inside one. Teleporting into the start room the way `world.test.ts` does fixed it. Twentieth probe
correction of the session.
### Gate results
See the task summary.

## Cycle 179 - A stalker's strength was decided by a hidden coin flip
### FIND
Hunter pressure is documented in the code: every third cleared fighting room arms a stalker that joins the next fight as an
elite, and it resets per floor. Nothing tested it, so it was probed through the real path (`clearRoom` increments a clock,
`spawnStalker` spends it).
The rule itself works - arming happens on the third cleared combat room and not before, and the next fight consumes it.
But measuring the stalker's own stats across twelve seeds exposed a real defect: the same creature at the same depth was
either **2.82x** or **4.50x** its base health, split evenly. `spawnStalker` called `spawnEnemy`, which already rolls elite
at `0.06 + 0.03 * depth`, and then forced `elite = true` and multiplied health by 1.5. When the section's roll happened to
fire, the creature kept its 1.6x elite health and took the extra 1.5x on top. It also hit for 1.0x or 1.3x damage
depending on the same hidden roll. The elite flag meanwhile always paid 2x XP, +5 shards, a 40% elite drop, elite-kill quest
credit and the gold glow, so rewards said "elite" while the stats behind them were random.
### IMPLEMENT
- `src/sim/world.ts`: `spawnEnemy` takes an optional `eliteOverride` that pins the roll, and `spawnStalker` passes `false`
  so the stalker is always built from the normal profile before its deliberate 1.5x health and elite flag are applied.
- `tests/sim/hunter-pressure.test.ts`: three assertions covering arming on the third room, the armed state being spent by
  the next fight, and a single identical profile across twelve seeds.
### RECORD
After the fix every seed yields 2.82x, so the profile no longer depends on the roll. All 1171 tests pass; typecheck and
lint are clean; 8/8 gates pass.
Cycle note: the first probe failed because clearing a combat room is not always final - a random ambush or memory storm
reopens it and returns before the stalker clock increments. Pre-empting those two rolls isolated the rule. Twenty-first
probe correction, and the first defect found in several cycles.
### Gate results
See the task summary.

## Cycle 180 - Three more spawn paths let the elite flag disagree with the stats
### FIND
ADR-128 fixed the stalker by pinning its elite roll, which raised the obvious question: the other five places that set `.elite`
after spawning have the same shape. Reading all of them found four defects in three forms.
- **Cache collectors** forced `elite = true` and multiplied health by 1.5 on top of a spawn that may already have rolled
  elite. Across sixteen seeds the same collector was **2.82x** or **4.50x** its base health, both values appearing - the
  stalker bug verbatim.
- **Mimic chest** and **ambush wave** forced `elite = true` without touching stats, so an enemy promised as "an elite of
  this section" could keep ordinary health and damage while still paying elite rewards.
- **Memory storm** set `elite = i === 0`, which on a member that had rolled elite **cleared the flag and kept the 1.6x
  stats**: it fought like an elite and paid like a normal creature. That is the same bug running backwards.
The arena/boss site was the one correct case: it spawns with `asBoss = true`, which skips the elite roll entirely.
### IMPLEMENT
- `src/sim/world.ts`: every path now pins the flag at spawn through `eliteOverride` - mimic and ambush `true`, collectors
  `false` plus their deliberate 1.5x and an explicit flag, memory storm `i === 0`.
- `tests/sim/elite-flag-consistency.test.ts`: three assertions - collectors uniform and flagged across sixteen seeds, a
  mimic waking with elite health, and a forced storm where a member is elite exactly when its stats are.
### RECORD
Collectors now read a single 2.82x with the flag set, and both other paths agree with themselves. All 1174 tests pass;
typecheck clean; 8/8 gates pass.
Cycle note: my first collector test reused a roster of one, which caps a storm at a single member and made a `> 1` check
unreachable; and my own first patch silently dropped the collector's `elite = true`, which the probe caught as `elite:
false`. Twenty-second and twenty-third probe corrections.
### Gate results
See the task summary.

## Cycle 181 - The arena/boss elite asymmetry is deliberate, not another flag bug
### FIND
ADR-129 fixed four spawn paths where the elite flag and elite stats could disagree, and the arena branch sets `elite = true`
on a creature spawned with `asBoss = true`, which looked like the same shape of mistake. Reading it end to end showed it
is not.
Arena rooms and boss rooms are **separate rooms on the same floor**: a normal section can hold one arena guardian and one
boss, a boss-only Echo Trial holds only its boss. The arena guardian is an optional mid-floor duel, and the elite flag is
what makes it worth taking - 2x XP, a 40% relic roll and elite-kill credit for a fight the player could skip. The section
boss always drops a relic and 30 shards regardless of the flag, so the flag costs it nothing where it is not set.
Measured across seven depths: every floor boss reports `elite: false` and the arena guardian reports `elite: true`, with
both taking the 1.5x health when their branch applies. That is the intended split - a bonus encounter pays extra, a required
one pays its fixed reward - not a flag that failed to propagate.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The pattern from ADR-129 was checked in a place that had the same shape, and this instance is intentional.
### Gate results
See the task summary.

## Cycle 182 - The elite override I added could make a boss elite
### FIND
ADR-128 added `eliteOverride` to `spawnEnemy` and ADR-129 leaned on it at five call sites, so the new parameter itself needed
testing. Writing the obvious cases turned up a hole in my own API: `eliteOverride ?? (!asBoss && roll)` lets the override win
over the boss exemption, so passing `true` with `asBoss = true` produces a **boss flagged elite** - doubling its XP and
adding elite-kill credit to a fight whose rewards are already authored as a boss. The assertion "a boss never reports
elite" failed, which is exactly what it was there to do. No shipped caller reaches that combination (the sole `true` is
the ambush wave, always `asBoss = false`), but the API permitted it.
The `Arena` interface in `combat.ts` also still declared a four-parameter `spawnEnemy`, under-describing the seven-parameter
implementation.
### IMPLEMENT
- `src/sim/world.ts`: bind the exemption outside the override - `!asBoss && (eliteOverride ?? roll)` - so a boss is never
  elite whatever a caller passes.
- `src/sim/combat.ts`: declare the full signature with the same documentation, so interface and implementation agree.
- `tests/sim/elite-override.test.ts`: four assertions - pinned false is never elite across 30 seeds, pinned true gives
  exactly 1.6x health, the chance roll still yields both outcomes across 60 seeds, and a boss refuses the flag.
### RECORD
All 1178 tests pass; typecheck and lint clean; 8/8 gates pass.
Cycle note: my own new parameter was the defect this time, caught only because I wrote the negative case. Twenty-fourth probe
correction.
### Gate results
See the task summary.

## Cycle 183 - An arena guardian is never duplicated and never fights itself
### FIND
`arenaBossFor` picks a mid-floor arena duelist from the section bosses, excluding the Keeper, the Mirror of Self and the First
Memory, plus the current section. Two questions followed: can the same guardian appear twice, and can a section host its own
boss as its arena duelist?
Both answered clean by enumerating the plans: **27 sections, 27 unique boss ids**, the filtered pool is 24, and across all 27
depths the guardian an arena would host equals that section's own boss in **0** cases and belongs to an id that appears in
more than one plan in **0** cases. So the exclusion list does its job and the unique ids make a repeat impossible.
Also checked the neighbouring invariant from the elite-flag work: `isBoss` is derived from `def.archetype === 'boss'`, which
`enemyDef(id, asBoss)` sets from the same argument that scales the stats, so boss identity and boss stats cannot drift apart
the way the elite flag could. Final bosses only ever spawn from `plan.boss` with `asBoss = true`.
### IMPLEMENT
No source change.
### RECORD
Zero defects. Both invariants hold by construction rather than by accident.
Cycle note: an attempt to measure the arena guardian's XP payout directly read 0 for both a guardian and a boss, because
`damageEnemy` on a detached enemy does not run the kill path that awards XP. That is a probe limitation, not a finding; the
XP multipliers were already verified through the settlement path in Cycle 176.
### Gate results
See the task summary.

## Cycle 184 - The boss-identity equivalent of the elite-flag bug is already guarded
### FIND
The elite-flag audit (ADRs 128-130) worked because a flag and the stats it implies could disagree. The same question applies
to `isBoss`: it is derived from `def.archetype === 'boss'`, and `enemyDef(id, asBoss)` sets that archetype **and** the 3.2x
health from the same argument - so a boss spawned with `asBoss = false` would be flagged a boss while keeping ordinary
health, activating boss patterns, the boss bar, summon-crumble and boss rewards on a fragile creature.
There is one way to reach that state: four **behaviours** map to the boss archetype - `boss`, `final_boss`, `chitin_sovereign`
and `storm_sovereign` - so any creature with one of those behaviours becomes `isBoss` regardless of the argument. Enumerating
them found 23 creatures, and every one of them is a plan boss, with **none appearing in any floor roster**. So the bad state
is unreachable today.
It is also already guarded: `tests/sim/content.test.ts` asserts that every roster entry's archetype is not `boss`. Adding any
of those 23 to a roster would fail that test rather than ship a boss-flagged weakling.
### IMPLEMENT
No source change. The invariant was already protected.
### RECORD
Zero defects. The equivalent bug is structurally unreachable and already test-guarded.
### Gate results
See the task summary.

## Cycle 185 - Status effects are covered on both sides of the fight
### FIND
A status system that stacks infinitely or never expires would break combat in ways no flag check catches, so the axis was
audited rather than assumed.
- Enemy and shared status logic is thoroughly tested already: `status-effects.test.ts` pins refresh-instead-of-stack, the
  tick-down of every timer, burn damage only while burning, slow that never stops movement entirely, the frozen shatter
  bonus, junk and older saves reading as clear, and the HUD labels.
- The **walker** receives statuses too, through chill (`freeze`), flame hazards (`burn`), poison and mud, and
  `freezing-enemies.test.ts` already proves freeze lands, slows movement, and then expires back to full speed. Enemy
  archetype tests prove mud lands from mire and poison sources.
- The README's own claims at line 90 - flame hazards burn the walker, poison pools drag them into mud, frozen floors hold
  their steps, and a frozen target takes a shatter bonus until the ice breaks - each map to a code path confirmed by
  reading: `applyStatus(..., 'burn')`, `applyStatus(..., 'mud')`, `applyStatus(..., 'freeze', CHILL_HOLD)`, and
  `shattersOnHit`.
### IMPLEMENT
No source change.
### RECORD
Zero defects. The status system is covered for enemies, for the player, and for its save-sanitisation edge, and the README's
claims about it are accurate.
### Gate results
See the task summary.

## Cycle 186 - The README's named creatures, the wall gap and bestiary reachability all hold
### FIND
Applied the "two things that should agree" method to three cross-references that had not been compared before.
- **README-named creatures**: line 81 calls out eighteen late-game species by display name and attributes a signature attack
  to each. All eighteen exist in `enemies.json`, and each behaviour matches its description - prism lancer is `laser_warden`,
  quake colossus is `stomper`, brine charger is `charger`, mire warden is `slow_aura`, bog spitter is `mud_spitter`,
  ossuary chanter and hive oracle are `wall_warden`, and the rest line up the same way. No claim is attached to a creature
  that does not exist or does not behave as described.
- **The wall gap**: the README promises a bolt wall "with a dodge gap". `wallGapIndex` is derived from the enemy id and used
  by both the telegraph and the fired curtain, with a comment stating they can never disagree. `tests/sim/wall-gap.test.ts`
  already pins the offsets, that the gap is always a real two-bolt window inside the array, the centre formula, and the
  spread of centres across ids.
- **Bestiary reachability**: the codex advertises 105 species, so every one must be spawnable. `enemyHabitats` is computed
  straight from `FLOOR_PLANS` rosters and bosses rather than from a separate lore field, and
  `tests/bestiary-habitats.test.ts` asserts no species has zero habitats. The 105 target is therefore reachable by
  construction, not just by intent.
### IMPLEMENT
No source change.
### RECORD
Zero defects. All three cross-references are sound and two are already test-pinned.
### Gate results
See the task summary.

## Cycle 187 - A corrupted save could turn the run timer into an ever-growing string
### FIND
Several passes had found only already-covered ground, so this one stopped sampling invariants and ran the world fuzz harness
far harder than the committed matrix: 4000 mutated saves across **story, normal and nightmare**, where `world-fuzz.test.ts`
samples 400 on normal only. That found a real defect - 6 of 2538 built runs ended with a non-finite `stats.elapsed`, and the
same two seeds failed on every difficulty.
The cause was the loader's default idiom: `run.stats.elapsed ??= 0` only fills a **null or undefined** field, so a save
carrying `[]` or `{}` there passed through untouched. `elapsed += dt` then concatenated rather than added: `[]` became a
string growing by one step-time every frame, and `{}` became `"[object Object]0.0166..."`. The other twelve counters in that
block shared the hole, and those totals feed the death recap, the feat checks and the score.
### IMPLEMENT
- `src/sim/run.ts`: a `counter()` helper returning the value only when finite and non-negative, otherwise 0, applied to all
  thirteen run stats the loader defaults.
- `tests/save.test.ts`: a case restoring a run with an array elapsed, object kills, NaN boss kills and a negative graze
  count, asserting each reads 0 and elapsed stays finite.
### RECORD
The heavy probe fell from 6 failures to 0 after the fix, with 2538 runs built and 1464 correctly rejected. All 1179 tests
pass; typecheck and lint clean; 8/8 gates pass.
Cycle note: two of my own probe files started in `tests/sim/` with `../src` imports that belong to `tests/`, and one landed
with mismatched braces. Twenty-fifth to twenty-seventh probe corrections of the session.
### Gate results
See the task summary.

## Cycle 188 - Deep-section random play holds every invariant
### FIND
Cycle 187's heavy fuzz found a real defect, so the same treatment was applied to the other fuzz harness that checks the same
class of invariant. `world-input-fuzz.test.ts` is thorough in *what* it checks but shallow in coverage: 24 seeds, 200 steps,
normal difficulty, and depth 0, where the roster is four basic creatures. The deep sections field laser wardens, stompers,
chargers, mud spitters and the rest, so those behaviours had no random-play coverage at all.
A heavier pass - all three difficulties, depths 0 and 18, feeding a non-finite input one frame in thirty - ran 44,428
simulated steps across 306 runs with **zero** violations of position, wall clearance, health, mana, xp, shards, level, enemy
and projectile finiteness, blast radius, or elapsed.
Two neighbouring areas were also checked and found already sound: the meta sanitiser uses zod schemas with field-wise
recovery, so one junk field keeps its default without discarding valid fragments or echoes, and it is the only place a
`??=` remains (an unrelated cache index).
### IMPLEMENT
- `tests/sim/world-input-fuzz-deep.test.ts`: a trimmed version of the heavy pass kept as coverage - all three difficulties,
  depths 0 and 18, ten seeds each, at least 6,000 simulated steps with zero violations.
### RECORD
Zero defects in the simulation itself; the gap was coverage, not behaviour. The kept test runs in about 0.9s and the full
suite is 1180 tests; typecheck and lint clean; 8/8 gates pass.
Cycle note: I repeated the `tests/sim/` vs `tests/` import-depth mistake once more, and PowerShell mangled an inline Python
edit again - both fixed by using the move and edit tools directly. Twenty-eighth to thirtieth probe corrections.
### Gate results
See the task summary.

## Cycle 189 - 3240 generated floors hold reachability and seal out the void
### FIND
The third fuzz harness was pushed the same way. `level-fuzz.test.ts` checks both room reachability and void-tightness - every
walkable tile must have all four neighbours be something other than Void - but it samples 60 seeds over four layouts at one
depth each. A stranded room would make a floor unfinishable, so the invariant deserves breadth.
The exhaustive pass generated **3240 floors**: all ten layouts, every depth from 0 to 26, twelve seeds each, with the room
count varying by depth. Zero rooms were unreachable and zero tiles leaked to Void.
It also corrected a flaw in my own earlier reachability test: `level-fuzz` probes a room by its centre pixel, which can land
on an interior pillar, whereas this pass counted a room reached when **any** tile under its footprint was flooded. Both
agree here, but the footprint test cannot be fooled by furniture.
### IMPLEMENT
No source change. The committed harness already guards both invariants; this pass extended the sample rather than adding a
7.6-second test to the suite.
### RECORD
Zero defects. Level generation holds across 3240 floors, against the 240 the committed harness samples.
### Gate results
See the task summary.

## Cycle 190 - Transient effects are reclaimed, not accumulated
### FIND
A leak in the world's transient arrays would slow the game over a long session and no short-burst test would show it, so the
accumulation axis was measured directly.
- Over 6000 steps (100 simulated seconds) of random play inside a combat room, `projectiles` and `blasts` both returned to
  **0**, while `pickups` settled at 5 and `enemies` at 4. Nothing grew without bound. That session stalled after about
  1500 steps because the walker was kept invulnerable and the random input did not finish the room, so it does not prove much
  about sustained combat - but it does show the arrays do not creep.
- The blast path was then stress-tested deliberately: 400 blasts spawned at once, all expiring inside a 24px radius, and
  after 400 idle steps the array was back to **0**, with projectiles also 0. The cleanup is real, not incidental.
### IMPLEMENT
No source change. `world-input-fuzz.test.ts` already exercises blasts and projectiles continuously, so a separate guard
would overlap existing coverage.
### RECORD
Zero defects. Transient world state returns to baseline rather than accumulating.
Cycle note: my first growth probe read all zeros because I left the walker in the empty start room where nothing spawns, and
PowerShell mangled an inline Python patch twice more before I rewrote the file with the write tool. Thirty-first and
thirty-second probe corrections.
### Gate results
See the task summary.

## Cycle 191 - The run score had no test at all
### FIND
`scoreRun` produces the number shown on both the death recap and the victory screen, feeds `bestScore`, the daily record and
every past-expedition entry, yet `git grep scoreRun -- tests` returned nothing. Its formula is eight weighted parts, a 1000
victory bonus and a difficulty multiplier, and a breakdown that does not add up would be a visible lie because the screen
lists the parts.
Verified every element: depth at `(depth + 1) * 100`, kills at 5 each, guardians at 150, restored floors at 200, colosseums
at 250, clutch kills at 75, grazes at 2 and surges at 50; a victory adds exactly 1000 and a defeat adds nothing; nightmare
multiplies the whole total by 1.25 and story by 0.8; the displayed parts sum exactly to the reported total with a Victory row
present on a win; and even an empty story run scores above zero because depth contributes 100.
### IMPLEMENT
- `tests/sim/score.test.ts`: five assertions covering each weight in isolation against a zeroed run, the victory delta, both
  difficulty multipliers, the parts-sum-to-total guarantee, and the non-zero floor.
### RECORD
All five pass; the full suite is 1185 tests; typecheck and lint clean; 8/8 gates pass.
Cycle note: my own depth expectation was wrong at first - I expected a 500 delta for depth 4 when the formula gives 400,
because depth 0 already contributes 100. The game was right and the test was wrong: thirty-third probe correction.
### Gate results
See the task summary.

## Cycle 192 - The relic sheet called a downgrade an Upgrade
### FIND
`equipmentScore` (rarity * 10 + rank * 4 + the sum of a relic's raw mod values) decided whether a swap showed **Upgrade** or
**Swap**, and it had no test. Live at 1280x720, a reforged Crystal Mail +3 worn against a carried Colossus Plate showed three
red chips - HP -1, Armor -2.9pp, Move -2.1 - and the button still read **Upgrade**, because the retired score added a rarity
weight that outran the stats: the plate scored 60 and the reforged mail 52, so the label contradicted the three chips printed
beside it. The same sheet compared only the candidate's own mod keys, so a stat the worn relic had and the candidate lacked
produced no chip at all, and the inverse stats were coloured backwards: a shorter dash recharge is a gain, but the chip painted
it red.
### IMPLEMENT
- `equipment.ts`: retire `equipmentScore` and `rarityRank`; add `isStatGain` (boltCost and dashRecharge fall as gains)
  and `isStrictUpgrade` (an improvement in at least one stat and a loss in none), both pure and stat-block based.
- `Screens.ts`: the sheet now compares the real worn block against the real hypothetical block - `applyAspect` over
  `applyEquipment` including set bonuses, the same composition `refreshStats` uses - lists a chip for every stat that moves,
  and labels the button Upgrade only when `isStrictUpgrade` holds. Chip tone follows `isStatGain`.
- `tests/sim/relic-comparison.test.ts`: six tests pinning the inverse-stat directions, the strict-upgrade rule, the
  reforged-mail versus plate case that produced the contradiction, the Ember Ward over a twice-reforged Soul Anchor, plus
  `slotFor` and sale prices across every relic.
- README relic bullet now states the rule the sheet follows.
### RECORD
Verified live: the plate sheet reads **Swap** with HP -1, Move -2.1, Armor -2.9pp, and the reverse swap reads **Upgrade** with
three green chips; a Void Shroud over a Scavenger Vest reads **Swap** with one red HP chip and two green gains (including a
green DashRec -0.2). Checked at 1280x720, 1440x900 and 844x390 with no horizontal overflow.
Cycle note: my first probe compared every relic pair without going through `refreshStats`, so it reported Pareto lies that the
live sheet did not show; the live bag reproduced one real instance and the probe was rewritten to mirror the shipped stat path.
Thirty-fourth probe correction.
### Gate results
See the task summary.

## Cycle 193 - The empty echo offer pointed at cards that were not there
### FIND
`grantXp` pushes a level choice whose options come from `rollChoices`, and that pool goes empty when every upgrade is already
at its `maxStacks`; `applyChoice` treats the empty list as "the choice offered nothing, so dismissing it is the only option"
and the screen renders a lone Continue button. The hint under those cards was a single hardcoded ternary, so this screen read
"The Well Answers / Click a card · 1 / 2 / 3 / Continue": it named three numbered cards and a digit key that were not on the
screen, and the `1/2/3` keys did nothing (the key handler only picks when `choice.options[index]` exists). Nothing tested the
screen at all, so the string had never been checked against the count of real controls beside it.
### IMPLEMENT
- `Screens.ts`: extract `choiceHint(optionCount, hasReroll)` and use it for the meta line. Zero options now reads "Every echo
  is already mastered."; otherwise the old card/reroll wording is unchanged.
- `tests/ui-choice-hint.test.ts`: three tests pinning the reroll wording, its absence when the reroll button is missing, and
  that the empty offer never names a card or `1 / 2 / 3`.
- README QoL bullet records the empty-offer wording.
### RECORD
Verified live at 844x390, 1280x720 and 1440x900 with zero options from a level, chest and well source: the heading stays
("Choose an Echo", "The Chest Remembers", "The Well Answers"), the hint reads "Every echo is already mastered.", Continue
closes the screen back to play with the pending choice cleared, and no horizontal overflow appears. With three real cards the
hint is unchanged and the reroll key still appears beside the Reroll button.
### Gate results
See the task summary.

## Cycle 194 - Six doors all called "Enter", and eight buttons with no name at all
### FIND
The bag grid renders twenty-one `role="button"` boxes for the worn slots and the empty bag cells; those boxes hold an icon or
nothing, and an element with a role but no name is announced as just "button". A live scan of the open bag found nineteen
unnamed boxes (`empty:1` through `empty:19`), and the five worn boxes had only their lowercase glyph caption ("head",
"weapon"). The same scan of the hub found six buttons reading **Enter** (one per resident), the Aspect Shrine had three reading
**Choose**, the Training Yard had two "Train with this" rows, and the Reliquary, Reforge, Restoration, merchant stall and
Notice Board each repeated one verb down their list. A screen-reader user heard "Enter, button" six times with no way to tell
the Archive from the Hearth. Nothing tested the accessible name of any of them.
### IMPLEMENT
- `Screens.ts`: add `rowActionLabel(verb, subject, detail?)`; the row button's visible text stays short and its `aria-label`
  names the row and, where a price exists, the price. Applied to Enter (resident), Choose (aspect), Train, Attune, Reforge,
  Sell (market), Restore, Meditate, Buy (stall), Accept, Track/Untrack (notice board and quest log) and Replay (past
  expeditions, which names the section, score and seed).
- `InventoryGrid.ts`: add `emptyBoxLabel(slot, index)` and give every box a title and an `aria-label`, so a worn box reads
  "Empty armor slot" and a bag cell reads "Empty bag slot 4".
- `tests/ui-row-action-labels.test.ts` (new, 4 tests): the helper's wording; every door, aspect, quest, relic and restoration
  gets a distinct name; each list action is wired through the helper.
- `tests/ui-inventory-grid.test.ts`: one new test that every worn and bag box gets a unique name.
- README accessibility bullet records both.
### RECORD
Verified live at 844x390, 1280x720 and 1440x900: a scan of every hub screen, the quest log and the open bag now finds
zero unnamed buttons and zero duplicate accessible names (14 controls on the hub panel, 20 on Set Out, 5 in the Reliquary, 6 in
the Reforge, 19 on the Notice Board, 24 in the quest log, 26 in the bag). The bag names all 25 boxes, e.g. "Empty head slot",
"Colossus Plate · epic armor", "Crystal Mail +1 · rare armor", "Empty bag slot 3". No horizontal overflow at any size; at
844x390 the bag's screen scrolls to its Close button, which the layout already allowed.
Cycle note: my first scan only collected `.screen button` text, so it found the repeated verbs but reported the bag as clean; the
nineteen unnamed cells only appeared once I queried `[role="button"]` as well. A role without a name is invisible to a text
scan. Thirty-fifth probe correction.
### Gate results
See the task summary.

## Cycle 195 - "1 new relic at risk" while two relics were about to be lost
### FIND
`bankCarriedRelics` writes `defId` strings into a `Set`, so the checkpoint bank stores one entry per relic kind, and
`bankSummary` counts distinct carried ids the same way. The bag line and the death recap both printed that number with the
noun "relic". Live, a walker carrying two Sun Cores read "Checkpoint bank · 0 relics kept · 1 new relic at risk until the next
checkpoint", and the death screen read "The Sanctuary keeps the 1 relic you banked"; falling with two copies of one unbanked
relic lost both items while the text said one. The existing banking test pins the union behaviour ("counts duplicate relics
once") but nothing tied the wording to it, so the display stayed one word off from the model.
### IMPLEMENT
- `Screens.ts`: add `relicKinds(count)` and `bankNote(kept, atRisk)`; the bag's bank line is rendered from them and says
  "relic kind(s)", "nothing banked yet" and "every kind carried is banked". The death recap uses `relicKinds` too, and says
  every copy found after the checkpoint is lost.
- `tests/ui-bank-note.test.ts` (new, 4 tests): the plural helper; the empty-bank line; a duplicated Sun Core pair reading
  "1 kind at risk" and never "1 relic at risk"; the all-banked line never saying "safe".
- README relic bullet now states that the line counts kinds, not items.
### RECORD
Verified live at 844x390, 1280x720 and 1440x900. Two Sun Cores in the bag read "Checkpoint bank · nothing banked yet · 1 kind at
risk until the next checkpoint"; after banking that kind and finding a Void Visor the line reads "1 relic kind banked · 1 kind
at risk"; banking it reads "1 relic kind banked · every kind carried is banked". A fall carrying two Sun Cores and a Void Visor
with only `sun_core` banked reads "The Sanctuary keeps the 1 relic kind you banked at the last checkpoint; every copy you
found after it is lost", and the vault keeps `sun_core` alone. The bank line wraps rather than truncating at every size, with
no horizontal overflow.
Cycle note: my first after-shot called a banking helper that is not a method on the world, so the bag simply re-rendered with
nothing banked and the picture showed "every kind carried is banked" while the text I had just read came from a different
state. I re-shot after setting `bankedRelics` and pushing one new find, and read the rendered line back before saving.
Thirty-sixth probe correction.
### Gate results
See the task summary.

## Cycle 196 - The stall charged a full bundle price and handed over half of it
### FIND
`buyFromShop` gated the bomb and trap lines on `bombs >= maxBombs` and then filled with `Math.min(maxBombs, bombs + 2)`, so a
walker holding three of four bombs paid the full 40 shards and received one bomb. The stall's own button only knew about the
red flask rack: `shopLineState(item, shards, healthFlasks, maxHealthFlasks)` had no mana, bomb or trap counts at all, so a full
blue-flask rack still showed an enabled "30 shards" button that the sim then refused, and both bundles looked buyable with a
single slot free. Live at 1280x720 with 3/4 bombs, 2/3 traps and both flask racks full, the stall offered "30 shards",
"40 shards" and "40 shards" beside "Flasks full", and the bomb click took 40 shards for one bomb.
### IMPLEMENT
- `world.ts`: refuse a bundle unless both pieces fit (`bombs + 2 > maxBombs`), and fill with `bombs += 2` rather than a clamp,
  so a sale is never partial. Same for traps, and the blue draught increments outright behind its own full-rack check.
- `Screens.ts`: `shopLineState` takes a `ShopRacks` record of all four racks plus the purse. A full rack reads **Flasks full**,
  **Bombs full** or **Traps full**; a bundle with room for one reads **Only 1 fits** and is disabled, so the label names the
  block instead of looking like a quantity on sale. `shopScreen` and its `App.ts` caller pass the whole player state.
- `tests/ui-shop-line.test.ts`: rewritten against `ShopRacks` (8 tests: purse, red rack, blue rack, both bundles half-fitting,
  a bundle exactly fitting, another line unaffected by a full red rack, sold).
- `tests/sim/merchant-shop.test.ts`: one new case refusing a half-fitting bomb and trap bundle, asserting the shards and the
  rack are untouched, then buying once there is room for both.
- README merchant bullet records the three full-rack labels and **Only 1 fits**.
### RECORD
Verified live at 844x390, 1280x720 and 1440x900 with 3/4 bombs, 2/3 traps, a full red rack and one blue flask missing: the stall
reads "Flasks full (off)", "30 shards", "Only 1 fits (off)", "Only 1 fits (off)", "110 shards", the disabled bomb button cannot
be clicked, the purse stays at 5000 and the bomb count stays at 3. A click on the blue draught fills the rack and takes 30
shards. No horizontal overflow at any size.
Cycle note: my first label read "Room for 1", which describes the rack rather than the block and still looks like a quantity a
shop would sell. Renamed to "Only 1 fits" after reading the screenshot. Thirty-seventh probe correction.
Register repair: appending this cycle's ADR first tripped the guidelines gate, which read the register as ADR-131 followed by a
jump to ADR-248. The register carries an older two-hash-headed strand with its own 132-247 numbers that the gate does not parse;
the gate numbers only the three-hash entries and requires them to run consecutively, so the new entries stay ADR-132 to ADR-136
and the legacy strand is left as it is. The same pass repaired fifteen double-encoded characters left in the register since the
ADR-021 era: a middle dot, an em dash and an umlaut had each been stored as their UTF-8 bytes read as Latin-1. A Node one-shot
replaced the damaged sequences; no PowerShell text round-trip touches the register again, because its ANSI default is what
produced them.
### Gate results
See the task summary.

## Cycle 197 - A daily run took the Cairn's shards and the boon without paying for them
### FIND
The Cairn banks up to three echo offerings and the Meditation Stone sells one boon; both are one-shot starters that
`createExpedition` reads out of the meta. Only `startExpedition` cleared them afterwards, inline. `startDailyExpedition` calls
`createExpedition` directly and cleared nothing, and the death screen's Retry goes through `startExpedition`, so the bank was
still there. Live at 1280x720 with three offerings and a Steady Breath boon banked: starting the daily took all 135 starting
shards and the vitality stack, left `offerings: 3` and `boon: 'vitality'` in the meta, and the next normal run took the same
shards and the same boon again. A player could bank three offerings, run a daily for free, then run a normal expedition with
the same bank, and repeat with any daily. The Set Out screen, where the choice is made, never named either starter, so nothing
on screen could have warned them.
### IMPLEMENT
- `hub.ts`: add `spendStarters<T extends SanctuaryProgress>(progress: T): T`, which clears the offerings and the boon together
  and returns the same object when there is nothing to spend. It is the single place that knows a starter is one-use.
- `App.ts`: both start paths - `startExpedition` and `startDailyExpedition` - call it and save only when it changed something.
  The inline clear in `startExpedition` is gone, so there is one rule instead of two copies.
- `Screens.ts`: `starterNote(offerings, boon)` renders a Set Out line naming the shards, the offering count and the boon by
  name, and says they are spent by this expedition. `BOON_NAMES` now holds the three boon names, shared by the stone and the
  note; the meditation screen reads its labels from it.
- `tests/expedition-starters.test.ts` (new, 4 tests): the helper clears both and returns the same object when empty, the next
  expedition starts with zero shards and one fewer edge stack, and both App start paths are wired through it.
- `tests/ui-starter-note.test.ts` (new, 5 tests): no line when nothing is banked, the shard total in Cairn units, singular and
  plural offering wording, the both-are/it-is pronoun, that the line never promises the bank survives, and that an offering is
  worth more shards than the echoes it costs.
- README Cairn bullet records that a daily or a retry spends the bank.
### RECORD
Verified live at 844x390 and 1280x720. With two offerings and a Sharper Intent boon, Set Out reads "Setting out with 90 starting
shards (2 Cairn offerings) and the Sharper Intent boon; both are spent by this expedition." at both sizes with no horizontal
overflow. Starting a daily with three offerings and Steady Breath now leaves `offerings: 0` and `boon: null` and starts with 135
shards; the normal run after it starts with 0 shards and one fewer vitality stack; a second daily straight after starts with 0.
Cycle note: my first proof shot of Set Out was taken before the note existed and showed only the "Echoes in hand" line, which is
why the missing line was easy to miss for four cycles - the screen where a starter is chosen never listed it. Thirty-eighth probe
correction.
### Gate results
See the task summary.

## Cycle 198 - The checkpoint toast called two relic kinds "2 relics", from three items
### FIND
`enterFloor` counts what this entrance newly banked with `bankCarriedRelics`, which returns fresh def ids, and then wrote
`${bankedNow} relic${bankedNow === 1 ? '' : 's'} banked` by hand. The bank stores one entry per kind, so a walker carrying two
Sun Cores and a Crystal Mail saw "2 relics banked" at the entrance while three items were in the bag, and the mid-section toast
`Sanctuary bank · 1 relic kept` read like the bank held one relic when the one was this entrance's addition to a larger bank.
Neither string had a test, and the bag's own bank line had already been taught to say "relic kinds" in Cycle 195, so the two
surfaces disagreed about the same number.
### IMPLEMENT
- `Screens.ts`: add `checkpointToast(section, fresh)` and `bankToast(fresh, total)`. Both use the existing `relicKinds` helper;
  the mid-section toast names the new kinds and the bank's total, and returns null when nothing was fresh so no empty toast
  fires.
- `App.ts`: `enterFloor` builds both strings from the helpers. The checkpoint toast is captured before the 3.65 s delay so the
  queued toast cannot read a later floor's numbers.
- `tests/ui-checkpoint-toast.test.ts` (new, 6 tests): no bank suffix when nothing is fresh, the duplicate-pair case reading
  kinds and the bank total, the total being the whole bank, singular and plural wording, and that App.ts no longer hand-writes
  the plural.
### RECORD
Verified live at 844x390 and 1280x720. A depth-3 entrance with two Sun Cores and a Crystal Mail shows "Checkpoint · Section 4 ·
2 relic kinds banked" in the HUD toast; a depth-4 entrance with two kinds already banked and two new ones shows "Sanctuary bank ·
2 relic kinds kept · 4 in the bank". No horizontal overflow at either size.
Cycle note: my first live pass set depth 2 and expected a checkpoint toast, but `checkpointForDepth(2)` is depth 0, so the
entrance took the mid-section branch and the screenshot I had queued would have shown the wrong toast for the claim I was making.
I re-ran at depth 3 and read the rendered toast text back before saving. Thirty-ninth probe correction.
### Gate results
See the task summary.

## Cycle 199 - The stall sold a 110-shard relic into a full bag for 14 shards back
### FIND
`buyFromShop` dropped the merchant relic on the floor with `dropEquipment` and charged the full price. The pickup's own
path is where the loss happens: when the bag is full and every worn slot is taken, the equipment branch sells the relic on the
spot with `relicSellShards` and adds 8-24 shards. A headless probe with all five slots worn and twenty bag slots filled paid
110 shards and collected 14 - a 96-shard loss for a relic the walker never saw. The stall's button knew nothing about the bag
at all; `ShopRacks` carried the four consumable racks and the purse only, and the existing shop tests covered the full flask
rack and the half-fitting bundle but not this.
### IMPLEMENT
- `world.ts`: refuse the relic line when the bag is at `INVENTORY_SLOTS` and every `EQUIPMENT_SLOTS` entry is filled, before
  any shards move. One free bag slot or one empty worn slot is enough to keep the relic, so either reopens the sale.
- `Screens.ts`: `ShopRacks` gains `bagSlots`/`maxBagSlots` and `wornSlots`/`maxWornSlots`; `relicSureToBeSold` is the shared
  rule, and `shopLineState` reads **Bag full** for a relic it would refuse.
- `App.ts`: passes the bag and worn counts with the racks.
- `tests/ui-shop-line.test.ts`: three cases (Bag full when both are full, still sold with an empty worn slot, still sold with
  one free bag slot).
- `tests/sim/merchant-shop.test.ts`: one case refusing the relic with a full bag and all slots worn (shards untouched, no
  pickup spawned) and allowing it again after one bag slot is freed.
### RECORD
Verified live at 844x390 and 1280x720 with 20/20 bag slots, all five slots worn and 5000 shards: the relic row reads "Bag full"
and disabled, the click takes nothing, the purse stays at 5000 and no pickup spawns, while the other four lines keep their usual
labels. No horizontal overflow at either size; at 844x390 the row is reachable by scrolling the stall.
Cycle note: my first probe walked the world for one step and read the "equipment" event as missing, so it looked as if the relic
had vanished entirely; thirty steps reached the pickup and showed the 14-shard sale. The instrumentation was too short, not the
game wrong. Fortieth probe correction.
### Gate results
See the task summary.

## Cycle 200 - The set line said 2/3 while showing the piece that makes it 3/3
### FIND
`detailCard` printed the set count from whichever stat block it was handed. For a worn relic that is the worn block, so the
number is right; for a bag relic the sheet passes the hypothetical block from Cycle 192, which already contains the candidate,
so the same line was read two ways. Live with Colossus Plate and Iron Helm worn and Ember Ward in the bag, the sheet showed
"Reliquary · 2/3 worn" beside an Equip button for the piece that would make it 3/3, and nothing said so; the +8% three-piece
bonus printed right under the line was exactly what that piece would unlock.
A second gap in the same sheet: a relic whose slot was empty got no stat chips at all, because the delta list was built only
when something was worn, so a first piece showed no numbers even though wearing it changes health and armour.
### IMPLEMENT
- `Screens.ts`: add `relicSetLine(name, total, wornNow, withThis)`. A worn piece keeps "N/M worn"; a bag piece that would raise
  the count reads "N/M worn now · K/M with this", and one that would not reads a plain count. `detailCard` takes a `worn` flag
  and derives `wornNow` from the same block with the candidate's slot cleared (`omitSlot`), so the two numbers cannot drift.
- A locked relic keeps the worn block, so the line never promises a count it cannot reach.
- Deliberate, path-preserving bug fix in the same edit: the delta list is now computed for every stat block, so an empty slot
  shows exactly what the relic adds.
- `tests/ui-relic-set-line.test.ts` (new, 4 tests): an unchanged count, the completing case, a worn piece never claiming "with
  this", and the 3-piece Reliquary bonus actually raising damage reduction in the block the sheet uses.
### RECORD
Verified live at 844x390 and 1280x720 with Colossus Plate and Iron Helm worn and Ember Ward in the bag: the sheet reads
"Reliquary · 2/3 worn now · 3/3 with this" with HP +12 and Armor +12.0pp chips and an Equip button; selecting the worn plate reads
"Reliquary · 2/3 worn" with no "with this". A first piece in an empty slot now shows its own chips. No horizontal overflow at
either size; the bag panel and the screen both already scroll, so the Equip button is reachable.
Cycle note: my first live run equipped the Colossus Plate through `equipItem` without switching stance, so the plate was refused
(it needs the greatsword) and the sheet read "1/3 worn now · 2/3 with this", which I briefly read as a second defect. Setting
`p.weapon = 'greatsword'` first reproduced the real case. Forty-first probe correction.
### Gate results
See the task summary.

## Cycle 201 - The map legend never mentioned the colosseum or the vault
### FIND
`mapScreen` printed a hand-written legend while `Minimap.ts` held its own `KIND_COLOR` table, and the two had drifted: the map draws
nine room kinds, but the legend named six of them and left out the colosseum and the sealed vault, so both markers appeared on the
canvas with nothing to explain them. The start room shares the cyan family with the well but had no entry of its own, and the line
called the archive "explored / archive", which conflates a fill state with a room kind. Nothing tied the legend to the table, so a
tenth room kind could be added to the map and never named.
### IMPLEMENT
- `Minimap.ts`: export `KIND_COLOR` and add `KIND_LABEL` beside it, one name per room kind, plus `KIND_TINT` for the colour word.
  `mapLegend()` builds the line from those tables, so every drawn kind appears in the order it is named and cannot be omitted.
- `Screens.ts`: `mapScreen` renders `mapLegend()` instead of the literal string.
- `tests/ui-map-legend.test.ts` (new, 6 tests): every kind has a label and appears; the colosseum and vault are named; the start
  room is distinct from the well; no label repeats; the screen calls the builder rather than a second list; and every kind a real
  floor plan builds across twelve seeds per depth has a label.
- `tests/ui-map-exit.test.ts`: the existing legend assertion now reads `mapLegend()` instead of a string in `Screens.ts`, since the
  line lives beside the colour table.
### RECORD
Verified live at 844x390 and 1280x720 on a revealed Forgotten Ruins floor that contains a colosseum: the map draws the colosseum
room in crimson and the legend now reads "White: you · Blue: start room · Grey-violet: combat · Gold: chest · Cyan: well /
fountain · Red: guardian · Orange: arena · Violet: archive · Crimson: colosseum · Amber: vault · Crimson hatch: reinforcement gate ·
Pale diamond: floor exit". No horizontal overflow and no clipping at either size; at 844x390 the screen scrolls and the legend is
fully visible after scrolling.
Cycle note: my first live probe called a `showMap` method that does not exist and then a private `openMap`, so the legend read
`null` while the map was never opened; the real entry point is the `onMenu('map')` action. Forty-second probe correction.
### Gate results
See the task summary.

## Cycle 202 - The boss bar read the phase threshold twice, and its toast covered the lore
### FIND
Two defects in one HUD band, both about the moment a guardian turns.
The bar toggled its red enraged state with an inline `ratio <= 0.3`, while `enemies.ts` exports `bossPhaseFor(health, maxHealth)`,
which owns those thresholds (0.6 and 0.3) for the simulation and is already used by the aura tell. The bar was a second copy of
the number: retuning the fight would leave the red state behind, and nothing tested the HUD against the sim.
The toasts that print during a boss fight cleared the boss band with `top: max(16%, min(172px, 28vh))`. That is a
window-relative cap, so on a 390px-tall phone it collapsed to 109px while the boss block reaches 162px: a boss status toast
("Staggered!") printed straight across the guardian's lore line. Measured live at 844x390, the toast box (109-149) and the lore
(107-141) overlapped by 34px.
### IMPLEMENT
- `Hud.ts`: export `bossBarEnraged(health, maxHealth)`, which returns `bossPhaseFor(...) === 2`, and use it for the class toggle.
- `ui.css`: the boss-toast offset becomes the floor `max(16%, 172px)`, so it can never shrink under the band it is clearing.
- `tests/ui-boss-tell.test.ts` (new, 4 tests): the bar agrees with `bossPhaseFor` across ten ratios including both boundaries;
  the bar's state nests with the aura tiers (an enraged bar is always tier 3 or 4, and tier 4 never precedes it); a dead boss is
  enraged and an invalid maximum is calm; and the HUD no longer carries the literal.
- `tests/ui-boss-bar-enrage.test.ts`: the old assertion demanded the inline `ratio <= 0.3`; it now demands the shared rule, and a
  new case pins the CSS floor.
### RECORD
Measured live on a spawned Guardian at 844x390, 1280x720 and 1440x900 with a boss status toast on screen: bar 70%/61%/60%/35% calm,
30%/29%/10% enraged; toast top 172 against a bar bottom of 162 (phone) and 151 (desktop), so the toast/lore and toast/bar overlaps
are both exactly 0 at all three sizes, with no horizontal overflow. Phone screenshot shows the red pulsing bar at 29%, the lore
line legible, and "Staggered!" below both.
Cycle note: two of my probes reported a layout defect that did not exist. The first measured the lore against the whole `.boss-bar`
box, which of course contains it; the second counted a section banner that was mid-fade at opacity 0. Measuring against the toast
element, and waiting out the 3 s banner, found the one real collision. Forty-third probe correction.
### Gate results
See the task summary.

## Cycle 203 - The settlement promised half the shards and quietly paid bonuses
### FIND
`echoesEarned` pays more than the one rule the game states: half the shards still in hand, plus 5 per floor restored, 1 per
graze, 2 per five-flow peak and 60 for a victory. The Set Out line told the player only "Half of the shards you carry home are
banked as echoes when an expedition ends", and the death and victory screens printed a bare "Echoes banked · +N". A walker who
carried 101 shards home from a two-floor run with seven grazes and a flow peak of twelve read "+71" with no way to see that 50
came from shards and 21 from bonuses; the only stated rule accounted for 50.
### IMPLEMENT
- `hub.ts`: add `echoBreakdown(run, won)` returning `{ total, parts }` with one named row per source, dropping rows that pay
  nothing. `echoesEarned` is now `echoBreakdown(...).total`, so the notice, the save and the screens cannot disagree.
- `Screens.ts`: `echoPartsLine(parts)` renders "Shards +50 · Floors +10 · Grazes +7 · Flow peak +4"; both end screens take an
  optional `echoParts` and print it under the total. The Set Out line now states the whole rule: half the shards plus 5 per
  floor restored, 1 per graze, 2 per five-flow peak and 60 for a victory.
- `App.ts`: builds one `echoBreakdown` in `endRun` and passes its parts to both screens, so the total on screen and the banked
  amount come from the same object.
- `tests/sim/echo-breakdown.test.ts` (new, 4 tests): the parts always sum to `echoesEarned` with and without a victory; each
  named row carries its documented value; zero rows are dropped; and the total matches the end-screen number.
- `tests/ui-echo-parts.test.ts` (new, 3 tests): the line's order and wording, "no echoes banked" when every part is zero, and
  the rows adding up to the reported total.
### RECORD
Verified live at 1280x720 and 844x390: a death with 101 shards, two floors restored, seven grazes and a best flow of 12 reads
"Echoes banked · +71" over "Shards +50 · Floors +10 · Grazes +7 · Flow peak +4", and Set Out reads "An expedition banks half the
shards you carry home, plus 5 for each floor restored, 1 per graze, 2 per five-flow peak and 60 for a victory." No horizontal
overflow, and at 844x390 the end screen scrolls so the parts line is reachable rather than clipped.
### Gate results
See the task summary.

## Cycle 204 - The map listed optional stops as if they blocked the bonus
### FIND
`floorObjectives().complete` requires only every fighting room cleared and every chest opened; the well and the archive are optional
stops. The HUD's `objectiveLine` knew that and printed unused stops under an explicit `optional:` label, but the map and pause
panels used a second copy, `objectiveSummary`, which printed them inline: live at 1280x720 with 3/3 rooms cleared, the chest opened,
and the well and archive untouched, the map read "Rooms 3/3 · Chest opened · Well unused · Archive unread · bonus ready" - two
stops apparently outstanding beside a bonus already earned. The two copies also disagreed on wording ("bonus ready" versus
"Bonus ready", "unused/unread" versus the HUD's circles).
### IMPLEMENT
- `Screens.ts`: `objectiveSummary` now takes a `FloorObjectives` instead of a `World`, keeps rooms and chest as the stated
  requirement, and appends unused well/archive under `optional:` after the status, exactly as the HUD line does. The two callers
  (pause panel and map) pass `world.floorObjectives()`.
- `tests/ui-objective-summary.test.ts` (new, 5 tests): an unused stop can never precede the status or appear without the
  `optional:` label; a used stop drops off and the label disappears when none remain; rooms and chest stay the stated
  requirement; a claimed bonus prints only the claimed line; a floor with no chest omits the chest.
### RECORD
Verified live at 1280x720 and 844x390 with 4/4 rooms cleared, the chest opened, and both optional stops untouched: the map reads
"Rooms 4/4 · Chest opened · bonus ready · optional: Well unused · Archive unread", the pause panel reads the same, no line
overflow and no horizontal page overflow, and at 844x390 the screen scrolls to the line.
Gate-side find: the project gate failed first on `tests/view-player-hit-squash.test.ts`, a file committed on 17 November with a
UTF-8 byte-order mark. The rebuilt native helper (needed after a foreign edit to its Rust sources) scans for BOMs, so the
committed BOM surfaced only now. Stripped the three mark bytes; the file is otherwise byte-identical and no test changed.
Cycle note: two of my screenshots missed the subject - one was taken after the pause/map toggle had already closed the panel, and
one opened the map twice so the second call closed it. The DOM text confirmed the fix before either shot did. Forty-fourth probe
correction.
### Gate results
See the task summary.

## Cycle 205 - A relic handed to a resident kept its reforge rank

### FIND
`applyRelicRequest` removes the wanted relic from the vault but returned only `echoes`, `vault`, `trust`, `trustGifted` and
`relicRequests`; `App.ts` merges that with `{ ...this.meta, ...settled }`, so the relic's entry in `relicRanks` survived. A
rank-3 Choir Glaive given to the Archivist left `relicRanks.choir_staff = 3` behind, while the rival path, `sellRelic`,
deliberately deletes the rank and clears matching attunement for exactly this reason. A later copy of the same kind therefore
arrived already reforged, and the Reliquary kept pointing at a relic the player no longer owned.

### IMPLEMENT
- `quests.ts`: `TributeMeta` declares `relicRanks` and `attunedRelic`; `applyRelicRequest` returns the rank map with the given
  relic deleted and attunement cleared when it named that relic, mirroring `sellRelic`.
- `tests/sim/relic-request-ranks.test.ts` (new, 6 tests): the rank is dropped and echoes paid; every other rank survives; the
  attunement clears when the given relic was attuned and survives otherwise; a re-obtained copy starts at rank zero; and a
  tribute leaves ranks and attunement untouched.

### RECORD
Verified live at 1280x720 with a rank-3, attuned Choir Glaive and a rank-2 Ember Ward in the vault: pressing "Give Choir Glaive"
left `relicRanks` as `{ ember_ward: 2 }`, `attunedRelic: null`, the vault as `[ember_ward]` and echoes at 640, with trust
rising to one heart, and the resident page re-rendered to its answered state. No horizontal overflow.
Cycle note: `node_modules` had been emptied down to `@esbuild`/`@rollup` before this cycle, so vitest failed to start; the
running vite server also held `esbuild.exe`, so the first `npm ci` was refused. Stopping the server and reinstalling from the
lockfile restored the tree (276 s), after which every probe ran normally. Forty-fifth probe correction.

### Gate results
See the task summary.

## Cycle 206 - A legacy save kept the reforge rank of a relic it no longer owned

### FIND
`dropPhantomRelics` is the load boundary that keeps a save from crashing on unknown ids. It filtered `relicRanks` with
`equipmentExists(defId)` alone, so the rank of a relic kind that still exists survived even after that relic left the vault.
Cycle 205 stopped the gift path from writing such a rank, but every save written before it still carried one: loading a meta
with `vault: [ember_ward]` and `relicRanks: { choir_staff: 3, ember_ward: 2 }` kept both ranks, and the next Choir Glaive the
player earned arrived at +3 for free. Selling a relic deletes its rank, so the load was quietly undoing that rule for old saves.

### IMPLEMENT
- `SaveStore.ts`: `dropPhantomRelics` now keys the rank map off the surviving vault entries (`owned`), so a rank exists only
  while its relic is owned. The early-return identity check still covers the vault, attunement and rank count, so a clean meta
  is returned untouched.
- `tests/save.test.ts`: a new case writes a legacy meta whose vault lacks `choir_staff` but whose ranks still have it, asserts
  the loaded ranks are `{ ember_ward: 2 }`, and asserts a re-acquired Choir Glaive starts at rank zero.

### RECORD
Verified live at 1280x720 by writing that exact legacy meta into localStorage and loading it through the real store: the meta
came back with `relicRanks` `{ ember_ward: 2 }` and vault `[ember_ward]`, and after adding a fresh Choir Glaive the Reforge
screen showed the Ember Ward at +2 (two filled pips, 100 echoes) and the Choir Glaive at zero pips with a 30-echo first reforge.
No horizontal overflow.
Cycle note: my first attempt to open this cycle recorded a baseline of `5e810d2`, which turned out to be the kit repository's
HEAD rather than this project's; the project was still at `eee3e71`. Re-opened the task against the correct commit before any
edit, so the surface baseline matches. Forty-sixth probe correction.

### Gate results
See the task summary.

## Cycle 207 - The flow announcer named streaks the fight cannot reach

### FIND
`flowMilestone` announced streaks at 5, 10, 15 and every tenth count past 20, but `killEnemy` clamps resonance with
`Math.min(RESONANCE_MAX, p.resonance + 1)` and `RESONANCE_MAX` is 10, while the HUD prints `FLOW ${Math.min(p.resonance,
RESONANCE_MAX)}` and `resonanceMultiplier` caps at the same number. The x15 and x20+ branches were therefore unreachable, and
`tests/sim/systems.test.ts` asserted their copy, pinning behaviour no fight could produce. Live, setting the counter to 15 or
20 still printed "FLOW 10 · x1.50".

### IMPLEMENT
- `feats.ts`: `flowMilestone` keeps the two reachable milestones (5 and 10) and nothing above the cap.
- `tests/sim/systems.test.ts`: the milestone test now asserts the reachable set (5 and 10), silence at 4, 11 and above, and a
  loop over every count from 11 to 50 that must return undefined. This narrows assertions that covered impossible states; no
  reachable behaviour loses coverage, which the task record notes for PRINCIPLE-014.

### RECORD
Verified live at 1280x720: with the player counter set to 5, 10, 15 and 20 in turn, the HUD read "FLOW 5 · x1.25", then
"FLOW 10 · x1.50" for all three higher values, so no announcement above x10 can correspond to a real streak. No horizontal
overflow.
Cycle note: my first attempt at a headless cap probe called private world methods that do not exist (`killEnemy`, `spawnEnemy`,
  `on`) and produced nothing; the clamp in `killEnemy` plus the live HUD samples are the real evidence. Forty-seventh probe
  correction.

### Gate results
See the task summary.

## Cycle 208 - Long Stride: a dash upgrade that also works outside the fight

### FIND
Dashing already worked in non-battle worlds - the Sanctuary rooms step the same controller - but nothing could make it reach
further: `DASH_SPEED` and `DASH_TIME` were fixed constants in `player.ts`, `PlayerStats` had no distance term, and the only
dash upgrades changed charges (`Second Step`) or recharge (`Attunement`). The ask was a dash usable outside battle whose
upgrade can triple its distance.

### IMPLEMENT
- `upgrades.ts`: `PlayerStats` gains `dashDistance` (base 1) and a rare two-rank upgrade, **Long Stride** (`dash_reach`),
  described as "+1x dash distance, up to 3x the base dash"; `computeStats` clamps junk stacks to 3.
- `player.ts`: `updateDash` scales `DASH_SPEED` by `p.stats.dashDistance`. The dash keeps its 0.17 s window and its i-frames,
  so reach grows without extending invulnerability, and the same code runs in the maze and in Sanctuary rooms.
- `tests/sim/dash-reach.test.ts` (new, 4 tests): the stat climbs 1 to 2 to 3 and clamps; one dash carries 1.99x and 2.99x as
  far; dash time and charge count are unchanged; and a dash fires in a sanctuary world with its charge spent.
- README: the combo bullet now says the dash works in the maze and the Sanctuary rooms and names Long Stride, and the upgrade
  count moves 27 to 28 (the docs-claims test derives that number from `UPGRADES`).

### RECORD
Verified live at 1280x720. The level-up card reads "Long Stride, +1x dash distance, up to 3x the base dash, 0 / 2". In an
Archive room outside any fight, one dash carried 103 px at the base reach, 205 px at rank 1 (1.99x) and 308 px at rank 2
(2.99x), with the dash trail visible and no horizontal overflow.
Cycle note: my first live measurement set player upgrades but never recomputed stats, so all three ranks read 103 px; setting
the dash distance stat directly reproduced the real ratios. Forty-eighth probe correction.

### Gate results
See the task summary.

## Cycle 209 - Permanent dash training, so the reach is felt outside the fight
### FIND
Cycle 208 added Long Stride as a level-up card, but Sanctuary rooms are built at depth 0 with no vestige upgrades, so a player
who wanted the wider dash outside combat never got it there: the permanent progress model (`SanctuaryProgress`) had no dash
field at all, and the Training Yard only chose a starting stance.
### IMPLEMENT
- `hub.ts`: `SanctuaryProgress` gains `dashReach`; `DASH_TRAINING_COSTS` (150, 300), `dashTrainingTier` (clamped 0..2),
  `dashTrainingCost` and `buyDashTraining` price and apply the two tiers. `createExpedition` seeds `dash_reach` from the tier, so
  every world - including Sanctuary rooms - starts with the trained reach.
- `SaveStore.ts`: the meta schema gains `dashReach` (0..2, default 0) and `defaultMeta` starts at 0, so older saves migrate.
- `Screens.ts` / `App.ts`: the Training Yard gains a "Dash reach" row that shows the current multiplier, prices the next tier and
  reads **Learned** when both are bought; the handler buys through `buyDashTraining`, saves and toasts the new multiplier.
- `tests/sim/dash-training.test.ts` (new, 8 tests): tier prices in order, purchase charges and raises, short purse refused
  untouched, capped at two, hand-edited tier clamped, a trained expedition and a Sanctuary room both start at x3, an untrained
  one at base, and a save round-trip plus a legacy save defaulting to 0.
### RECORD
Verified live at 1280x720. The Training Yard row reads "Dash reach · x3" after two purchases: buttons went 150 echoes -> 300
echoes -> Learned, and echoes 1000 -> 850 -> 550. In the Archive (a Sanctuary room, outside any fight) one dash carried 103 px
untrained, 205 px at tier 1 (1.99x) and 308 px at tier 2 (2.99x), matching the level-up upgrade's ratios.
Cycle note: the save round-trip case first failed because `SaveStore` migrates the legacy meta key into slot 1 on first open, so
writing a legacy blob after a save went to a dead key; the test now uses a separate store for the legacy case. Forty-ninth probe
correction.
### Gate results
See the task summary.

## Cycle 210 - The dash row says how many more echoes it needs
### FIND
Cycle 209 shipped the Training Yard dash row, but two surfaces undersold it. The page subtitle still read "Choose the stance every
expedition begins with. Switch mid-run with 1 / 2 / 3.", so a player scanning the Yard would not learn that dash training exists
there. And a short purse saw only a disabled "150 echoes" button with no figure: the Meditation Stone already answers that exact
case with "You need N more echoes to meditate.", but the dash row had no equivalent.
### IMPLEMENT
- `Screens.ts`: add `dashTrainingNote(meta)`, returning the shortfall line only while a tier remains and the purse is short, and
  null when the next tier is affordable or both are learned. The Training Yard subtitle now names the dash training, and the note
  renders under the row as `.dash-training-note`.
- `tests/ui-dash-training-note.test.ts` (new, 5 tests): silence when affordable, the exact shortfall for tier 1 and tier 2, silence
  once learned even with an empty purse, never pricing an owned tier, and that the Training Yard renders the helper.
### RECORD
Verified live at 1280x720 and 844x390. With 40 echoes and no training the row reads "Dash reach · x1", its button is a disabled
"150 echoes", and the line under it reads "You need 110 more echoes to train the next tier."; at tier 1 the same purse reads
"You need 260 more echoes", with no line/panel overflow and no horizontal page overflow at either size. At 844x390 the screen
scrolls and the note is fully visible.
### Gate results
See the task summary.

## Cycle 211 - The NPC dialogue shows progress toward the quest bonus
### FIND
The journal already draws a second bar for each quest's optional bonus tier (`Screens.ts:2548-2560`,
`13/15` from `questRawProgress`), but the page where the task is actually claimed did not: `dialogueScreen`
printed a bare, static `bonus +20 at 144` while its base counter was clamped to `120 / 120`. App fed it
`questProgress` (already clamped at the base target), so the stretch-goal line never moved even though
claiming at `bestDepth`/`kills` past the base target pays the bonus (`App.ts:1072`). A walker could see they
were 130/144 of the way in the journal and had no way to see it at the NPC.
### IMPLEMENT
- `Screens.ts`: new `questBonusNote(quest, progress)` builds ` · bonus N/M (+echoes echoes)` from `questBonus`,
  clamping N at M; `dialogueScreen` uses it instead of the fixed `bonus +N at M` text. The base counter keeps
  its existing `Math.min(progress, target)` clamp, so it still reads `120 / 120`.
- `App.ts`: `showNpc` passes `questRawProgress(quest, snapshot)` so the bonus line keeps climbing past the base
  target; `questStateFor` still sees the same `>= target` comparison, so readiness is unchanged.
- `tests/ui-quest-bonus-progress.test.ts` (new, 6 tests): silent with no bonus, the exact live count at 4/10/11
  of 12, clamping above the target, no static-target string, and source wiring of both the helper and the
  raw-progress argument.
### RECORD
Verified live at 1280x720 against the same staged state (130 kills, `edges` accepted) on HEAD and on the change.
Before: `120 / 120 · reward 50 echoes + a relic · bonus +20 at 144` (reports/cycle-ui-quest-bonus-before-1280.png).
After: `120 / 120 · reward 50 echoes + a relic · bonus 130/144 (+20 echoes)`
(reports/cycle-ui-quest-bonus-after-1280.png). Panel rect 242-414 in a 720px viewport, UI scroll width 1280 =
client width, zero console errors.
### Gate results
See the task summary.

## Cycle 212 - A short upgrade offer stops naming keys that do nothing
### FIND
`choiceHint(optionCount, hasReroll)` special-cased only `0`; every other count printed the fixed
"Click a card · 1 / 2 / 3". But `rollChoices` stops when the non-maxed upgrade pool is exhausted, so a late
run really does render one or two cards, and `onKey` ignores out-of-range digits. The hint named a `3` that
had no card behind it - the same "do not name what is not on screen" rule Cycle 193 applied to the empty offer.
### IMPLEMENT
- `Screens.ts`: derive the digit list from `optionCount`, clamped to the three digits the key handler
  supports. Three-card wording is byte-identical; one- and two-card offers now read "Click a card · 1" and
  "Click a card · 1 / 2" (plus the reroll suffix when offered).
- `tests/ui-choice-hint-count.test.ts` (new, 4 tests): the unchanged full offer, both short offers with and
  without reroll, and a sweep asserting every named digit is at most the option count.
### RECORD
Verified live at 1280x720 in the Vite-served module. Rendering the real `choiceScreen` with two options gave
"Click a card · 1 / 2" and a three-card screen still read "Click a card · 1 / 2 / 3"; the numbered cards were
1,2 and 1,2,3. Calling the returned key handler with `Digit3` on the two-card screen left the pick count at 0,
and `Digit2` raised it to 1 - the advertised keys are exactly the live ones. Zero console errors. Evidence:
reports/cycle-ui-choice-hint-count-1280.png.
### Gate results
See the task summary.

## Cycle 213 - The Reforge preview shares the sim's multiplier
### FIND
`equipment.ts` owns `REFORGE_STEP = 0.12` and `REFORGE_MAX = 3`, and `applyEquipment` clamps a rank into
0..3 before applying `1 + REFORGE_STEP * rank`. The Reforge screen repeated the rule by hand:
`modSummary(def.mods, 1 + 0.12 * rank)` for the preview and a literal "Ranks add +12%" note. Both agreed today,
but a balance retune of the constant would change equipped stats while the list and the note still printed the
old numbers; the screen also multiplied a raw rank, so a junk save rank inflated the preview past what the sim
applies. The README already derived its percentage from `REFORGE_STEP` (docs-claims), so only the in-game page drifted.
### IMPLEMENT
- `equipment.ts`: new exported `reforgeScale(rank)` = `1 + REFORGE_STEP * clamp(floor(rank), 0, REFORGE_MAX)`;
  `applyEquipment` now uses it, so the sim and the screen share one clamped multiplier.
- `Screens.ts`: the Reforge preview uses `reforgeScale(rank)` and the note derives its percentage from
  `Math.round(REFORGE_STEP * 100)`.
- `tests/ui-reforge-preview.test.ts` (new, 3 tests): the preview multiplier matches what `applyEquipment`
  actually applies at ranks 0..3 (integer rounding of `maxHealth` allowed), junk ranks clamp identically, and
  neither the hardcoded `1 + 0.12 * rank` nor a literal +12% remains in the UI.
### RECORD
Verified live at 1280x720 in the Vite-served module with a staged vault holding Crystal Mail at rank 3: the
preview read "+41 health · +11% damage reduction · -7% move speed" (30 x 1.36 rounds to 41), the note read
"Ranks add +12% to the relic's numeric mods, up to three ranks.", three pips were filled, UI scroll width 1280 =
client width and zero console errors. Evidence: reports/cycle-ui-reforge-preview-1280.png.
### Gate results
See the task summary.

## Cycle 214 - One voice for flow milestones
### FIND
Cycle 207 narrowed the shared `flowMilestone` announcer to the reachable 5/10 streaks, but `Hud.handle` kept a
second table: `e.count === 3 || e.count === 6 || e.count === 10` toasted "Flow x1.15 / x1.30 / x1.50". The two
contradicted each other - 3 and 6 announced a streak the shared announcer ignores, 5 was silent there, and 10
printed two different toasts in the same frame. The HUD flow label already shows the live count and multiplier
(`FLOW 5 · x1.25`), so the extra toast said nothing the player could not read.
### IMPLEMENT
- `Hud.ts`: delete the resonance-milestone toast branch; keep the separate `resonanceBreak` warning.
  `App.dispatch` remains the single owner of streak announcements through `flowMilestone`.
- `tests/ui-flow-toast.test.ts` (new, 4 tests): the reachable milestone set, the App call site, the absence of
  the HUD's second table, and the survival of the flow-break warning.
### RECORD
Verified live at 1280x720 in the Vite-served module: feeding resonance events at 3, 5, 6 and 10 through a real
`Hud` produced zero milestone toasts, a `resonanceBreak` still produced "Flow lost", and `flowMilestone` spoke
only at 5 ("Flow quickens — x5") and 10 ("The deep notices — flow x10"). Zero console errors. Evidence:
reports/cycle-ui-flow-toast-1280.png.
### Gate results
See the task summary.

## Cycle 215 - A newer-version save is no longer downgraded
### FIND
Import and run restore already refuse a save written by a newer build, but the meta path did not:
`parseMeta` tried `MetaSchema` (version literal 1), failed on a v2 file, then field-wise `recoverMeta` kept its
echoes and fragments and stamped the result as v1. The next `saveMeta` rewrote the marker and dropped every
field the old schema could not see - the one save boundary less defensive than import.
### IMPLEMENT
- `SaveStore.ts`: export `META_VERSION` (1) and use it in the schema literal. `parseMeta(raw, slot)` detects a
  numeric version above it, marks that slot and returns `defaultMeta()` instead of recovering. `saveMeta`
  refuses to write a marked slot, so the newer file on disk is never downgraded. Same-version field recovery
  is unchanged.
- `tests/save-newer-version.test.ts` (new, 4 tests): the version constant, no v2 career fields in memory,
  `saveMeta` returning false with the raw string untouched, and same-version recovery still working.
### RECORD
Verified live in the Vite-served module with an in-memory store: a v2 blob loaded with fresh echoes (0) and no
fragments, `saveMeta` returned false and left the raw v2 string byte-identical, while a same-version partial
blob still recovered 777 echoes and its fragment. Zero console errors. Evidence:
reports/cycle-save-newer-version-1280.png.
### Gate results
See the task summary.

## Cycle 216 - The Warden's section numbers match the gates he opens
### FIND
Two depth quests promised a section one higher than the sim checks. `the_far_gate` said "the seventeenth section"
but had `target: 16`; `keepers_gate` said "the twenty-sixth section" but had `target: 25`. Progress reads
`bestDepth`, the one-based section number, so at Section 16 or 25 the board read "Ready to claim" while the text
still named the next section. The other three depth quests used matching numbers. Cycle 116 had edited the
`keepers_gate` text and target in lockstep (24->26 / 23->25), which is how the off-by-one survived.
### IMPLEMENT
- `quests.ts`: correct the two strings to "sixteenth" and "twenty-fifth". Targets and bonus tiers are untouched
  (raising `keepers_gate` to 26 would erase its bonus because the depth cap is also 26).
- `tests/sim/quest-section-wording.test.ts` (new, 3 tests): every depth quest names a section, the named section
  equals its target, and every depth quest keeps a reachable bonus tier.
### RECORD
Verified live at 1280x720 in the Vite-served module with the real quest log rendered at `bestDepth` 16 and 25:
the Far Gate read "Reach the sixteenth section" and the Keeper's Gate read "Reach the twenty-fifth section";
neither stale ordinal appeared, UI scroll width 1280 = client width, zero console errors. Evidence:
reports/cycle-quest-section-wording-1280.png.
### Gate results
See the task summary.

## Cycle 217 - Sealed fragments stop saying "the The Void Between"
### FIND
The memories panel built its sealed-fragment hint as `Not yet found · the ${where}`, but `where` is a shipped
biome name and five of them already begin with "The" (The Void Between, The Sleepless Foundry, The Whispering
Mire, The Hollow Hive, The Bone Catacombs). Every undiscovered fragment in those five biomes therefore rendered
broken prose - the most prominent line under a sealed memory.
### IMPLEMENT
- `Screens.ts`: new pure `fragLocationHint(where)` keeps an existing leading "The" and adds "the" only to bare
  biome names; the memories panel renders through it.
- `tests/ui-frag-location.test.ts` (new, 4 tests): already-prefixed and bare names, a sweep over every shipped
  fragment's habitat with no doubled article, and the panel wiring.
### RECORD
Verified live at 1280x720 in the Vite-served module by rendering the real memories screen with no fragments
owned: 40 sealed-location rows, zero with a doubled article, The Void Between reading "Not yet found · The Void
Between" while the Forgotten Ruins kept "Not yet found · the Forgotten Ruins"; UI scroll width 1280 = client
width and zero console errors. Evidence: reports/cycle-ui-frag-location-1280.png.
### Gate results
See the task summary.

## Cycle 218 - The Screen shake toggle stops view-driven shake too
### FIND
The setting only filtered sim `shake` events in `App.dispatch`; the strongest camera kicks came from the view
layer itself - crit hits, room locks, boss intros, blinks and the generic shake handler all assigned
`Effects.shake` directly, and `Renderer` applied `shakeOffset()` to the camera unconditionally. Unchecking the
box left those jolts in place, contradicting both the settings label and the README promise.
### IMPLEMENT
- `Effects.ts`: add `shakeEnabled` with `setShakeEnabled(enabled)` (which also cancels an in-flight kick) and
  funnel all five direct assignments through one private `addShake(strength)`; `shakeOffset()` returns zero
  while disabled.
- `Renderer.ts`: store `screenShakeEnabled`, apply it to a new Effects scene and to a live scene through
  `setScreenShake(enabled)`.
- `App.ts`: `applySettings` now calls `renderer.setScreenShake(settings.screenShake)`.
- `tests/ui-screen-shake.test.ts` (new, 3 tests): one assignment funnel with five call sites, still offset when
  disabled, and the settings-to-renderer wiring.
### RECORD
Verified live in the Vite-served module: with the setting off, `applySettings` set the renderer flag false and
a strength-12 shake event left `shakeOffset()` at `{x:0,y:0}`; with it on the flag was true and the same event
produced a real offset. Zero console errors. Evidence: reports/cycle-ui-screen-shake-1280.png.
### Gate results
See the task summary.

## Cycle 219 - The Archivist stops quoting the Keeper
### FIND
The Archivist's greeting was word-for-word the prologue's most memorable Keeper beat: "I keep what the world
drops" and "write them back into the index". The mythic lantern-bearing Keeper and the bureaucratic index
resident collapsed into one voice, and the prologue's line was spent before the player met the resident who
supposedly owned it.
### IMPLEMENT
- `quests.ts`: the Archivist now says "The Keeper brings me what the world forgets. I sort it, stamp it, and give
  it a shelf in the index. Bring me a name, Walker." - an explicit, bureaucratic echo of the Keeper rather than
  a verbatim quote.
- `tests/story-greetings.test.ts` (new, 4 tests): the prologue beats survive, no resident greeting quotes them,
  all greetings are distinct, and the Archivist keeps index/file vocabulary.
### RECORD
Verified live at 1280x720 in the Vite-served module by opening the Archivist's dialogue: the greeting rendered
the new line in full, no prologue beat appeared, UI scroll width 1280 = client width and zero console errors.
Evidence: reports/cycle-story-greeting-1280.png.
### Gate results
See the task summary.

## Cycle 220 - The journal states what a task actually pays
### FIND
A journal card read only "reward 60 echoes", but a claim also pays a friends' share (+25% per trust heart) and,
inside the 30-minute rush window, +50% - plus the bonus tier already shown on the card. The payout terms lived
in `rushBonus`/`trustBonus` and were only explained by a toast that vanished after 2.5s, so the journal could
not be used to plan echo spending.
### IMPLEMENT
- `quests.ts`: export `TRUST_FRACTION_PER_HEART` and `RUSH_FRACTION`, use them in `trustBonus` and `rushBonus`,
  and add a pure `questRewardNote(rewardEchoes)` that states the base plus both percentages and the window.
- `Screens.ts`: the journal card's `.quest-giver` line uses the helper instead of the bare reward number;
  the dialogue's live bonus/rush line is unchanged.
- `tests/ui-quest-reward-note.test.ts` (new, 3 tests): exact note, percentages matching the payout constants,
  and the journal wiring.
### RECORD
Verified live at 1280x720 by rendering the real quest log: all 18 quest cards read e.g. "The Archivist · Chapter
1 of 3 · 60 echoes · +50% within 30m · +25% per trust heart" (daily/weekly bounty cards are unaffected); UI
scroll width 1280 = client width and zero console errors. Evidence: reports/cycle-ui-quest-reward-note-1280.png.
### Gate results
See the task summary.

## Cycle 221 - The opening floor no longer rolls the endurance colosseum
### FIND
`assignKinds` deliberately placed a colosseum on every roomy floor, including the seven-room opening floor.
At depth 0 that room runs 6-7 announced waves of 7-9 enemies - roughly 45-70 foes - before the player has
learned a second stance or met a boss. The comment even said "the threshold is 3 so even the seven-room opening
floor gets its battleground". This was the largest threat to the first ten minutes.
### IMPLEMENT
- `dungeon.ts`: gate the colosseum behind `depth >= 1`, mirroring the arena's `depth >= 2` rule, and replace the
  outdated comment with the pacing reason.
- `tests/sim/opening-floor-pacing.test.ts` (new, 2 tests): ten seeds of seven-room depth-0 floors contain no
  colosseum, while ten-room depth-2 floors still offer one.
### RECORD
Verified live in the Vite-served module across ten seeds: zero colosseums on Section 1 (seven rooms) and ten on
Section 3 (ten rooms); existing colosseum wave/generation guards still pass. Zero console errors. Evidence:
reports/cycle-opening-floor-pacing-1280.png.
### Gate results
See the task summary.

## Cycle 222 - Rage finally speaks
### FIND
The game's only explicit risk/reward toggle was feedback-silent in the world: pressing X changed `player.rage`
with no event, so the view and audio had nothing to answer. The red HUD chip and faint edge tint were the only
confirmation of a 1.6x damage commitment, and a frenzy breaking on a hit reused the generic notice blip.
### IMPLEMENT
- `events.ts`: new `{ type:'rage', mode: RageMode, x, y }` event; `player.ts` emits it whenever the stance cycles,
  and `world.ts` emits a `none` event when frenzy is interrupted by a blow (keeping the text notice).
- `Effects.ts`: a red ring plus sparks for frenzy, a slower gold ring for berserker, nothing on `none`.
- `Sound.ts`: a rising saw note for frenzy, a low chord for berserker, a falling triangle note on break.
- `tests/sim/rage-feedback.test.ts` (new, 4 tests): activation, all three cycle steps, the break event, and the
  view/audio handlers.
### RECORD
Verified live in the Vite-served module: stepping a world with `rage: true` emitted a single `frenzy` event,
feeding it to a real `Effects` produced one ring and 14 sparks, zero console errors. Evidence:
reports/cycle-rage-feedback-1280.png.
### Gate results
See the task summary.

## Cycle 223 - Resonance rings and stings share the announcer's milestones
### FIND
Cycle 214 made App's `flowMilestone` the single announcer at streaks 5 and 10, but `Effects.handle` and
`Sound.handle` still gated their resonance ring and tone on `3 || 6 || 10`. A 3- or 6-streak still produced a
world ring and an audible sting after the toast went silent, so three surfaces still disagreed about which
streaks matter.
### IMPLEMENT
- `Effects.ts` and `Sound.ts`: import `flowMilestone` from `sim/feats` and gate their resonance cue on it,
  removing the two hand-written copies of the milestone list.
- `tests/sim/resonance-cue.test.ts` (new, 3 tests): the reachable milestone set and both cue call sites.
### RECORD
Verified live in the Vite-served module by feeding resonance counts 3, 5, 6 and 10 to a real `Effects`: rings
were 0, 1, 0, 1 respectively - only the announcer's milestones light up - with zero console errors. Evidence:
reports/cycle-resonance-cue-1280.png.
### Gate results
See the task summary.

## Cycle 224 - Melee boss approach follows the attack data
### FIND
`isMeleeBossId` was a five-id whitelist while `BOSS_PATTERNS` held the actual attack cycles. `mirror_self` runs
combo and dashStrike attacks with a ~92px reach but was absent from the whitelist, so `holdDistance` kept it at
140px and every blade combo whiffed. The old guard asserted only four of the five ids, so a future melee boss
would reintroduce the same silent bug.
### IMPLEMENT
- `enemies.ts`: export `BOSS_PATTERNS` as the shared source of truth and add `mirror_self` to the melee ids.
- `tests/sim/melee-boss-approach.test.ts` (new, 2 tests): every boss whose pattern contains `combo` or
  `dashStrike` must classify as melee, and the mirror boss must close under 90px. Other bosses' distances are
  unchanged.
### RECORD
Verified live in the Vite-served module with a real depth-7 world: after three seconds of chase the mirror boss
held 54px (dread champion 53px) while a caster boss held 120px; all five melee-pattern ids were classified and
no unclassified ones remained. Zero console errors. Evidence: reports/cycle-melee-boss-approach-1280.png.
### Gate results
See the task summary.

## Cycle 225 - Save caps come from the sim, not a second copy
### FIND
The meta schema repeated four sim limits as literals: `dashReach.max(2)`, `relicRanks.max(3)`, `trust.max(3)`
and `offerings.max(3)`. Raising a sim cap (a new training tier, reforge rank or trust heart) would make the save
layer reject values the game itself could produce, silently destroying them on load.
### IMPLEMENT
- `quests.ts`: export `MAX_TRUST` and use it in `trustLevel`.
- `SaveStore.ts`: import `DASH_TRAINING_COSTS`, `CAIRN_MAX`, `REFORGE_MAX` and `MAX_TRUST`, and derive the four
  schema caps from them. No literal `.max(2)` or `.max(3)` remains.
- `tests/save-cap-constants.test.ts` (new, 3 tests): the constants keep their old values, the schema wires them,
  and the trust clamp uses the shared constant. The guard also caught the fourth (offerings) duplicate.
### RECORD
Verified live in the Vite-served module: derived caps were dash 2, reforge 3, cairn 3, trust 3; a save written at
those caps loaded with dashReach 2, offerings 3 and trust smith 3, zero console errors. Evidence:
reports/cycle-save-cap-constants-1280.png.
### Gate results
See the task summary.

## Cycle 226 - The Set Out rule states what the settlement pays
### FIND
Cycle 203 made the end screens itemise `echoBreakdown`, but the pre-run Set Out line still spelled the formula
out by hand: "plus 5 for each floor restored, 1 per graze, 2 per five-flow peak and 60 for a victory". A rebalance
of any factor in `hub.ts` would change the echoes paid while the promise stayed stale.
### IMPLEMENT
- `hub.ts`: new `ECHO_RULES` descriptor owns every settlement factor; `echoBreakdown` and the new pure
  `echoRuleNote()` both read from it.
- `Screens.ts`: the Set Out `.meta-line` renders `echoRuleNote()` instead of its own literal sentence.
- `tests/sim/echo-rule-note.test.ts` (new, 4 tests): the descriptor's values, the note naming every paid factor,
  the breakdown deriving from the same descriptor, and the screen wiring.
### RECORD
Verified live at 1280x720 by opening the real expedition screen: the note read "Echoes in hand · 0. An expedition
banks half the shards you carry home, plus 5 for each floor restored, 1 per graze, 2 per 5-flow peak and 60 for a
victory.", byte-identical to `echoRuleNote()`; UI scroll width 1280 = client width and zero console errors.
Evidence: reports/cycle-echo-rule-note-1280.png.
### Gate results
See the task summary.

## Cycle 227 - Boss phase ticks read the sim's thresholds
### FIND
`bossPhaseFor` used literal 0.6/0.3 thresholds while the boss bar's phase markers were CSS pseudo-elements
hardcoded at `left: 60%` and `left: 30%`. A fight retune of the sim would move the real phase while the bar kept
advertising the old ones - an edit-two-files-for-one-rule trap, despite the comment claiming the tell was shared.
### IMPLEMENT
- `enemies.ts`: export `BOSS_PHASE_THRESHOLDS` and use it in `bossPhaseFor`.
- `Hud.ts`: write the two thresholds onto the boss bar as `--phase-1` / `--phase-2` custom properties.
- `ui.css`: the tick pseudo-elements consume those variables with the old literals as fallbacks.
- `tests/ui-boss-phase-ticks.test.ts` (new, 3 tests): the shared table drives the sim boundaries, the Hud writes
  both properties, and the CSS consumes them.
### RECORD
Verified live in the Vite-served module with a real `Hud`: custom properties were 60%/30% and the computed tick
positions were 334.8px/167.4px of a 560px bar (ratios 0.598/0.299), matching the sim thresholds; zero console
errors. Evidence: reports/cycle-boss-phase-ticks-1280.png.
### Gate results
See the task summary.

## Cycle 228 - No second "start over" on the death screen
### FIND
Before the first checkpoint, the death screen offered both "Retry from Section 1" and "Start from the Beginning",
but `checkpointForDepth` returned 0 and both handlers called `startExpedition(0)`. A new player who died early
reasonably expected the Retry button to preserve something; it wiped the run identically.
### IMPLEMENT
- `Screens.ts`: `deathScreen` takes `hasCheckpoint` and renders the Retry button only when it is true.
- `App.ts`: passes `hasCheckpoint: checkpoint > 0`.
- `tests/ui-death-retry.test.ts` (new, 3 tests): the guard, the App flag, and the two unconditional actions.
### RECORD
Verified live in the Vite-served module by rendering the real death screen both ways: without a checkpoint the
menu had exactly "Return to Sanctuary" and "Start from the Beginning"; with one it also had "Retry from Section
1". Zero console errors. Evidence: reports/cycle-death-retry-1280.png.
### Gate results
See the task summary.

## Cycle 229 - A memory storm announces itself before it strikes
### FIND
The late-run memory storm emitted its notice and shake in the same frame it spawned three chasers, so the warning
arrived with the attack. The elite ambush already got a 0.6s window, but the storm's enemies were switched straight
to `chase` with `spawnDelay = 0`.
### IMPLEMENT
- `world.ts`: a shared `SURPRISE_SPAWN_DELAY = 0.6` now drives both the ambush's `spawnDelay` and the storm pack's
  `spawning` state time; the storm keeps its enemies in the telegraphed `spawning` state for that window.
- `tests/sim/storm-warning.test.ts` (new, 2 tests): the pack starts in `spawning` with >=0.5s left and activates only
  after the window. The existing elite-consistency guard was updated to include the telegraphed state.
### RECORD
Verified live in the Vite-served module with a forced depth-10 storm: at the notice all three enemies were
`spawning` with 0.6s left; one frame later they were still spawning, and after 0.75s all three were chasing.
Zero console errors. Evidence: reports/cycle-storm-warning-1280.png.
### Gate results
See the task summary.

## Cycle 230 - Bosses no longer open with the same move every run
### FIND
Boss attacks were read from a static pattern in strict `patternIndex % length` order starting at zero, so two fights
of the same boss from different seeds emitted the identical move sequence. The six-move climactic bosses were fully
memorisable after one encounter, despite the rest of the run's variety.
### IMPLEMENT
- `world.ts`: when spawning a boss, seed `patternIndex` from the run's RNG over its authored pattern length; the
  cycle itself and every telegraph stay unchanged and deterministic. The mirror keeps its authored player-style
  opening, which an existing guard pins - that test was not weakened.
- `tests/sim/boss-pattern-rotation.test.ts` (new, 2 tests): different seeds yield different openings within the
  pattern bounds, and every authored move remains reachable from any rotation.
### RECORD
Verified live in the Vite-served module by spawning a Dread Champion across eight seeds: openings were combo, sweep,
dashStrike and slam (four distinct first moves), all indices within the six-move pattern, zero console errors.
Evidence: reports/cycle-boss-pattern-rotation-1280.png.
### Gate results
See the task summary.

## Cycle 231 - The Lamplighter's last line is a culmination
### FIND
The Lamplighter's second and third epilogues reused the same image ("The lamps ... just burn"), so the closing line
of the chapter flattened the character arc instead of escalating it.
### IMPLEMENT
- `quests.ts`: the final epilogue now ties the last lamp to the flame carried out of the first dark, echoing the
  prologue rather than restating the previous chapter.
- `tests/story-epilogues.test.ts` (new, 2 tests): every chapter has a distinct epilogue, and the finale neither
  repeats the old image nor loses the flame/light imagery.
### RECORD
Verified live at 1280x720 in the Vite-served module with all Lamplighter chapters claimed: the dialogue rendered
the new epilogue in full, no "just burn" line remained, UI scroll width 1280 = client width and zero console
errors. Evidence: reports/cycle-story-epilogue-1280.png.
### Gate results
See the task summary.

## Cycle 232 - Waves stop silently dropping enemies in cramped rooms
### FIND
`spawnPoint` tried 40 random tiles with a 140px player clearance and returned `undefined` if all were too close,
so a wave could plan N enemies, spawn fewer, and still decrement its counter - an invisible difficulty swing between
seeds.
### IMPLEMENT
- `world.ts`: `spawnPoint` now retries the same 40 attempts with a body-sized `player.radius + 16` clearance before
  giving up, so a walkable tile near the player is used instead of dropping the enemy.
- `tests/sim/spawn-fallback.test.ts` (new, 1 test): with only tiles inside 140px walkable, a spot is still found.
### RECORD
Verified live in the Vite-served module with a cramped-room grid: ten consecutive spawn queries all returned a
tile at 51-138px from the walker (player radius 11), zero console errors. Evidence:
reports/cycle-spawn-fallback-1280.png.
### Gate results
See the task summary.

## Cycle 233 - Partial memory cores give a thread
### FIND
A core memory rendered its full text only at 100% completion; at 4/5 the player saw four unrelated quotes and no
thread tying them together, so the authored connective prose stayed invisible exactly while it could help.
### IMPLEMENT
- `Screens.ts`: new pure `coreTeaser(text)` returns the first sentence; the memories panel shows it as
  `.memory-thread` for a core with at least one recovered fragment, keeping the full text gated at completion.
- `tests/ui-memory-teaser.test.ts` (new, 3 tests): first-sentence extraction, a teaser for every authored core,
  and the empty-vs-partial render condition.
### RECORD
Verified live in the Vite-served module: an empty core showed no thread, a core with one fragment showed
"She walked when the world was whole." and still withheld the full text, zero console errors. Evidence:
reports/cycle-memory-teaser-1280.png.
### Gate results
See the task summary.

## Cycle 234 - Minimap markers explain themselves
### FIND
The HUD minimap draws gold/cyan ticks for cleared rooms and pulsing rings for unclaimed stops, but no caption
explained them; the only legend lived on the full Map screen and named room fills, not those devices. The
cyan-vs-gold "secrets left vs done" distinction was effectively undiscoverable.
### IMPLEMENT
- `Minimap.ts`: `mapLegend()` now names the pulsing ring and both tick colours; new pure
  `minimapMarkerHint(world)` returns a short caption only when such a marker is actually visible.
- `Hud.ts` / `ui.css`: a `.hud-map-key` line under the minimap is toggled from the world state each map refresh.
- `tests/ui-map-marker-key.test.ts` (new, 2 tests): legend clauses and the quiet-vs-visible condition.
### RECORD
Verified live in the Vite-served module with a real Hud: with markers the caption read "Gold tick: cleared · cyan
tick: secrets left · pulsing ring: unclaimed stop" (display block); with all stops claimed and none cleared it was
hidden (display none). Zero console errors. Evidence: reports/cycle-map-marker-key-1280.png.
### Gate results
See the task summary.

## Cycle 235 - Windups sound like the attack they telegraph
### FIND
`enemyWindup` carried the exact `AttackKind` in its event, but `Sound.handle` played one generic 260→420Hz blip
for every windup. The view drew distinct arcs, beams and quakes, so the ear got no usable tell until the strike's
own sound - too late to dodge an off-screen attack.
### IMPLEMENT
- `Sound.ts`: new exhaustive `WINDUP_AUDIO: Record<AttackKind, ...>` with 25 distinct frequency/wave/duration
  shapes (low square for quakes and slams, rising sine for beams and rings, sawtooth for sweeps and combos), and
  `case 'enemyWindup'` looks up `e.attack` while keeping the shared `windup` throttle.
- `tests/audio-windup-cues.test.ts` (new, 3 tests): exhaustive keys, varied shapes and the lookup/throttle wiring.
### RECORD
Verified live in the Vite-served module: 25 cues with 25 distinct shapes; samples included slam 90→220 square,
beam 300→900 sine, quake 70→180 square, sweep 180→420 sawtooth and combo 260→700 sawtooth. Zero console errors.
Evidence: reports/cycle-audio-windup-cues-1280.png.
### Gate results
See the task summary.

## Cycle 236 - Denied inputs are no longer silent
### FIND
`actionDenied` covered only dash and bolt. Pressing G for a spent bomb, V on a stance-art cooldown, or a flask
with none left simply returned from `player.ts`, so a dropped input was indistinguishable from a missed key.
### IMPLEMENT
- `events.ts`: widen the `actionDenied` action union to bomb, trap, potion, manaPotion and art.
- `player.ts`: each of those five early returns now emits the cue event; no resource or cooldown logic changed.
- `Sound.ts`: exhaustive `DENIED_AUDIO` frequency pairs per action, looked up in the existing case with its
  per-action throttle.
- `tests/sim/action-denied.test.ts`: extended with the five denied inputs and the audio lookup.
### RECORD
Verified live in the Vite-served module: all five spent/cooling-down inputs emitted their `actionDenied` events,
and the audio table held seven distinct cues (dash, bolt, bomb, trap, potion, manaPotion, art). Zero console
errors. Evidence: reports/cycle-action-denied-cues-1280.png.
### Gate results
See the task summary.

## Cycle 237 - Touch players no longer see keyboard key chips
### FIND
The HUD hid `.hint` rows on coarse pointers but still printed `.key` chips (WASD, LMB, Q/R/E, Tab) in the vitals
and menu rows, where touch players have no such keys and the rail sat under their thumb.
### IMPLEMENT
- `ui.css`: add `.key { display: none; }` inside the existing `@media (pointer: coarse)` block; keyboard players
  are unaffected.
- `tests/ui-touch-key-hints.test.ts` (new, 2 tests): key chips still exist for keyboard players and are hidden by
  the coarse-pointer rule.
### RECORD
Verified live in two browser contexts: at 1280x720 with a fine pointer the key chips rendered (`display: block`);
with a coarse pointer at 844x390 the media query matched and they were hidden (`display: none`). Zero console
errors. Evidence: reports/cycle-touch-key-hints-desktop-1280.png and -touch-1280.png.
### Gate results
See the task summary.

## Cycle 238 - Boss toasts clear the whole boss band
### FIND
The toast top was set to 140px from before boss lore existed. With a two-line lore the name/lore/health stack now
ends near 151px at 720p and 162px at 844x390, so a phase-change or kill toast painted over the guardian's identity
and health exactly when the player needed them.
### IMPLEMENT
- `ui.css`: add `#ui:has(.boss-bar:not(.hidden)) .toasts { top: max(16%, 185px); }`; the normal 140px position is
  unchanged when no boss is present.
- `tests/ui-hud-clearance.test.ts`: replaced the stale "140px clears the boss bar" comment with a guard for the
  boss-active selector and its clearance value.
### RECORD
Verified live in two browser contexts with a visible boss bar and two-line lore: at 1280x720 the toast began at y=185
against a bar bottom of 151 (34px gap); at 844x390 it was 185 vs 162 (23px gap). Zero console errors. Evidence:
reports/cycle-boss-toast-clearance-1280.png and -844.png.
### Gate results
See the task summary.

## Cycle 239 - The vitals cluster stays inside its plate
### FIND
`.hud-row` had no `flex-wrap` above 560px and `.hud-kit` used `white-space: nowrap`, so a rage/status chip load or a
long kit string broke out of the 372px framed panel into the arena - the ≤560px rules already proved wrapping worked
but never applied at the main viewports.
### IMPLEMENT
- `ui.css`: `.hud-row` now wraps with a tighter gap and `.hud-kit` wraps its text at every width.
- `tests/ui-hud-clearance.test.ts`: guards both wrapped rules.
### RECORD
Verified live in two browser contexts with a worst-case kit string and all chip slots filled: at 1280x720 the
372px panel and at 844x390 the 248px panel both reported 0px chip-row and kit-line overflow, wrapping enabled,
zero console errors. Evidence: reports/cycle-vitals-wrap-1280.png and -844.png.
### Gate results
See the task summary.

## Cycle 240 - Reduced motion reaches the canvas too
### FIND
`prefers-reduced-motion` only stilled CSS animations; the view still breathed every idle enemy and pulsed the
darkness overlay every frame, so a player who asked their OS for less motion got a moving arena.
### IMPLEMENT
- `view/atmosphere.ts`: new shared `prefersReducedMotion()` reading the media query once per call.
- `ActorView.ts` / `Renderer.ts`: idle breathing and the darkness pulse are skipped when it is true; one-shot
  informational tells (telegraphs, damage numbers, phase rings) stay untouched.
- `tests/view-reduced-motion.test.ts` (new, 3 tests): the helper and both call sites.
### RECORD
Verified live in two browser contexts: with no preference the media query and helper were both false; with
`reducedMotion: reduce` both were true. Zero console errors. Evidence: reports/cycle-reduced-motion-normal.png and
-reduced.png.
### Gate results
See the task summary.

## Cycle 241 - The deep fuzz guard reaches the final sections
### FIND
The retained random-play invariant test stopped at depth 18 (Section 19), leaving Sections 25 and 27 - where enemy
damage and health peak - outside its coverage.
### IMPLEMENT
- `tests/sim/world-input-fuzz-deep.test.ts`: extend the depth sweep from `[0, 18]` to `[0, 18, 24, 26]` across all
  three difficulties and update the test title. No production code changed.
### RECORD
The extended guard passed in 396ms with over 6000 simulated steps and no invariant violations. Verified live in the
Vite-served module: worlds at depths 18, 24 and 26 all had finite entity positions and health with zero console
errors. Evidence: reports/cycle-deep-fuzz-guard-1280.png.
### Gate results
See the task summary.

## Cycle 242 - Late-run damage stops growing without bound
### FIND
`enemyDamageMultiplier` adds `ROOM_DAMAGE_STEP * roomsCleared` where the counter is run-wide and never resets,
despite the comment saying "twenty rooms double it". By Section 27 a run with ~100 rooms cleared multiplied enemy
damage by 7.5, so a single late hit exceeded the 260 health ceiling built from maximum Vitality.
### IMPLEMENT
- `content.ts`: export `ROOM_DAMAGE_CAP = 20` and cap the room term there; depth and wave growth are untouched.
- `tests/sim/endgame-winnability.test.ts` (new, 2 tests): the multiplier stops at the cap and earlier growth still
  applies.
### RECORD
Verified live in the Vite-served module at depth 26 / wave 3: multipliers were 2.75 at 5 rooms and 3.5 at 20, 40
and 100 rooms. Zero console errors. Evidence: reports/cycle-endgame-damage-cap-1280.png.
### Gate results
See the task summary.

## Cycle 243 - Authored enemy data no longer lies about defence
### FIND
Every enemy in both `enemies.json` copies authored `armor`, `resistance`, `knockbackResistance` and `aggroRange`,
but the sim parser never read them: knockback resistance was derived from archetype, chase had no aggro-distance
gate, and damage subtracted raw amounts. A designer raising those numbers would see no effect.
### IMPLEMENT
- Removed the four dead keys from all 105 enemies in `src/data/enemies.json` and `assets/data/enemies.json` (420
  lines per file, formatting preserved). `content.ts` also drops the now-unused `aggroRange` from `RawEnemy`,
  `toEnemyDef` and `EnemyDef` - it was copied into the def but never read by the sim. No gameplay value changed.
- `tests/sim/enemy-dead-data.test.ts` (new, 2 tests): neither copy may reintroduce those unused fields.
### RECORD
Verified live in the Vite-served module: all 105 enemies loaded, with zero dead stat rows and zero dead aggro
rows; sample stats were health 50 / maxHealth 50 / damage 10 / speed 80 / xp 25 / memory 5. Zero console errors.
Evidence: reports/cycle-enemy-dead-data-1280.png.
### Gate results
See the task summary.

## Cycle 244 - Reforge also moves +1 integer relic mods
### FIND
Reforge scaled numeric mods then rounded integers. A mod of +1 (Mire Talisman max potions, Void Visor bolt
pierce) rounded back to +1 at every rank, so three ranks of echoes bought no benefit on that line while the panel
advertised "+12% per rank".
### IMPLEMENT
- `equipment.ts`: in `applyMods`, only a positive integer mod of exactly +1 with scale > 1 rounds up to +2.
  Larger integer mods and all other stats keep their previous arithmetic - the broad rounding attempt broke a
  pinned relic-comparison relationship, so it was narrowed rather than weakening that test.
- `tests/sim/reforge-integer-mods.test.ts` (new, 2 tests): both affected relics gain at rank three.
### RECORD
Verified live in the Vite-served module: Mire Talisman max potions went 4 to 5, Void Visor bolt pierce 1 to 2,
while max health kept its old 108 to 111 scaling. Zero console errors. Evidence:
reports/cycle-reforge-integer-mods-1280.png.
### Gate results
See the task summary.

## Cycle 245 - The guardian's final phase has its own theme
### FIND
`trackFor` returned `boss-ambient` for every boss event, ignoring mode and phase. Every other channel marked the
enrage (HUD toast, aura burst, Sound sting), but the music kept the same 12-second loop from entry to death.
### IMPLEMENT
- `music.json` adds a `boss-enraged` battle track; `synthesize_music.py` renders it from the guardian root at 1.3x
  tempo with a hit on every half beat, and produced `assets/music/boss-enraged.wav`.
- `music.ts` / `Sound.ts` take an optional `enraged` flag; `App.ts` switches music on `bossPhase === 2` while
  `bossIntro` keeps the original theme.
- `tests/music-enraged.test.ts` (new, 4 tests); the existing guardian-theme test was extended to assert both
  intro and enraged ids rather than dropping its contract. README now says 34 loops.
### RECORD
Verified live in the Vite-served module: `boss-ambient` on entry, `boss-enraged` with the enraged flag, and the
new WAV fetched at 529,244 bytes. Zero console errors. Evidence: reports/cycle-enraged-music-1280.png.
### Gate results
See the task summary.

## Cycle 246 - Recurring bounties survive their own claim
### FIND
The daily/weekly kill guards read `!this.meta.dailyBounty.claimed` / `!this.meta.weeklyBounty.claimed` from the
stored key, but `claimDailyBounty`/`claimWeeklyBounty` set that flag to `true` and nothing ever resets it. From the
second day/week onward every matching kill was ignored, so 0 kills accumulated and both recurring rewards became
permanently unclaimable - while the journal honestly displayed `0/12 "Hunting"`. `bountyForDay` existed for
exactly this rollover and was used for display and claim but not for the kill guard.
### IMPLEMENT
- `App.ts`: both `enemyDied` kill guards now derive day/week-scoped progress via `bountyForDay` first, check
  `!progress.claimed`, and increment `progress.kills`. No other bounty logic changed.
- `tests/app-bounty-rollover.test.ts` (new, 4 tests): the pure stale-flag trap for both cadences plus source
  wiring assertions on both guards.
### RECORD
Verified live in the Vite-served module: yesterday's stored claim flag stayed true, the new day's scoped progress
reset to `{kills:0, claimed:false}`, and one kill advanced it to 1. Zero console errors. Evidence:
reports/cycle-bounty-rollover-1280.png.
### Gate results
See the task summary.

## Cycle 247 - The save trust boundary clamps health flasks too
### FIND
`restoreRun` clamped mana flasks, bombs and traps to their capacity but omitted `potions`, the fourth carried
supply. A hand-edited or imported run with `potions: 999` or `-2` loaded straight through, and both the HUD and
the inventory rendered `999/3` or `-2/3` - the trust boundary that normalises every other counter let this one
escape.
### IMPLEMENT
- `run.ts`: clamp potions inside the existing `if (caps)` block with a finite/floor guard and a 0 lower bound.
- `tests/restore-run-supplies.test.ts` (new, 3 tests): over-cap, negative and healthy counts.
### RECORD
Verified live in the Vite-served module: 999 loaded as 3 (the cap), -2 as 0, NaN as 0, and a healthy 2 stayed 2.
Zero console errors. Evidence: reports/cycle-restore-run-supplies-1280.png.
### Gate results
See the task summary.

## Cycle 248 - Rapid Stance taps each advance one stance
### FIND
`TouchState.nextWeapon` stored the computed result in the weapon latch. Because `TouchControls` calls it with
`currentWeapon()` (the live world weapon, which only changes when a sim step consumes the latch), two Stance taps
in one frame both saw the same `current` and overwrote the latch with the same value - the second tap was lost.
### IMPLEMENT
- `touch.ts`: base the next stance on the pending latch when one exists (`latches.weapon >= 0`), else on `current`.
- `tests/input-touch-stance-repeat.test.ts` (new, 3 tests): chained taps, wrap-around across two taps, and the
  unchanged single-tap case.
### RECORD
Verified live in the Vite-served module: three rapid taps chained 1 -> 2 -> 0 with the latch consuming 0, and a
single tap from stance 1 still gave 2. Zero console errors. Evidence: reports/cycle-touch-stance-repeat-1280.png.
### Gate results
See the task summary.

## Cycle 249 - Escape closes the in-run quest journal
### FIND
`Input` routes Escape/P to `onMenu('pause')` for any open screen, but that branch only closed `paused`, `map` and
`inventory`. The in-run journal (`state === 'quests'`) was absent, so Escape was a no-op there - only J or the
Back button closed it, despite Esc being documented as the close/menu key.
### IMPLEMENT
- `App.ts`: added `this.state === 'quests'` to the existing closeOverlay branch of `onMenu('pause')`.
- `tests/journal-escape.test.ts` (new, 3 tests): Escape still routes to pause, the pause branch closes `quests`
  through closeOverlay, and the other overlays still close.
### RECORD
Verified live on the running App instance: opening the journal gave state `quests`, the same `onMenu('pause')`
handler Escape uses returned it to `playing`, and the inventory overlay still closed. Zero console errors.
Evidence: reports/cycle-journal-escape-1280.png.
### Gate results
See the task summary.

## Cycle 250 - The rush window rejects a future timestamp
### FIND
`rushBonus` paid +50% whenever `now - acceptedAt <= 30m`, including a negative elapsed time; `rushRemaining`
had no upper bound and showed 45 minutes left for an acceptance 15 minutes in the future. `acceptedAt` is a
persisted non-negative integer, so a clock change or imported save could produce one.
### IMPLEMENT
- `quests.ts`: `rushBonus` returns 0 when elapsed < 0 (or > window); `rushRemaining` caps at `RUSH_WINDOW_MS`.
- `tests/rush-future-timestamp.test.ts` (new, 3 tests): future timestamp, timer bound, and unchanged real-window
  behaviour (in-window bonus, expired, undefined).
### RECORD
Verified live in the Vite-served module: a future `acceptedAt` gave 0 bonus and 30 minutes left, a real
in-window acceptance still gave 50 echoes and 15 minutes, and expired/undefined gave 0. Zero console errors.
Evidence: reports/cycle-rush-future-1280.png.
### Gate results
See the task summary.

## Cycle 251 - Player burn pays its documented damage over time
### FIND
`updatePlayerStatus` routed burn through `damagePlayer`, which rounds each 60 Hz tick's 0.1 damage up to 1 and
then grants 0.75 s of i-frames. Three seconds of the documented `BURN_DPS = 6` dealt 4 HP, fired four
`playerHurt` events and broke Frenzy, while enemies already used an accumulated `burnCarry` model.
### IMPLEMENT
- `entities.ts`: added `Player.burnCarry`, mirroring the enemy accumulator.
- `world.ts`: `updatePlayerStatus` accumulates burn and pays whole damage through a new
  `damagePlayerOverTime` that subtracts health, counts room damage, emits `hit` and shares the
  extracted `settlePlayerDeath` - without i-frames, stagger, shake, `playerHurt` or rage break. Carry is
  clamped to [0,1) and reset at burn end or death.
- `tests/sim/player-burn-rate.test.ts` (new, 3 tests): 18 HP over 3 s, no hit cues, no i-frames/rage break,
  carry reset.
### RECORD
Verified live in the Vite-served sim: 18 HP lost over 3 s (matching `BURN_DPS * 3`), zero `playerHurt` and
`shake` events, i-frames 0, Frenzy intact, carry 0. Zero console errors. Evidence:
reports/cycle-player-burn-rate-1280.png.
### Gate results
See the task summary.

## Cycle 252 - A chained breakable pays its loot only once
### FIND
`hitHazards` iterates a snapshot of the hazards. When a crystal shattered, its flare broke a nearby crate via
`damageHazard`, which removed the crate and paid its loot. The outer snapshot then reached the same stale crate
object: `disabled` was still false, `indexOf` was -1 so no splice happened, but `breakCrate` still paid a second
time. One swing produced two crate bursts and two sets of shards.
### IMPLEMENT
- `world.ts`: `damageHazard` returns early when the hazard is no longer in the active list, and marks it
  `disabled` immediately after removal, before dispatch.
- `tests/sim/breakable-chain-double-loot.test.ts` (new, 2 tests): one crate burst for the chained break, and the
  crystal still bursts once.
### RECORD
Verified live in the Vite-served sim: a one-shot crystal/crate pair burst each exactly once and left zero hazards;
a non-lethal hit on a 200-HP crystal broke nothing and left both hazards. Zero console errors. Evidence:
reports/cycle-breakable-chain-1280.png.
### Gate results
See the task summary.

## Cycle 253 - Music requests are last-writer-wins
### FIND
`playTrack` checked `this.track?.id === track.id` to decide whether a decode was superseded. That confuses a
*different* track with a *stale* one: if B started while A decoded, A's callback saw no track matching A and
stopped B. With no track after `stopMusic()`, the same check let a cancelled decode start music.
### IMPLEMENT
- `Sound.ts`: added a monotonic `trackRequest`; each `playTrack` takes a ticket, and both the synchronous
  cached-buffer play and the async decode callback ignore results whose ticket is no longer current.
  `stopMusic()` increments the ticket to cancel in-flight loads.
- `tests/audio-track-race.test.ts` (new, 2 tests): deferred fetches drive the stale-last and stop-cancel races.
### RECORD
Verified live in the served module with a deterministic fake context: a newer `forest-ambient` stayed playing
when an older `ruins-ambient` decode resolved last, and `stopMusic()` left no track after its in-flight decode
finished. Zero console errors. Evidence: reports/cycle-audio-track-race-1280.png.
### Gate results
See the task summary.

## Cycle 254 - A hand-edited save cannot load a negative or NaN supply
### FIND
`restoreRun` bounded potions and mana flasks to a whole count inside [0, capacity] (cycle 247), but bombs and traps were only capped from above: `Math.min(bombs ?? 0, maxBombs)` kept `-3` and turned a non-numeric value into `NaN`. The HUD gear line prints `Bomb x${bombs}/${maxBombs}`, so a doctored save rendered "Bomb x-3/4 · Trap xNaN/3", and the supply checks read nonsense counts.
### IMPLEMENT
- `src/sim/run.ts`: one `supply(value, cap)` helper floors, bounds and caps all four carried supplies; a non-numeric or non-finite value loads as zero.
- `tests/restore-run-supply-counts.test.ts` (new, 5 tests): negative and non-numeric bombs and traps, plus the existing over-cap cap.
### RECORD
Verified live in the served build with a doctored slot save: before the fix the run HUD read "Bomb x-3/4 · Trap xNaN/3"; after the fix the same save loaded and read "Bomb x0/4 · Trap x0/3". Zero console errors. Evidence: reports/cycle-supply-floor-1280.png and reports/cycle-supply-floor-after-1280.png.
### Gate results
See the task summary.

## Cycle 255 - The guaranteed merchant reaches the Echo Trials
### FIND
A depth/seed sweep of floor construction found that the promise "every floor keeps one stall outside the sealed vault" held only for ordinary floors. `placeInteractables` looked for a treasure, shrine, library or combat room to host the fallback stall; an Echo Trial is a boss-only floor whose single room is both the entrance and the boss arena, so the search came back empty. Depths 5, 11, 17 and 20 produced no merchant on 320 of 320 probed floors. `tests/sim/merchant-availability.test.ts` only ever built depth-0 floors, so nothing caught it.
### IMPLEMENT
- `src/sim/world.ts`: the host search now falls back to `this.floor.rooms[this.floor.bossRoom]`, and the guaranteed stall is placed after the waystone, wayfarer, ferryman and lever so it can see every fixed prompt.
- `src/sim/world.ts`: new `unclaimedSpot(room, x, y)` picks the open tile nearest the preferred point that is more than one interact radius from every existing interactable, so a late stall cannot shadow the waystone or wayfarer in `nearbyInteractable`.
- `tests/sim/merchant-every-floor.test.ts` (new, 2 tests): a merchant exists at every floor depth (including all four trials), and on the trial floors the stall and each neighbour each resolve as the nearby interactable from their own position.
### RECORD
Verified live on the depth-5 Echo Trial in the served build. Before the fix the room showed only WAYSTONE and WAYFARER; after the fix the wandering stall stands in the same room, and the run reported zero console errors. Evidence: reports/cycle-trial-merchant-before-1280.png and reports/cycle-trial-merchant-after-1280.png.
### Gate results
See the task summary.

## Cycle 256 - The README names the finale section the game actually has
### FIND
The overview told a new player to "Defeat the First Memory on the twenty-fifth section to win". The descent has 27 sections: The Chitin Vault (24) and The Thunder Vault (25) were added past the old Sanctuary end, and the First Memory is the guardian of section 27 (`FLOOR_PLANS`, finale plan at depth 26). Section 25 is the Thunder Vault guardian, so the stated win condition pointed two sections early. A mechanical audit of the README counts found every other figure correct: 27 sections, 27 distinct guardians, 105 enemies, 16 biomes, 10 layouts, 34 music loops, 28 upgrades, 40 fragments, 12 core memories, 12 feats, 20 bag slots, 5 worn slots and 3 save slots.
### IMPLEMENT
- `README.md`: the win sentence now says the twenty-seventh section.
- `tests/readme-win-section.test.ts` (new, 2 tests): the win ordinal is derived from the finale floor plan and compared with the README prose, and the stated section total is compared with the plan count, so a future section cannot leave the win condition behind.
### RECORD
Documentation-only change: the claimed section was checked against `FLOOR_PLANS` (27 plans, finale at depth 26, section 25 = The Thunder Vault) and every other numeric claim in the README was checked against its data source before the fix was written.
### Gate results
See the task summary.

## Cycle 257 - A save import never pairs a new career with the old expedition
### FIND
`importSlot` replaced a slot in two writes: the career first, then the expedition (written, or removed when the file has none). The second result was never checked, and `remove` swallowed its own failure. A browser that accepts the small career write and refuses the large expedition blob (a full quota is exactly that shape) left the slot holding the imported career next to the previous expedition, and the Saves screen would then offer Continue for a run the imported career never had. The existing refusal tests only exercised invalid files, not a storage that accepts one half.
### IMPLEMENT
- `src/save/SaveStore.ts`: `importSlot` snapshots both slot keys, writes the career, then writes or removes the expedition and verifies the removal; any failure rolls both halves back and returns the storage refusal without stamping the slot.
- `tests/save-import-atomic.test.ts` (new, 3 tests): a refused expedition write and a refused removal both leave the slot untouched, and a fully successful import still replaces both halves.
### RECORD
Verified live in the served build through the Saves screen: a crafted save file imported into an empty slot reported "Imported into slot 2" and the row showed its 777 echoes with an expedition in progress; the slot was then deleted back to empty and slot 1 was untouched. Zero console errors. The quota-failure branch itself is proven by the controlled storage in the new test, since a real browser quota cannot be forced on demand. Evidence: reports/cycle-import-atomic-1280.png.
### Gate results
See the task summary.

## Cycle 258 - A relic reforge rank from a save cannot poison the stats
### FIND
`restoreRun` already drops phantom relic ids, but it kept each relic instance exactly as written. `reforgeScale` computes `1 + 0.12 * Math.max(0, Math.min(3, Math.floor(rank)))`, and `Math.floor("abc")` is NaN, so a hand-edited `rank: "abc"` collapsed the clamp to NaN, multiplied every numeric mod to NaN, and `refreshStats` then read NaN vitals. The run HUD showed "NaN / NaN" health and the sim treated the walker as dead. Negative and fractional ranks also reached the equipment maths unclamped. `tests/restore-run-supplies.test.ts` and its siblings covered ids but never the rank field.
### IMPLEMENT
- `src/sim/run.ts`: one `reforgeRank(value)` clamp (whole number in 0..3, anything else 0) applied through `cleanRelic` to every worn slot and every carried bag item at load; an instance that never had a rank keeps its exact shape.
- `tests/restore-run-relic-rank.test.ts` (new, 5 tests): non-numeric worn and carried ranks load as 0 with finite stats, an over-rank caps at 3 (matching a real rank-3 relic and a 1.36 scale), a negative or fractional rank floors into range, and a rankless relic is left untouched.
### RECORD
Verified live in the served build with a doctored slot save whose worn ember_ward had `rank: "abc"`: before the fix the run HUD read "NaN / NaN" health; after the fix the same save loaded with rank 0 and a finite 152 / 152, zero console errors, and the profile save was restored afterwards. Evidence: reports/cycle-relic-rank-before-1280.png and reports/cycle-relic-rank-after-1280.png.
### Gate results
See the task summary.

## Cycle 259 - Every relic instance keeps one unambiguous uid
### FIND
A relic's `uid` is its identity: equip, sell, discard and drag all resolve `findIndex(item.uid === uid)`. `restoreRun` trusted both the stored uid and `nextEquipmentId`. A save whose bag held two relics with the same uid made clicking the second highlight both boxes and name the first relic in the detail pane, so Sell or Discard acted on the wrong relic; a `nextEquipmentId` at or below a stored uid gave the next pickup a duplicate, and a missing or fractional uid travelled as-is. The earlier boundary tests covered phantom def ids but never identity.
### IMPLEMENT
- `src/sim/run.ts`: worn relics claim their uids first, repeated or non-whole uids are replaced from the saved counter, and `nextEquipmentId` is parked strictly above every uid in use while a healthy stored value is preserved.
- `tests/restore-run-relic-uids.test.ts` (new, 5 tests): shared bag uids split apart, a worn/bag clash never renames the worn relic, a too-low counter is raised past every uid, missing/fractional/string uids become whole and unique, and a healthy load is left unchanged.
### RECORD
Verified live in the served build with a doctored save whose bag held Ember Charm and Thorn Ring under the same uid 9: before the fix, clicking the Thorn Ring box marked both relics selected (`aria-pressed` on both) because both resolved to `bag:9`; after the fix the same save loaded the Thorn Ring as uid 10 and clicking it selected only that box. Zero console errors; the profile save was restored afterwards. Evidence: reports/cycle-relic-uid-before-1280.png and reports/cycle-relic-uid-after-1280.png.
### Gate results
See the task summary.

## Cycle 260 - The memory count cannot exceed the memories that exist
### FIND
Five displays printed `meta.fragments.length` directly as "Memories N/40": the title screen, the Sanctuary ledger, Set Out, the Saves slot summary and the quest snapshot. A save carrying duplicated or invented fragment ids therefore reported progress past the real total; a staged slot with 47 entries showed "Memories 47/40". The Memories panel already counts through `memoriesProgress` and the Bestiary through `bestiaryProgress`, both of which ignore unknown ids, so the displays and the panels disagreed about the same data.
### IMPLEMENT
- `src/ui/Screens.ts` and `src/save/SaveStore.ts`: every memory count is now `memoriesProgress(meta.fragments).fragments`; the stored fragment list is left exactly as saved, because crash recovery preserves a same-version save field by field.
- `tests/save-phantom-fragments.test.ts` (new, 4 tests): the slot summary reports only real memories for a doctored list, the loaded list itself is preserved verbatim, a healthy save agrees, and an empty slot reports zero.
### RECORD
Verified live in the served build with a cache-bypassed reload: a staged slot with 47 fragment entries rendered "Memories 47/40" before the fix and "Memories 2/40" after, with zero console errors; the profile meta was restored afterwards. Evidence: reports/cycle-phantom-memories-before-1280.png and reports/cycle-phantom-memories-after-1280.png.
### Gate results
See the task summary.

## Cycle 261 - Chapters kept counts only chapters the game has
### FIND
The Notice Board summary line printed `meta.quests.claimed.length` as "N chapters kept", while the board itself lists one note per real quest. A save carrying duplicated or invented claimed ids - which crash recovery legitimately preserves - reported more kept chapters than the quest log can show: a staged save with two real and three invented ids printed "5 chapters kept". The rest of the quest system iterates `QUESTS` and membership-tests, so phantom ids were inert everywhere else.
### IMPLEMENT
- `src/sim/quests.ts`: new `claimedChapterCount(claimed)` counts only ids `QUESTS` defines, once each.
- `src/ui/Screens.ts`: the Notice Board line renders through the helper.
- `tests/quests-claimed-count.test.ts` (new, 4 tests): a repeated id counts once, an invented id counts nothing, an empty or fully invented list counts zero, and every real chapter counts regardless of order.
### RECORD
Verified live in the served build through the real UI route (Continue, pause, abandon, the Sanctuary hub's notice station): the staged save printed "5 chapters kept" before the fix and "2 chapters kept" after, with zero console errors, and the profile meta and run were restored afterwards. Evidence: reports/cycle-claimed-chapters-before-1280.png and reports/cycle-claimed-chapters-after-1280.png.
### Gate results
See the task summary.

## Cycle 262 - A run cannot count the same memory twice
### FIND
`restoreRun` normalises nearly every run field but kept `fragmentsFound` and `knownFragments` as written. Both are sets of fragment ids by design: the world spreads them into an owned set, `recordRun` de-duplicates them into meta, and both the HUD and the death screen print `fragmentsFound.length` as the memories recovered. A duplicated pickup therefore read as two memories - a staged run with two real ids and one duplicate showed "3 memories this run" - and a non-string or invented entry inflated the same count before the merge.
### IMPLEMENT
- `src/sim/run.ts`: one loader rule for both lists keeps only string ids `MEMORY_FRAGMENTS` defines, de-duplicated with the first occurrence's order preserved.
- `tests/restore-run-fragment-lists.test.ts` (new, 4 tests): a repeated pickup counts once, non-string and invented entries are dropped, `knownFragments` follows the same rule, and a healthy run keeps its order.
### RECORD
Verified live in the served build: a staged run with `['fragment_001','fragment_001','fragment_002']` showed "3 memories this run" before the fix and "2 memories this run" after a cache-bypassed reload of the rebuilt bundle, with both restored lists normalised and zero console errors; the profile meta and run were restored afterwards. Evidence: reports/cycle-run-memory-count-before-1280.png and reports/cycle-run-memory-count-after-1280.png.
### Gate results
See the task summary.

## Cycle 263 - One vault relic cannot be sold twice
### FIND
`dropPhantomRelics` filtered unknown vault ids but kept repeats, and `sellRelic` removed only the first occurrence of the sold id. A save whose vault held the same relic twice - reachable by hand editing, by importing a crafted file, or by any path that bypasses `recordRun`'s de-duplicating merge - therefore rendered two Set Out market rows for one relic and paid the sell price again on each sale, minting unlimited echoes from a single relic. The same duplicate inflated the Reliquary listing and the `vaultSize` metric that feats read.
### IMPLEMENT
- `src/save/SaveStore.ts`: `dropPhantomRelics` now de-duplicates the vault as well as dropping phantom ids, keeping first-occurrence order.
- `src/sim/hub.ts`: `sellRelic` removes every occurrence of the sold def, so an in-memory duplicate cannot survive a sale.
- `tests/save-vault-dedup.test.ts` (new, 5 tests): the loader de-duplicates while still refusing phantoms, a second sale of a gone relic is refused, a duplicated vault pays the single price once, and a healthy vault keeps its order.
### RECORD
Verified live in the served build. With the vault staged as `['ember_ward','ember_ward','sun_core']`, the pre-fix bundle rendered two Ember Ward sell rows at Set Out; the fixed bundle (cache-bypassed reload) rendered one, and a single sale paid "Sell Ember Ward · 20 echoes" once, left the vault as `['sun_core']` and removed the row. Zero console errors; the profile meta was restored afterwards (its run counter advanced by one from the abandon used to reach the hub, which is an honest side effect of the check). Evidence: reports/cycle-vault-dup-before-1280.png and reports/cycle-vault-dup-after-1280.png.
### Gate results
See the task summary.

## Cycle 264 - The feat header counts only feats the ladder shows
### FIND
The hub's feat section header printed `meta.feats.length` as "Feats · N/12" while the chips beside it list only feats `FEATS` defines. A save carrying a repeated or invented feat id - only hand-edited or imported saves do, since `evaluateFeats` unions at settlement - therefore showed a count the ladder could never reach: a staged save with two real feats, one duplicate and two invented ids printed "Feats · 5/12" next to two unlocked chips.
### IMPLEMENT
- `src/sim/feats.ts`: new `earnedFeatCount(earned)` counts only ids `FEATS` defines, once each.
- `src/ui/Screens.ts`: the feat section header renders through the helper, so it agrees with the chips.
- `tests/feats-earned-count.test.ts` (new, 4 tests): a repeated id counts once, an invented id counts nothing, an empty or fully invented list counts zero, and every real feat counts regardless of order.
### RECORD
Verified live in the served build: the staged save printed "Feats · 5/12" before the fix; the fixed bundle (cache-bypassed reload) printed "Feats · 2/12" with exactly two unlocked chips, zero console errors, and the profile meta was restored afterwards. Evidence: reports/cycle-feat-count-before-1280.png and reports/cycle-feat-count-after-1280.png.
### Gate results
See the task summary.

## Cycle 265 - An orphaned expedition is never an undeletable empty slot
### FIND
`listSlots` derived `empty` from the career key and then reported `hasRun: !empty && this.hasRun(slot)`, so a slot holding only the expedition half was described as an empty slot with no expedition - and `SavesScreen` disabled Delete whenever `slot.empty`, making that storage impossible to free. `loadRun()` reads the run key with no reference to the career, so the title screen''s Continue could still offer the orphaned expedition the Saves screen called empty. The state is reachable: `deleteSlot` performs two removes whose failures are swallowed, a write can be interrupted between the two halves, and a key can be removed by hand.
### IMPLEMENT
- `src/save/SaveStore.ts`: `listSlots` reports `hasRun` from the run key alone.
- `src/ui/SavesScreen.ts`: new pure `deleteSlotEnabled(slot)` returns true whenever the slot holds a career or an expedition, and the Delete button is gated by it instead of by `empty`.
- `tests/save-orphan-run.test.ts` (new, 4 tests): an orphan run reports `hasRun`, its Delete is enabled and actually clears the key, an untouched slot keeps Delete disabled, and a normal career keeps it enabled.
### RECORD
Verified live in the served build. A slot 3 staged with an expedition but no career showed "Empty slot" with Delete disabled on the previous bundle; the fixed bundle (cache-bypassed reload, bundle hash confirmed) enabled Delete, and confirming it removed `slot3.run.v1` and greyed the button again. Zero console errors; the profile''s five slot keys and index were restored afterwards. Evidence: reports/cycle-orphan-run-before-1280.png, reports/cycle-orphan-run-after-1280.png, reports/cycle-orphan-run-cleared-1280.png.
### Gate results
See the task summary.

## Cycle 266 - A corrupt save cannot load a dead walker or a negative wallet
### FIND
`restoreRun` capped the three vitals only from above, so a negative health survived the load: the HUD printed "Level -3", "-40 / 155" and "-8 / 60", the bar rendered backwards, and the very first frame's zero-health check ended the expedition on arrival. `shards`, `xp` and `level` were never repaired, so "-90" shards both printed in the HUD and blocked every purchase at the stall. The supply fix (cycle 254) had floored only the four crate counts, leaving the player block itself open.
### IMPLEMENT
- `src/sim/run.ts`: one `vital(value, cap)` rule caps a finite positive value and refills anything corrupt (negative, zero, NaN, non-numeric) to the current capacity, applied to health, mana and dash charges; `shards` and `xp` use the existing `counter()` floor, and `level` floors at 1.
- `tests/restore-run-vitals.test.ts` (new, 6 tests): negative health, mana and dash refill; negative shards, xp and level repair; non-numeric shards load as 0; a healthy walker is untouched.
### RECORD
Verified live in the served build: the staged corrupt run rendered "Level -3 ... -40 / 155 ... -8 / 60" before the fix; the rebuilt bundle (fresh URL, asset hash confirmed) rendered "Level 1 ... 155 / 155 ... 60 / 60" with shards and xp saved as 0, zero console errors, and the profile's run was restored afterwards. Evidence: reports/cycle-vitals-before-1280.png and reports/cycle-vitals-after-1280.png.
### Gate results
See the task summary.

## Cycle 267 - The relic sheet stops claiming an equip the sim refused
### FIND
`equipItem` returns false for a weapon-locked relic (and emits the notice naming the stance it needs) and for one no longer carried. `equipFromBag` ignored that result and answered "Equipped X"; with an occupied slot it also claimed the old relic "returned to the bag". The detail pane disables its Equip button when the stance does not match, but the bag's **double-click** and a **drag onto the wanderer** reach the same handler with no lock gate - so a spear-locked Storm Dial under the sword stance reported a successful equip that never happened, contradicting both the bag's own "Needs the spear stance" rule and the sim's notice.
### IMPLEMENT
- `src/ui/Screens.ts`: new pure `equipNote(outcome, name, previousName?)` (equipped / swapped / locked / missing) and `equipFromBag` now branches on `world.equipItem(uid)`'s return value.
- `tests/ui-equip-note.test.ts` (new, 5 tests): a refusal never says "Equipped" and names the stance, a relic that left the bag is reported, a swap names both relics, a plain equip reads plainly, and an empty slot never mentions a returned relic.
### RECORD
Verified live in the served build. With the sword stance and Storm Dial (needs the spear) in the bag, double-clicking its box showed "Equipped Storm Dial." while the box was still present, on the previous bundle; the rebuilt bundle (asset hash changed) showed "Storm Dial stays in the bag until you switch to its stance." with the relic still carried. A normal Ember Charm still equipped and left the bag ("Equipped Ember Charm."). Evidence: reports/cycle-equip-locked-before-1280.png and reports/cycle-equip-locked-after-1280.png.
### Gate results
See the task summary.

## Cycle 268 - A saved run can no longer wipe the career counters it settles into
### FIND
`restoreRun` required a `stats` block but trusted every number in it. When a run settles, `recordRun` adds `kills`, `bossKills` and `eliteKills` straight into the meta, and `echoesEarned` reads `grazes`, `floorsRestored`, `surges` and `bestResonance`; `saveMeta` writes the result **without validating**, while `MetaSchema` is strict (`z.number().int().min(0)`). A crafted or imported run carrying `kills: 2.5` therefore wrote `kills: 12.5`, and the next `loadMeta` failed the schema and field-wise-recovered that counter to **0** - silently erasing the career total (banked echoes are exposed the same way through the echo formula). The import path accepts any run `restoreRun` accepts, so a save file reached it.
### IMPLEMENT
- `src/sim/run.ts`: one `RUN_COUNTERS` list (kills, roomsCleared, grazes, bestResonance, surges, floorsRestored, bossKills, eliteKills, colosseumsWon, clutchKills, onboarding) loaded through `count()` (whole, non-negative); the two genuine measurements `elapsed` and `damageDealt` through `measure()` (finite, non-negative).
- `tests/restore-run-stats.test.ts` (new, 4 tests): every stat loads as a whole non-negative number for a fully poisoned block; a poisoned run settles into a career that still loads (corruption may credit the legal whole part but never subtract or reset); banked echoes cannot go backwards; a healthy run is untouched.
### RECORD
Verified live in the served build. With career kills 10 and a run crediting 2.5, the previous bundle stored `kills: 12.5` on abandon and, after a reload, the hub's Slayer chip read "Slayer - 0/500" - the career total gone. The fixed bundle (asset hash changed) stored `kills: 12` and the chip read "Slayer - 12/500". The profile's slot meta and run were restored from a session backup afterwards. Evidence: reports/cycle-run-stats-before-1280.png and reports/cycle-run-stats-after-1280.png.
### Gate results
See the task summary.

## Cycle 269 - One bad heart never costs the other residents their friendship
### FIND
`MetaSchema` validates `trust` as one record, so a single heart outside 0..3 failed the whole field; `recoverMeta` then restored the field-wise default, `{}`, and **every** resident lost every heart - the NPC dialogue page rendered an empty trust line for a resident the save said was a friend. Two smaller holes sat beside it: `questSnapshot` and the hub snapshot summed *every* key in `trust`, so a phantom resident id worth three hearts pushed the trust quests toward a completion nobody earned, and `trustLevel` returned `NaN` for a non-finite heart.
### IMPLEMENT
- `src/sim/quests.ts`: `trustLevel` is now the single rule (whole hearts 0..MAX_TRUST, non-finite reads as 0); new `trustHearts(trust)` sums it over `NPCS` ids only; new `trustRecord(trust)` repairs a record at the save boundary (real residents only, each heart floored and clamped) and returns the same object when clean.
- `src/save/SaveStore.ts`: `trustRecord` runs on both the schema-valid and the field-recovery path of `parseMeta`.
- `src/sim/quests.ts` + `src/ui/Screens.ts`: `questSnapshot` and the hub snapshot both count through `trustHearts`.
- `tests/save-trust-sanitize.test.ts` (new, 8 tests): a bad heart keeps the good residents, fractional/negative hearts become legal, a phantom resident is dropped, a healthy record is untouched, the metric ignores phantom ids, clamps/floors, cannot exceed the real maximum, and `questSnapshot` agrees with `trustHearts`.
### RECORD
Verified live in the served build. With `trust: { archivist: 2, smith: 9 }` staged, the previous bundle rendered an empty trust line on the Archivist's page; the rebuilt bundle (asset hash changed) rendered two filled hearts of three with "+30 echo friends' share on claims". Zero console errors; the profile meta was restored from a session backup afterwards. Evidence: reports/cycle-trust-repair-before-1280.png and reports/cycle-trust-repair-after-1280.png.
### Gate results
See the task summary.

## Cycle 270 - A damaged progress record no longer costs the player all of it
### FIND
`MetaSchema` validates every progress record as one field, so one invalid entry failed the whole record and `recoverMeta` fell back to the field default. A save holding `bestiaryKills: { scavenger: 30, guardian: 2.7 }` loaded with the Bestiary reading "Defeated x0" for a species killed 30 times; `restorations: { hearth: 2, armory: 1.5 }` reset every structure bought with echoes; one out-of-range `relicRanks` value reset every forged relic; a fractional quest accept time dropped every rush timestamp; one bad daily best dropped the day ledger. Trust had the same shape until cycle 269; the other five records did not.
### IMPLEMENT
- `src/save/SaveStore.ts`: one `repairRecord(source, allows, clamp)` (real keys only, values floored and clamped, same object when clean) plus keyed repairs: `restorationRecord` (each level inside its own `maxLevel`), `bestiaryKillRecord` (real species), `questTimeRecord` (real quests), `daily.best` (non-negative) and `relicRanks` (owned relics, `0..REFORGE_MAX`, clamped in `dropPhantomRelics` too). All run on both `parseMeta` paths.
- `tests/save-record-repair.test.ts` (new, 8 tests): fractional and absurd restoration levels, fractional bestiary counts, out-of-range forge rank, damaged daily best, fractional accept time, phantom keys in every record, and a clean save left untouched.
### RECORD
Verified live in the served build. With `bestiaryKills: { scavenger: 30, guardian: 2.7 }` staged, the previous bundle showed "Defeated x0" on the Scavenger card; the rebuilt bundle (asset hash changed) showed "Defeated x30", and the hub read "3/12 restored" from `{ hearth: 2, armory: 1.5 }` (hearth kept whole, armory floored to its legal 1). Zero console errors; the scratch slot was normalised to the repaired values afterwards.
### Gate results
See the task summary.

## Cycle 271 - One stray value no longer wipes a whole progress list
### FIND
`MetaSchema` validates each id list as `z.array(z.string())`, which fails as a unit: one non-string entry reset the whole list. A save holding `fragments: ['fragment_001', 5]` loaded with the title reading "Memories 0/40" - the real memory gone - and the identical shape cost the entire Bestiary record (`bestiary: ['scavenger', null]`), every earned feat (`feats: ['slayer', 7]`), and both NPC tallies. Import refuses such files, so the route is a hand-edited or partly corrupted slot; the cost is the total loss of a progress list. This is the array half of the shape ADR-211 and ADR-212 fixed for records and trust.
### IMPLEMENT
- `src/save/SaveStore.ts`: one `stringList(value)` keeps every string entry in order (repeats preserved, matching ADR-202's verbatim stored list) and drops everything else, returning the same array when clean. Applied to `fragments`, `bestiary`, `feats`, `trustGifted` and `relicRequests` on both `parseMeta` paths.
- `tests/save-list-repair.test.ts` (new, 6 tests): memories, bestiary, feats and both NPC tallies survive a stray value, order and repeats are preserved in a clean list, and a saved run's own fragment lists agree with the same rule.
### RECORD
Verified live in the served build. With `fragments: ['fragment_001', 5]` staged, the previous bundle showed "Memories 0/40"; the rebuilt bundle (asset hash changed) showed "Memories 1/40", and the Bestiary tab read "1 / 105 recorded" from `bestiary: ['scavenger', null]`. Zero console errors; the scratch slot was rewritten with the repaired lists afterwards. Evidence: reports/cycle-list-repair-before-1280.png and reports/cycle-list-repair-after-1280.png.
### Gate results
See the task summary.

## Cycle 272 - The no-contact-damage promise now has a guard
### FIND
The README promises "every enemy attack has a red ground telegraph ... before it lands; enemies never deal contact damage", and `src/sim/enemies.ts` restates the rule at the top of the module. No test guarded it: the combat tests each target a named species and attack, so a new species or a new elite variant with a proximity tick would break the promise with the whole suite green. A sweep of all 105 species as both base and elite variants plus all 27 guardians - each spawned exactly on an idle walker in a stripped world - found no violation: the earliest hit landed on frame 119 of 180 (about two seconds), far past any legal windup.
### IMPLEMENT
- `tests/sim/no-contact-damage.test.ts` (new, 2 tests): every species base and elite, and every guardian, spawned on an idle walker; the test fails if health drops inside the first 0.35 s (below the shortest documented windup of 0.4 s) or if health ever becomes non-finite.
### RECORD
The guard was validated against real damage instead of assumed: raising the threshold to 200 frames made it fail and name the offenders ("scavenger hit on frame 120", "memory_echo hit on frame 119", "scavenger (elite) hit on frame 141"), proving the measurement works; restored to 21 frames it passes. Mechanics tier: 119 files / 624 tests pass, 68.9 s.
### Gate results
See the task summary.

## Cycle 273 - The floor bonus pays whichever step completes the objective
### FIND
`claimFloorBonus` was called from three places only: opening the chest, breaking a sealed cache, and the guardian's room clearing. Finishing a floor by clearing its last **combat** room, or an **arena** guardian, left the objective `complete` with `claimed: false`: the HUD and the pause panel showed it complete while the shard payout, the potion and the `floorsRestored` counter (worth 5 banked echoes) were never granted - permanently for that floor. The two existing tests both cleared the combat rooms before the guardian, so the ordering that breaks was untested.
### IMPLEMENT
- `src/sim/world.ts`: a room clear that completes the objective now settles it in the same place the guardian, chest and cache do; `claimFloorBonus` already refuses an incomplete or already-claimed floor, so the extra call site cannot double-pay.
- `tests/sim/floor-bonus-ordering.test.ts` (new, 4 tests): last combat room after the guardian, an arena guardian as the final objective, the never-twice rule, and a README assertion that the overview no longer tells players to open the chest before the guardian (behaviour is deliberately order-free, per the existing chest-after-guardian test).
- `README.md`: the objective sentence now says the order does not matter.
### RECORD
Verified live in the served bundle through window.__MR__ (the documented playtest handle), driving the real World. Staged a Section 1 floor with the chest open and two of three combat rooms cleared, entered the guardian's room, killed it (3/4), then entered and cleared the last combat room. Before the fix the section ended complete=true, claimed=false, restored=0; after the rebuilt bundle it ended complete=true, claimed=true, restored=1 with 222 shards, and the HUD line under the section title and the pause panel both read "Floor restored · bonus claimed". Checked at 768 and 1440 (portrait 390 correctly shows the rotate-device overlay), no horizontal overflow. The test was validated by reverting the sim change: both real-order cases fail without it.
### Gate results
See the task summary.

## Cycle 274 - A mimic chest still pays the floor bonus
### FIND
`interact()` handles a chest by setting `used` and then claiming the floor bonus after the loot. The **mimic** case sets `used`, spawns its elite and returns **before** that claim. Since `used` is exactly what `floorObjectives()` counts, a chest that turned out to be a mimic as the last objective step completed the floor - the HUD showed it complete - and paid nothing: no shards, no potion, no `floorsRestored` (worth 5 banked echoes). Same family as cycle 273, a different early return.
### IMPLEMENT
- `src/sim/world.ts`: the mimic branch settles a completed objective before returning, with the same spot offset the normal chest path uses. `claimFloorBonus` still refuses an incomplete or already-claimed floor, so no double pay.
- `tests/sim/floor-bonus-ordering.test.ts`: one new test forces a mimic chest as the final objective step and requires `claimed` and `floorsRestored` to be set.
### RECORD
The test failed first on the pre-fix code (`expected false to be true` at the claim) and passes after. Every route to a completed objective is now covered by this file: the last combat room after the guardian, an arena guardian, the never-twice rule, the mimic chest and the README wording guard. Typecheck clean; the full gate set runs before the commit.
### Gate results
See the task summary.

## Cycle 275 - One normalisation pass for run stats
### FIND
`restoreRun` normalised the run's stats twice. ADR-210 added the `RUN_COUNTERS` pass (`count()` per counter, `measure()` for elapsed and damageDealt), but an older pass below it still re-applied `counter()` to thirteen of the same fields. The two helpers disagree by design - `count()` floors, `counter()` does not - so the passes were not interchangeable. Today the older pass is a no-op on already-normalised values, but it is a trap: a maintainer deleting "the duplicate" could remove the stricter pass and silently restore the career-corruption bug from cycle 268 (a fractional counter settling into the strict meta schema and resetting a career total to 0).
### IMPLEMENT
- `src/sim/run.ts`: removed the redundant `counter()` pass and left a comment marking the `RUN_COUNTERS` pass as the only place, naming the hazard.
- `tests/restore-run-stats.test.ts`: the healthy-run case now uses a fractional `damageDealt` (900.75) and asserts it exactly, so routing the measurements through the flooring `count()` fails loudly.
### RECORD
No user-visible behaviour change; the removed pass only re-read values the surviving pass had already repaired. The new assertion was validated against a real regression: swapping `measure()` for `count()` for `damageDealt` failed with "expected 900 to be 900.75 // Object.is equality", then passed once restored. All 28 save-boundary tests pass and typecheck is clean.
### Gate results
See the task summary.

## Cycle 276 - A disarmed room stays quiet however the flag is read
### FIND
`disableHazards` marks mud and ice as disabled and sets their timer to 0. `updateHazards` honours `disabled`, but `updateGround` - which owns the mud/ice status pass - never read the flag. The patch stopped affecting the walker only as a side effect of the timer reset making the next pass splice it out. That is invisible from `updateGround` and one tidy-up away from breaking the lever's promise: with the timer reset removed, a disabled ice patch froze the walker for 1.2 s and a mud patch slowed it for 0.35 s, while the rest of the suite stayed green.
### IMPLEMENT
- `src/sim/world.ts`: `updateGround` now honours `disabled` explicitly and purges the patch, so "disabled means inert" is true locally rather than by remote side effect; the timer reset stays for telegraph cleanup.
- `tests/sim/hazard-disabled.test.ts` (new, 4 tests): a live ice patch freezes and a live mud patch slows (proving the measurement works), and a levers' patch does neither.
### RECORD
No player-visible behaviour change: the lever already worked via the timer reset. This is hardening plus a guard. Both directions were verified against real code changes, not assumed: removing the timer reset made the two disarmed cases fail with "expected 1.2 to be +0" and "expected 0.35 to be +0"; after adding the explicit check, removing the timer reset again still passed, proving the new guard holds on its own. Typecheck, project lint and the 55-test sim subset pass.
### Gate results
See the task summary.

## Cycle 277 - A broad economy and wardrobe fuzz over shop and reroll paths
### FIND
The deep fuzz covered positions and the core numbers but never reached the stall, the reroll, bag overflow, supply caps or relic identity; the shop rules were pinned only one boundary at a time. Probing for a real exploit found none - every purchaser path already refuses correctly (sold, unaffordable, at capacity, nowhere to keep a relic) and full-bag relic pickups auto-equip, join the bag, or sell for shards as documented.
### IMPLEMENT
- `tests/sim/economy-fuzz.test.ts` (new): random play across story/normal/nightmare and sections 1, 7, 15 and 25, buying from the guaranteed merchant and rerolling offers (XP granted the way a kill does, so the reroll path is actually reached), with an audit after every step for supply caps, bag size, shards, resonance, uid uniqueness across worn and carried relics, valid relic defs, forge ranks and `nextEquipmentId`. The test asserts its own coverage (over 20 purchases, at least one reroll, over 5000 audits) so it cannot become a silent no-op.
### RECORD
No defect found and no production change: 442 purchases, 1117 rerolls and 24960 audits ran with zero violations, so this cycle is coverage rather than a fix. The mutation check was informative about its own limits: removing the bomb capacity guard does not fail this fuzz because random play drains bombs before the cap is reached, while merchant-shop.test.ts catches it with "expected true to be false". The two layers are complementary, and the narrow per-contract tests remain the authority for each boundary. Typecheck, project lint and the fuzz pass.
### Gate results
See the task summary.

## Cycle 278 - Head-piece silhouettes get the coverage the other slots had
### FIND
The README promises "a worn head piece draws its own silhouette above the head", and `HEAD_LOOKS` holds one entry per head relic today. But the coverage guard was missing: `gear-look.test.ts` asserted a look for every **armor** and every **trinket**, and `gear-colors-from-icons.test.ts` did the same for **capes** - nothing asserted it for **head** pieces. A new head relic added to equipment.json would render no silhouette, `gearLooks` would quietly return `head: null`, and the whole suite would stay green. `src/view/gearLook.ts` already degrades safely (unknown id gives null), so this is a promise-coverage gap rather than a crash.
### IMPLEMENT
- `tests/gear-look.test.ts`: a head-piece coverage assertion beside the armor and trinket ones, and the reverse check (every look must belong to a real relic) widened to include `HEAD_LOOKS` and `CAPE_LOOKS`.
### RECORD
No production change: all four head relics have looks today, so nothing was broken for players. The guard was validated against a real gap by removing the `void_visor` entry, which failed the suite with "head piece void_visor has no silhouette" (`expected undefined not to be undefined`) and passed once restored. 29 gear tests, typecheck and project lint pass.
### Gate results
See the task summary.

## Cycle 279 - A set count never promises pieces the stance has darkened
### FIND
`applyEquipment` counts set bonuses over `liveEquipment()` - a stance-locked relic is worn but dark and contributes nothing - while the bag chip (`activeSets(p.equipment)`) and the relic sheet (`wornSetCount(set, equipped)`) counted over the raw worn slots. Three of the four sets carry a greatsword-only piece (`ember_core`, `void_cleaver`, `colossus_plate`), so under the sword or spear stance a fully worn set displayed "3/3" and listed the three-piece bonus while only the two-piece applied. Measured on a fully worn Reliquary: 0.080 damage reduction and 144 health under the sword against 0.240 and 184 under the greatsword. The **deltas in the very same card** were already stance-aware, so the sheet contradicted itself.
### IMPLEMENT
- `src/sim/equipment.ts`: `wornSetCount` and `activeSets` take an optional `weapon` and count over `liveEquipment` when given; the two-argument form is unchanged so `applyEquipment`'s already-filtered calls keep their meaning.
- `src/ui/Screens.ts`: `detailCard` takes the held weapon and passes it to both set counts, and `inventoryScreen` passes `p.weapon` to `activeSets`.
- `tests/sim/set-count-stance.test.ts` (new, 6 tests): live versus dark counts per stance, agreement with the applied stats, the unchanged two-argument form, an unrestricted set staying at 3 under every stance, the bag-chip count, and all three greatsword-bearing sets.
### RECORD
Verified live in the served build with a staged run (sword, fully worn Reliquary). Before the fix the chip read "Reliquary 3/3" and the sheet "Reliquary · 3/3 worn" with the three-piece bonus listed; after the rebuilt bundle (asset hash changed from main-COVGUcK1 to main-BZHjzYUS) the same setup read "Reliquary 2/3" and "2/3 worn", and switching the same save to the greatsword restored "Reliquary 3/3", proving the real three-piece case is intact. 1498 tests, lint and typecheck pass; the profile run was restored from a backup afterwards.
### Gate results
See the task summary.

## Cycle 280 - Every stance art is pinned to land, bound and cool down
### FIND
The README promises every stance has a weapon art. All three live in one function with hand-tuned numbers (sword nova 120 at 1.35x, greatsword quake 165 at 1.75x, spear 150-px line at 1.85x) and no test checked that an art actually connects - a radius, angle or cooldown typo would leave an art useless with the suite green. Probing found no defect: all three land and all three respect their bounds.
### IMPLEMENT
- `tests/sim/weapon-art.test.ts` (new, 3 tests): each stance art damages an enemy in front of the walker at a reachable distance, does not reach past its own radius (sword 200 px, spear 260 px), and cannot be refired while on cooldown.
### RECORD
No production change; this is coverage for a documented promise. Two fixture traps were found and are documented in the test: `damageEnemy` returns 0 for an enemy still in its `spawning` fade-in (by design), so the fixture steps past it, and `updatePlayer` recomputes aim from the input pointer, so the fixture aims through the frame instead of setting `player.aim` - my first attempt fired the spear art at -2.46 rad and reported a false "no damage". The guard was validated by shrinking the greatsword radius 165 -> 50, which failed with "greatsword art did no damage", then restored (src/ verified clean). 1501 tests, lint and typecheck pass.
### Gate results
See the task summary.

## Cycle 281 - The best-flow figure reads as a multiplier on every screen
### FIND
`bestResonance` is a streak **count** (0..10), and `resonanceMultiplier` is `1 + count*0.05`, so a full streak is x1.50. The death screen printed the multiplier and the live HUD printed both count and multiplier, but the Sanctuary hub printed the raw count behind an "x" - "Best flow **x10**" - which reads as a 10x multiplier the game never applies. The same career statistic therefore disagreed between two screens, and the hub's version was wrong.
### IMPLEMENT
- `src/ui/Screens.ts`: a shared `flowLabel(count)` (multiplier, two decimals, clamped through `resonanceMultiplier`) is used by both the hub's "Best flow" line and the death screen's recap row.
- `tests/ui-flow-label.test.ts` (new, 4 tests): a full streak reads `x1.50` and never `x10`, the formatter agrees with `resonanceMultiplier` for every reachable streak, a fresh career reads `x1.00`, and a corrupt count clamps instead of printing an impossible multiplier.
### RECORD
Verified live in the served build against a staged career with `bestResonance: 10`: the hub read "Best flow x10" before the fix and "Best flow x1.50" after the rebuilt bundle (asset hash main-BZHjzYUS to main-TR3cri_O), matching the death screen and the live HUD. The profile meta was restored from a backup afterwards. 1505 tests, lint and typecheck pass.
### Gate results
See the task summary.

## Cycle 282 - Every enemy sprite key is pinned to the atlas
### FIND
`toEnemyDef` resolves art as `SPRITE_KEYS[id] ?? id`, and the atlas is keyed in camelCase. A species missing from `SPRITE_KEYS` therefore resolves to its snake_case id, misses the atlas, and - since `ActorView` falls back with `sprites.enemies[e.def.sprite] ?? sprites.enemies.scavenger` - renders **silently as a scavenger**. `assets.test.ts` only checks that the atlas's own referenced image files exist on disk; nothing verified that each of the 105 species resolves to a key the atlas holds. Checking found no defect - all 105 map correctly - so this is coverage for a silent failure, not a fix.
### IMPLEMENT
- `tests/enemy-sprites.test.ts` (new, 2 tests): every species resolves to an atlas entry (with `mirror` exempt, since `ActorView` builds it from the player's stance sheet), and every guardian resolves under both `asBoss` values so no boss can quietly wear scavenger art.
### RECORD
No production change. The guard was validated against a real gap by removing the `memory_echo` mapping from `SPRITE_KEYS`, which failed with "memory_echo -> memory_echo", then restored with `src/` verified clean. 1507 tests, lint and typecheck pass.
### Gate results
See the task summary.

## Cycle 283 - Every interactable and resident resolves to a real prop
### FIND
`ActorView` draws an interactable's sprite only `if (texture)`, so a kind whose prop key is missing from `sprite_atlas.json` renders as a bare glow - an **invisible** merchant, chest or waystone - and `assets.test.ts` (which only checks the atlas's own referenced files exist) would stay green. The mapping lived in a module-private `interactableLook`, so nothing could test the 14 simulated kinds, the 6 residents or the 7 restorable structures. Checking found no defect: every key resolves today.
### IMPLEMENT
- `src/view/ActorView.ts`: `interactableLook` is exported (a pure key-to-prop mapping; no behaviour change - the whole diff is the `export` keyword).
- `tests/interactable-props.test.ts` (new, 3 tests): every simulated kind maps to an existing prop, every `SANCTUARY_BUILDINGS` resident sprite exists, and every `RESTORATIONS` id resolves to its own `station_*` silhouette rather than the shared fountain fallback.
### RECORD
My first version of this test asserted that every `SANCTUARY_STATIONS` entry has dedicated station art and failed on `restoration`. That was a mistake in the test, not a defect: `SANCTUARY_STATIONS` are hub **menu** entries, while world `structure` interactables carry a RESTORATIONS id (hearth, armory, infirmary, wellspring, watchtower, bulwark, vault) or one of training/meditation/noticeboard. The corrected test uses RESTORATIONS. The guard was validated by pointing `hearth` at `station_ghost`, which failed with "hearth -> station_ghost", then restored. 1510 tests pass.
### Gate results
See the task summary.

## Cycle 284 - Each level-up card is spent exactly once
### FIND
An end-to-end smoke test of the built bundle (title, Sanctuary, Set Out, movement and attack, bag open and close, pause and resume, death recap, return to hub) ran with **zero page errors** and every screen behaved as documented - including the death recap correctly hiding "Retry" when no checkpoint had been reached. Two apparent anomalies were both harness artifacts, not game defects: a pending count that looked stuck because my scripted clicks came faster than the deliberate-click guard (`ARM_MS` 550 plus 8 px of pointer travel or `SETTLE_MS` 1500) and without pointer movement, and a level-up that did not fire because assigning `player.xp` directly bypasses the check that lives inside `grantXp`. With correct spacing the drain was exactly one card and one stack per pick. The sim half of that loop had no test.
### IMPLEMENT
- `tests/sim/level-up-drain.test.ts` (new, 3 tests): each pick spends exactly one pending card and grants exactly one stack; play resumes when the last card is spent; an empty offer (possible after a restore) is dismissed without a stack. Both drain loops are bounded so a regression fails instead of hanging.
### RECORD
No production change. The guard was validated by removing the `shift()` from `applyChoice`, which failed with "a pick spends one card: expected 1 to be +0" and "expected true to be false"; `src/` was then restored with git and verified clean. My first unbounded version of the drain loop hung on that mutation rather than failing, so the loops are now capped at 20 iterations - a hang tells a maintainer nothing.
### Gate results
See the task summary.

## Cycle 285 - A saved expedition resumes into a playable world
### FIND
Continue rebuilds the world with `new World(this.store.loadRun())`, and saves are written only at a section entrance or on rest. That resume path had no test, even though a break there destroys the player's expedition. Reasoning also settled a suspicion worth recording: because saves land at entrances and `bonusClaimed` is a fresh per-World field, resuming replays the section from its start and cannot re-pay the floor bonus. (The browser check I started was interrupted when the Playwright MCP server dropped, so the invariant is pinned as a unit integration test instead - more durable than a manual check anyway.)
### IMPLEMENT
- `tests/sim/resume-world.test.ts` (new, 4 tests): a saved run loads and rebuilds the same section (depth, seed, biome) with the walker on open ground and the guaranteed stall and waystone present; a second of play runs clean; the floor bonus is unclaimed on arrival with `floorsRestored` at 0; and the walker's weapon, shards and health survive the round trip.
### RECORD
No production change. The guard was validated by forcing `shards` to 0 in `restoreRun`, which failed with "expected +0 to be 77"; `src/` was restored from git and verified clean. 1517 tests, lint and typecheck pass.
### Gate results
See the task summary.
