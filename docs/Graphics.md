# Graphics System - Memory Reconstruction

## Art Direction: Memory Light

Memory Reconstruction is a fragmented world rebuilt from remembered light. The
visual language contrasts **weathered matter** with **luminous memory**:

| Element | Palette | Meaning |
|---|---|---|
| Void | `#0A0A14`, `#1F2442` | erased history, deep shadow |
| Memory cyan | `#6FE7FF` | fragments, echoes, player light |
| Pale gold | `#FFD98A` | sanctuary, UI, recovered truth |
| Lavender | `#B89CFF` | crystal and echo magic |
| Ember | `#FF6B6B` | corruption, hazards, lost life |
| Sanctuary ivory | `#FFF4D0` | reconstruction, endings |

The Memory Walker is a hooded figure in indigo cloth with a cyan scarf, a gold
memory core and a shard blade. Enemies are readable silhouettes first: hunched
scavengers, stone constructs, drifting echoes, forest beasts, crystal duelists,
void wraiths and the radiant Keeper.

## Generated Asset Pipeline

All art is deterministic and regenerated with Pillow from the project root:

```bash
python scripts/generate_art_assets.py
```

The generator writes:

```text
assets/
  manifest.json                  runtime texture/shaders/data manifest
  data/sprite_atlas.json         frame, origin, animation and tile metadata
  data/graphics.assets.json      human-readable asset catalogue
  banner.png
  sprites/player/                12 stance strips (idle/walk/attack/dash
                                 × sword/spear/greatsword)
  sprites/enemies/               4x4 sheets: idle, walk, attack, death
  sprites/tilesets/              legacy side-view tiles (unused by the top-down renderer)
  sprites/backgrounds/           parallax backdrop per biome
  sprites/props/                 fountains, statues, doors, rifts, chests
  sprites/ui/                    health, mana, stamina, memory icons
  sprites/particles/             spark, smoke, blood, magic
```

Item icons have their own deterministic generator:

```bash
python scripts/generate_relic_icons.py
```

It writes one 64px icon per relic in `assets/sprites/ui/` and records each icon's
dominant colour in `src/data/relic_colors.json`, which is what tints the worn
robe and cloak. Both generators share one finishing pass, `rim_light`: mobs and
bosses have always used it to keep their top-left silhouette edge readable on
dark floors, and the walker's ten stance sheets and all relic icons now get the
same lift before they are written. Before/after evidence:
`docs/qa/cycle287-player-rim.png` and `docs/qa/cycle287-relic-rim.png`.

### Atlas model

`sprite_atlas.json` is the single source of truth for presentation:

- `player.animations[state]` - texture strip, frame count, FPS, loop flag.
- `enemies[id]` - 96x96 mob / 192x192 boss cells, 4 columns, 4 rows, origin
  and animation rows.
- `tilesets[biome]` - legacy side-view tiles; the game paints its top-down
  tiles at runtime instead (see Runtime).
- `props` - chests, wells, the exit rift, obstacle statues/trees/crystals and the
  six hooded residents (archivist, smith, gardener, warden, lamplighter,
  hearthkeeper).
- `ui` - shard, fragment and potion icons used by the HUD and pickups.
- `backgrounds` - the tiling backdrop drawn behind each biome's rooms.
- `particles` - spark, smoke, blood and magic effect sheets.

The atlas is bundled at build time, while the images are served from the
`assets` public directory. Both development and production use the same
`resolveAssetUrl` helper, so relative paths work under `base: './'`.

## Runtime

- **Tiles** are painted with Canvas2D when a floor loads (`src/view/tileArt.ts`),
  using the per-biome render palettes in `src/view/palette.ts`. Floors get
  subtle per-tile variants; walls show a lit brick face wherever floor lies to
  their south and a dark cap above it, which gives the 3/4 top-down depth.
  Gate tiles get the same floor and threshold treatment as doors, so a
  portcullis sits on a real floor. Floors beside walls receive
  ambient-occlusion overlays.
