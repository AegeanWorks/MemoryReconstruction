# Visual UI Review

Date: 2026-11-08

## Method

The running Vite build was driven through Edge headless over CDP in real time
(not virtual-time screenshots), at **1280x720** and **390x844** with mobile
metrics. The path was title → hub → Set Out → prologue → start room → a real
combat room; the combat capture used the `window.__MR__` debug handle to place
the walker in a combat room, then a real strike. Loading was captured separately
with the mobile viewport before the renderer finished.

Screenshots are stored under `docs/qa/cycle-ui-review-*.png`.

## Committed proof

The code changes and captures landed in **`2fcb82d`** (`feat(ui): responsive
visual review pass`) and were pushed at **`0d1c872`**. The commit contains:

| File | Change |
| --- | --- |
| `index.html` | `+3/-1`: loading-title clamp, wrap and width guards |
| `src/ui/ui.css` | `+165/-7`: toast panel, themed scrollbars, 390px layouts, wide feats wrap |
| `tests/ui-responsive-layout.test.ts` | `+55`: 3 regression tests for the responsive rules |
| `docs/qa/cycle-ui-review-*.png` | six post-fix captures |

The **after** images below were re-captured from the pushed HEAD (`0d1c872`),
not reused from the development pass. The **before** images are the original
pre-fix captures from the same CDP flow.

### Before / after: 390px hub

| Before | After |
| --- | --- |
| ![Before hub 390](qa/cycle-ui-review-before-hub-390.png) | ![After hub 390](qa/cycle-ui-review-final-hub-390.png) |

### Before / after: 390px Set Out

| Before | After |
| --- | --- |
| ![Before expedition 390](qa/cycle-ui-review-before-expedition-390.png) | ![After expedition 390](qa/cycle-ui-review-final-expedition-390.png) |

### Before / after: 1280x720 combat toast

| Before | After |
| --- | --- |
| ![Before combat 1280](qa/cycle-ui-review-before-combat-1280.png) | ![After combat 1280](qa/cycle-ui-review-final-combat-1280.png) |

Additional final captures: `cycle-ui-review-final-gameplay-390.png`,
`cycle-ui-review-final-loading-390.png` and
`cycle-ui-review-final-hub-1280.png`.

## Findings and fixes

### 1. Raw browser scrollbars

**Seen:** hub feats strip, expedition checkpoint list and prologue story panel
used the browser's white/gray scrollbar against the dark UI.

**Fix:** `.screen` descendants now use a thin gold-on-dark scrollbar
(`scrollbar-width` plus `::-webkit-scrollbar` rules).

### 2. Narrow expedition layout

**Seen (390px):** the “Begin at Section 1” button collided with the checkpoint
title, the daily-descent button was clipped, and rows wrapped into narrow
columns.

**Fix (max-width 560px):** checkpoint rows are single-column with a full-width
start button; the daily panel puts its copy and button on separate full-width
rows; the checkpoint list is capped at `40vh` so the header, panels and Back
button fit.

### 3. Narrow hub buried Set Out

**Seen (390px):** each resident card was roughly 300px tall, so six residents
plus places pushed the expedition actions far below the fold.

**Fix (max-width 560px):** resident art is 72px, blurbs clamp to two lines and
cards are compact. The expedition panel is a fixed bottom bar with a dark
gradient and safe-area padding; disabled Continue/Rest buttons are hidden when
there is no saved run, leaving a single clear Set Out action.

### 4. Narrow HUD clipped the kit line

**Seen (390px):** the `Sword · Art · Bomb · Trap` line was cut off at the right
edge.

**Fix (max-width 560px):** the vitals column uses `calc(100vw - 24px)`, the HUD
row wraps, and the kit line becomes a full-width, wrapped, smaller line.

### 5. Narrow loading title clipped

**Seen (390px):** “RECONSTRUCTION” overflowed the loading screen.

**Fix:** the inline loading title uses `clamp(1.5rem, 7vw, 3rem)` with
`overflow-wrap: anywhere`; verified at the real 390px CDP viewport.

### 6. Wide 720p hub feats scrolled despite free space

**Seen (1280x720):** the feats strip was a one-row horizontal scroller with a
visible scrollbar, while the hub had a large empty lower area.

**Fix (min-width 1180px, max-height 820px):** the feats strip wraps into two rows
and no longer scrolls.

### 7. Combat tutorial toast obscured the arena

**Seen (combat):** the first-run “Struck! Dash…” tip was a full-width,
`white-space: nowrap` line over enemies and damage text, with little contrast.

**Fix:** toasts are bounded to `min(560px, 90vw)`, wrap, use a dark bordered
panel and sit at 16% from the top. Damage text and enemy models are no longer
competing with the tip.

## Models checked

The combat room was entered with `window.__MR__.world` and cleared through real
inputs. The capture showed these models:

| Model | Observation at 1280x720 / 390x844 |
| --- | --- |
| Player walker | Blue coat and scarf, visible blade; drop shadow stretches during dash. |
| Scavenger | Small tusked silhouette; purple body reads against the brown floor; HP bar visible. |
| Gutter runner | Low rat silhouette; distinct from the scavenger and memory echo. |
| Memory echo | Taller grey humanoid with a lunge windup; the red/green telegraph reads before contact. |
| Props | Crate, urn, brazier, waystone, checkpoint ring and memory crystals keep distinct silhouettes. |

`ActorView.makeShadow` already gives every actor a ground ellipse, so no sprite
or model edit was needed. The model-readability problem in the before capture
was the full-width tutorial toast covering the arena; bounding that toast
restored the models without changing the art.

## Verification

- **Code proof:** `git show --stat 2fcb82d` lists `index.html`,
  `src/ui/ui.css` (`+165/-7`) and the new 55-line test; `git diff 2fcb82d^
  2fcb82d -- index.html src/ui/ui.css tests/ui-responsive-layout.test.ts`
  contains the loading clamp, toast panel, scrollbar rules and three mobile
  media queries.
- **Capture proof:** 15 images under `docs/qa/cycle-ui-review-*.png`, including
  the before/after pairs above and the fresh final captures.
- **Runtime proof:** title, hub, Set Out, prologue, start room and a real combat
  room were reached through DOM clicks/keys at 1280x720 and 390x844; the final
  images show the fixed hub bar, stacked checkpoint rows, full HUD kit and
  bounded combat toast.
