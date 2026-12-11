# Codebase Map & Symbol Catalog 🗺️

> **AUTO-GENERATED & VERIFIED BY `aikit update-kb`**
> This document catalogues source modules, types, and exported functions. See Map Coverage for any stack it does not index.

---

## 📊 Codebase Metrics
- **Total Python Modules**: `9`
- **Total Classes**: `0`
- **Total Top-Level Functions**: `120`
- **Total Class Methods**: `0`
- **Total Source Lines**: `5957`

## 🧭 Map Coverage
- **Indexed**: python (`9` module(s))
- **Not indexed by this map**: javascript (`1` file(s)), typescript (`515` file(s))

> Only the languages listed under Indexed are catalogued. A language above is reported as not indexed, never as verified by this map.

---

## 📦 Modules & Exported Symbols

### [`scripts/audit_art_pass.py`](scripts/audit_art_pass.py)
> *Compare regenerated actor/UI art with pinned git baselines to prove each finishing pass.*

**Size**: `85` lines

**Functions:**
- `def luminance(image)`
- `def baseline_for(rel, ref)`
- `def record(result, rel, ref)`
- `def main()`

---

### [`scripts/audit_commit_ranges.py`](scripts/audit_commit_ranges.py)
> *Generate the cumulative commit-range inventory used by the audit.*

**Size**: `139` lines

**Functions:**
- `def git(*args)` - *Run a git command in the project root with a hard timeout.*
- `def commit_rows()` - *Return `(short hash, subject)` for every content commit, oldest first.*
- `def deep_dive_ranges()` - *Ranges with a narrative section in the curated audit report.*
- `def build_inventory()`
- `def main()`

---

### [`scripts/generate_art_assets.py`](scripts/generate_art_assets.py)
> *Generate the Memory Reconstruction art set.*

**Size**: `4355` lines

**Functions:**
- `def rgba(color, alpha)`
- `def blank(cell)`
- `def ellipse(draw, cell, x0, y0, x1, y1, fill, outline, width)`
- `def rect(draw, cell, x0, y0, x1, y1, fill, outline, width, radius)`
- `def poly(draw, cell, points, fill, outline, width)`
- `def line(draw, cell, points, fill, width)`
- `def glow(img, paint, blur)`
- `def downsample(img, cell)`
- `def save_cell(img, cell, path)`
- `def mix(a, b, t)`
- `def player_scarf(state, t, bob)` - *Two trailing cloth tails that read as a scarf, not a checkmark.*
- `def scarf_ribbon(points, start_width, end_width)` - *Builds a tapered band from a mostly horizontal centerline.*
- `def player_frame(state, frame, frames, weapon)`
- `def _enemy_common(draw, cell, style, row, frame, t)`
- `def _enemy_eyes(draw, cell, cx, cy, style, spread, r)` - *Draws an archetype's eye motif.*
- `def _construct(draw, cell, style, row, frame, t)`
- `def _hunched(draw, cell, style, row, frame, t)`
- `def _scavenger(draw, cell, style, row, frame, t)` - *A lean rag-picker: bone mask, loot sack and one overlong claw arm.*
- `def _bombardier(draw, cell, style, row, frame, t)` - *A stout bomber: fuse hood, bomb bandolier and a round bomb in hand.*
- `def _cave_crawler(draw, cell, style, row, frame, t)` - *A low, wide cave dweller with oversized ears and long forearms.*
- `def _plague_caster(draw, cell, style, row, frame, t)` - *A thin plague doctor: long beak, wide hat and a vial staff.*
- `def _hive_guard(draw, cell, style, row, frame, t)` - *A bulky chitin guard: plated torso, mandibles and a barbed spear.*
- `def _archer(draw, cell, style, row, frame, t)` - *A skeletal archer: ribcage, skull, bow and a back quiver.*
- `def _wisp(draw, cell, style, row, frame, t)`
- `def _beast(draw, cell, style, row, frame, t)`
- `def _duelist(draw, cell, style, row, frame, t)`
- `def _keeper(draw, cell, style, row, frame, t)`
- `def _warden(draw, cell, style, row, frame, t)`
- `def _serpent(draw, cell, style, row, frame, t)`
- `def _matriarch(draw, cell, style, row, frame, t)`
- `def _regent(draw, cell, style, row, frame, t)`
- `def _sovereign(draw, cell, style, row, frame, t)`
- `def _giant(draw, cell, style, row, frame, t)`
- `def _queen(draw, cell, style, row, frame, t)`
- `def _cantor(draw, cell, style, row, frame, t)` - *The Void Cantor: a floating chorister whose lower body dissolves.*
- `def _oracle(draw, cell, style, row, frame, t)` - *A hovering seer: no feet, wide sleeves, a scrying orb held at the chest.*
- `def _herald(draw, cell, style, row, frame, t)` - *A tall banner-bearing wraith; the banner streams behind the shoulder.*
- `def _witch(draw, cell, style, row, frame, t)` - *A petal witch: wide hat, blooming gown, staff crowned with a blossom.*
- `def _tyrant(draw, cell, style, row, frame, t)`
- `def _hound(draw, cell, style, row, frame, t)`
- `def _hierophant(draw, cell, style, row, frame, t)`
- `def _behemoth(draw, cell, style, row, frame, t)`
- `def rim_light(img, color, offset, strength)` - *Lights the top-left silhouette edge so actors read against dark tiles.*
- `def bevel_light(img, color, strength)` - *A tight top-left bevel highlight shared by actor sheets and UI icons.*
- `def guardian_signature(draw, cell, style, seed)` - *Give a guardian variant its own crown, wing spread and trailing count.*
- `def enemy_frame(kind, row, frame, frames, cell)`
- `def tile_image(biome, tile_type, variant)`
- `def background_image(biome)`
- `def prop_image(kind)`
- `def ui_image(kind)`
- `def particle_image(kind)`
- `def banner_image()`
- `def build()`