- **Actors** use the atlas sheets: the player's idle/walk/attack/dash strips
  (flipped by aim) and each enemy's idle/walk/attack/death rows. Enemy walk rows
  carry a small side-to-side body sway, and the view adds a vertical bob on top
  of it. Living enemy frames carry a soft top-left **rim light** derived from the
  alpha edge, so silhouettes separate from dark tiles. Elites add a crown and a
  pulsing amber floor ward; bosses add phase runic auras.
- **Backdrop** is a `TilingSprite` of the biome's `backgrounds` texture at 55%
  alpha behind the tile chunks, so the void between rooms carries atmosphere
  instead of reading as flat black. The biome colour stays as the base fill.
- **Atmosphere** is a per-biome pool of slow motes driven by
  `src/view/atmosphere.ts`. Each biome mixes up to three layers with their own
  texture, tint, motion and lifetime: ruins dust and falling grit, forest
  spores and leaves, cave mineral dust, crystal float, ash embers and soot,
  foundry embers, haze and ash, abyss bubbles, void drift, frost snow, tide
  bubbles, storm sleet, mire fireflies, spores and leaves, bloom petals and
  pollen, hive pollen, catacomb dust, and sanctuary gold. The field is
  presentation only and recycles within the camera view.
- **Lighting** is a screen-space darkness vignette centred on the player plus
  additive glows on the player, projectiles, pickups, glyphs and the rift.
  Wall torches cast a wide ambient wash with drifting embers, and below 28%
  health a pulsing red edge vignette grows with the missing health.
- **Layers**, bottom to top: backdrop, tiles, ground (telegraphs, glows,
  pickups), depth-sorted actors and props, effects, overlay (projectiles,
  health bars), then the vignette and hurt flash.
- The `.wgsl` shaders under `assets/shaders/` are not used by the renderer.

## Characters

| Asset | Silhouette | Motion |
|---|---|---|
| Memory Walker | hood, shadowed face with glowing eyes, forked two-tail scarf, shard blade | bob, scarf sway, hem sway, walk, slash arc, dash streaks |
| Scavenger | lean rags, bone mask, loot sack, one overlong claw arm | lope, lunge, rake |
| Guardian | blocky stone, cyan core | heavy march, slam |
| Memory Echo | floating orb, orbiting crystal | drift, pulse |
| Wildling | antlered forest beast | prowl |
| Spirit | antlered ghost with trailing tail | float |
| Cave Dweller | low wide body, huge ears, planted forearms | scuttle |
| Ash Bombardier | stout barrel body, bomb bandolier, fuse hood | waddle, lob |
| Plague Chanter | thin robe, beaked mask, vial staff | drift, cast |
| Hive Guard | chitin plates, mandibles, barbed spear | march, thrust |
| Hive Drone | three-eyed wisp, bomb sling | hover, lob |
| Solder Wisp | ember core with flame tail | flicker, cast |
| Catacomb Archer | ribcage, skull, bow and quiver | draw, loose |
| Crystal Golem | faceted mass, crystal growths | stomp |
| Shadow | hooded cloak, hollow eyes | phase drift |
| Crystal Guardian | slim armor, rapier | duelist sweep |
| Prism Entity | faceted gem body | orbit |
| Void Walker | elongated rift | glide |
| The Forgotten | broken armor, empty helm | relentless |
| The Keeper | gold robe, halo, staff | judgment |

The hound and warden families read by silhouette rather than tint: the grave
hound keeps the skull-and-ribs base, the magma hound adds a cracked lava hide
and flame tail, the cinder hound trails smoke plumes, and the cinder and frost
wardens carry ember scars or ice spikes.

The duelist and oracle families add their own signatures: the crystal guardian
floats crystal shards, the bone knight shows rib lines and a skull crest, the
tide caller trails water ribbons, and the frost oracle wears ice spikes.

## Residents and rooms