- `npm test`: 465 passed (84 files)
- `npm run test:mechanics`: 370 passed (55 files)
- typecheck, lint and build clean
- `python aikit.py check MemoryReconstruction`: 8/8
- `git rev-parse HEAD origin/main`: both `0d1c872`

## Remaining visual item

The short shrine/place screens (for example Meditation Stone) remain
top-aligned by the deliberate `safe center` rule that keeps tall shrine screens
on screen at 800x600. Centering short screens would require a separate
container-size rule and a fresh tall-screen check; it is left as a design
decision rather than changed in this pass.

## 2026-11-14 audit: geometry, contrast and focus

Method: the running Vite build was driven in Chromium at **390x844**, **768x1024** and **1440x900**.
Every screen reachable without combat (title, hub, Set Out, Settings, Controls, Notice Board, Training
Yard, Meditation Stone, Reliquary, Cairn, Aspect Shrine, Reforge, Memories) plus the in-run Pause, Map,
Relics and Quest screens was measured: every button was hit-tested with `elementFromPoint`, pairs of
visible buttons were checked for rect overlap, and panels/headings/buttons were checked for horizontal
overflow past the viewport. Elements clipped by a scroll container were excluded from the overlap
check, because their client rects extend outside the scrollport even though they cannot be clicked.

Results:

- No horizontal overflow and no clickable-button overlap on any of the 17 screens at the three widths.
- The Relics bag and the Quest log at 390x844 report their lower `Equip` / `Sell` / `Discard` / `Back`
  buttons below the fold. They sit inside the scrolling `.screen`, so scrolling reaches them; this is
  expected on a tall phone and not a defect.
- One Set Out overlap was a false positive: at `scrollTop 0` five of the nine checkpoint rows are
  scrolled out of the `.checkpoint-list` scrollport, and their rects still cross the daily panels below.
  `elementFromPoint` confirmed only the five visible rows are reachable.
- Text contrast: a DOM sweep compositing every text colour over its painted ancestors found one failure
  in the whole UI, the empty bag slot ("Empty slot" and its hint at 2.08:1). It now uses `--ink-dim`
  (10.29:1). All palette tokens clear AA on both the page and a composited panel; `--ink-dim` clears 7:1
  because it is used at 10-11px.
- Focus: every button, card and clickable gear row shows a 2px cyan ring; sliders and checkboxes had only
  Chromium's near-black UA ring and now share the cyan ring. Settings opens focus on the Master volume
  slider, and Tab then visits the sliders, difficulty buttons, four checkboxes and Back in order.

A second pass measured the three screens no menu path reaches directly, rendered through the real
builders with a synthetic `RunState`: the level-up choice screen, the death summary and the victory
screen, at all four sizes. All three were clean (no overlap, overflow or covered buttons). The choice
screen needs about 225px of scroll at 390x844 because three 210px cards plus the reroll row exceed the
viewport; widening the cards to 300px was tried and does not reduce their height, so the scroll is
intrinsic and was left alone. The death screen needs 33px of scroll at 844x390, once the stats panel and
three menu buttons are laid out.

### Runtime check

Probe hygiene matters: port 4173 was already held by an unrelated app, and an earlier version of this
check used `!document.querySelector('.hud')?.classList.contains('hidden')`, which evaluates to true on a
page with no HUD at all. That attempt reported "in run" for the wrong app and typed its test keys into
it, so its clean result was meaningless. The numbers below were taken on a fresh port after asserting
`document.title === 'Memory Reconstruction'` and a real HUD (present and not hidden).

A 20-second played session at 1280x800 (walking, swinging, dashing, stance swaps, flask) collected zero
`pageerror` events and zero console errors, and the HUD stayed on Section 1.

A 60-second session sampled DOM nodes and the JS heap: nodes held at 103-104 throughout, and the heap
oscillated between 25 MB and 50 MB as the collector ran with no monotonic climb. Six Pause to Resume and
six Map to Close cycles each opened the expected screen ("Paused", "Section 1 - Forgotten Ruins") and
left the node count at 103-104, so screen teardown does not leak nodes.

### Second pass: every screen, three widths

A wider sweep opened **11 hub screens** (Set Out, Settings, Controls, Memories, Notice Board, Training
Yard, Meditation Stone, Reliquary, Cairn, Aspect Shrine, Reforge) and **4 in-run screens** (Relics bag,
Pause, map, Quests) at **390x844, 600x900 and 768x1024**, scanning every visible element whose client
rect leaves the viewport after excluding anything clipped by a scroll container. The bag run injected a
rank-3 "Colossus Plate" and a second relic so long names were stressed.

Result: 48 of 48 scans clean, no horizontal overflow or scroll (`scrollWidth === clientWidth`).

Method notes, because the first attempt at this sweep produced a misleading "clean":

- The hub's station buttons are `<button class="btn station-button">` whose accessible name is the title
  followed by the description ("Notice BoardRead the tasks..."), so exact-name role lookup fails at every
  width. The first sweep silently recorded those seven screens as "NOT OPENED" while still reporting
  "clean" for the rest. The corrected sweep clicks by text prefix and asserts a screen with the expected
  heading actually opened, so a screen cannot be counted without being visited.
- At 390 the hub is a 2200px scroll of building cards and a two-column station grid (179px tiles), not a
  row of named buttons; the earlier desktop-only navigation never reached the stations at all.

The audit is ad hoc (no Playwright dependency in the project); it is recorded here so the method and the
clean baseline can be repeated after layout changes.

## 2026-11-15 review: headwear box and twenty-slot bag (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720** and **390x844**. Slot 1 was loaded, the expedition
continued, and three head relics plus a worn Iron Helm were injected through the documented `window.__MR__.world`
handle before opening **I**. All five relic images (Iron Helm in the head box, Void Visor, Scout Hood and Oracle
Circlet in the bag, Rusted Edge in the weapon box) reported `complete` at 64 px. The phone layout measured a
278 px doll and a 334 px bag inside a 390 px viewport, `scrollWidth === clientWidth === 390`, and 24 boxes
(4 worn + 20 bag); "Carried 3/20" matched the bag. No console errors. The head box sits above the weapon box,
so the doll keeps its 128 px figure height and the panel still scrolls inside its 460 px cap.

Captures: `docs/qa/cycle95-headwear-1280x720.png`, `docs/qa/cycle95-headwear-390x844.png`.