---

### [`scripts/generate_graphics.py`](scripts/generate_graphics.py)
> *Generate graph visualizations for Memory Reconstruction game.*

**Size**: `103` lines

**Functions:**
- `def create_graph(path, category, index, size)` - *Create a network graph visualization with nodes and edges.*
- `def main()`

---

### [`scripts/generate_music.py`](scripts/generate_music.py)
> *Render the game's soundtrack through the Muse project.*

**Size**: `159` lines

**Functions:**
- `def fail(why, reason, fix)`
- `def readTracks()` - *The same track list the game imports, so prompts live in one place.*
- `def writeManifests(tracks)`
- `def rendered(trackId)`
- `def runMuse(args)`
- `def main()`

---

### [`scripts/generate_proper_graphics.py`](scripts/generate_proper_graphics.py)
> *Generate proper 2.5D-style sprites for Memory Reconstruction game.*

**Size**: `280` lines

**Functions:**
- `def draw_gradient(draw, size, colors)`
- `def add_outline(draw, bbox, color, width)`
- `def create_player_sprite(state, palette)`
- `def create_enemy_sprite(name, palette)`
- `def create_tileset_sprite(name, palette)`
- `def create_ui_icon(name, palette)`
- `def create_particle_sprite(name, palette)`
- `def main()`

---

### [`scripts/generate_relic_icons.py`](scripts/generate_relic_icons.py)
> *Draw one icon per relic in src/data/equipment.json into assets/sprites/ui/relic_<id>.png,*

**Size**: `473` lines

**Functions:**
- `def _diagonal_blade(d, tip, hilt, half_width, fill, edge, guard, grip, pommel)` - *A straight blade from hilt to tip with a crossguard, grip and pommel.*
- `def rusted_edge(img, d)`
- `def echo_dagger(img, d)`
- `def choir_staff(img, d)` - *Choir Glaive: a long polearm with a curved hymn-blade (the spear stance's relic).*
- `def void_cleaver(img, d)`
- `def ember_core(img, d)` - *Emberfang: a long sword whose blade is lit from within, the long-sword stance's relic.*
- `def _torso(d, fill, trim, collar)`
- `def scavenger_vest(img, d)`
- `def crystal_mail(img, d)`
- `def void_shroud(img, d)`
- `def mire_talisman(img, d)`
- `def colossus_plate(img, d)`
- `def duelist_mantle(img, d)`
- `def _cord(d)`
- `def ember_charm(img, d)`
- `def tide_lens(img, d)`
- `def thorn_ring(img, d)`
- `def clockwork_gear(img, d)`
- `def sun_core(img, d)`
- `def bog_crown(img, d)`
- `def soul_anchor(img, d)`
- `def storm_dial(img, d)`
- `def ember_ward(img, d)`
- `def scout_hood(img, d)`
- `def iron_helm(img, d)`
- `def oracle_circlet(img, d)`
- `def void_visor(img, d)`
- `def tattered_cloak(img, d)`
- `def tidecloak(img, d)`
- `def ember_drape(img, d)`
- `def void_mantle(img, d)`
- `def dominantColor(img)` - *The icon's most common saturated colour, as hue/sat/val.*
- `def main()`

---

### [`scripts/resize_sprites.py`](scripts/resize_sprites.py)
> *Resize every PNG sprite under a folder to 256x256 in place.*

**Size**: `31` lines

**Functions:**
- `def main(argv)`

---

### [`scripts/synthesize_music.py`](scripts/synthesize_music.py)
> *Synthesize the game's soundtrack locally, with no provider keys.*

**Size**: `332` lines

**Functions:**
- `def beat_seconds(bpm)`
- `def midi_to_hz(semitone, root)`
- `def loop_seconds_for(track)` - *Whole-bar loop length and render mode, shared by render() and verify().*
- `def render(track)` - *Render one track into a mono float buffer that loops seamlessly.*
- `def write_wav(path, pcm)`
- `def readTracks()`
- `def verify(tracks)` - *Check every manifest track has a playable, non-silent file.*
- `def main()`

---