The six Sanctuary residents share one silhouette: a hood brim over a shadowed
face with a bright gaze, a shoulder mantle, cuffed arms, a hem band and a role
prop (open tome, hammer and apron, shears, crested spear, hung lantern, ladle
and steaming bowl). They are drawn to read at the 58 px in-world height.

The recurring room furniture is drawn to be recognisable at a glance: the ruins
statue is a weathered memorial (stepped plinth, bowed hood, planted sword, moss
and cracks) and the forest tree is a forked gnarled trunk under a layered
canopy.

## Biomes

Ruins use sandstone and memory dust; the forest adds emerald canopy and spores;
caves use slate and cyan veins; crystal gardens use violet facets; the void is
near-black with cyan rifts; the sanctuary is ivory and gold.

## Verification

- `npm test` checks that every image the atlas references exists.
- `npm run build` copies `assets/` into `dist/` and bundles the atlas metadata.

## Actor art review

All 12 player stance strips and 65 enemy sheets were rendered from the running build into `docs/qa/cycle312-actor-overview.png`, with one cropped evidence image per sheet in `docs/qa/sprites/`. `tests/comprehensive-coverage.test.ts` requires a non-empty capture for every sheet, so a missing sprite cannot ship with a green suite. The sweep found no broken or duplicate sheet.

## Frame-row and icon review

Every enemy sheet's four animation rows (idle, walk, attack, death) and every player strip's full frame sequence were exported to `docs/qa/sprites/rows/`. A pixel audit found no blank or identical frames. All 36 shipped HUD, pickup and relic icons plus the memory-chest prop used by the shop were rendered in the running build (`docs/qa/cycle313-icon-review.png`) and exported individually to `docs/qa/icons/`; no icon was missing or duplicated.

`tests/comprehensive-coverage.test.ts` now requires a non-empty row capture per sheet and an icon capture per shipped icon, alongside the earlier first-frame and screen-evidence guards.

## Shared bevel pass

Every living enemy frame and every HUD/pickup icon now receives `bevel_light()`, a tight top-left edge highlight on top of the wider rim light. `scripts/generate_art_assets.py` owns the pass; `scripts/audit_art_pass.py` compares the regenerated art with the git baseline and writes `docs/qa/art-pass-audit.json`. All 73 enemy and UI images gained lit pixels, with before/after pairs in `docs/qa/cycle314-enemy-bevel.png` and `docs/qa/cycle314-icon-bevel.png`. The audit artifact is guarded by `tests/art-bevel-pass.test.ts`.

## Shop and pickup icon polish

The memory-chest prop doubles as the shop's relic line and a world pickup; it now receives the same `bevel_light()` pass as UI icons, and `scripts/audit_art_pass.py` reports all 74 enemy, UI and chest images brightened. The two inline SVG stall icons (bomb and trap) gained gradient shading and a highlight stroke so they match the painted flasks. Evidence: `docs/qa/icons/memory_chest.png` and `docs/qa/cycle310-shop.png`; guards in `tests/title-icon-polish.test.ts`.

## Bevel on the walker and every relic icon (Cycle 320)

`player_frame()` now applies `bevel_light()` after its rim light, and `generate_relic_icons.py` does the same for all 28 icons before writing them. The derived `relic_colors.json` palette was regenerated from the lit icons. Side-by-side evidence: `docs/qa/cycle320-player-idle.png`, `cycle320-crystal-mail.png` and `cycle320-tidecloak.png`.

The gear recolour passes now classify every pixel from one untouched snapshot via `recolorArmorAndCape()`. Previously a `crystal_mail` robe (hue 197.5) was repainted by the cape pass whenever a cloak was worn; the failing guard measured hue 217.4 instead of 197.5. The art audit still reports 74/74 brightened assets.

## Stance-aware weapon glow (Cycle 321)