## 2026-11-15 review: resident pages, hub copy, balloons and banking (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720**, **390x844** and **844x390** (short landscape).
- **Hub copy**: all six `.building-blurb` nodes reported `clientHeight === scrollHeight` (none clamped) at
  both 1280x720 and 390x844; all six stayed visible at short landscape (`display: block`), where the old
  rule hid them. At 1280x720 the hub root scrolled to 762px but the expedition bar ended at 716.7px inside
  the 720px viewport. No horizontal overflow at any size (`scrollWidth === innerWidth`).
- **Balloon**: standing next to the Archivist, `.npc-balloon` had no `below` class, top 91.94px and bottom
  170px, while the Sanctuary title ended at 65px; the full greeting (140+ chars) was rendered with no
  ellipsis. The down arrow still points at the speaker.
- **Dialogue**: on the Smith page (trust 0), `.trust-line` used 104.36-120.36px and the tribute button
  126.36-155.36px: a 6px gap, no overlap. At 390px the same pair measured 87-103px and 111-140px (8px gap),
  the dialogue panel was 358.8px wide and the document stayed at 390px. `Ask about the road` starts hidden
  (display none) and toggles the full hint panel (display grid).
- **Relic request**: injecting the Choir Staff into the vault turned the Archivist's panel from "not in the
  vault yet" into a **Give Choir Staff** button. Giving it removed the relic, added 140 echoes
  (1424 -> 1564), stored `archivist` in `relicRequests` and showed "Delivered. The Sanctuary remembers."
- **Banking**: covered by the sim tests (`tests/sim/relic-banking.test.ts`); the death recap copy was
  reviewed in source because forcing a death through the UI would discard the working save.

Captures: `docs/qa/cycle96-dialogue-1280x720.png`, `docs/qa/cycle96-dialogue-390x844.png`,
`docs/qa/cycle96-hub-390x844.png`.

## 2026-11-15 review: hub request badges, bank readout, save-slot action (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720** and **390x844**.
- **Hub badges**: at 1280x720 the Archivist card showed `[New task, Relic given]` and the other five showed
  `[New task, Wants (relic)]` inside a `.building-badges` row. Adding Bog Crown to the vault re-rendered the
  Gardener as **Give Bog Crown** with class `quest-badge ready`. At 390x844 the badge row measured 344px in a
  366px card, stayed on one line, and the document had no horizontal overflow (scrollWidth 390).
- **Bank readout**: continuing the saved expedition showed "Checkpoint bank · 1 relic kept · everything
  carried is safe." in the Relics screen; injecting Void Visor and Sun Core and reopening the bag changed it
  to "1 relic kept · 2 new relics at risk until the next checkpoint" with `Carried · 2/20` and 24 boxes.
  The injected relics were removed before leaving, so the saved run was not polluted.
- **Save-slot action**: covered by `tests/ui-save-slot-action.test.ts` (active empty reads **Active slot**,
  active with progress reads **Playing**, non-active reads **Start here** or **Play**); the screen was not
  re-driven because switching slots would touch the working save.
No console errors were observed.

Captures: `docs/qa/cycle97-hub-badges-1280x720.png`, `docs/qa/cycle97-hub-badges-390x844.png`.

## 2026-11-15 review: capes, taller relic panel, quest log, maze stall and mana (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720**, **768x1024** and **390x844**.
- **Relics and cape**: 25 boxes (5 worn + 20 bag) at every size; the doll measured 278x212 with head and cape boxes,
  and the Ember Drape/Void Mantle box read its title while `.doll-figure` carried a recoloured `data:image/png`
  background. The panel measured 481px under a 532.8px cap at 1280x720, 600px at 768x1024 and 571px at 390x844;
  the bag was 334px wide ending at 374.6px in the 390px viewport, so there was no horizontal overflow. The bank line
  read "1 relic kept - 3 new relics at risk until the next checkpoint".
- **Quest Log**: header counts read 0 active / 0 ready / 0 completed / 6 available; All/Active/Ready/Available/
  Completed tabs filtered the four sections (Active hid ready, available and done while keeping the daily mark);
  six portrait cards showed progress bars at 25%, 59%, 100% and 67%; at 390x844 a card was 358px inside 390 with no
  horizontal overflow and the journal scrolled 1573px inside 844px.
- **Maze stall**: five lines (healing 24, mana 30, bombs 40, traps 40, relic 110) at section 1; buying the Mana
  draught took shards 500 -> 470, raised flasks 1 -> 2 and flipped that line to a disabled "Sold" button. The HUD
  prompt now reads "Browse the merchant's wares".
- **Mana flask**: pressing R at 0 mana restored 60/60 and took flasks 2 -> 1; the HUD chip showed "1 R".
- **Level-up guard**: a forced level card appeared 17ms after the pending choice; clicking it immediately left the
  choice pending with no upgrade taken; clicking after 1.6s took `vitality` and resumed play. Double-clicks are
  rejected by `deliberateClick` and covered by unit tests.
- **Levels**: the curve and kill-XP changes are covered by the sim tests (42/1.6, 0.3 scale); no browser run was
  needed to trust the arithmetic.
No console errors were observed. Captures: `docs/qa/cycle98-cape-inventory-1280x720.png`,
`cycle98-cape-inventory-390x844.png`, `cycle98-quest-log-1280x720.png`, `cycle98-quest-log-390x844.png`,
`cycle98-merchant-shop-1280x720.png`.

## 2026-11-16 review: guaranteed wandering merchant and Flasks full (agent reviewer: kilo:1)

The running Vite build was driven on a fresh server (port 3001) at **1280x720** to avoid a stale HMR module.
- **Guaranteed stall**: Section 1 of a new run listed one merchant with label **Wandering merchant**; the run had
  started without any vault roll, so this is the fallback stall from ADR-225.
- **Full flasks**: standing beside the stall with potions 3/3 and 0 shards, the healing line read **Flasks full** and
  was disabled, while the mana, bomb, trap and relic lines kept their price labels and were disabled by the empty
  purse. This is the exact case that previously read "24 shards" and clicked for no effect.
- **Cape pixels**: covered by four new `gear-look` unit tests rather than the browser (cyan moves, robe/skin/gold
  untouched, robe+cape compose, alpha preserved); the visual cape recolour was already captured in Cycle 98.
No console errors were observed. Capture: `docs/qa/cycle99-flasks-full-1280x720.png`.