`drawWeaponRelic()` used one fixed sword line for every stance. `weaponGlowLine()` now supplies a distinct display-space highlight for sword, spear and greatsword, and `syncGear()` mirrors the body's normalized lean, squash and swing offset onto the glow layer so it stays on the blade through attacks and dashes. Guard: `tests/weapon-glow-stance.test.ts` (2/2), which failed before the change.

## Gear renderer agreement (Cycle 322)

`dollArt.ts` still recoloured robe and cape in two separate passes on a mutating buffer, so a `crystal_mail` robe plus any cape showed the same colour on the inventory doll while the in-game walker showed two. It now calls the same `recolorArmorAndCape()` snapshot helper as `armorTextures.ts`.

The headwear overlay mirrored the body's flip, lean and squash but not its attack swing offset, so a hat slid off the head in the aim direction while the weapon glow stayed attached. `headwearG.position` now follows `body.x` and `body.y`. Guard: `tests/gear-render-consistency.test.ts` (2/2), failing before the change. Evidence: `docs/qa/cycle322-paper-doll.png`.

## Full-class pixel audit (Cycle 323)

`scripts/audit_art_pass.py` now audits **114/114** assets, not just the 74 mob/HUD/chest images: the 12 player stance sheets and 28 relic icons are compared against the pinned pre-bevel commit `632c041`, while the earlier classes keep their original HEAD baseline cache. Measured lift: 12 player sheets (min +394 pixels), 28 relic icons (min +3), 65 enemies (min +1762), 8 HUD icons (min +24), chest. `tests/art-audit-coverage.test.ts` (2/2) failed before the change and asserts every class is present and positive.

## Distinct guardian silhouettes (Cycle 325)

Six late guardians reused earlier bosses' alpha masks exactly (IoU 1.000) despite an explicit own-silhouette policy; the reuse actually spanned 16 pairs across 13 guardians once the full guardian set was compared. `guardian_signature()` now gives each variant its own deterministic crown spike count, wing spread and trailing count, and their sheets were regenerated. `tests/guardian-mask-iou.test.ts` decodes PNG alpha with a dependency-free reader and compares every guardian idle frame: **325 pairs, max IoU 0.860** (was 1.000), none at or above 0.9. Evidence: `docs/qa/cycle325-guardian-silhouettes.png`.

## Item icon fidelity (Cycle 326)

The Choir Glaive's haft dominated `dominantColor`, so its icon read brown/gold (26.2°) while the worn blade glowed violet (247.7°). The blade is now larger and saturated, making the icon's dominant hue 253.2° — within 6° of the glow. The three relic icons whose shared bevel barely registered (storm dial, tide lens, soul anchor) gained explicit lit crescents/edges; their audit lifts are now 116, 96 and 152 pixels respectively, with no relic icon below 20. Guards: `tests/item-icon-fidelity.test.ts` (2/2, both failing before). Evidence: `docs/qa/cycle326-item-icons.png`.

## Storm oracle and trinket hue (Cycle 327)

`tempestOracle` authored `"storm": True` but `_oracle` never consumed the flag, so its 16 alpha frames were pixel-identical to `tideCaller` (IoU 1.000). A forked-bolt and jagged-crest branch now gives it its own silhouette (IoU 0.777). Also, the storm-dial trinket orb was cyan (194.4°) over a blue icon (214.3°), the only trinket outside the icon-palette contract; its glow is now 0x69afff (~212°). Guards: `tests/oracle-signature.test.ts` (2/2) and a new trinket loop in `tests/item-icon-fidelity.test.ts` (3/3), all failing before. Evidence: `docs/qa/cycle327-oracle.png`.

## Beast and hydra identities (Cycle 328)

`briarWolf` and `thunderBrute` shared the wildling's alpha mask exactly (IoU 1.000) because `_beast` drew the same antlered quadruped for every non-slug, non-mechanical style. The wolf now has a thorn ridge and bushy tail (IoU 0.780) and the brute has shoulder plates and forward horns (IoU 0.672). The Salt Orchard Hydra drew one head despite its 'each head flowers' field-guide line; `_matriarch` now flowers three heads (`heads: 3`), with five distinct eye clusters in the idle frame. Guards: `tests/mob-identity.test.ts` (3/3), all failing before the change. Evidence: `docs/qa/cycle328-beasts.png` and `cycle328-hydra.png`.