## 2026-11-16 review: quest chapters, tracker, and the Gilded Reliquary (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720** and **390x844** on a fresh server.
- **Quest log**: 13 cards (12 chapters plus the daily mark), subtitle "0 active · 0 ready · 0 completed · 12
  available", a Track button on every open chapter. Tracking **Names in the Index** saved
  `meta.trackedQuest = names`, added the `tracked` border and changed the button to **Untrack**.
- **HUD tracker**: after starting Section 1, `.hud-tracker` was visible at top 104 with "Tracking · Names in
  the Index · 0/4"; it is hidden when nothing is tracked or after the chapter is claimed.
- **New section**: with the checkpoint temporarily raised to 21, **Section 22 · The Gilded Reliquary** became
  selectable; the run loaded at depth 21 with the plan's roster (rivet_squire, solder_wisp, cog_hound,
  bone_picker, cinder_stalker, spire_marksman), boss `reliquary_warden`, and the matching floor line. The
  Salt Orchard is covered by the plan/data tests because it is not a checkpoint start point.
- **Phone**: at 390x844 the journal kept 13 cards, a 358.8px card ending at 374.4px, a 59.7px Track button and
  no horizontal overflow (scrollWidth 390).
- **Console**: the fresh server reported 0 errors. An earlier dev server died mid-session and produced an
  ERR_CONNECTION_REFUSED storm in the old tab; that was infrastructure, not game code. No game console errors
  were observed before or after it.

Captures: `docs/qa/cycle100-quest-log-tracked-1280x720.png`, `cycle100-hud-tracker-1280x720.png`,
`cycle100-gilded-reliquary-1280x720.png`, `cycle100-quest-log-390x844.png`.

## 2026-11-16 review: Notice Board, in-game journal, bonus tiers and relic sets (agent reviewer: kilo:1)