## Hound and warden signatures (Cycle 331)

`graveHound` and `nullHound` both authored `"grave": True`, which `_hound` never read, so their alpha masks were byte-identical (IoU 1.000). The grave hound now has bone plaques and a ritual crest; the null hound switched to a `void` flag with spectral tails and a horned crown (IoU 0.786). `stormWarlord` likewise authored `"storm": True` without a consumer in `_warden`; forked lightning horns and a crest now render. Guards: `tests/mob-signature-completion.test.ts` (3/3), failing before. Evidence: `docs/qa/cycle331-hounds.png` and `cycle331-warden.png`; audit still 114/114.

## Full death animation (Cycle 332)

`sheets.ts` hard-coded `row('death', 3)` with a comment claiming the fourth frame was blank. Pixel inspection showed the fourth frame is a distinct fading pose (max alpha 105), and the atlas declares 4 frames for all 65 enemies, so the loader was silently discarding the end of every death animation. It now uses the atlas count. Guards: `tests/death-frame-count.test.ts` (2/2, failing before). Browser check: scavenger, guardian, graveHound, stormWarlord, saltOrchardHydra and nullHound all load 4 death frames at 6 fps; evidence `docs/qa/cycle332-death-frames.png`.

## Armor and cape icon families (Cycle 333)

`duelist_mantle` occupied the armor slot but was drawn as a flared cloak, so its icon contradicted the red robe it actually dyes. It now uses the shared `_torso()` silhouette with crimson mantle trim (alpha IoU with `scavenger_vest` 1.000). `ember_drape` duplicated `tidecloak`'s smooth cloak outline (IoU 0.986); it now has a pointed flame hem (IoU 0.908). Guards: `tests/armor-icon-family.test.ts` (2/2), failing before. Evidence: `docs/qa/cycle333-{armor-icon,cape-icons}.png`; audit still 114/114.

## Skitterer archetype (Cycle 335)

Both `skitterer` mobs (`gutter_runner`, first-floor; `bone_picker`) fell through `ARCHETYPES[behavior] ?? 'melee'` and charged in with a generic strike, despite data speeds of 118/126 and a circling lunge telegraph in the AI. `skitterer` now maps to `skirmisher`; browser check confirms both resolve to `skirmisher` with a `lunge` attack. Guard: `tests/skitterer-archetype.test.ts` (2/2), failing before. Evidence: `docs/qa/cycle335-skitterer.png`.

## Void shroud and brine hulk identities (Cycle 337)

`void_shroud` was the last armor-slot relic drawn without `_torso()` — a free-standing cloak (IoU with the vest 0.758). It now shares the torso silhouette with a void hood trim (IoU 0.970), and every armor icon is guarded at >=0.85. `brineHulk` duplicated `bogLeech`'s slug mask exactly (IoU 1.000); a `barnacle` flag now draws a plated hump and shell plates (IoU 0.700). Guards: `tests/armor-icon-family.test.ts` and `tests/mob-signature-completion.test.ts` (7/7 combined), failing before. Evidence: `docs/qa/cycle337-{void-shroud,hulk}.png`; audit 114/114.

## Wisp, gunner and siren signatures (Cycle 338)

Three dedicated sheets were exact alpha copies of a cousin: `prismWisp` and `hiveDrone` both used `echo`'s floating orb (IoU 1.000), `harborGunner` used the skeletal bowman despite rifle lore, and `sirenCaller` wore `petalWitch`'s blossom gown despite calling lightning. `_wisp` now draws crystal shards and wax wings, `_archer` swaps bow/quiver for a rifle and bandolier, and `_witch` adds a forked lightning crest. IoUs: echo/prismWisp 0.836, echo/hiveDrone 0.680, catacombArcher/harborGunner 0.699, petalWitch/sirenCaller 0.832. Guards: `tests/family-identity.test.ts` (3/3), failing before. Evidence: `docs/qa/cycle338-{wisps,gunner-siren}.png`; audit 114/114.