The running Vite build was driven in Edge at **1280x720** and **390x844**.
- **Notice Board**: six pinned notes, each with a giver portrait, chapter label, story text, reward and bonus line and
  Accept/Track/Visit actions. Accepting **Names in the Index** moved it to the In progress section (subtitle "5 open
  notices · 1 in progress · 0 chapters kept") and tracking it set `meta.trackedQuest = names`.
- **Quest log**: 19 cards (18 chapters plus the daily), chapter labels such as "The Archivist · Chapter 1 of 3", a main
  bar and a second bonus bar reading "Bonus +24 echoes 0/5", and the tracked border on the chosen card.
- **In-game journal**: pressing **J** during Section 1 put the app in the `quests` state with 19 cards over the run and
  the HUD tracker still reading "Tracking · Names in the Index · 0/4"; pressing **J** again returned to play. The touch
  overlay exposes the same action as **Quests**.
- **Relic sets**: wearing Colossus Plate and Iron Helm produced the bag chip "Reliquary 2/3" and the sheet line
  "Reliquary · 2/3 worn / 2 pieces: +20 health / 3 pieces: +8% damage reduction"; 25 relic boxes remained.
- **Phone**: at 390x844 the board kept six notes at 358.8px ending at 374.4px with no horizontal overflow.
- **Console**: 0 errors on the fresh server; no game console errors were observed.

Captures: `docs/qa/cycle101-notice-board-1280x720.png`, `cycle101-quest-log-bonus-1280x720.png`,
`cycle101-ingame-questlog-1280x720.png`, `cycle101-item-set-1280x720.png`, `cycle101-notice-board-390x844.png`.

## 2026-11-16 review: weekly contract, guardian lore and set count (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Weekly contract**: the journal showed 20 cards; the weekly card named Lantern Wraiths, asked for 40 kills, paid 800
  echoes and sat at 0/40. Setting progress to 40 and clicking **Claim the contract** raised echoes to 800 and left the
  card "Claimed" at 40/40.
- **Guardian lore**: a spawned Reliquary Warden made the boss bar visible with the exact bestiary line "A gilded
  construct that keeps the vault's ledger. It counts every relic you carry before it strikes." The HUD tracker hid while
  the boss was active but kept "Tracking · Names in the Index · 0/4" for afterwards.
- **Set count**: one worn Colossus Plate showed "Reliquary · 1/3 worn" on the item sheet and no bag chip, which appears
  from two pieces; the sheet still listed the two-piece +20 health and three-piece +8% damage reduction.
- **Phone**: at 390x844 the weekly card measured 358px ending at 374px with no horizontal overflow.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle102-weekly-contract-1280x720.png`, `cycle102-guardian-lore-1280x720.png`.

## 2026-11-16 review: Bestiary codex (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Tabs**: the Recovered Memories screen showed Memories and Bestiary tabs; Memories stayed the selected panel and
  Bestiary switched to its own panel with the selected tab in the gold active style.
- **Sealed codex**: the Bestiary panel held 97 cards, 25 tagged Guardian, and read "0 / 97 recorded · defeat an enemy to
  reveal its field notes." Every card showed "Unknown enemy" or "Unknown guardian" and the sealed note.
- **Recorded species**: a seeded record of Gutter Runner, Memory Echo and Reliquary Warden read "3 / 97 recorded" and
  revealed those exact field-guide lines; the Reliquary Warden stayed in the guardian band and the other 24 guardians
  stayed sealed.
- **Phone**: at 390x844 the panel measured 358.8px ending at 374.4px, one column, no horizontal overflow.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle103-bestiary-1280x720.png`, `cycle103-bestiary-390x844.png`.

## 2026-11-16 review: Bestiary kill counts, filters and completion (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Kill counts**: a seeded record of Gutter Runner, Memory Echo and Reliquary Warden read "3 / 97 recorded", and those
  three cards carried "Defeated x4", "Defeated x12" and "Defeated x1"; the other 94 stayed sealed with no count.
- **Filters**: **Recorded** left exactly the three recorded cards, **Guardians** left 25 cards all in the guardian band
  (the first read "Unknown guardian"), and **All** restored all 97; the active filter is highlighted in gold.
- **Completion**: seeding every species read "Every species recorded · 97 / 97 · the codex is whole." and showed the
  banner "Codex complete · the deep has no more names to hide." in place of the hint.
- **Phone**: at 390x844 the panel measured 358.8px ending at 374.4px, one column, a 29px filter row, no horizontal
  overflow.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle104-bestiary-complete-1280x720.png`, `cycle104-bestiary-390x844.png`.

## 2026-11-16 review: Bestiary card detail (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Recorded card**: opening Memory Echo revealed "Health 30 · Damage 17 · XP 15" and "Found in Section 1 (Forgotten
  Ruins), Section 2 (Whispering Forest), Section 24 (Sanctuary of Reconstruction), Section 25 (The First Remembering)".
- **Sealed card**: the first sealed guardian revealed "Sealed · record it to read its numbers." and "Found in Section 21
  (Echo Trial: The Drowned Court · guardian)", so the road shows while the numbers stay hidden.
- **Keyboard**: with a card focused, Enter collapsed it and set `aria-expanded="false"`; Space toggles the same way.
- **Phone**: at 390x844 the card measured 308.8px inside a 358.8px panel ending at 374.4px, no horizontal overflow.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle105-bestiary-detail-1280x720.png`, `cycle105-bestiary-detail-390x844.png`.
## 2026-11-16 review: memory fragment location hints (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Progress line**: with fragment_001 and fragment_002 owned the Memories tab read "2 / 40 fragments · 0 / 12 memories
  restored".
- **Hints**: 38 sealed fragments carried "Not yet found · the <biome>"; the first four read "Not yet found · the Forgotten
  Ruins". The two recovered fragments showed their text and no hint row.
- **Phone**: at 390x844 the panel measured 358.8px with no horizontal overflow.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle106-memory-hints-1280x720.png`.
## 2026-11-16 review: rage stances and elemental chips (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Calm**: a Section 1 run showed the HUD with the rage chip and edge tint hidden.
- **Frenzy**: **X** showed "Frenzy · x1.60" with a crimson edge tint.
- **Berserker**: a second **X** showed "Berserker · x1.35" and switched the tint to its ember variant.
- **Calm again**: a third **X** hid both the chip and the tint.
- **Phone**: at 390x844 there was no horizontal overflow and the Rage touch button was present.
- **Console**: 0 errors on the fresh server.
Captures: `docs/qa/cycle108-rage-frenzy-1280x720.png`, `cycle108-rage-berserker-1280x720.png`,
`cycle108-rage-frenzy-390x844.png`.
## 2026-11-16 review: five new enemy behaviours (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Codex**: the Bestiary listed 102 cards; seeding the five new ids read "5 / 102 recorded" with Bog Spitter, Brine
  Charger, Mire Warden, Prism Lancer and Quake Colossus revealed.
- **Detail**: Prism Lancer read "Defeated x3", "Health 150 / Damage 25 / XP 80" and "Section 4 (Prism Gardens), Section 22
  (The Gilded Reliquary)", proving the new records resolve against real sections.
- **Run**: Section 1 loaded with no horizontal overflow and 0 console errors, so the new sprite mappings and mud hazard
  code load cleanly in the running build.
Captures: `docs/qa/cycle109-bestiary-new-species-1280x720.png`.
## 2026-11-16 review: supply caps (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720** and **390x844**.
- **Kit line**: a fresh Section 1 run read "Bomb x2/4 [G] · Trap x1/3 [T]" beside the weapon and art lines.
- **Chips**: potions read "3/3" and mana read "1/3", so each carried supply shows its capacity.
- **Phone**: at 390x844 the HUD had no horizontal overflow and the same caps.
- **Console**: 0 errors.
Captures: `docs/qa/cycle110-supply-caps-1280x720.png`.
## 2026-11-17 review: headwear silhouettes and capes (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Helm**: a seeded Iron Helm drew a domed grey helm with a nose guard resting on the wanderer's head, not floating.
- **Circlet**: a seeded Oracle Circlet drew a thin gold band with a cyan gem, clearly a different silhouette.
- **Cape**: a seeded Ember Drape re-coloured the cloak red in the same frame, so head and cape read independently.
- **Layout**: no horizontal overflow and 0 console errors.
Captures: `docs/qa/cycle111-headwear-helm-crop.png`, `cycle111-headwear-circlet-cape.png`, `cycle111-headwear-view.png`.
## 2026-11-17 review: weapon-locked relics (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Mismatch**: with the sword held, a carried Duelist Mantle read "CARRIED · FILLS THE EMPTY ARMOR SLOT · NEEDS THE SPEAR
  STANCE" and its **Equip** button was disabled and greyed.
- **Match**: switching to stance 2 changed the same card to "ACTIVE WITH THE SPEAR STANCE" and enabled **Equip** without a
  reload, so the stance recompute works live.
- **Doll**: the seeded Iron Helm still drew on the bag doll beside the card.
- **Console**: 0 errors.
Captures: `docs/qa/cycle112-weapon-locked-1280x720.png`.
## 2026-11-17 review: weapon icons, icon-derived armor colour, head untouched (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Weapon icons**: the Relics bag showed five clearly different weapon icons — arming sword, polearm with a bell, a lit
  long sword, a void cleaver and a dagger — with Emberfang worn in the weapon slot.
- **Armor colour**: a seeded Duelist Mantle painted the robe the icon's crimson and a seeded Crystal Mail read as its
  teal, so the worn colour now matches the bag icon.
- **Head**: with a Duelist Mantle worn and no hat equipped, the wanderer's own hood stayed blue while the robe turned
  crimson, so armor no longer tints the head.
- **Console**: 0 errors.
Captures: `docs/qa/cycle113-weapon-names-icons.png`, `cycle113-weapon-icons-crop.png`,
`cycle114-hood-untouched.png`.
## 2026-11-17 review: doorway wall hangings (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Start room**: a Section 1 start room showed a mirrored pair of blue banners framing the east doorway, and a tapestry on
  the south wall face, so every threshold reads as one.
- **Behaviour**: hangings sat on the wall face beneath the actor layer, with no collision or pathing change.
- **Console**: 0 errors.
Captures: `docs/qa/cycle115-door-hangings.png`.
## 2026-11-17 review: the Chitin and Thunder vaults (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Chitin Vault**: a run at depth 23 loaded "Section 24 · The Chitin Vault" with the hive honeycomb floor, the waystone,
  wayfarer and doorway hangings all present.
- **Thunder Vault**: a run at depth 24 loaded "Section 25 · The Thunder Vault" cleanly.
- **Console**: 0 errors.
Captures: `docs/qa/cycle116-chitin-vault.png`, `cycle116-thunder-vault.png`.
## 2026-11-17 review: soundtrack wiring and the menu exception (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Fallback**: with no files in `assets/music/`, a Section 25 run loaded with the HUD live and 0 console errors, so the
  procedural ambience carried the floor exactly as before.
- **Menu**: the title and Sanctuary still call the procedural ambience, as the player asked, and a test pins that.
- **Generator**: `--dry-run` planned all 33 tracks; the real run refused to proceed without provider keys instead of
  writing placeholder audio.
Captures: none (audio-only change; the visual frame is unchanged).

## 2026-11-17 review: freezing enemies and ice floors (agent reviewer: kilo:1)

The running build was driven in Edge at **1280x720**.
- **Frost floor**: a seeded Frostbound Archive (Section 11) loaded with ice crystals along the walls, ice patches on the
  floor and the HUD live.
- **Freeze**: moving the walker onto an ice patch set the status chip to "Frozen", and the patch drew as a pale ring with
  frost spurs beneath them, then drained away.
- **Console**: 0 errors.
Captures: `docs/qa/cycle118-ice-floor.png`, `cycle118-ice-patch.png`.

## 2026-11-17 review: production bundle (agent reviewer: kilo:1)

The **built** game (`dist/` via `vite preview`) was driven in Edge at **1280x720**.
- **Hub**: the Sanctuary loaded with the Lorekeeper task asking for the renamed Choir Glaive.
- **Set Out**: read "Reach Section 27 to unlock", matching the 27-section descent.
- **Run**: Section 1 Forgotten Ruins loaded with the HUD, "Bomb x2/4" and door banners on every doorway.
- **Rage**: pressing X showed "Frenzy x1.60" with the red edge tint.
- **Console**: 0 errors.
Captures: `docs/qa/cycle119-prod-build.png`.

## 2026-11-17 review: tablet and desktop breakpoints (agent reviewer: kilo:1)

Earlier passes covered only 390x844 and 1280x720. This pass checked the sizes in between and above, in the **running dev
build**, with a seeded codex.

- **768x1024 (tablet portrait)**: the Sanctuary hub laid out as a three-column resident grid with the header stats wrapped
  cleanly; the Residences task chips already showed the renamed relics ("Wants Choir Glaive", "Wants Void Cleaver",
  "Wants Embergang"). The Recovered Memories screen showed Memories and Bestiary tabs, the filter bar, and 105 cards in
  two columns with "5 / 105 recorded"; Bog Spitter read "Defeated x4" with its field-guide line and Brine Charger
  "Defeated x5". 0 horizontal overflow.
- **1440x900 (desktop)**: the hub used a six-column resident row and a two-pane Places / Expedition layout with Set Out,
  Continue Expedition and Rest. 0 horizontal overflow.
- **1024x768**: 0 overflow.
- **Console**: 0 errors throughout.

Captures: `docs/qa/bp-hub-768x1024.png`, `bp-hub-1440x900.png`, `bp-bestiary-768x1024.png`, `bp-bestiary-1440x900.png`.

## 2026-11-28 review: headwear on the paper doll (agent reviewer: opencode:hy4-flash-free)

The running dev build was driven at an 800x600 viewport (captures scaled to 1280) with an Iron Helm, Ember Drape and Sun Core seeded through the walker in a resident room, then the relic bag opened with I.

- **Before**: with the Iron Helm worn, the doll's head stayed the walker's own dark hood, even though the head box above it showed the helm icon.
- **After**: a grey domed helm with a nose guard sat on the doll's head in the helm's own colours, while the red cloak and trinket glow stayed independent.
- **Four shapes**: Scout Hood drew a green cowl, Oracle Circlet a gold band with a cyan gem, and Void Visor a violet faceplate with a lavender eye slit - each matching the in-world silhouette and its own relic colours.
- **Layout**: zero horizontal overflow; the overlay is `pointer-events: none`, so the drag/click targets underneath still work.
- **Console**: 0 errors.

Captures: `docs/qa/cycle286-before-doll-helm.png`, `cycle286-after-doll-helm.png`, `cycle286-doll-hood.png`, `cycle286-doll-helm.png`, `cycle286-doll-circlet.png`, `cycle286-doll-visor.png`.

## 2026-11-29 sweep: every screen has a visual capture (agent reviewer: opencode:hy4-flash-free)

All 27 exported screens were rendered in the running dev build at 952x841 and captured into `docs/qa/cycle309-*.png`. `tests/comprehensive-coverage.test.ts` now requires a non-empty evidence file for every screen instead of only checking its name is referenced in `App.ts`/`main.ts`.

- **Reviewed**: title, prologue, Sanctuary hub, resident room, room menu, Set Out, dialogue, Reliquary, Cairn, Aspect Shrine, Reforge, Training Yard, Meditation Stone, Notice Board, Quest Log, Memories, Settings, Controls, Saves, Relics, Map, Merchant, Choose-an-Echo, Paused, Death, Victory and the error panel.
- **Observed**: the merchant stub read “You carry undefined shards” only because the synthetic sweep passed an empty rack object; the real App passes `world.player.shards`, and a re-capture with a valid rack read “You carry 42 shards.” No product defect was found in the sweep.
- **Console**: 0 errors across the sweep.

Captures: `docs/qa/cycle309-title.png`, `cycle309-prologue.png`, `cycle309-hub.png`, `cycle309-sanctuary.png`, `cycle309-sanctuary-menu.png`, `cycle309-expedition.png`, `cycle309-dialogue.png`, `cycle309-reliquary.png`, `cycle309-cairn.png`, `cycle309-aspect.png`, `cycle309-reforge.png`, `cycle309-training.png`, `cycle309-meditation.png`, `cycle309-notice.png`, `cycle309-quest-log.png`, `cycle309-memories.png`, `cycle309-settings.png`, `cycle309-controls.png`, `cycle309-saves.png`, `cycle309-inventory.png`, `cycle309-map.png`, `cycle309-shop.png`, `cycle309-choice.png`, `cycle309-pause.png`, `cycle309-death.png`, `cycle309-victory.png`, `cycle309-error.png`.

## 2026-11-29 populated-state sweep (agent reviewer: opencode:hy4-flash-free)

The earlier sweep rendered most screens with empty state. This one seeded a real kit: 640 echoes, eight vault relics, six carried relics with all five worn slots, 5/40 fragments, six bestiary entries, 6/12 restorations, a checkpoint at section 9 and a stocked merchant rack. Eight screens were re-rendered in the running build and captured into `docs/qa/cycle310-*.png`.

- **Defect found**: the Reliquary still said "No relic waits on the shrine yet" with eight relics in the vault. `reliquaryCaption()` now takes the vault count and reads "8 relics wait in the vault. Attune one to bring it on every expedition."; the empty-state wording is unchanged. Failing-first guard in `tests/ui-reliquary.test.ts`.
- **Item icons**: `tests/comprehensive-coverage.test.ts` now enumerates all eight HUD/pickup atlas icons (health, mana, stamina, memory fragment, shard and three weapon icons) in addition to the 28 relic icons.
- **Verified populated**: restoration progress bar and Fully restored rows; eight relic rows with icons in Reliquary and Reforge; 11 filled slots in the bag with the worn kit recoloured; a five-line stocked stall with correct shard count; Notice Board bonus progress at 4/4 and 4/5; recovered fragment text; unlocked Set Out checkpoints and vault relic list.
- **Console**: 0 errors.

Captures: `docs/qa/cycle310-hub.png`, `cycle310-reliquary.png`, `cycle310-reforge.png`, `cycle310-bag.png`, `cycle310-shop.png`, `cycle310-notice.png`, `cycle310-memories.png`, `cycle310-expedition.png`.

## 2026-11-29 populated sweep of the remaining screens (agent reviewer: opencode:hy4-flash-free)

The 19 screens not covered by the earlier populated sweep were re-rendered with a seeded career: 640 echoes, eight vault relics, six carried relics, 5/40 fragments, 12 runs, section 9 checkpoint, three victories, two trust hearts, a claimed chapter, daily 7/12 and weekly 19/40 progress, a two-offering Cairn, an attuned Emberfang and a stocked run kit. Captures: `docs/qa/cycle311-*.png` (19 files).

- **Reviewed**: title (continued save, 4/40 memories, 12 runs), Prologue with the destination-aware button, Sanctuary cards (Ready to claim and Give badges), room menu, dialogue with a claimable chapter, tribute and relic request, Cairn 2/3 with 90 starting shards, Aspect Shrine with Ember active, Training Yard with Dash Reach x2, Meditation Stone with 640 echoes and a chosen boon, Quest Log with 2 ready and 1 completed, Settings, Controls, map with visited rooms, pause summary, choice cards with earned ranks, death and victory recaps with itemised echoes, error panel and two-slot Saves screen.
- **Result**: no new product defect found; every screen rendered with its populated state and 0 console errors. The death/victory detail panels are intentionally sparse when no new feats or epilogue lines were seeded.

Captures: `docs/qa/cycle311-title.png`, `cycle311-prologue.png`, `cycle311-sanctuary.png`, `cycle311-sanctuary-menu.png`, `cycle311-dialogue.png`, `cycle311-cairn.png`, `cycle311-aspect.png`, `cycle311-training.png`, `cycle311-meditation.png`, `cycle311-quest-log.png`, `cycle311-settings.png`, `cycle311-controls.png`, `cycle311-map.png`, `cycle311-pause.png`, `cycle311-choice.png`, `cycle311-death.png`, `cycle311-victory.png`, `cycle311-error.png`, `cycle311-saves.png`.

## 2026-11-29 recap of settlement and error screens (agent reviewer: opencode:hy4-flash-free)

Re-captured death, victory and error with a full 1.9s settle, replacing the earlier mid-animation frames: all ten run-stat rows are now legible in `docs/qa/cycle311-death.png` and `cycle311-victory.png`.

- **Defect found**: `errorScreen` reused the `heading dead` treatment, so an operational failure looked like a combat defeat and inherited its crimson settle animation. It now uses `heading error` (amber, no defeat animation) and its Why/Fix panel is an assertive live region. Failing-first guard in `tests/ui-error-screen.test.ts` (2/2).

## 2026-11-29 resident room menu (agent reviewer: opencode:hy4-flash-free)

- **Defect**: every room menu showed the same subtitle "A quiet room in the Sanctuary" even though each interior has its own authored blurb, and its last button said "Title" where every other menu says "Title Screen". `sanctuaryMenuScreen` now resolves the building by name and uses its `blurb`, with the generic line only as a fallback, and names the button "Title Screen". Failing-first guard in `tests/ui-room-menu.test.ts` (2/2).
- **Verified**: The Forge menu now reads "Heat, hammer and a rack of half-finished blades." with the five buttons in `docs/qa/cycle311-sanctuary-menu.png`.

## 2026-11-29 keyboard and gamepad affordances (agent reviewer: opencode:hy4-flash-free)

- **Defect**: level-up cards rejected Enter/Space/gamepad confirm for 1.5s because synthetic clicks (`detail === 0`) still ran through the swing-click guard, and rerolling restarted the lockout. A synthetic click is now treated as deliberate; browser check: dispatching `detail: 0` on the first card immediately called `onPick('vitality')`.
- **Defect**: Back on the first-descent Prologue returned to Title instead of the Sanctuary. `showPrologue` now takes an optional back callback and the Set Out path passes `showHub`; the Title replay still goes to Title.
- **Defect**: the map canvas, the screen's primary content, had no accessible name. It now carries `role="img"` and a live label such as "Floor map: 1 rooms known, 3 cleared".
- **Defect**: Controls omitted the README's gamepad bindings for dash (RB), weapon switch (D-pad), bomb/trap (L3/R3), weapon art (LB) and card pick (B). All are now listed; the card tip says "1 / 2 / 3 or B".
- **Guards**: `tests/ui-key-affordances.test.ts` (4/4) failed on all four before the fix. Recaptured `docs/qa/cycle311-{choice,map,controls}.png`; 0 console errors.

## 2026-11-29 title and stall icons (agent reviewer: opencode:hy4-flash-free)

- **Defect**: a fresh title screen showed a greyed-out Continue button alongside the explanatory line "No expedition in progress". The dead action is now omitted; `docs/qa/cycle311-title.png` shows six live buttons and no disabled Continue.
- **Item graphics**: the inline bomb and trap stall icons gained gradient shading and highlight strokes, and the memory-chest pickup/shop icon received the shared bevel pass (74/74 audited assets brightened). `docs/qa/cycle310-shop.png` shows the stocked stall.
- **Guards**: `tests/title-icon-polish.test.ts` (3/3) failed on the old source/audit before the fix; comprehensive icon coverage now includes `memory_chest`.

## 2026-11-29 itemised run score on the end screens (agent reviewer: opencode:hy4-flash-free)

- **Defect**: `scoreRun` publishes an itemised `ScoreBreakdown` (ADR-035) but the victory and death screens printed only `Score N · best M`; the player could not audit the number persisted as their best. Both screens now render a `score-parts` line, and `App.endRun` passes `scoreParts: score.parts`.
- **Defect**: those parts did not add up to the total on story or nightmare (raw weights were multiplied only at the end). `scoreRun` now apportions the adjusted total with largest-remainder rounding, so every part is non-negative and `sum(parts) === total` at every difficulty.
- **Defect**: the ten-row stats panel was the only scrollable panel without region semantics. It now carries `tabindex="0"`, `role="region"`, `aria-label="Run summary"` and a cyan focus ring; `.echo-parts` also gained distinct styling.
- **Verified**: browser check on a nightmare victory showed `Score 7618` with parts summing to 7618, the gold audit line, and the labelled region; evidence in `docs/qa/cycle311-victory.png`.
- **Guards**: `tests/ui-victory-score.test.ts` (4/4) failed on all four before the fix; `tests/ui-echo-parts`, `tests/sim/score` and `tests/ui-scroll-regions` still pass (16/16 combined).

## 2026-11-29 save slots and codex state (agent reviewer: opencode:hy4-flash-free)

- **Defect**: a slot with a career record but no run printed the impossible "section 0"; it now clamps to section 1, matching the rest of the game.
- **Defect**: an orphaned expedition (run blob, no career) was labelled "Empty slot" and hid its meta line even though Delete was enabled. It now reads "Expedition in progress · no career saved in this slot", keeps its meta line, and loses the empty styling.
- **Defect**: opening Saves focused the disabled Play button, dropping keyboard focus to `<body>` in the default slot. `Screens.show()` now focuses the first control that does not match `:disabled`; browser check focused Export.
- **Defect**: switching the codex to Bestiary left the dialog named "Recovered Memories"; the tab handler now updates `aria-label` with the visible heading. Browser check: Recovered Memories → Bestiary.
- **Guards**: `tests/sanctuary-state-accuracy.test.ts` (4/4) failed on all four before the fix; existing saves/focus guards updated. Evidence in `docs/qa/cycle324-saves.png`.

## 2026-11-29 orphan import confirmation (agent reviewer: opencode:hy4-flash-free)

- **Defect**: Import gated on `slot.empty` (career absence), so importing into an orphaned expedition — which the same screen labels 'Expedition in progress' and protects with a Delete confirmation — silently destroyed the playable run in one click. It now uses the same `deleteSlotEnabled(slot)` owns-state predicate as Delete; genuinely empty slots stay frictionless.
- **Guards**: `tests/ui-saves-screen.test.ts` (8/8) failed before the fix. Browser check: orphan slot's Import button now reads 'Replace this slot?' and asks for confirmation; evidence `docs/qa/cycle327-import-confirm.png`.

## 2026-11-29 doll stances, settings hint and trinket overlay (agent reviewer: opencode:hy4-flash-free)

- **Defect**: the paper-doll weapon icon used one fixed position for all stances, hanging below the thrust spear blade. The blade now carries `data-stance` and CSS places sword/spear/greatsword icons at their authored heights; browser measured 49.9px / 34.5px / 51.2px on the 128px doll. Evidence `docs/qa/cycle329-doll-stances.png`.
- **Defect**: the Settings difficulty hint auto-placed into the 130px label column on desktop and wrapped to two lines. It now spans columns 2 to end (448px in the browser) like the checkbox hints, with a phone override. Evidence `docs/qa/cycle329-settings-hint.png`.
- **Defect**: the trinket orb orbited in root space and ignored the body's lean, squash and attack offset, unlike the blade and hat beside it. It now mirrors `body.x/body.y`, normalized scale and rotation.
- **Guards**: `tests/overlay-alignment.test.ts` (3/3) failed on all three before the fix; existing settings and gear-render guards still pass (8/8 combined).

## 2026-11-29 quest board and relic gifts (agent reviewer: opencode:hy4-flash-free)

- **Defect**: the Notice Board printed `questBonusNote(quest, entry.progress)` with the progress clamped to the base target, so the bonus counter froze at e.g. 10/12 forever while the dialogue and journal used raw progress. It now passes `questRawProgress(quest, snapshot)`; the note itself already clamps to the bonus target.
- **Defect**: giving a requested relic was a single plain click even though it permanently deletes the vault relic, its reforge rank and its attunement. It now uses `confirmButton('Give it for good?')`, consistent with every other irreversible action in these screens. Browser check: Give Iron Helm → Give it for good?; evidence `docs/qa/cycle330-relic-confirm.png`.
- **Guards**: `tests/quest-relic-state.test.ts` (2/2) failed before the fixes; the quest-board and confirm-action guards were updated to the corrected call count.

## 2026-11-29 shipped data mirror and quest log tab (agent reviewer: opencode:hy4-flash-free)

- **Defect**: `assets/data/equipment.json` shipped only 18 of the canonical 28 relics because `equipment` was absent from the manifest's data map, so the generator never refreshed it. The generator now advertises and mirrors the full table; verified 28/28 in both copies.

## 2026-11-29 exporting orphan runs and local dates (agent reviewer: opencode:hy4-flash-free)

## 2026-11-29 Set Out confirmation (agent reviewer: opencode:hy4-flash-free)

## 2026-11-29 attunement clearing and full-trust copy (agent reviewer: opencode:hy4-flash-free)

## 2026-11-29 field-guide encoding (agent reviewer: opencode:hy4-flash-free)

## 2026-11-29 upgrade emblems and supply caps (agent reviewer: opencode:hy4-flash-free)

- **Defect**: `upgradeEmblem()` matched stale ids and used broad `includes()` rules before exact ones, so `bolt_pierce`/`dash_strike` never reached the spear icon and 12 real ids shared the generic shard. It is now keyed to the ids in `upgrades.ts`, with the two spear techniques checked first; no upgrade falls through to the generic emblem.
- **Defect**: the bag showed bare counts for mana flasks, bombs and traps even though the sim defines carry caps and the shop enforces them, making capacity upgrades look inert. All four supply rows now display `count/cap`.
- **Guards**: `tests/upgrade-emblem-supplies.test.ts` (3/3) failed on all three before the fixes. Browser: spear icons for Piercing Bolt/Phantom Rush, health icons for guard/leech/flask, supplies 2/3, 1/3, 2/4, 1/3; evidence `docs/qa/cycle352-upgrade-emblem.png`.