## Bestiary thumbnail tint (Cycle 343)

`beastArt` cut the raw donor sheet for all 63 sheet-borrowing species, so codex art ignored the per-species tint that gives each creature its in-game identity. Thumbnails now multiply the crop by `enemyDef(id).tint` through a cached canvas pass, matching `ActorView`'s live body tint. Guard: `tests/bestiary-tint.test.ts` (1/1), failing before. Browser: tinted borrowers now resolve to data-URL thumbnails in the Bestiary; evidence `docs/qa/cycle343-bestiary-tint.png`.

## Scavenger and gale signatures (Cycle 346)

Four species (`scavenger`, `stormSquire`, `gutterRunner`, `gloomStalker`) shared one byte-identical alpha mask because `_scavenger` consumed no style flag, and `galeArcher` duplicated `catacombArcher` because `_archer` only forked on `rifle`. New branches add a storm crest/shield, a rat snout/tail, a veiled hood, and wind ribbons respectively. IoUs vs their donors: 0.828 / 0.818 / 0.837 / 0.847 (all were 1.000). Guards: `tests/family-identity.test.ts` (5/5), failing before. Evidence: `docs/qa/cycle346-{scavengers,gale}.png`; audit 114/114.

## Drowned duelist and frost oracle signatures (Cycle 348)

`tideReaver` used the plain `_duelist` art and was a near-copy of `boneKnight` (IoU 0.977); `frostOracle`'s three tiny diamonds left it a near-copy of `tideCaller` (IoU 0.979). The reaver now has a drowned wave crest and broad second cutlass (IoU 0.636), and the frost oracle tall ice shards (IoU 0.830). Guards: `tests/family-identity.test.ts` and `tests/oracle-signature.test.ts` (9/9 combined), failing before. Evidence: `docs/qa/cycle348-{duelist,frost}.png`; audit 114/114.

## The Forgotten's own sheet (Cycle 349)

A single legacy override in `SPRITE_KEYS` sent the void guardian `forgotten` to `forgottenGiant`, leaving its purpose-built cracked-remnant sheet loaded but never drawn. The override now resolves to `forgotten` (atlas texture `sprites/enemies/forgotten.png`, boss display height 144). Guard: `tests/boss-sheets.test.ts` (3/3, failing before). Browser: `enemyDef('forgotten', true)` resolves to the dedicated sheet; evidence `docs/qa/cycle349-forgotten-sheet.png`.

## The Hearth interior floor (Cycle 350)

`hearthkeeper` authored `theme: 'bloom'`, but `interiorDeco()` had no bloom case, leaving The Hearth the only resident room with a completely plain floor. It now paints a warm keeper ring and ember moss (17 decor tiles, was 0). Guard: `tests/sanctuary-room-floors.test.ts` (1/1), failing before. Browser counts: archivist 17, smith 29, gardener 40, warden 20, lamplighter 3, hearthkeeper 17. Evidence `docs/qa/cycle350-hearth-floor.png`.

## Cinder hound and dash stances (Cycle 353)

`cinderHound`'s three translucent torso ellipses could not change an alpha mask, leaving it a near-copy of `magmaHound` (IoU 0.955). Ember spines and a ragged jaw now differentiate it (IoU 0.817). Player dash strips shared one hard-coded blade angle and hand for all stances (IoU up to 0.959); dash now derives its angle from each stance's resting pose with a stance-specific hand and motion trail (IoUs 0.923 / 0.870 / 0.861). Guards: `tests/family-identity.test.ts` and `tests/stance-dash-sheets.test.ts` (8/8 combined), failing before. Evidence: `docs/qa/cycle353-{hound,dash}.png`; audit 114/114.
