"""Generate the Memory Reconstruction art set.

Theme: a shattered world rebuilt from memory-light. The palette moves from
weathered sandstone and deep indigo through emerald, crystal violet and void
black toward radiant sanctuary gold.

Run from the project root:
    python scripts/generate_art_assets.py

The generator is deterministic (fixed seeds), dependency-free beyond Pillow,
and writes every frame, tile, icon and atlas description used by the runtime.
"""

from __future__ import annotations

import json
import math
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
SRC_DATA = ROOT / "src" / "data"
SPRITES = ASSETS / "sprites"

SS = 4
PLAYER_CELL = 64
ENEMY_CELL = 96
BOSS_CELL = 192
TILE = 32
TILE_COLUMNS = 4
TILE_ROWS = ["empty", "floor", "wall", "platform", "hazard", "water", "ladder", "door", "secret"]
TILE_ROW_INDEX = {name: index for index, name in enumerate(TILE_ROWS)}

Outline = (9, 10, 18, 255)
Shadow = (4, 5, 12, 95)

PLAYER = {
    "outline": (10, 11, 22, 255),
    "cloak_dark": (31, 36, 66, 255),
    "cloak": (52, 62, 108, 255),
    "cloak_light": (86, 104, 166, 255),
    "scarf_dark": (42, 148, 178, 255),
    "scarf": (111, 231, 255, 255),
    "scarf_light": (204, 250, 255, 255),
    "gold": (255, 217, 138, 255),
    "skin": (233, 198, 160, 255),
    "skin_shadow": (173, 132, 105, 255),
    "boot": (23, 25, 40, 255),
    "blade": (205, 238, 255, 255),
    "blade_core": (255, 255, 255, 255),
    "eye": (150, 247, 255, 255),
}

ENEMY_STYLES = {
    "scavenger": {
        "kind": "scavenger",
        "body": (78, 58, 52, 255),
        "light": (132, 98, 80, 255),
        "cloth": (103, 78, 62, 255),
        "accent": (255, 166, 83, 255),
        "eye": (255, 108, 60, 255),
        "scale": 0.9,
    },
    "guardian": {
        "kind": "construct",
        "guardian": True,
        "body": (74, 74, 88, 255),
        "light": (122, 122, 140, 255),
        "cloth": (96, 82, 62, 255),
        "accent": (111, 231, 255, 255),
        "eye": (170, 250, 255, 255),
        "scale": 1.0,
    },
    "echo": {
        "kind": "wisp",
        "body": (112, 104, 176, 255),
        "light": (190, 178, 246, 255),
        "cloth": (72, 62, 126, 255),
        "accent": (220, 206, 255, 255),
        "eye": (250, 250, 255, 255),
        "scale": 0.92,
    },
    "wildling": {
        "kind": "beast",
        "body": (56, 96, 60, 255),
        "light": (112, 164, 98, 255),
        "cloth": (40, 68, 44, 255),
        "accent": (190, 255, 144, 255),
        "eye": (255, 226, 106, 255),
        "scale": 0.95,
    },
    "spirit": {
        "kind": "wisp",
        "body": (72, 132, 122, 255),
        "light": (160, 226, 198, 255),
        "cloth": (44, 84, 82, 255),
        "accent": (210, 255, 222, 255),
        "eye": (250, 255, 228, 255),
        "scale": 1.0,
        "antlers": True,
        "eyes": "glare",
    },
    "caveDweller": {
        "kind": "cave_crawler",
        "body": (116, 112, 122, 255),
        "light": (174, 168, 180, 255),
        "cloth": (78, 76, 88, 255),
        "accent": (124, 216, 255, 255),
        "eye": (222, 248, 255, 255),
        "scale": 0.86,
        "ears": True,
    },
    "crystalGolem": {
        "kind": "construct",
        "body": (104, 72, 168, 255),
        "light": (176, 140, 240, 255),
        "cloth": (56, 40, 96, 255),
        "accent": (116, 244, 255, 255),
        "eye": (236, 255, 255, 255),
        "scale": 1.08,
        "crystals": True,
    },
    "shadow": {
        "kind": "wisp",
        "body": (26, 24, 42, 255),
        "light": (62, 52, 92, 255),
        "cloth": (16, 15, 28, 255),
        "accent": (166, 104, 255, 255),
        "eye": (214, 170, 255, 255),
        "scale": 1.04,
        "eyes": "hollow",
    },
    "crystalGuardian": {
        "kind": "duelist",
        "crystal": True,
        "body": (118, 88, 190, 255),
        "light": (204, 178, 255, 255),
        "cloth": (72, 50, 122, 255),
        "accent": (255, 132, 232, 255),
        "eye": (255, 244, 255, 255),
        "scale": 1.0,
    },
    "prismEntity": {
        "kind": "wisp",
        "body": (114, 140, 240, 255),
        "light": (188, 220, 255, 255),
        "cloth": (72, 76, 160, 255),
        "accent": (255, 160, 236, 255),
        "eye": (255, 255, 255, 255),
        "scale": 0.94,
        "shards": True,
        "eyes": "many",
    },
    "voidWalker": {
        "kind": "wisp",
        "body": (18, 18, 30, 255),
        "light": (54, 50, 82, 255),
        "cloth": (10, 10, 20, 255),
        "accent": (74, 226, 255, 255),
        "eye": (255, 70, 110, 255),
        "scale": 1.12,
        "rift": True,
        "eyes": "single",
    },
    "forgotten": {
        "kind": "construct",
        "body": (54, 52, 64, 255),
        "light": (102, 98, 116, 255),
        "cloth": (38, 36, 48, 255),
        "accent": (134, 120, 160, 255),
        "eye": (226, 212, 255, 255),
        "scale": 1.16,
        "broken": True,
        "eyes": "hollow",
    },
    "keeper": {
        "kind": "keeper",
        "body": (232, 208, 148, 255),
        "light": (255, 245, 208, 255),
        "cloth": (188, 154, 84, 255),
        "accent": (255, 226, 128, 255),
        "eye": (255, 255, 240, 255),
        "scale": 1.18,
    },
    "cogHound": {
        "kind": "beast",
        "mechanical": True,
        "body": (124, 98, 62, 255),
        "light": (196, 158, 96, 255),
        "cloth": (74, 58, 38, 255),
        "accent": (255, 179, 71, 255),
        "eye": (255, 214, 128, 255),
        "scale": 0.98,
    },
    "solderWisp": {
        "kind": "wisp",
        "solder": True,
        "body": (186, 128, 58, 255),
        "light": (255, 206, 128, 255),
        "cloth": (110, 72, 34, 255),
        "accent": (255, 196, 96, 255),
        "eye": (255, 250, 220, 255),
        "scale": 0.94,
        "eyes": "slits",
    },
    "bogLeech": {
        "kind": "beast",
        "slug": True,
        "body": (62, 88, 58, 255),
        "light": (124, 158, 92, 255),
        "cloth": (40, 58, 40, 255),
        "accent": (184, 224, 106, 255),
        "eye": (240, 255, 180, 255),
        "scale": 1.02,
        "eyes": "single",
    },
    "plagueCaster": {
        "kind": "plague_caster",
        "body": (84, 106, 72, 255),
        "light": (150, 176, 118, 255),
        "cloth": (52, 68, 48, 255),
        "accent": (212, 240, 128, 255),
        "eye": (240, 255, 200, 255),
        "scale": 1.0,
        "ears": True,
        "eyes": "slits",
    },
    "cinderWarden": {
        "kind": "warden",
        "cinder": True,
        "body": (78, 54, 46, 255),
        "light": (196, 118, 68, 255),
        "cloth": (52, 36, 32, 255),
        "accent": (255, 138, 76, 255),
        "eye": (255, 240, 190, 255),
        "scale": 1.25,
    },
    "frostWarden": {
        "kind": "warden",
        "frost": True,
        "body": (70, 100, 124, 255),
        "light": (176, 220, 244, 255),
        "cloth": (44, 66, 86, 255),
        "accent": (159, 212, 255, 255),
        "eye": (240, 252, 255, 255),
        "scale": 1.25,
    },
    "leviathan": {
        "kind": "serpent",
        "body": (42, 78, 96, 255),
        "light": (108, 176, 196, 255),
        "cloth": (26, 50, 64, 255),
        "accent": (92, 232, 255, 255),
        "eye": (200, 255, 255, 255),
        "scale": 1.3,
        "eyes": "single",
    },
    "thornMatriarch": {
        "kind": "matriarch",
        "body": (92, 62, 84, 255),
        "light": (196, 132, 176, 255),
        "cloth": (58, 40, 60, 255),
        "accent": (255, 154, 216, 255),
        "eye": (255, 240, 255, 255),
        "scale": 1.28,
    },
    "forgottenGiant": {
        "kind": "giant",
        "body": (62, 58, 74, 255),
        "light": (124, 116, 144, 255),
        "cloth": (44, 40, 56, 255),
        "accent": (170, 150, 210, 255),
        "eye": (230, 220, 255, 255),
        "scale": 1.35,
    },
    "clockworkRegent": {
        "kind": "regent",
        "body": (116, 92, 58, 255),
        "light": (224, 185, 106, 255),
        "cloth": (70, 54, 34, 255),
        "accent": (255, 196, 96, 255),
        "eye": (255, 246, 200, 255),
        "scale": 1.3,
    },
    "mireSovereign": {
        "kind": "sovereign",
        "body": (56, 82, 60, 255),
        "light": (132, 170, 104, 255),
        "cloth": (36, 54, 42, 255),
        "accent": (200, 232, 120, 255),
        "eye": (255, 250, 190, 255),
        "scale": 1.32,
        "eyes": "many",
    },
    "bombardier": {
        "kind": "bombardier",
        "body": (96, 62, 40, 255),
        "light": (186, 132, 82, 255),
        "cloth": (58, 38, 26, 255),
        "accent": (255, 170, 80, 255),
        "eye": (255, 240, 190, 255),
        "scale": 1.0,
    },
    "hiveDrone": {
        "kind": "wisp",
        "waxWings": True,
        "body": (176, 128, 40, 255),
        "light": (245, 196, 96, 255),
        "cloth": (104, 72, 22, 255),
        "accent": (255, 220, 120, 255),
        "eye": (255, 255, 220, 255),
        "scale": 0.96,
        "eyes": "many",
    },
    "hiveGuard": {
        "kind": "hive_guard",
        "body": (96, 70, 36, 255),
        "light": (190, 150, 76, 255),
        "cloth": (56, 40, 20, 255),
        "accent": (255, 196, 96, 255),
        "eye": (255, 240, 200, 255),
        "scale": 1.16,
        "ears": True,
        "eyes": "many",
    },
    "catacombArcher": {
        "kind": "archer",
        "body": (78, 82, 78, 255),
        "light": (164, 160, 140, 255),
        "cloth": (44, 50, 50, 255),
        "accent": (143, 216, 200, 255),
        "eye": (220, 255, 245, 255),
        "scale": 1.0,
        "eyes": "slits",
    },
    "boneKnight": {
        "kind": "duelist",
        "bone": True,
        "body": (96, 94, 82, 255),
        "light": (206, 198, 170, 255),
        "cloth": (48, 54, 52, 255),
        "accent": (143, 216, 200, 255),
        "eye": (220, 255, 245, 255),
        "scale": 1.08,
    },
    "hiveQueen": {
        "kind": "queen",
        "body": (92, 62, 24, 255),
        "light": (214, 164, 84, 255),
        "cloth": (52, 34, 12, 255),
        "accent": (255, 208, 110, 255),
        "eye": (255, 250, 220, 255),
        "scale": 1.34,
    },
    "boneTyrant": {
        "kind": "tyrant",
        "body": (84, 82, 72, 255),
        "light": (206, 198, 168, 255),
        "cloth": (38, 44, 43, 255),
        "accent": (143, 216, 200, 255),
        "eye": (220, 255, 245, 255),
        "scale": 1.36,
    },
    "graveHound": {
        "kind": "hound",
        "grave": True,
        "body": (104, 100, 88, 255),
        "light": (206, 198, 170, 255),
        "cloth": (54, 56, 52, 255),
        "accent": (143, 216, 200, 255),
        "eye": (220, 255, 245, 255),
        "scale": 1.08,
        "eyes": "glare",
    },
    "voidCantor": {
        "kind": "cantor",
        "body": (58, 50, 84, 255),
        "light": (142, 126, 194, 255),
        "cloth": (34, 28, 52, 255),
        "accent": (170, 150, 255, 255),
        "eye": (220, 230, 255, 255),
        "scale": 1.30,
        "eyes": "many",
    },
    "choirHierophant": {
        "kind": "hierophant",
        "body": (78, 104, 128, 255),
        "light": (196, 230, 248, 255),
        "cloth": (42, 60, 80, 255),
        "accent": (150, 230, 255, 255),
        "eye": (255, 255, 250, 255),
        "scale": 1.34,
    },
    "hollowBehemoth": {
        "kind": "behemoth",
        "body": (54, 48, 70, 255),
        "light": (140, 126, 172, 255),
        "cloth": (30, 26, 42, 255),
        "accent": (190, 160, 255, 255),
        "eye": (230, 220, 255, 255),
        "scale": 1.38,
    },
    # Late-section enemies that used to borrow older sheets with only a tint.
    "magmaHound": {
        "kind": "hound",
        "magma": True,
        "body": (62, 28, 20, 255),
        "light": (154, 82, 52, 255),
        "cloth": (30, 15, 12, 255),
        "accent": (255, 142, 62, 255),
        "eye": (255, 226, 150, 255),
        "scale": 1.0,
        "eyes": "glare",
    },
    "cinderHound": {
        "kind": "hound",
        "cinder": True,
        "body": (52, 34, 28, 255),
        "light": (132, 98, 74, 255),
        "cloth": (26, 18, 14, 255),
        "accent": (255, 170, 92, 255),
        "eye": (255, 238, 190, 255),
        "scale": 1.0,
        "eyes": "glare",
    },
    "tideCaller": {
        "kind": "oracle",
        "tide": True,
        "body": (30, 64, 78, 255),
        "light": (108, 180, 196, 255),
        "cloth": (17, 37, 46, 255),
        "accent": (120, 240, 220, 255),
        "eye": (204, 255, 250, 255),
        "scale": 1.0,
    },
    "frostOracle": {
        "kind": "oracle",
        "frost": True,
        "body": (44, 62, 80, 255),
        "light": (152, 190, 214, 255),
        "cloth": (25, 37, 50, 255),
        "accent": (191, 233, 255, 255),
        "eye": (240, 252, 255, 255),
        "scale": 1.0,
    },
    "ashHerald": {
        "kind": "herald",
        "body": (58, 32, 24, 255),
        "light": (140, 92, 68, 255),
        "cloth": (30, 16, 12, 255),
        "accent": (255, 152, 82, 255),
        "eye": (255, 240, 196, 255),
        "scale": 1.05,
    },
    "petalWitch": {
        "kind": "witch",
        "body": (62, 34, 58, 255),
        "light": (150, 98, 140, 255),
        "cloth": (34, 18, 32, 255),
        "accent": (255, 154, 216, 255),
        "eye": (255, 228, 246, 255),
        "scale": 1.0,
    },
    # --- Sunken Tideways: drowned press gangs in teal steel and brine ---
    "tideReaver": {
        "kind": "duelist",
        "drowned": True,
        "body": (52, 84, 96, 255),
        "light": (140, 200, 210, 255),
        "cloth": (28, 48, 58, 255),
        "accent": (127, 212, 193, 255),
        "eye": (230, 255, 250, 255),
        "scale": 1.0,
    },
    "brineHulk": {
        "kind": "beast",
        "slug": True,
        "barnacle": True,
        "body": (58, 88, 78, 255),
        "light": (130, 180, 150, 255),
        "cloth": (36, 58, 50, 255),
        "accent": (140, 230, 190, 255),
        "eye": (240, 255, 220, 255),
        "scale": 1.12,
    },
    "harborGunner": {
        "kind": "archer",
        "rifle": True,
        "body": (56, 72, 84, 255),
        "light": (130, 170, 185, 255),
        "cloth": (32, 44, 54, 255),
        "accent": (127, 212, 193, 255),
        "eye": (220, 255, 245, 255),
        "scale": 1.0,
        "eyes": "slits",
    },
    "sirenCaller": {
        "kind": "witch",
        "siren": True,
        "body": (44, 66, 88, 255),
        "light": (120, 180, 205, 255),
        "cloth": (24, 40, 56, 255),
        "accent": (140, 235, 255, 255),
        "eye": (235, 252, 255, 255),
        "scale": 1.05,
    },
    # --- Howling Spire: the militant order in stormplate and grey ---
    "stormSquire": {
        "kind": "scavenger",
        "storm": True,
        "body": (84, 96, 122, 255),
        "light": (168, 188, 216, 255),
        "cloth": (58, 70, 96, 255),
        "accent": (201, 216, 255, 255),
        "eye": (255, 220, 120, 255),
        "scale": 0.95,
    },
    "galeArcher": {
        "kind": "archer",
        "gale": True,
        "body": (70, 82, 110, 255),
        "light": (150, 172, 205, 255),
        "cloth": (44, 54, 76, 255),
        "accent": (201, 216, 255, 255),
        "eye": (240, 246, 255, 255),
        "scale": 1.0,
        "eyes": "slits",
    },
    "thunderBrute": {
        "kind": "beast",
        "brute": True,
        "body": (72, 80, 108, 255),
        "light": (150, 168, 205, 255),
        "cloth": (48, 56, 78, 255),
        "accent": (255, 215, 130, 255),
        "eye": (255, 240, 190, 255),
        "scale": 1.08,
    },
    "tempestOracle": {
        "kind": "oracle",
        "storm": True,
        "body": (58, 70, 100, 255),
        "light": (160, 182, 220, 255),
        "cloth": (36, 46, 68, 255),
        "accent": (201, 216, 255, 255),
        "eye": (245, 250, 255, 255),
        "scale": 1.0,
    },
    # --- Melee bosses: full duelist/warden rigs at boss scale ---
    "drownedBlademaster": {
        "kind": "duelist",
        "drowned": True,
        "body": (40, 70, 84, 255),
        "light": (130, 195, 205, 255),
        "cloth": (22, 42, 52, 255),
        "accent": (127, 255, 220, 255),
        "eye": (235, 255, 250, 255),
        "scale": 1.0,
    },
    "stormWarlord": {
        "kind": "warden",
        "storm": True,
        "body": (66, 76, 104, 255),
        "light": (170, 190, 225, 255),
        "cloth": (44, 52, 74, 255),
        "accent": (255, 200, 110, 255),
        "eye": (255, 236, 180, 255),
        "scale": 1.25,
    },
    # --- Second wave: deepen the early and middle rosters ---
    "gutterRunner": {
        "kind": "scavenger",
        "runner": True,
        "body": (96, 78, 58, 255),
        "light": (178, 150, 112, 255),
        "cloth": (66, 54, 42, 255),
        "accent": (255, 196, 120, 255),
        "eye": (255, 230, 170, 255),
        "scale": 0.9,
        "eyes": "slits",
    },
    "briarWolf": {
        "kind": "beast",
        "thorn": True,
        "body": (58, 92, 52, 255),
        "light": (130, 180, 110, 255),
        "cloth": (40, 64, 38, 255),
        "accent": (170, 255, 150, 255),
        "eye": (255, 240, 170, 255),
        "scale": 1.0,
    },
    "gloomStalker": {
        "kind": "scavenger",
        "stalker": True,
        "body": (48, 56, 84, 255),
        "light": (110, 126, 168, 255),
        "cloth": (32, 38, 58, 255),
        "accent": (150, 180, 255, 255),
        "eye": (200, 225, 255, 255),
        "scale": 0.95,
        "eyes": "slits",
    },
    "prismWisp": {
        "kind": "wisp",
        "prism": True,
        "body": (128, 92, 150, 255),
        "light": (225, 175, 240, 255),
        "cloth": (88, 60, 110, 255),
        "accent": (150, 240, 255, 255),
        "eye": (255, 240, 255, 255),
        "scale": 1.0,
    },
    "nullHound": {
        "kind": "hound",
        "void": True,
        "body": (38, 34, 52, 255),
        "light": (110, 100, 140, 255),
        "cloth": (26, 24, 38, 255),
        "accent": (184, 156, 255, 255),
        "eye": (220, 200, 255, 255),
        "scale": 1.02,
    },
    "slagGolem": {
        "kind": "construct",
        "body": (84, 62, 48, 255),
        "light": (168, 120, 88, 255),
        "cloth": (60, 44, 36, 255),
        "accent": (255, 150, 70, 255),
        "eye": (255, 200, 130, 255),
        "scale": 1.1,
    },
    # Late guardians own their sheets: a boss that arrives wearing an earlier
    # boss's silhouette reads as a recolor instead of a new threat.
    "dreadChampion": {
        "kind": "duelist",
        "dual": True,
        "bone": True,
        "body": (74, 54, 46, 255),
        "light": (206, 176, 120, 255),
        "cloth": (42, 32, 34, 255),
        "accent": (255, 210, 120, 255),
        "eye": (255, 240, 190, 255),
        "scale": 1.34,
        "eyes": "glare",
    },
    "reliquaryWarden": {
        "kind": "construct",
        "guardian": True,
        "body": (128, 118, 96, 255),
        "light": (226, 210, 160, 255),
        "cloth": (86, 78, 58, 255),
        "accent": (255, 226, 138, 255),
        "eye": (170, 250, 255, 255),
        "scale": 1.12,
    },
    "ruinWarlord": {
        "kind": "warden",
        "cinder": True,
        "body": (48, 44, 40, 255),
        "light": (120, 112, 96, 255),
        "cloth": (28, 26, 24, 255),
        "accent": (255, 180, 90, 255),
        "eye": (255, 230, 170, 255),
        "scale": 1.3,
    },
    "abyssalRevenant": {
        "kind": "serpent",
        "body": (48, 30, 80, 255),
        "light": (126, 86, 184, 255),
        "cloth": (28, 18, 48, 255),
        "accent": (196, 120, 255, 255),
        "eye": (240, 210, 255, 255),
        "scale": 1.4,
        "eyes": "many",
    },
    "saltOrchardHydra": {
        "kind": "matriarch",
        "heads": 3,
        "body": (168, 176, 158, 255),
        "light": (232, 236, 216, 255),
        "cloth": (96, 120, 88, 255),
        "accent": (180, 250, 170, 255),
        "eye": (250, 255, 230, 255),
        "scale": 1.3,
    },
    "chitinSovereign": {
        "kind": "queen",
        "body": (58, 110, 104, 255),
        "light": (150, 206, 186, 255),
        "cloth": (30, 68, 64, 255),
        "accent": (190, 255, 214, 255),
        "eye": (230, 255, 240, 255),
        "scale": 1.36,
    },
    "stormSovereign": {
        "kind": "regent",
        "storm": True,
        "body": (52, 58, 88, 255),
        "light": (140, 158, 210, 255),
        "cloth": (32, 36, 60, 255),
        "accent": (214, 232, 255, 255),
        "eye": (255, 246, 200, 255),
        "scale": 1.34,
    },
    "firstMemory": {
        "kind": "keeper",
        "body": (196, 218, 236, 255),
        "light": (250, 252, 255, 255),
        "cloth": (140, 168, 196, 255),
        "accent": (111, 231, 255, 255),
        "eye": (255, 255, 255, 255),
        "scale": 1.22,
    },
}

# Variants that share a base rig need a large, deterministic silhouette
# difference; a different palette alone reads as the same threat twice.
GUARDIAN_SIGNATURES = {
    "firstMemory": 1,
    "chitinSovereign": 2,
    "saltOrchardHydra": 3,
    "stormSovereign": 4,
    "abyssalRevenant": 5,
    "ruinWarlord": 6,
    "frostWarden": 7,
    "stormWarlord": 8,
    "crystalGolem": 9,
    "reliquaryWarden": 10,
    "crystalGuardian": 11,
    "drownedBlademaster": 12,
    "dreadChampion": 13,
    "forgotten": 14,
}

BIOME_ART = {
    "ruins": {
        "dark": (58, 48, 42, 255),
        "base": (116, 94, 78, 255),
        "light": (188, 158, 126, 255),
        "accent": (242, 208, 150, 255),
        "hazard": (198, 72, 58, 255),
        "water": (64, 102, 116, 255),
        "foliage": (112, 138, 84, 255),
    },
    "forest": {
        "dark": (20, 46, 28, 255),
        "base": (52, 94, 54, 255),
        "light": (122, 174, 92, 255),
        "accent": (196, 255, 154, 255),
        "hazard": (214, 92, 62, 255),
        "water": (44, 110, 112, 255),
        "foliage": (80, 150, 78, 255),
    },
    "caves": {
        "dark": (32, 32, 46, 255),
        "base": (72, 72, 92, 255),
        "light": (146, 146, 174, 255),
        "accent": (124, 216, 255, 255),
        "hazard": (255, 122, 62, 255),
        "water": (52, 78, 110, 255),
        "foliage": (104, 138, 122, 255),
    },
    "crystal": {
        "dark": (60, 38, 102, 255),
        "base": (126, 78, 186, 255),
        "light": (224, 172, 255, 255),
        "accent": (255, 148, 232, 255),
        "hazard": (255, 104, 176, 255),
        "water": (94, 98, 188, 255),
        "foliage": (128, 214, 216, 255),
    },
    "void": {
        "dark": (8, 8, 16, 255),
        "base": (34, 32, 56, 255),
        "light": (98, 94, 136, 255),
        "accent": (96, 236, 255, 255),
        "hazard": (255, 58, 92, 255),
        "water": (38, 42, 78, 255),
        "foliage": (62, 56, 96, 255),
    },
    "tide": {
        "dark": (14, 34, 41, 255),
        "base": (46, 90, 102, 255),
        "light": (116, 178, 188, 255),
        "accent": (127, 212, 193, 255),
        "hazard": (255, 90, 90, 255),
        "water": (30, 80, 95, 255),
        "foliage": (110, 190, 170, 255),
    },
    "storm": {
        "dark": (27, 34, 51, 255),
        "base": (90, 107, 140, 255),
        "light": (186, 202, 232, 255),
        "accent": (201, 216, 255, 255),
        "hazard": (255, 179, 71, 255),
        "water": (70, 90, 130, 255),
        "foliage": (170, 190, 220, 255),
    },
    "ash": {
        "dark": (36, 26, 22, 255),
        "base": (102, 66, 52, 255),
        "light": (178, 128, 96, 255),
        "accent": (255, 138, 76, 255),
        "hazard": (255, 92, 58, 255),
        "water": (96, 64, 48, 255),
        "foliage": (200, 140, 80, 255),
    },
    "abyss": {
        "dark": (16, 28, 36, 255),
        "base": (44, 74, 96, 255),
        "light": (110, 170, 196, 255),
        "accent": (111, 231, 255, 255),
        "hazard": (255, 90, 106, 255),
        "water": (30, 70, 90, 255),
        "foliage": (86, 190, 180, 255),
    },
    "frost": {
        "dark": (52, 66, 82, 255),
        "base": (128, 152, 172, 255),
        "light": (214, 230, 242, 255),
        "accent": (191, 233, 255, 255),
        "hazard": (255, 107, 107, 255),
        "water": (140, 180, 210, 255),
        "foliage": (220, 240, 250, 255),
    },
    "bloom": {
        "dark": (34, 22, 36, 255),
        "base": (100, 66, 102, 255),
        "light": (196, 140, 196, 255),
        "accent": (255, 154, 216, 255),
        "hazard": (255, 90, 150, 255),
        "water": (110, 90, 140, 255),
        "foliage": (140, 220, 160, 255),
    },
    "sanctuary": {
        "dark": (112, 86, 36, 255),
        "base": (196, 160, 94, 255),
        "light": (255, 244, 208, 255),
        "accent": (255, 224, 124, 255),
        "hazard": (255, 168, 94, 255),
        "water": (178, 214, 230, 255),
        "foliage": (224, 214, 144, 255),
    },
    "foundry": {
        "dark": (36, 28, 22, 255),
        "base": (92, 76, 58, 255),
        "light": (196, 150, 88, 255),
        "accent": (255, 179, 71, 255),
        "hazard": (255, 120, 60, 255),
        "water": (110, 90, 70, 255),
        "foliage": (140, 120, 80, 255),
    },
    "mire": {
        "dark": (18, 28, 22, 255),
        "base": (54, 78, 58, 255),
        "light": (122, 154, 96, 255),
        "accent": (184, 224, 106, 255),
        "hazard": (140, 210, 110, 255),
        "water": (44, 88, 74, 255),
        "foliage": (86, 128, 74, 255),
    },
    "hive": {
        "dark": (30, 20, 10, 255),
        "base": (88, 62, 32, 255),
        "light": (200, 150, 76, 255),
        "accent": (255, 196, 96, 255),
        "hazard": (255, 140, 60, 255),
        "water": (120, 90, 40, 255),
        "foliage": (180, 130, 60, 255),
    },
    "catacomb": {
        "dark": (16, 22, 22, 255),
        "base": (64, 72, 72, 255),
        "light": (176, 172, 148, 255),
        "accent": (143, 216, 200, 255),
        "hazard": (120, 200, 180, 255),
        "water": (60, 84, 82, 255),
        "foliage": (140, 136, 116, 255),
    },
}

BACKGROUND_ART = {
    "ruins": dict(top=(16, 18, 34), bottom=(74, 62, 52), silhouette=(42, 38, 40), accent=(242, 196, 128)),
    "forest": dict(top=(9, 24, 28), bottom=(38, 74, 52), silhouette=(18, 42, 34), accent=(168, 255, 156)),
    "caves": dict(top=(10, 12, 24), bottom=(50, 50, 66), silhouette=(24, 24, 36), accent=(118, 220, 255)),
    "crystal": dict(top=(22, 12, 42), bottom=(104, 56, 152), silhouette=(48, 28, 76), accent=(255, 148, 232)),
    "void": dict(top=(3, 3, 9), bottom=(24, 22, 40), silhouette=(8, 8, 16), accent=(92, 232, 255)),
    "sanctuary": dict(top=(32, 28, 48), bottom=(180, 144, 84), silhouette=(104, 82, 42), accent=(255, 236, 166)),
    "ash": dict(top=(14, 6, 4), bottom=(96, 48, 26), silhouette=(40, 22, 14), accent=(255, 138, 76)),
    "abyss": dict(top=(3, 10, 14), bottom=(24, 62, 78), silhouette=(10, 28, 36), accent=(111, 231, 255)),
    "frost": dict(top=(18, 26, 34), bottom=(150, 186, 206), silhouette=(70, 92, 108), accent=(191, 233, 255)),
    "bloom": dict(top=(18, 8, 22), bottom=(92, 56, 92), silhouette=(40, 24, 44), accent=(255, 154, 216)),
    "foundry": dict(top=(10, 8, 6), bottom=(92, 66, 36), silhouette=(38, 28, 18), accent=(255, 190, 90)),
    "mire": dict(top=(6, 12, 10), bottom=(42, 68, 48), silhouette=(18, 32, 24), accent=(180, 230, 110)),
    "hive": dict(top=(10, 6, 3), bottom=(92, 64, 28), silhouette=(40, 26, 10), accent=(255, 196, 96)),
    "catacomb": dict(top=(4, 6, 6), bottom=(54, 62, 62), silhouette=(20, 26, 26), accent=(143, 216, 200)),
    "tide": dict(top=(4, 14, 18), bottom=(26, 74, 88), silhouette=(10, 36, 44), accent=(127, 212, 193)),
    "storm": dict(top=(10, 14, 26), bottom=(74, 92, 128), silhouette=(32, 40, 58), accent=(201, 216, 255)),
}


# ---------------------------------------------------------------------------
# Drawing helpers
# ---------------------------------------------------------------------------


def rgba(color: tuple[int, int, int], alpha: int = 255) -> tuple[int, int, int, int]:
    return (color[0], color[1], color[2], alpha)


def blank(cell: int) -> Image.Image:
    return Image.new("RGBA", (cell * SS, cell * SS), (0, 0, 0, 0))


def ellipse(draw: ImageDraw.ImageDraw, cell: int, x0: float, y0: float, x1: float, y1: float,
            fill=None, outline=None, width: int = 2) -> None:
    size = cell * SS
    scale = max(1.0, cell / 64)
    draw.ellipse(
        [int(x0 * size), int(y0 * size), int(x1 * size), int(y1 * size)],
        fill=fill,
        outline=outline,
        width=max(1, int(width * SS * scale)),
    )


def rect(draw: ImageDraw.ImageDraw, cell: int, x0: float, y0: float, x1: float, y1: float,
         fill=None, outline=None, width: int = 2, radius: float = 0.0) -> None:
    size = cell * SS
    coords = [int(x0 * size), int(y0 * size), int(x1 * size), int(y1 * size)]
    if radius > 0:
        draw.rounded_rectangle(
            coords,
            radius=int(radius * size),
            fill=fill,
            outline=outline,
            width=max(1, int(width * SS * max(1.0, cell / 64))),
        )
    else:
        draw.rectangle(
            coords,
            fill=fill,
            outline=outline,
            width=max(1, int(width * SS * max(1.0, cell / 64))),
        )


def poly(draw: ImageDraw.ImageDraw, cell: int, points: list[tuple[float, float]],
         fill=None, outline=None, width: int = 2) -> None:
    size = cell * SS
    coords = [(int(x * size), int(y * size)) for x, y in points]
    draw.polygon(coords, fill=fill, outline=outline, width=max(1, int(width * SS * max(1.0, cell / 64))))


def line(draw: ImageDraw.ImageDraw, cell: int, points: list[tuple[float, float]],
         fill, width: int = 2) -> None:
    size = cell * SS
    coords = [(int(x * size), int(y * size)) for x, y in points]
    draw.line(coords, fill=fill, width=max(1, int(width * SS * max(1.0, cell / 64))), joint="curve")


def glow(img: Image.Image, paint, blur: float = 3.0) -> None:
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    paint(ImageDraw.Draw(layer))
    layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
    img.alpha_composite(layer)


def downsample(img: Image.Image, cell: int) -> Image.Image:
    # Area-average keeps pixel art crisp; LANCZOS softened every edge.
    return img.resize((cell, cell), Image.BOX)


def save_cell(img: Image.Image, cell: int, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    downsample(img, cell).save(path)


def mix(a: tuple[int, ...], b: tuple[int, ...], t: float) -> tuple[int, ...]:
    length = min(len(a), len(b))
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(length))


# ---------------------------------------------------------------------------
# Player
# ---------------------------------------------------------------------------


def player_scarf(
    state: str, t: float, bob: float
) -> tuple[list[tuple[float, float]], list[tuple[float, float]]]:
    """Two trailing cloth tails that read as a scarf, not a checkmark.

    The main tail is longer than the old four-point zigzag and the short tail
    sits below it, so the silhouette keeps a forked ribbon at gameplay scale.
    """
    wave = math.sin(t * math.tau) * 0.012
    if state == "dash":
        main = [(0.44, 0.405 + bob), (0.35, 0.43), (0.25, 0.45 + wave * 0.4),
                (0.14, 0.46), (0.04, 0.455 + wave * 0.5)]
        short = [(0.44, 0.435 + bob), (0.36, 0.47), (0.28, 0.49 + wave * 0.4),
                 (0.21, 0.485)]
    elif state == "attack":
        main = [(0.44, 0.405 + bob), (0.36, 0.435 + wave * 0.6), (0.27, 0.465 - wave * 0.3),
                (0.17, 0.49 + wave * 0.4), (0.08, 0.49)]
        short = [(0.44, 0.44 + bob), (0.37, 0.48), (0.30, 0.51 + wave * 0.4),
                 (0.24, 0.52)]
    elif state == "walk":
        step = math.sin(t * math.tau + 0.6) * 0.01
        main = [(0.44, 0.40 + bob), (0.36, 0.44 + step), (0.28, 0.48 - step),
                (0.20, 0.51 + step), (0.12, 0.53)]
        short = [(0.44, 0.44 + bob), (0.37, 0.49 - step), (0.31, 0.53 + step),
                 (0.26, 0.55)]
    else:
        main = [(0.44, 0.40 + bob), (0.36, 0.44 + wave * 0.5), (0.28, 0.48 - wave * 0.3),
                (0.20, 0.51 + wave * 0.4), (0.12, 0.53)]
        short = [(0.44, 0.44 + bob), (0.37, 0.49), (0.31, 0.53 + wave * 0.3),
                 (0.26, 0.55)]
    return main, short


def scarf_ribbon(points: list[tuple[float, float]], start_width: float,
                 end_width: float) -> list[tuple[float, float]]:
    """Builds a tapered band from a mostly horizontal centerline.

    The tails always run leftward, so a vertical width offset keeps the polygon
    simple; perpendicular offsets self-intersect on the wavy centerline and the
    polygon fill then collapses into a thin smear at 64px.
    """
    top: list[tuple[float, float]] = []
    bottom: list[tuple[float, float]] = []
    last = len(points) - 1
    for i, (x, y) in enumerate(points):
        width = start_width + (end_width - start_width) * (i / last)
        top.append((x, y - width))
        bottom.append((x, y + width))
    return top + list(reversed(bottom))


def player_frame(state: str, frame: int, frames: int, weapon: str = "sword") -> Image.Image:
    cell = PLAYER_CELL
    img = blank(cell)
    draw = ImageDraw.Draw(img)
    pal = PLAYER
    t = frame / frames
    cycle = math.sin(t * math.tau)
    if state == "idle":
        bob = cycle * 0.011
    elif state == "attack":
        bob = cycle * 0.008
    else:
        bob = abs(cycle) * 0.012
    lean = 0.06 if state == "dash" else 0.0
    # Walk stride was 1.6px at gameplay size and read as gliding; 0.05 puts
    # a visible 3px lead on each alternating foot.
    step = math.sin(t * math.tau) if state == "walk" else 0.0
    stride = 0.05 if state == "walk" else 0.025
    hem = math.sin(t * math.tau + 0.7) * (0.016 if state == "walk" else 0.007)
    main_scarf, short_scarf = player_scarf(state, t, bob)

    def paint_glow(g: ImageDraw.ImageDraw) -> None:
        line(g, cell, main_scarf, rgba(pal["scarf"][:3], 60), 3)
        ellipse(g, cell, 0.465, 0.39 + bob, 0.535, 0.46 + bob, fill=pal["eye"])
        ellipse(g, cell, 0.50, 0.28 + bob, 0.55, 0.33 + bob, fill=pal["eye"])

    ellipse(draw, cell, 0.25, 0.84, 0.74, 0.93, fill=Shadow)
    glow(img, paint_glow, 3.0)

    # Scarf tails behind the body: mid-tone cloth with a lit top edge.
    cloth = mix(pal["scarf_dark"], pal["scarf"], 0.45)
    for tail, widths in ((short_scarf, (0.022, 0.007)), (main_scarf, (0.034, 0.010))):
        points = scarf_ribbon(tail, *widths)
        poly(draw, cell, points, fill=cloth)
        line(draw, cell, points[: len(tail)], pal["scarf"], 1)

    # Legs and boots.
    left_x = 0.43 + step * stride
    right_x = 0.55 - step * stride
    if state == "dash":
        left_x, right_x = 0.39, 0.49
    rect(draw, cell, left_x - 0.045, 0.66 + bob, left_x + 0.035, 0.85, fill=pal["cloak_dark"], outline=pal["outline"], width=2, radius=0.02)
    rect(draw, cell, right_x - 0.035, 0.66 + bob, right_x + 0.045, 0.85, fill=pal["cloak_dark"], outline=pal["outline"], width=2, radius=0.02)
    rect(draw, cell, left_x - 0.055, 0.81, left_x + 0.045, 0.88, fill=pal["boot"], outline=pal["outline"], width=2, radius=0.018)
    rect(draw, cell, right_x - 0.045, 0.81, right_x + 0.055, 0.88, fill=pal["boot"], outline=pal["outline"], width=2, radius=0.018)

    # Cloak and torso.
    cloak = [
        (0.37 + lean, 0.35 + bob),
        (0.63 + lean, 0.35 + bob),
        (0.72, 0.78 + hem * 0.3),
        (0.63, 0.86 + hem),
        (0.55, 0.79 - hem * 0.4),
        (0.49, 0.87 - hem),
        (0.42, 0.80 + hem * 0.4),
        (0.29, 0.78 - hem * 0.3),
    ]
    poly(draw, cell, cloak, fill=pal["cloak"], outline=pal["outline"], width=3)
    # Golden embroidered hem trim along the bottom edge of the cloak.
    line(draw, cell, [(0.29, 0.77 - hem * 0.3), (0.42, 0.79 + hem * 0.4), (0.49, 0.86 - hem),
                      (0.55, 0.78 - hem * 0.4), (0.63, 0.85 + hem), (0.72, 0.77 + hem * 0.3)],
         pal["gold"], 1)
    poly(draw, cell, [(0.40 + lean, 0.37 + bob), (0.55 + lean, 0.36 + bob), (0.51, 0.72), (0.43, 0.76)],
         fill=pal["cloak_light"])
    rect(draw, cell, 0.37, 0.62, 0.63, 0.66, fill=pal["gold"], outline=pal["outline"], width=1, radius=0.01)
    # Memory core.
    poly(draw, cell, [(0.51, 0.46), (0.55, 0.50), (0.51, 0.55), (0.47, 0.50)], fill=pal["scarf_light"], outline=pal["outline"], width=1)
    # Gold scarf clasp at the left shoulder.
    ellipse(draw, cell, 0.408, 0.392 + bob, 0.452, 0.432 + bob,
            fill=pal["gold"], outline=pal["outline"], width=1)
    ellipse(draw, cell, 0.423, 0.405 + bob, 0.437, 0.419 + bob, fill=pal["scarf_light"])

    # Arms.
    if state == "attack":
        line(draw, cell, [(0.42, 0.42), (0.55, 0.47), (0.67, 0.48)], pal["cloak_dark"], 6)
        line(draw, cell, [(0.42, 0.42), (0.55, 0.47), (0.67, 0.48)], pal["cloak_light"], 3)
    else:
        line(draw, cell, [(0.40, 0.43), (0.34, 0.56), (0.36 + step * 0.01, 0.66)], pal["cloak_dark"], 5)
        line(draw, cell, [(0.61, 0.43), (0.68, 0.55), (0.66 - step * 0.01, 0.65)], pal["cloak_dark"], 5)

    # Hood and face. The face sits deep in shade with only the eyes catching
    # light, so the walker reads at gameplay size instead of as a blank oval.
    ellipse(draw, cell, 0.38, 0.20 + bob, 0.62, 0.45 + bob, fill=pal["cloak_dark"], outline=pal["outline"], width=3)
    poly(draw, cell, [(0.39, 0.29 + bob), (0.36, 0.18 + bob), (0.50, 0.13 + bob), (0.64, 0.20 + bob), (0.61, 0.30 + bob)],
         fill=pal["cloak"], outline=pal["outline"], width=2)
    # Hood rim catches the light along its leading edge.
    line(draw, cell, [(0.37, 0.19 + bob), (0.50, 0.135 + bob), (0.63, 0.20 + bob)], pal["cloak_light"], 1)
    # Face cavity in shadow.
    ellipse(draw, cell, 0.435, 0.255 + bob, 0.585, 0.405 + bob, fill=(16, 15, 26))
    ell = pal["eye"]
    rect(draw, cell, 0.478, 0.305 + bob, 0.505, 0.335 + bob, fill=ell, radius=0.008)
    rect(draw, cell, 0.515, 0.305 + bob, 0.542, 0.335 + bob, fill=ell, radius=0.008)
    # Jaw and mouth-shadow keep a hint of a face under the hood.
    ellipse(draw, cell, 0.472, 0.352 + bob, 0.548, 0.398 + bob, fill=pal["skin_shadow"])

    # Blade and slash arc. Each stance has a distinct held silhouette so the
    # weapon reads in idle, walk, attack and dash, not only in the hit effect.
    if state in ("idle", "walk", "attack", "dash"):
        attacking = state == "attack"
        dashing = state == "dash"
        resting = {"sword": -0.85, "spear": -1.05, "greatsword": -0.78}[weapon]
        # A dash trails the blade behind the runner instead of reusing the idle pose.
        # A dash trails the stance's own blade behind the runner, not one
        # shared sword angle.
        angle = (-1.3 + 2.3 * t) if attacking else (resting - 0.7 - 0.15 * t if dashing else resting)
        dash_hand = {
            "sword": (0.58, 0.52),
            "spear": (0.52, 0.44),
            "greatsword": (0.63, 0.59),
        }[weapon]
        # The greatsword's wide swing starts further left so its tip and arc
        # stay inside the 64px cell.
        hand = dash_hand if dashing else (
          (0.46, 0.54) if attacking and weapon == "greatsword" else (0.65, 0.54)
        )
        dx, dy = math.cos(angle), math.sin(angle)
        if weapon == "spear":
            length = 0.52 if attacking else 0.48
            butt = (hand[0] - dx * 0.16, hand[1] - dy * 0.16)
            base = (hand[0] + dx * (length - 0.10), hand[1] + dy * (length - 0.10))
            tip = (hand[0] + dx * length, hand[1] + dy * length)
            line(draw, cell, [butt, base], pal["outline"], 4)
            line(draw, cell, [butt, base], pal["gold"], 2)
            nx, ny = -dy * 0.045, dx * 0.045
            # Winged leaf spearhead with diamond bevel
            poly(draw, cell, [
                (base[0] + nx * 0.7, base[1] + ny * 0.7),
                (base[0] + nx * 1.35 + dx * 0.02, base[1] + ny * 1.35 + dy * 0.02),
                tip,
                (base[0] - nx * 1.35 + dx * 0.02, base[1] - ny * 1.35 + dy * 0.02),
                (base[0] - nx * 0.7, base[1] - ny * 0.7),
            ], fill=pal["blade"], outline=pal["outline"], width=2)
            line(draw, cell, [base, tip], pal["blade_core"], 1)
            # Crossguard lugs
            line(draw, cell, [(hand[0] - dy * 0.055, hand[1] + dx * 0.055),
                              (hand[0] + dy * 0.055, hand[1] - dx * 0.055)], pal["gold"], 2)
            # Fluttering cyan tassel at the socket
            tassel = (base[0] - dy * 0.045 - dx * 0.025, base[1] + dx * 0.045 - dy * 0.025)
            line(draw, cell, [base, tassel], pal["scarf"], 2)
            # Butt ferrule cap
            ellipse(draw, cell, butt[0] - 0.015, butt[1] - 0.015, butt[0] + 0.015, butt[1] + 0.015,
                    fill=pal["gold"], outline=pal["outline"], width=1)
            if attacking and t > 0.1:
                alpha = int(230 * max(0.0, 1.0 - abs(t - 0.42) * 1.5))
                streak = (tip[0] + dx * 0.14, tip[1] + dy * 0.14)
                # Core streak plus a soft halo: the old lone 3px line read as
                # a scratch at gameplay size instead of a thrust.
                line(draw, cell, [hand, streak], rgba(pal["scarf"][:3], max(50, alpha // 2)), 6)
                line(draw, cell, [hand, streak], rgba((255, 255, 255), max(60, alpha)), 2)
        else:
            heavy = weapon == "greatsword"
            length = (0.48 if heavy else 0.34) if attacking else (0.42 if heavy else 0.32)
            half_width = 0.17 if heavy else 0.085
            tip = (hand[0] + dx * length, hand[1] + dy * length)
            px, py = -dy * length * half_width, dx * length * half_width

            if heavy:
                # Colossus Greatsword: Zweihänder blade with parrying flukes & amber runic fissures
                poly(draw, cell, [
                    (hand[0] + px, hand[1] + py),
                    (tip[0] + px * 0.5, tip[1] + py * 0.5),
                    tip,
                    (tip[0] - px * 0.5, tip[1] - py * 0.5),
                    (hand[0] - px, hand[1] - py),
                ], fill=pal["blade"], outline=pal["outline"], width=2)
                line(draw, cell, [hand, tip], pal["blade_core"], 2)
                # Parrying flukes projecting above the ricasso
                fluke_m = (hand[0] + dx * length * 0.32, hand[1] + dy * length * 0.32)
                fluke_l = (fluke_m[0] + px * 1.45 + dx * 0.02, fluke_m[1] + py * 1.45 + dy * 0.02)
                fluke_r = (fluke_m[0] - px * 1.45 + dx * 0.02, fluke_m[1] - py * 1.45 + dy * 0.02)
                line(draw, cell, [fluke_l, fluke_m, fluke_r], pal["gold"], 2)
                # Molten amber runic spine nodes
                for r_step in (0.48, 0.68, 0.84):
                    rx, ry = hand[0] + dx * length * r_step, hand[1] + dy * length * r_step
                    ellipse(draw, cell, rx - 0.012, ry - 0.012, rx + 0.012, ry + 0.012, fill=pal["gold"])
                # Heavy crossguard
                guard = 0.16
                line(draw, cell, [(hand[0] - dy * guard, hand[1] + dx * guard),
                                  (hand[0] + dy * guard, hand[1] - dx * guard)],
                     pal["gold"], 3)
                # Faceted heavy pommel
                pommel = (hand[0] - dx * 0.055, hand[1] - dy * 0.055)
                ellipse(draw, cell, pommel[0] - 0.024, pommel[1] - 0.024,
                        pommel[0] + 0.024, pommel[1] + 0.024,
                        fill=pal["gold"], outline=pal["outline"], width=1)
            else:
                # Remembrance Sword: elegant arming sword with curved quillons & cyan gem
                poly(draw, cell, [
                    (hand[0] + px, hand[1] + py),
                    (tip[0] + px * 0.45, tip[1] + py * 0.45),
                    tip,
                    (tip[0] - px * 0.45, tip[1] - py * 0.45),
                    (hand[0] - px, hand[1] - py),
                ], fill=pal["blade"], outline=pal["outline"], width=2)
                line(draw, cell, [hand, tip], pal["blade_core"], 2)
                # Swept curved quillons
                guard = 0.11
                g1 = (hand[0] - dy * guard + dx * 0.016, hand[1] + dx * guard + dy * 0.016)
                g2 = (hand[0] + dy * guard + dx * 0.016, hand[1] - dx * guard + dy * 0.016)
                line(draw, cell, [g1, hand, g2], pal["gold"], 2)
                # Inset cyan memory core gem at ricasso
                gem_p = (hand[0] + dx * 0.038, hand[1] + dy * 0.038)
                ellipse(draw, cell, gem_p[0] - 0.014, gem_p[1] - 0.014,
                        gem_p[0] + 0.014, gem_p[1] + 0.014,
                        fill=pal["scarf"], outline=pal["outline"], width=1)
                # Spherical golden pommel
                pommel = (hand[0] - dx * 0.038, hand[1] - dy * 0.038)
                ellipse(draw, cell, pommel[0] - 0.018, pommel[1] - 0.018,
                        pommel[0] + 0.018, pommel[1] + 0.018,
                        fill=pal["gold"], outline=pal["outline"], width=1)
            if state in ("idle", "walk"):
                gr = 0.012
                ellipse(draw, cell, tip[0] - gr, tip[1] - gr, tip[0] + gr, tip[1] + gr, fill=pal["blade_core"])
            if dashing:
                # A stance-specific motion trail, so switching weapons still
                # reads during the dash and not only while standing still.
                trails = {
                    "sword": [(0.16, 0.42), (0.00, 0.26), (0.04, 0.66)],
                    "spear": [(0.12, 0.24), (-0.06, 0.06), (0.00, 0.52)],
                    "greatsword": [(0.20, 0.50), (-0.02, 0.38), (0.12, 0.78)],
                }[weapon]
                poly(draw, cell, trails, fill=pal["scarf_light"],
                     outline=pal["outline"], width=1)
            if attacking and t > 0.18:
                size = cell * SS
                if heavy:
                    box = [int(0.24 * size), int(0.08 * size), int(0.94 * size), int(0.90 * size)]
                    draw.arc(box, start=-122 + t * 86, end=22 + t * 60, fill=pal["gold"],
                             width=max(2, 4 * SS))
                    draw.arc(box, start=-118 + t * 86, end=18 + t * 60, fill=pal["blade_core"],
                             width=max(1, 2 * SS))
                else:
                    box = [int(0.34 * size), int(0.16 * size), int(0.98 * size), int(0.84 * size)]
                    draw.arc(box, start=-104 + t * 80, end=8 + t * 60, fill=pal["scarf"],
                             width=max(1, 2 * SS))

    # Dash afterimages. The old 2px strokes downsampled to half a pixel and
    # vanished; these are full-width ribbons with a bright core so the dash
    # reads as a blur at 64px gameplay size.
    if state == "dash":
        for i, alpha in enumerate((200, 140, 90)):
            y0 = 0.40 + i * 0.07
            line(draw, cell, [(0.40 - i * 0.06, y0), (0.04 - i * 0.03, y0 + 0.03)],
                 rgba(pal["scarf"][:3], alpha), 5)
            line(draw, cell, [(0.38 - i * 0.06, y0), (0.08 - i * 0.03, y0 + 0.02)],
                 rgba((255, 255, 255), max(60, alpha - 60)), 2)

    # The wanderer gets the same lit edge as mobs and bosses. Without it the
    # blue cloak sinks into dark floors while every enemy reads clearly.
    rim_light(img, mix(pal["scarf_light"][:3], (255, 255, 255), 0.25), strength=72)
    bevel_light(img, mix(pal["scarf_light"][:3], (255, 255, 255), 0.4), strength=44)

    return img


# ---------------------------------------------------------------------------
# Enemies
# ---------------------------------------------------------------------------


def _enemy_common(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> tuple[float, float]:
    cycle = math.sin(t * math.tau)
    # Idle breathes visibly (2px at 96px cell); walk bounces twice as hard
    # with an alternating lateral step so consecutive frames never match.
    if row == 1:
        # A per-frame phase gives the four walk poses distinct lifts; using
        # abs(cycle) repeated frames 0/2 and 1/3 and halved the stride cadence.
        bob = math.sin(t * math.tau + frame * 0.5) * 0.028
    else:
        # A quarter-phase shift keeps all four idle frames distinct; an
        # unshifted sine repeats frames 0 and 2 and stutters the breathing loop.
        bob = math.sin(t * math.tau + frame * 0.4) * 0.022
    if row == 3:
        bob += (frame + 1) / 4 * 0.16
    # Attack: windup crouch on frame 0, then a committed lunge that grows
    # through the strip so the hit frame reads at gameplay size.
    if row == 2:
        lunge = -0.03 if frame == 0 else 0.02 + frame * 0.035
        bob += -0.018 if frame == 0 else 0.008 * frame
    else:
        lunge = 0.0
    if row == 1:
        # Alternate which foot leads: even frames push right, odd push left.
        step = (0.055 if frame % 2 == 0 else -0.055) * (
            0.6 + 0.4 * math.sin(t * math.tau + frame * 0.5)
        )
    else:
        step = 0.0
    ellipse(draw, cell, 0.24, 0.86, 0.76, 0.95, fill=Shadow)
    return bob, step + lunge


def _enemy_eyes(draw: ImageDraw.ImageDraw, cell: int, cx: float, cy: float,
                style: dict, spread: float = 0.042, r: float = 0.021) -> None:
    """Draws an archetype's eye motif.

    Several enemies share a body kind (wisp, hunched, construct), so without a
    per-enemy motif they all read as the same two-dot blob. `style["eyes"]`
    picks the motif; the default is the paired eyes the older art used.
    """
    eye = style["eye"]
    mode = style.get("eyes", "pair")
    if mode == "slits":
        for dx in (-spread, spread):
            rect(draw, cell, cx + dx - r, cy - r * 0.42, cx + dx + r, cy + r * 0.42, fill=eye, radius=0.004)
    elif mode == "single":
        ellipse(draw, cell, cx - r * 1.6, cy - r * 1.6, cx + r * 1.6, cy + r * 1.6, fill=eye, outline=Outline, width=1)
        ellipse(draw, cell, cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45, fill=(12, 12, 20))
    elif mode == "many":
        for dx, dy, s in ((-spread, 0.0, 1.0), (spread, 0.0, 1.0), (0.0, -r * 1.7, 0.72)):
            ellipse(draw, cell, cx + dx - r * s, cy + dy - r * s, cx + dx + r * s, cy + dy + r * s, fill=eye)
    elif mode == "hollow":
        for dx in (-spread, spread):
            ellipse(draw, cell, cx + dx - r, cy - r, cx + dx + r, cy + r, fill=(10, 9, 16))
            ellipse(draw, cell, cx + dx - r, cy - r, cx + dx + r, cy + r, outline=eye, width=1)
    elif mode == "glare":
        for dx in (-spread, spread):
            poly(draw, cell, [(cx + dx - r, cy + r * 0.55), (cx + dx + r * 1.05, cy - r * 0.45),
                              (cx + dx + r, cy + r * 0.75)], fill=eye)
    else:
        ellipse(draw, cell, cx - spread - r, cy - r, cx - spread + r, cy + r, fill=eye)
        ellipse(draw, cell, cx + spread - r, cy - r, cx + spread + r, cy + r, fill=eye)


def _construct(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, march = _enemy_common(draw, cell, style, row, frame, t)
    dark = mix(style["body"], style["cloth"], 0.45)
    body = style["body"]
    light = style["light"]
    accent = style["accent"]
    lean = march * 0.015
    scale = style.get("scale", 1.0)
    top = 0.18 + (1 - scale) * 0.15 + bob
    left = 0.5 - 0.24 * scale + lean
    right = 0.5 + 0.24 * scale + lean
    bottom = 0.88
    rect(draw, cell, left, top + 0.16, right, bottom, fill=body, outline=Outline, width=3, radius=0.04)
    rect(draw, cell, left + 0.03, top + 0.19, right - 0.03, bottom - 0.08, fill=mix(body, light, 0.25))
    # Shoulders / head.
    poly(draw, cell, [(left - 0.04, top + 0.23), (left + 0.05, top + 0.08), (right - 0.05, top + 0.08), (right + 0.04, top + 0.23)],
         fill=dark, outline=Outline, width=3)
    rect(draw, cell, 0.42 + lean, top - 0.01, 0.58 + lean, top + 0.15, fill=body, outline=Outline, width=3, radius=0.03)
    _enemy_eyes(draw, cell, 0.50 + lean, top + 0.065, dict(style, eye=accent, eyes=style.get("eyes", "slits")),
                spread=0.040, r=0.016)
    # Core.
    ellipse(draw, cell, 0.44 + lean, top + 0.30, 0.56 + lean, top + 0.42, fill=accent, outline=Outline, width=2)
    # Arms swing against the stride on walk frames; the attack row raises
    # the right arm for a visible overhead hit.
    if row == 1:
        swing = 0.05 if frame % 2 == 0 else -0.05
    elif row == 2:
        swing = -0.06 + frame * 0.045
    else:
        swing = march * 0.04
    raise_r = -0.10 if row == 2 and frame >= 1 else 0.0
    rect(draw, cell, left - 0.075, top + 0.23 - swing, left + 0.015, top + 0.60, fill=dark, outline=Outline, width=2, radius=0.025)
    rect(draw, cell, right - 0.015, top + 0.23 + swing + raise_r, right + 0.075, top + 0.60, fill=dark, outline=Outline, width=2, radius=0.025)
    # Legs alternate: one plants while the other lifts, so walk never looks
    # like a static statue sliding across the floor.
    if row == 1:
        lift_l = 0.05 if frame % 2 == 0 else 0.0
        lift_r = 0.05 if frame % 2 == 1 else 0.0
    else:
        lift_l = lift_r = 0.0
    rect(draw, cell, 0.39, bottom - 0.12, 0.48, bottom + 0.05 + abs(march) * 0.02 - lift_l, fill=dark, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, 0.52, bottom - 0.12, 0.61, bottom + 0.05 - lift_r, fill=dark, outline=Outline, width=2, radius=0.02)
    # Cracks.
    line(draw, cell, [(0.48 + lean, top + 0.20), (0.54 + lean, top + 0.28), (0.50 + lean, top + 0.38)], style["accent"], 1)
    if style.get("crystals"):
        for x, y, s in ((0.28, 0.35, 0.06), (0.69, 0.50, 0.05), (0.36, 0.20, 0.04)):
            poly(draw, cell, [(x, y - s), (x + s, y), (x, y + s * 1.4), (x - s, y)], fill=accent, outline=Outline, width=1)
    if style.get("broken"):
        line(draw, cell, [(0.38, 0.43), (0.30, 0.51)], dark, 3)
        line(draw, cell, [(0.62, 0.49), (0.70, 0.57)], dark, 3)
    if style.get("guardian"):
        # Crest on the helm.
        poly(draw, cell, [(0.40, top + 0.02), (0.50, top - 0.06), (0.60, top + 0.02)], fill=accent, outline=Outline, width=2)


def _hunched(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body = style["body"]
    light = style["light"]
    cloth = style["cloth"]
    accent = style["accent"]
    sway = math.sin(t * math.tau) * 0.015
    cx = 0.50 + lunge
    # Ragged cloak.
    poly(draw, cell, [(cx - 0.20, 0.40 + bob), (cx - 0.08, 0.28 + bob), (cx + 0.17, 0.33 + bob),
                      (cx + 0.24, 0.72), (cx + 0.13, 0.82), (cx + 0.06, 0.74), (cx - 0.03, 0.85),
                      (cx - 0.12, 0.75), (cx - 0.24, 0.80)], fill=cloth, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.17, 0.36 + bob, cx + 0.18, 0.70, fill=body, outline=Outline, width=2)
    # Head and bone mask.
    ellipse(draw, cell, cx - 0.12, 0.22 + bob, cx + 0.13, 0.42 + bob, fill=light, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.10, 0.29 + bob), (cx, 0.25 + bob), (cx + 0.10, 0.29 + bob), (cx + 0.03, 0.37 + bob), (cx - 0.03, 0.37 + bob)],
         fill=(222, 214, 190, 255), outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx, 0.310 + bob, style, spread=0.036, r=0.019)
    # Claws and legs.
    line(draw, cell, [(cx - 0.16, 0.48), (cx - 0.28, 0.61), (cx - 0.31 + sway, 0.68)], body, 4)
    line(draw, cell, [(cx + 0.17, 0.48), (cx + 0.29, 0.58), (cx + 0.32 - sway, 0.67)], body, 4)
    for sign in (-1, 1):
        line(draw, cell, [(cx + sign * 0.28, 0.66), (cx + sign * 0.34, 0.73)], accent, 2)
    rect(draw, cell, cx - 0.12, 0.72, cx - 0.03, 0.91, fill=body, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx + 0.04, 0.72, cx + 0.13, 0.91, fill=body, outline=Outline, width=2, radius=0.02)
    if style.get("ears"):
        poly(draw, cell, [(cx - 0.12, 0.28 + bob), (cx - 0.24, 0.18 + bob), (cx - 0.15, 0.36 + bob)], fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx + 0.12, 0.28 + bob), (cx + 0.24, 0.18 + bob), (cx + 0.15, 0.36 + bob)], fill=light, outline=Outline, width=2)
    if row == 2:
        line(draw, cell, [(cx + 0.22, 0.40), (cx + 0.38, 0.36)], accent, 3)


def _scavenger(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A lean rag-picker: bone mask, loot sack and one overlong claw arm."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.015
    # Loot sack slung behind the shoulder.
    ellipse(draw, cell, cx - 0.36, 0.40 + bob, cx - 0.16, 0.60 + bob,
            fill=mix(cloth, body, 0.3), outline=Outline, width=2)
    line(draw, cell, [(cx - 0.32, 0.42 + bob), (cx - 0.20, 0.34 + bob)], light, 2)
    # Hunched torso with layered rags.
    poly(draw, cell, [(cx - 0.15, 0.36 + bob), (cx + 0.10, 0.30 + bob), (cx + 0.20, 0.45 + bob),
                      (cx + 0.16, 0.74), (cx + 0.05, 0.86), (cx - 0.13, 0.83), (cx - 0.21, 0.62)],
         fill=cloth, outline=Outline, width=3)
    for i in range(3):
        line(draw, cell, [(cx - 0.17 + i * 0.04, 0.46 + i * 0.10), (cx + 0.11 - i * 0.02, 0.50 + i * 0.10)],
             mix(cloth, light, 0.25), 1)
    # Right shoulder plate and short arm.
    poly(draw, cell, [(cx + 0.02, 0.36 + bob), (cx + 0.22, 0.40 + bob), (cx + 0.18, 0.50 + bob),
                      (cx + 0.03, 0.46 + bob)], fill=body, outline=Outline, width=2)
    line(draw, cell, [(cx + 0.14, 0.47 + bob), (cx + 0.28, 0.55 + bob), (cx + 0.30, 0.66)],
         body, 3)
    line(draw, cell, [(cx + 0.30, 0.66), (cx + 0.34, 0.70), (cx + 0.29, 0.73)], light, 2)
    # Long claw arm on the other side.
    line(draw, cell, [(cx - 0.12, 0.43 + bob), (cx - 0.28, 0.53 + bob), (cx - 0.34 + sway, 0.71)],
         body, 4)
    for f in range(3):
        line(draw, cell, [(cx - 0.34 + sway, 0.70), (cx - 0.41 + f * 0.035, 0.78 + f * 0.01)],
             light, 1)
    # Bone mask and necklace.
    ellipse(draw, cell, cx - 0.09, 0.20 + bob, cx + 0.10, 0.36 + bob, fill=light, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.075, 0.27 + bob), (cx + 0.005, 0.23 + bob), (cx + 0.08, 0.27 + bob),
                      (cx + 0.035, 0.35 + bob), (cx - 0.03, 0.35 + bob)],
         fill=(222, 214, 190, 255), outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx, 0.305 + bob, style, spread=0.034, r=0.017)
    for i in range(3):
        ellipse(draw, cell, cx - 0.07 + i * 0.05, 0.39 + bob, cx - 0.05 + i * 0.05, 0.41 + bob, fill=light)
    # Legs.
    rect(draw, cell, cx - 0.10, 0.72, cx - 0.02, 0.92, fill=body, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx + 0.03, 0.72, cx + 0.11, 0.92, fill=body, outline=Outline, width=2, radius=0.02)
    if style.get("storm"):
        # A junior knight: stormplate crest and a raised kite shield.
        poly(draw, cell, [(cx - 0.12, 0.22 + bob), (cx, 0.06 + bob), (cx + 0.12, 0.22 + bob)],
             fill=accent, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.44, 0.48 + bob), (cx - 0.24, 0.38 + bob),
                          (cx - 0.20, 0.72), (cx - 0.42, 0.80)],
             fill=light, outline=Outline, width=2)
    if style.get("runner"):
        # A ruin rat: a long bare tail and a low, forward-leaning back.
        line(draw, cell, [(cx - 0.20, 0.70), (cx - 0.46, 0.76 + sway), (cx - 0.52, 0.48)], accent, 4)
        poly(draw, cell, [(cx - 0.16, 0.34 + bob), (cx + 0.14, 0.40 + bob),
                          (cx + 0.10, 0.56 + bob), (cx - 0.18, 0.52 + bob)],
             fill=body, outline=Outline, width=2)
        # A long rat snout reads at gameplay size, not just a recoloured mask.
        poly(draw, cell, [(cx + 0.06, 0.28 + bob), (cx + 0.44, 0.34 + bob),
                          (cx + 0.46, 0.44 + bob), (cx + 0.08, 0.42 + bob)],
             fill=light, outline=Outline, width=2)
    if style.get("stalker"):
        # The gloom stalker vanishes under a veiled hood and trailing rags.
        poly(draw, cell, [(cx - 0.20, 0.32 + bob), (cx, 0.10 + bob), (cx + 0.20, 0.32 + bob),
                          (cx + 0.14, 0.48 + bob), (cx - 0.14, 0.48 + bob)],
             fill=cloth, outline=Outline, width=2)
        for side in (-1, 1):
            line(draw, cell, [(cx + side * 0.16, 0.50 + bob),
                              (cx + side * 0.34, 0.72 + sway), (cx + side * 0.40, 0.94)], accent, 2)
    if row == 2:
        line(draw, cell, [(cx - 0.34, 0.70), (cx - 0.44, 0.62)], accent, 3)


def _bombardier(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A stout bomber: fuse hood, bomb bandolier and a round bomb in hand."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.01
    # Pressure tank on the back.
    ellipse(draw, cell, cx + 0.15, 0.34 + bob, cx + 0.34, 0.60 + bob,
            fill=mix(cloth, light, 0.3), outline=Outline, width=2)
    line(draw, cell, [(cx + 0.30, 0.38 + bob), (cx + 0.24, 0.50 + bob)], light, 1)
    # Barrel torso.
    poly(draw, cell, [(cx - 0.22, 0.38 + bob), (cx + 0.16, 0.36 + bob), (cx + 0.24, 0.70),
                      (cx + 0.12, 0.82), (cx - 0.14, 0.82), (cx - 0.24, 0.68)],
         fill=cloth, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.19, 0.44 + bob, cx + 0.13, 0.75, fill=body, outline=Outline, width=2)
    # Bomb bandolier.
    rect(draw, cell, cx - 0.22, 0.56 + bob, cx + 0.19, 0.60 + bob, fill=Outline)
    for i, x in enumerate((-0.13, 0.00, 0.13)):
        ellipse(draw, cell, cx + x - 0.035, 0.53 + bob, cx + x + 0.035, 0.61 + bob,
                fill=accent, outline=Outline, width=1)
        line(draw, cell, [(cx + x, 0.53 + bob), (cx + x + 0.02, 0.48 + bob)], light, 1)
    # Wide boots.
    rect(draw, cell, cx - 0.16, 0.76, cx - 0.02, 0.93, fill=body, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx + 0.02, 0.76, cx + 0.16, 0.93, fill=body, outline=Outline, width=2, radius=0.02)
    # Thick arms; the right hand holds a bomb.
    line(draw, cell, [(cx - 0.18, 0.45 + bob), (cx - 0.29, 0.55 + bob), (cx - 0.24, 0.65)], body, 5)
    line(draw, cell, [(cx + 0.14, 0.45 + bob), (cx + 0.26, 0.53 + bob), (cx + 0.23, 0.63)], body, 5)
    ellipse(draw, cell, cx + 0.17, 0.58 + sway, cx + 0.29, 0.70 + sway, fill=accent, outline=Outline, width=2)
    line(draw, cell, [(cx + 0.24, 0.58 + sway), (cx + 0.26, 0.52 + sway)], light, 1)
    # Hood and fuse.
    ellipse(draw, cell, cx - 0.10, 0.20 + bob, cx + 0.10, 0.36 + bob, fill=cloth, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.07, 0.24 + bob, cx + 0.07, 0.34 + bob, fill=(14, 13, 22))
    _enemy_eyes(draw, cell, cx, 0.295 + bob, dict(style, eyes='glare'), spread=0.036, r=0.018)
    line(draw, cell, [(cx, 0.20 + bob), (cx - 0.02, 0.12 + bob)], light, 2)
    ellipse(draw, cell, cx - 0.035, 0.10 + bob, cx - 0.005, 0.13 + bob, fill=accent, outline=Outline, width=1)
    if row == 2:
        ellipse(draw, cell, cx + 0.42, 0.26, cx + 0.50, 0.34, fill=accent, outline=Outline, width=1)


def _cave_crawler(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A low, wide cave dweller with oversized ears and long forearms."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.018
    # Low body and back ridge.
    ellipse(draw, cell, cx - 0.31, 0.48 + bob, cx + 0.21, 0.78 + bob, fill=body, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.25, 0.52 + bob, cx + 0.13, 0.73 + bob, fill=mix(body, light, 0.25))
    for i in range(3):
        x = cx - 0.24 + i * 0.14
        poly(draw, cell, [(x, 0.50 + bob), (x + 0.05, 0.40 + bob), (x + 0.10, 0.50 + bob)],
             fill=light, outline=Outline, width=1)
    # Hind legs.
    rect(draw, cell, cx - 0.24, 0.70, cx - 0.14, 0.93, fill=cloth, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx - 0.08, 0.70, cx + 0.02, 0.93, fill=cloth, outline=Outline, width=2, radius=0.02)
    # Long forearms planted on the floor.
    line(draw, cell, [(cx - 0.16, 0.58 + bob), (cx - 0.32, 0.73), (cx - 0.35 + sway, 0.89)],
         body, 4)
    line(draw, cell, [(cx + 0.05, 0.58 + bob), (cx + 0.14, 0.74), (cx + 0.12 + sway, 0.89)],
         body, 4)
    for x in (cx - 0.37 + sway, cx + 0.10 + sway):
        for f in range(2):
            line(draw, cell, [(x, 0.88), (x - 0.03 + f * 0.06, 0.94)], light, 1)
    # Head with huge ears.
    ellipse(draw, cell, cx + 0.11, 0.40 + bob, cx + 0.37, 0.62 + bob, fill=light, outline=Outline, width=3)
    if style.get("ears"):
        poly(draw, cell, [(cx + 0.14, 0.44 + bob), (cx + 0.08, 0.26 + bob), (cx + 0.23, 0.40 + bob)],
             fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx + 0.28, 0.43 + bob), (cx + 0.38, 0.27 + bob), (cx + 0.37, 0.46 + bob)],
             fill=light, outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx + 0.24, 0.50 + bob, dict(style, eyes='single'), spread=0.0, r=0.022)
    if row == 2:
        line(draw, cell, [(cx + 0.35, 0.52), (cx + 0.48, 0.48)], accent, 2)


def _plague_caster(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A thin plague doctor: long beak, wide hat and a vial staff."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.012
    # Ragged robe.
    poly(draw, cell, [(cx - 0.13, 0.36 + bob), (cx + 0.13, 0.36 + bob), (cx + 0.22, 0.87),
                      (cx + 0.10, 0.84), (cx + 0.03, 0.92), (cx - 0.05, 0.84), (cx - 0.17, 0.89),
                      (cx - 0.22, 0.85)], fill=cloth, outline=Outline, width=3)
    rect(draw, cell, cx - 0.12, 0.55 + bob, cx + 0.12, 0.58 + bob, fill=accent)
    # Staff with a hanging vial.
    line(draw, cell, [(cx - 0.30 + sway, 0.12), (cx - 0.27, 0.93)], mix(cloth, light, 0.4), 3)
    ellipse(draw, cell, cx - 0.35 + sway, 0.30, cx - 0.28 + sway, 0.39, fill=accent, outline=Outline, width=1)
    line(draw, cell, [(cx - 0.32 + sway, 0.30), (cx - 0.30 + sway, 0.24)], light, 1)
    # Thin arms.
    line(draw, cell, [(cx - 0.12, 0.43 + bob), (cx - 0.26, 0.53), (cx - 0.29 + sway, 0.42)], body, 3)
    line(draw, cell, [(cx + 0.12, 0.43 + bob), (cx + 0.24, 0.56), (cx + 0.27, 0.67)], body, 3)
    # Beaked mask.
    ellipse(draw, cell, cx - 0.075, 0.20 + bob, cx + 0.075, 0.36 + bob, fill=light, outline=Outline, width=3)
    poly(draw, cell, [(cx + 0.03, 0.27 + bob), (cx + 0.24, 0.30 + bob), (cx + 0.04, 0.34 + bob)],
         fill=light, outline=Outline, width=2)
    if style.get("ears"):
        poly(draw, cell, [(cx - 0.11, 0.26 + bob), (cx - 0.23, 0.16 + bob), (cx - 0.14, 0.33 + bob)], fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx + 0.11, 0.26 + bob), (cx + 0.23, 0.16 + bob), (cx + 0.14, 0.33 + bob)], fill=light, outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx, 0.265 + bob, style, spread=0.030, r=0.014)
    # Wide hat.
    ellipse(draw, cell, cx - 0.20, 0.17 + bob, cx + 0.20, 0.22 + bob, fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.07, 0.18 + bob), (cx - 0.02, 0.08 + bob), (cx + 0.06, 0.18 + bob)],
         fill=cloth, outline=Outline, width=2)
    # Miasma motes.
    for i in range(3):
        my = 0.88 - ((t * 0.4 + i * 0.33) % 1) * 0.24
        ellipse(draw, cell, cx + 0.22 - i * 0.04, my, cx + 0.235 - i * 0.04, my + 0.014, fill=accent)


def _hive_guard(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A bulky chitin guard: plated torso, mandibles and a barbed spear."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.012
    # Spear behind the body.
    line(draw, cell, [(cx + 0.34, 0.10), (cx + 0.30, 0.94)], mix(cloth, light, 0.4), 3)
    poly(draw, cell, [(cx + 0.34, 0.10), (cx + 0.39, 0.20), (cx + 0.34, 0.18), (cx + 0.29, 0.20)],
         fill=light, outline=Outline, width=1)
    # Translucent wings.
    ellipse(draw, cell, cx - 0.30, 0.40 + sway, cx - 0.04, 0.62 + sway,
            fill=(*accent[:3], 35), outline=Outline, width=1)
    ellipse(draw, cell, cx + 0.02, 0.38 - sway, cx + 0.26, 0.60 - sway,
            fill=(*accent[:3], 35), outline=Outline, width=1)
    # Segmented torso.
    ellipse(draw, cell, cx - 0.22, 0.38 + bob, cx + 0.22, 0.78 + bob, fill=body, outline=Outline, width=3)
    for i in range(3):
        y = 0.46 + i * 0.09 + bob
        rect(draw, cell, cx - 0.19, y, cx + 0.19, y + 0.045, fill=mix(body, light, 0.3 + i * 0.08))
    # Shoulder pauldrons.
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.10, 0.38 + bob), (cx + sign * 0.28, 0.34 + bob),
                          (cx + sign * 0.30, 0.48 + bob), (cx + sign * 0.12, 0.48 + bob)],
             fill=mix(cloth, light, 0.25), outline=Outline, width=2)
    # Head, many eyes and mandibles.
    ellipse(draw, cell, cx - 0.11, 0.20 + bob, cx + 0.11, 0.36 + bob, fill=light, outline=Outline, width=3)
    if style.get("ears"):
        poly(draw, cell, [(cx - 0.11, 0.26 + bob), (cx - 0.23, 0.16 + bob), (cx - 0.14, 0.33 + bob)], fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx + 0.11, 0.26 + bob), (cx + 0.23, 0.16 + bob), (cx + 0.14, 0.33 + bob)], fill=light, outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx, 0.275 + bob, dict(style, eyes='many'), spread=0.050, r=0.018)
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.05, 0.31 + bob), (cx + sign * 0.17, 0.34 + bob),
                          (cx + sign * 0.08, 0.37 + bob)], fill=accent, outline=Outline, width=1)
    # Legs and arms.
    rect(draw, cell, cx - 0.15, 0.73, cx - 0.05, 0.93, fill=cloth, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx + 0.04, 0.73, cx + 0.14, 0.93, fill=cloth, outline=Outline, width=2, radius=0.02)
    line(draw, cell, [(cx - 0.20, 0.47 + bob), (cx - 0.32, 0.58), (cx - 0.28, 0.70)], body, 4)
    line(draw, cell, [(cx + 0.18, 0.47 + bob), (cx + 0.30, 0.56), (cx + 0.30, 0.42)], body, 4)
    if row == 2:
        line(draw, cell, [(cx + 0.30, 0.42), (cx + 0.44, 0.38)], accent, 3)


def _archer(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A skeletal archer: ribcage, skull, bow and a back quiver."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.012
    if not style.get("rifle"):
        # Quiver and arrows behind the shoulder.
        rect(draw, cell, cx + 0.15, 0.28 + bob, cx + 0.27, 0.60 + bob, fill=cloth, outline=Outline, width=2, radius=0.02)
        for i in range(3):
            line(draw, cell, [(cx + 0.18 + i * 0.035, 0.30 + bob), (cx + 0.16 + i * 0.035, 0.18 + bob)], light, 1)
            poly(draw, cell, [(cx + 0.16 + i * 0.035, 0.18 + bob), (cx + 0.18 + i * 0.035, 0.14 + bob),
                              (cx + 0.20 + i * 0.035, 0.18 + bob)], fill=accent, outline=Outline, width=1)
    # Ragged cloak behind the ribs.
    poly(draw, cell, [(cx - 0.20, 0.40 + bob), (cx + 0.14, 0.38 + bob), (cx + 0.18, 0.80),
                      (cx + 0.07, 0.86), (cx - 0.02, 0.78), (cx - 0.12, 0.87), (cx - 0.19, 0.78)],
         fill=cloth, outline=Outline, width=2)
    # Spine and ribcage.
    line(draw, cell, [(cx, 0.38 + bob), (cx - 0.01, 0.69)], light, 2)
    for i in range(4):
        y = 0.44 + i * 0.055 + bob
        line(draw, cell, [(cx - 0.10, y + 0.02), (cx, y), (cx + 0.10, y + 0.02)], light, 1)
    ellipse(draw, cell, cx - 0.09, 0.66, cx + 0.09, 0.75, fill=light, outline=Outline, width=1)
    # Skull.
    ellipse(draw, cell, cx - 0.08, 0.20 + bob, cx + 0.08, 0.35 + bob, fill=light, outline=Outline, width=3)
    _enemy_eyes(draw, cell, cx, 0.275 + bob, dict(style, eyes=style.get("eyes", "hollow")), spread=0.034, r=0.018)
    rect(draw, cell, cx - 0.05, 0.32 + bob, cx + 0.05, 0.36 + bob, fill=mix(light, Outline, 0.25))
    if not style.get("rifle"):
        # Bow on the leading arm and a nocked arrow.
        line(draw, cell, [(cx - 0.26, 0.30), (cx - 0.34, 0.50 + sway), (cx - 0.26, 0.70)],
             mix(cloth, light, 0.55), 3)
        line(draw, cell, [(cx - 0.26, 0.30), (cx - 0.18, 0.50), (cx - 0.26, 0.70)], light, 1)
        line(draw, cell, [(cx - 0.30, 0.50 + sway), (cx + 0.14, 0.44)], light, 2)
        poly(draw, cell, [(cx + 0.14, 0.44), (cx + 0.20, 0.42), (cx + 0.15, 0.46)], fill=accent, outline=Outline, width=1)
    else:
        # A salt-caked rifle and bandolier, not a bow and quiver.
        line(draw, cell, [(cx + 0.32, 0.26 + bob), (cx + 0.02, 0.52 + sway), (cx - 0.36, 0.78)],
             mix(cloth, light, 0.45), 6)
        rect(draw, cell, cx + 0.22, 0.22 + bob, cx + 0.40, 0.30 + bob, fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.34, 0.76), (cx - 0.26, 0.68), (cx - 0.22, 0.82)], fill=accent, outline=Outline, width=1)
        for i in range(3):
            rect(draw, cell, cx - 0.06 + i * 0.07, 0.56 + bob, cx - 0.02 + i * 0.07, 0.62 + bob,
                 fill=accent, outline=Outline, width=1)
    if style.get("gale"):
        # Wind ribbons and a feathered quiver: the arrows arrive before the sound.
        for side in (-1, 1):
            line(draw, cell, [(cx + side * 0.14, 0.28 + bob),
                              (cx + side * 0.38, 0.12 + bob + sway),
                              (cx + side * 0.46, 0.26 + bob)], accent, 3)
        poly(draw, cell, [(cx + 0.16, 0.26 + bob), (cx + 0.34, 0.14 + bob),
                          (cx + 0.30, 0.34 + bob), (cx + 0.18, 0.40 + bob)],
             fill=light, outline=Outline, width=2)
    line(draw, cell, [(cx - 0.10, 0.44 + bob), (cx - 0.24, 0.50 + sway)], body, 3)
    if row == 2:
        line(draw, cell, [(cx - 0.30, 0.50), (cx - 0.40, 0.46)], accent, 2)


def _wisp(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body = style["body"]
    light = style["light"]
    cloth = style["cloth"]
    accent = style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.025
    # Trailing tatters.
    poly(draw, cell, [(cx - 0.17, 0.38 + bob), (cx + 0.15, 0.36 + bob), (cx + 0.20, 0.72),
                      (cx + 0.09, 0.82 + sway), (cx + 0.02, 0.73), (cx - 0.07, 0.88 - sway),
                      (cx - 0.15, 0.74), (cx - 0.23, 0.79)], fill=cloth, outline=Outline, width=3)
    eyes = style.get("eyes", "normal")
    if style.get("shards"):  # prism entity: faceted gem body
        # Wide, asymmetric facets reach past the shared cloak silhouette so the
        # caster stays readable from the plain Echo during its lunge.
        for dx, dy in ((-0.20, -0.06), (0.19, -0.03), (0.0, 0.07)):
            poly(draw, cell, [(cx + dx, 0.18 + bob + dy), (cx + dx + 0.16, 0.30 + bob + dy),
                              (cx + dx + 0.06, 0.50 + bob + dy), (cx + dx - 0.10, 0.34 + bob + dy)],
                 fill=body, outline=Outline, width=2)
        ellipse(draw, cell, cx - 0.09, 0.24 + bob, cx + 0.10, 0.43 + bob, fill=light)
    elif style.get("rift"):  # void walker: elongated vertical tear
        poly(draw, cell, [(cx - 0.09, 0.18 + bob), (cx + 0.09, 0.18 + bob), (cx + 0.13, 0.52 + bob),
                          (cx + 0.05, 0.70 + bob + sway * 0.5), (cx - 0.05, 0.70 + bob - sway * 0.5),
                          (cx - 0.13, 0.52 + bob)], fill=body, outline=Outline, width=2)
        # Jagged tear flares reach past the shared tatter silhouette, so the
        # Void Walker reads as its own threat rather than a trimmed Shadow.
        for side in (-1, 1):
            poly(draw, cell, [(cx + side * 0.12, 0.44 + bob),
                              (cx + side * 0.29, 0.57 + bob),
                              (cx + side * 0.18, 0.67 + bob),
                              (cx + side * 0.33, 0.83 + bob),
                              (cx + side * 0.17, 0.79 + bob),
                              (cx + side * 0.24, 0.97),
                              (cx + side * 0.07, 0.85)], fill=body, outline=Outline, width=2)
        ellipse(draw, cell, cx - 0.05, 0.22 + bob, cx + 0.05, 0.34 + bob, fill=light)
    elif style.get("antlers"):  # spirit: tall ghost with a trailing tail
        ellipse(draw, cell, cx - 0.16, 0.18 + bob, cx + 0.16, 0.50 + bob, fill=body, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.12, 0.50 + bob), (cx + 0.12, 0.50 + bob), (cx + 0.06, 0.78 + sway),
                          (cx - 0.02, 0.66 + bob), (cx - 0.08, 0.82 - sway)], fill=cloth, outline=Outline, width=2)
        ellipse(draw, cell, cx - 0.10, 0.22 + bob, cx + 0.10, 0.42 + bob, fill=light)
    elif eyes == "hollow":  # shadow: hooded cloak
        poly(draw, cell, [(cx - 0.18, 0.52 + bob), (cx + 0.18, 0.52 + bob), (cx + 0.14, 0.20 + bob),
                          (cx, 0.12 + bob), (cx - 0.14, 0.20 + bob)], fill=body, outline=Outline, width=2)
        ellipse(draw, cell, cx - 0.12, 0.24 + bob, cx + 0.12, 0.46 + bob, fill=cloth)
    elif eyes == "slits":  # solder wisp: ember core with a flame tail
        ellipse(draw, cell, cx - 0.14, 0.26 + bob, cx + 0.14, 0.50 + bob, fill=body, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.05, 0.20 + bob), (cx + 0.05, 0.20 + bob), (cx + 0.02, 0.08 + bob - sway * 0.3),
                          (cx, 0.14 + bob), (cx - 0.02, 0.08 + bob + sway * 0.3)], fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, cx - 0.08, 0.30 + bob, cx + 0.08, 0.46 + bob, fill=light)
    elif style.get("prism"):
        # A faceted splinter of the crystal choir, not the drifting echo orb.
        for i in range(3):
            x = cx - 0.30 + i * 0.30
            poly(draw, cell, [(x - 0.14, 0.54 + bob), (x, 0.04 + bob), (x + 0.14, 0.54 + bob)],
                 fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.18, 0.50 + bob), (cx + 0.18, 0.50 + bob),
                          (cx + 0.10, 0.74 + sway), (cx - 0.10, 0.74 - sway)],
             fill=body, outline=Outline, width=2)
    elif style.get("waxWings"):
        # A wax-winged worker: broad wings and a narrow abdomen.
        for side in (-1, 1):
            poly(draw, cell, [(cx + side * 0.10, 0.34 + bob),
                              (cx + side * 0.36, 0.10 + bob + sway * 0.2),
                              (cx + side * 0.30, 0.52 + bob)],
                 fill=light, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.08, 0.34 + bob), (cx + 0.08, 0.34 + bob),
                          (cx + 0.05, 0.78 + sway), (cx - 0.05, 0.78 - sway)],
             fill=body, outline=Outline, width=2)
    else:  # echo: floating orb with an orbiting crystal
        ellipse(draw, cell, cx - 0.15, 0.26 + bob, cx + 0.15, 0.50 + bob, fill=body, outline=Outline, width=2)
        ellipse(draw, cell, cx - 0.09, 0.30 + bob, cx + 0.09, 0.46 + bob, fill=light)
        orbit = (math.sin(t * math.tau) * 0.10, math.cos(t * math.tau) * 0.06)
        poly(draw, cell, [(cx + 0.22 + orbit[0], 0.30 + bob + orbit[1] - 0.05),
                          (cx + 0.27 + orbit[0], 0.34 + bob + orbit[1]),
                          (cx + 0.22 + orbit[0], 0.38 + bob + orbit[1] + 0.05),
                          (cx + 0.17 + orbit[0], 0.34 + bob + orbit[1])], fill=accent, outline=Outline, width=1)
    _enemy_eyes(draw, cell, cx - 0.004, 0.3225 + bob, style, spread=0.038, r=0.022)
    # Ribbon arms.
    line(draw, cell, [(cx - 0.12, 0.47), (cx - 0.27, 0.55 + sway), (cx - 0.32, 0.48)], body, 3)
    line(draw, cell, [(cx + 0.12, 0.47), (cx + 0.27, 0.55 - sway), (cx + 0.32, 0.48)], body, 3)
    for i in range(3):
        ellipse(draw, cell, cx - 0.05 + i * 0.06, 0.63 + i * 0.05 + sway, cx - 0.015 + i * 0.06, 0.66 + i * 0.05 + sway,
                fill=accent)
    if style.get("antlers"):
        for sign in (-1, 1):
            line(draw, cell, [(cx + sign * 0.08, 0.25 + bob), (cx + sign * 0.16, 0.14 + bob), (cx + sign * 0.24, 0.12 + bob)], accent, 2)
            line(draw, cell, [(cx + sign * 0.16, 0.14 + bob), (cx + sign * 0.21, 0.20 + bob)], accent, 1)
    if style.get("shards"):
        for x, y in ((0.24, 0.35), (0.76, 0.44), (0.31, 0.22)):
            poly(draw, cell, [(x, y - 0.05), (x + 0.04, y), (x, y + 0.07), (x - 0.04, y)], fill=accent, outline=Outline, width=1)
    if style.get("rift"):
        poly(draw, cell, [(cx - 0.025, 0.46), (cx + 0.03, 0.52), (cx - 0.01, 0.63), (cx - 0.045, 0.57)], fill=accent, outline=Outline, width=1)
    if style.get("solder"):
        # A molten tail streaming behind the core, not just a tiny crown spark.
        poly(draw, cell, [(cx - 0.08, 0.46 + bob), (cx + 0.08, 0.46 + bob),
                          (cx + 0.24 + sway, 0.72), (cx + 0.30 + sway, 0.95),
                          (cx + 0.12 + sway, 0.83), (cx, 0.99),
                          (cx - 0.12 + sway, 0.83), (cx - 0.30 + sway, 0.95),
                          (cx - 0.24 + sway, 0.72)],
             fill=accent, outline=Outline, width=2)
        for i in range(3):
            ellipse(draw, cell, cx - 0.10 + i * 0.10, 0.26 + bob - (i % 2) * 0.06,
                    cx - 0.06 + i * 0.10, 0.30 + bob - (i % 2) * 0.06, fill=accent)


def _beast(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body = style["body"]
    light = style["light"]
    cloth = style["cloth"]
    accent = style["accent"]
    # The brute's forward horns and head already reach the cell edge at rest.
    cx = min(0.50 + lunge, 0.50) if style.get("brute") else 0.50 + lunge
    step = math.sin(t * math.tau) * 0.03 if row == 1 else 0.0
    if style.get("mechanical"):  # cog hound: angular plated body with a gear
        poly(draw, cell, [(cx - 0.28, 0.50 + bob), (cx - 0.10, 0.42 + bob), (cx + 0.16, 0.44 + bob),
                          (cx + 0.30, 0.52 + bob), (cx + 0.26, 0.74 + bob), (cx - 0.22, 0.76 + bob)],
             fill=body, outline=Outline, width=3)
        ellipse(draw, cell, cx + 0.10, 0.30 + bob, cx + 0.36, 0.52 + bob, fill=light, outline=Outline, width=2)
        # Gear on the flank.
        for i in range(6):
            a = i * math.pi / 3 + t * math.tau * 0.5
            gx = cx + 0.23 + math.cos(a) * 0.11
            gy = 0.62 + bob + math.sin(a) * 0.11
            rect(draw, cell, gx - 0.018, gy - 0.04, gx + 0.018, gy + 0.04, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, cx + 0.19, 0.58 + bob, cx + 0.27, 0.66 + bob, fill=cloth, outline=Outline, width=1)
        _enemy_eyes(draw, cell, cx + 0.29, 0.378 + bob, dict(style, eyes=style.get("eyes", "single")),
                    spread=0.0, r=0.023)
    elif style.get("slug"):  # bog leech: elongated slug, no legs
        ellipse(draw, cell, cx - 0.30, 0.52 + bob, cx + 0.32, 0.74 + bob, fill=body, outline=Outline, width=3)
        ellipse(draw, cell, cx - 0.22, 0.56 + bob, cx + 0.24, 0.68 + bob, fill=mix(body, light, 0.28))
        ellipse(draw, cell, cx + 0.20, 0.40 + bob, cx + 0.40, 0.60 + bob, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, cx + 0.26, 0.44 + bob, cx + 0.36, 0.54 + bob, fill=cloth)
        # Eye stalks.
        line(draw, cell, [(cx + 0.28, 0.46 + bob), (cx + 0.30, 0.34 + bob)], body, 2)
        line(draw, cell, [(cx + 0.34, 0.48 + bob), (cx + 0.38, 0.36 + bob)], body, 2)
        ellipse(draw, cell, cx + 0.27, 0.30 + bob, cx + 0.33, 0.36 + bob, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, cx + 0.35, 0.32 + bob, cx + 0.41, 0.38 + bob, fill=accent, outline=Outline, width=1)
    if style.get("barnacle"):
        # A barnacled hump and plates: dock muscle, not the Bog Leech's slug.
        poly(draw, cell, [(cx - 0.30, 0.46 + bob), (cx - 0.10, 0.24 + bob), (cx + 0.16, 0.46 + bob)],
             fill=body, outline=Outline, width=2)
        for i in range(5):
            x = cx - 0.24 + i * 0.12
            ellipse(draw, cell, x - 0.055, 0.44 + bob, x + 0.055, 0.58 + bob,
                    fill=light, outline=Outline, width=2)
        line(draw, cell, [(cx + 0.38, 0.44 + bob), (cx + 0.50, 0.30 + bob)], light, 4)
    elif not style.get("slug") and not style.get("mechanical"):
        # wildling: quadruped (original)
        ellipse(draw, cell, cx - 0.26, 0.45 + bob, cx + 0.23, 0.76 + bob, fill=body, outline=Outline, width=3)
        ellipse(draw, cell, cx - 0.20, 0.49 + bob, cx + 0.15, 0.70 + bob, fill=mix(body, light, 0.28))
        ellipse(draw, cell, cx + 0.13, 0.30 + bob, cx + 0.38, 0.55 + bob, fill=light, outline=Outline, width=3)
        ellipse(draw, cell, cx + 0.18, 0.34 + bob, cx + 0.34, 0.48 + bob, fill=cloth)
        _enemy_eyes(draw, cell, cx + 0.29, 0.378 + bob, dict(style, eyes=style.get("eyes", "single")),
                    spread=0.0, r=0.023)
    if (not style.get("slug") and not style.get("mechanical")
            and not style.get("thorn") and not style.get("brute")):
        # Antlers (wildling only).
        for sign in (-1, 1):
            line(draw, cell, [(cx + 0.23, 0.32 + bob), (cx + 0.20 + sign * 0.03, 0.19 + bob), (cx + 0.15 + sign * 0.10, 0.13 + bob)], accent, 2)
    if style.get("thorn"):
        # Thorn-backed pack hunter: a jagged ridge and a bushy tail replace
        # the wildling's antlers.
        for i in range(6):
            x = cx - 0.24 + i * 0.075
            poly(draw, cell, [(x - 0.035, 0.47 + bob), (x + 0.035, 0.47 + bob), (x, 0.28 + bob)],
                 fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(cx - 0.26, 0.52 + bob), (cx - 0.46, 0.34 + bob), (cx - 0.40, 0.62 + bob)],
             fill=light, outline=Outline, width=2)
    if style.get("brute"):
        # Heavy shoulder plates and forward horns broaden the brute's frame.
        # Clamp the lunge and keep the horn tips inside the 96px cell.
        hc = min(cx, 0.50)
        for side in (-1, 1):
            poly(draw, cell, [
                (hc + side * 0.10, 0.34 + bob),
                (hc + side * 0.34, 0.30 + bob),
                (hc + side * 0.40, 0.58 + bob),
                (hc + side * 0.12, 0.56 + bob),
            ], fill=light, outline=Outline, width=2)
            line(draw, cell, [(hc + side * 0.20, 0.32 + bob),
                              (hc + side * 0.30, 0.16 + bob),
                              (hc + side * 0.40, 0.20 + bob)], accent, 4)
    if not style.get("slug"):
        # Legs.
        for i, x in enumerate((-0.17, -0.02, 0.12)):
            rect(draw, cell, cx + x - 0.035, 0.69, cx + x + 0.035, 0.91 + (step if i % 2 else -step), fill=cloth, outline=Outline, width=2, radius=0.02)
        line(draw, cell, [(cx - 0.24, 0.52), (cx - 0.34, 0.46 + math.sin(t * math.tau) * 0.03)], cloth, 3)


def _duelist(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body = style["body"]
    light = style["light"]
    cloth = style["cloth"]
    accent = style["accent"]
    cx = 0.50 + lunge
    rect(draw, cell, cx - 0.12, 0.34 + bob, cx + 0.12, 0.74, fill=body, outline=Outline, width=3, radius=0.03)
    poly(draw, cell, [(cx - 0.16, 0.38 + bob), (cx - 0.24, 0.31 + bob), (cx - 0.13, 0.27 + bob), (cx + 0.13, 0.27 + bob), (cx + 0.24, 0.31 + bob), (cx + 0.16, 0.38 + bob)],
         fill=cloth, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.09, 0.18 + bob, cx + 0.09, 0.34 + bob, fill=light, outline=Outline, width=3)
    rect(draw, cell, cx - 0.07, 0.235 + bob, cx + 0.07, 0.27 + bob, fill=accent)
    _enemy_eyes(draw, cell, cx, 0.2525 + bob, dict(style, eye=Outline, eyes=style.get("eyes", "slits")),
                spread=0.034, r=0.018)
    rect(draw, cell, cx - 0.08, 0.70, cx - 0.01, 0.91, fill=cloth, outline=Outline, width=2, radius=0.02)
    rect(draw, cell, cx + 0.01, 0.70, cx + 0.08, 0.91, fill=cloth, outline=Outline, width=2, radius=0.02)
    angle = -0.9 + (1.8 * t if row == 2 else 0.0)
    tip = (cx + math.cos(angle) * 0.36, 0.48 + math.sin(angle) * 0.30)
    line(draw, cell, [(cx + 0.10, 0.49), tip], (232, 238, 255, 255), 2)
    line(draw, cell, [(cx + 0.10, 0.49), tip], accent, 1)
    if style.get("dual"):
        other = (cx - math.cos(angle) * 0.36, 0.48 + math.sin(angle) * 0.30)
        line(draw, cell, [(cx - 0.10, 0.49), other], (232, 238, 255, 255), 2)
        line(draw, cell, [(cx - 0.10, 0.49), other], accent, 1)
    # Cape.
    poly(draw, cell, [(cx - 0.13, 0.38), (cx - 0.28, 0.48), (cx - 0.19, 0.80), (cx - 0.06, 0.70)],
         fill=cloth, outline=Outline, width=2)
    if style.get("crystal"):
        for x, y, s in ((cx - 0.18, 0.30 + bob, 0.05), (cx + 0.18, 0.30 + bob, 0.05), (cx - 0.10, 0.72, 0.04)):
            poly(draw, cell, [(x, y - s), (x + s, y), (x, y + s * 1.3), (x - s, y)], fill=accent, outline=Outline, width=1)
    if style.get("bone"):
        for i in range(3):
            line(draw, cell, [(cx - 0.08, 0.40 + i * 0.09 + bob), (cx + 0.08, 0.40 + i * 0.09 + bob)], light, 1)
        poly(draw, cell, [(cx - 0.06, 0.18 + bob), (cx + 0.06, 0.18 + bob), (cx + 0.04, 0.13 + bob), (cx - 0.04, 0.13 + bob)], fill=light, outline=Outline, width=1)
    if style.get("drowned"):
        # A drowned cutlass crew: wave crest and a broad second blade.
        poly(draw, cell, [(cx - 0.32, 0.26 + bob), (cx - 0.18, 0.08 + bob), (cx, 0.24 + bob),
                          (cx + 0.18, 0.08 + bob), (cx + 0.32, 0.26 + bob)],
             fill=accent, outline=Outline, width=2)
        line(draw, cell, [(cx - 0.30, 0.46 + bob), (cx - 0.46, 0.30 + bob), (cx - 0.48, 0.56 + bob)], accent, 4)
        poly(draw, cell, [(cx + 0.14, 0.62), (cx + 0.40, 0.48), (cx + 0.46, 0.72)],
             fill=light, outline=Outline, width=2)


def _keeper(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body = style["body"]
    light = style["light"]
    cloth = style["cloth"]
    accent = style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.006
    # Radiant halo: ring, inner ring and a crown of short rays.
    ellipse(draw, cell, cx - 0.23, 0.06 + bob, cx + 0.23, 0.20 + bob, outline=accent, width=3)
    ellipse(draw, cell, cx - 0.17, 0.09 + bob, cx + 0.17, 0.17 + bob, outline=accent, width=1)
    for i in range(9):
        a = math.pi + i * math.pi / 8
        rx, ry = cx + math.cos(a) * 0.25, 0.13 + bob + math.sin(a) * 0.085
        line(draw, cell, [(cx + math.cos(a) * 0.205, 0.13 + bob + math.sin(a) * 0.068), (rx, ry)], accent, 1)
    # Layered robe: dark outer mantle over a lit inner stole, wide hem.
    poly(draw, cell, [(cx - 0.27, 0.86), (cx - 0.20, 0.42 + bob), (cx - 0.09, 0.30 + bob),
                      (cx + 0.09, 0.30 + bob), (cx + 0.20, 0.42 + bob), (cx + 0.27, 0.86)],
         fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.14, 0.86), (cx - 0.11, 0.40 + bob), (cx + 0.11, 0.40 + bob), (cx + 0.14, 0.86)],
         fill=body)
    poly(draw, cell, [(cx - 0.055, 0.40 + bob), (cx + 0.055, 0.40 + bob), (cx + 0.065, 0.86), (cx - 0.065, 0.86)],
         fill=mix(body, (255, 255, 255), 0.22))
    # Hem band and two gold sashes.
    rect(draw, cell, cx - 0.28, 0.81, cx + 0.28, 0.86, fill=mix(cloth, Outline, 0.35), outline=Outline, width=2)
    rect(draw, cell, cx - 0.28, 0.815, cx + 0.28, 0.832, fill=accent)
    for y in (0.55, 0.68):
        rect(draw, cell, cx - 0.16, y, cx + 0.16, y + 0.028, fill=accent)
    # Shoulder mantle with a lit leading edge.
    poly(draw, cell, [(cx - 0.24, 0.40 + bob), (cx - 0.12, 0.30 + bob), (cx + 0.12, 0.30 + bob), (cx + 0.24, 0.40 + bob),
                      (cx + 0.16, 0.50 + bob), (cx - 0.16, 0.50 + bob)],
         fill=mix(cloth, light, 0.30), outline=Outline, width=2)
    line(draw, cell, [(cx - 0.22, 0.405 + bob), (cx - 0.10, 0.315 + bob), (cx + 0.10, 0.315 + bob), (cx + 0.22, 0.405 + bob)],
         mix(light, (255, 255, 255), 0.45), 2)
    # Sleeves crossed at the waist, hands in gold cuffs.
    line(draw, cell, [(cx - 0.18, 0.45 + bob), (cx - 0.10, 0.62), (cx + 0.02, 0.60)], cloth, 8)
    line(draw, cell, [(cx + 0.18, 0.45 + bob), (cx + 0.12, 0.60), (cx + 0.02, 0.60)], mix(cloth, light, 0.2), 7)
    ellipse(draw, cell, cx - 0.05, 0.575, cx + 0.06, 0.645, fill=light, outline=Outline, width=2)
    # Hooded head sunk in shadow, lit eyes, gold circlet.
    ellipse(draw, cell, cx - 0.09, 0.19 + bob, cx + 0.09, 0.34 + bob, fill=(18, 16, 26), outline=Outline, width=3)
    rect(draw, cell, cx - 0.085, 0.205 + bob, cx + 0.085, 0.235 + bob, fill=accent)
    _enemy_eyes(draw, cell, cx, 0.275 + bob, dict(style, eyes='glare'), spread=0.032, r=0.018)
    # Crozier: tall shaft, spiral head and a floating memory gem.
    line(draw, cell, [(cx + 0.26 + sway, 0.12), (cx + 0.26, 0.88)], Outline, 6)
    line(draw, cell, [(cx + 0.26 + sway, 0.12), (cx + 0.26, 0.88)], mix(cloth, light, 0.35), 3)
    ellipse(draw, cell, cx + 0.19, 0.06, cx + 0.33, 0.20, outline=accent, width=3)
    poly(draw, cell, [(cx + 0.26, 0.085), (cx + 0.30, 0.125), (cx + 0.26, 0.165), (cx + 0.22, 0.125)],
         fill=light, outline=Outline, width=1)
    ellipse(draw, cell, cx + 0.215, 0.105, cx + 0.245, 0.145, fill=(255, 250, 220))
    # Small blessing motes drifting off the hem.
    for i in range(3):
        mx = cx - 0.22 + i * 0.20
        my = 0.76 - i * 0.05 + math.sin(t * math.tau + i) * 0.01
        ellipse(draw, cell, mx - 0.012, my - 0.012, mx + 0.012, my + 0.012, fill=accent)


def _warden(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    # Clamp the lunge so the pauldron and heavy arm stay inside the 192px cell.
    cx = min(0.50 + lunge, 0.52)
    # Colossal furnace torso with shoulder plates.
    rect(draw, cell, cx - 0.30, 0.34 + bob, cx + 0.30, 0.78, fill=body, outline=Outline, width=3, radius=0.06)
    poly(draw, cell, [(cx - 0.38, 0.42 + bob), (cx - 0.24, 0.30 + bob), (cx - 0.14, 0.44 + bob)], fill=cloth, outline=Outline, width=2)
    poly(draw, cell, [(cx + 0.38, 0.42 + bob), (cx + 0.24, 0.30 + bob), (cx + 0.14, 0.44 + bob)], fill=cloth, outline=Outline, width=2)
    # Furnace grate and molten heart.
    rect(draw, cell, cx - 0.16, 0.48 + bob, cx + 0.16, 0.66 + bob, fill=cloth, outline=Outline, width=2)
    for i in range(3):
        rect(draw, cell, cx - 0.12 + i * 0.09, 0.50 + bob, cx - 0.07 + i * 0.09, 0.64 + bob, fill=accent)
    ellipse(draw, cell, cx - 0.05, 0.71 + bob, cx + 0.05, 0.81 + bob, fill=accent)
    # Horned helm.
    ellipse(draw, cell, cx - 0.14, 0.18 + bob, cx + 0.14, 0.38 + bob, fill=light, outline=Outline, width=3)
    rect(draw, cell, cx - 0.10, 0.25 + bob, cx + 0.10, 0.30 + bob, fill=cloth)
    ellipse(draw, cell, cx - 0.05, 0.27 + bob, cx + 0.05, 0.32 + bob, fill=style["eye"])
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.12, 0.21 + bob), (cx + sign * 0.28, 0.10 + bob), (cx + sign * 0.16, 0.30 + bob)], fill=cloth, outline=Outline, width=2)
    # Heavy arms.
    line(draw, cell, [(cx - 0.28, 0.48), (cx - 0.36, 0.66), (cx - 0.30, 0.84)], body, 6)
    line(draw, cell, [(cx + 0.28, 0.48), (cx + 0.36, 0.66), (cx + 0.30, 0.84)], body, 6)
    rect(draw, cell, cx - 0.20, 0.78, cx - 0.06, 0.94, fill=cloth, outline=Outline, width=2)
    rect(draw, cell, cx + 0.06, 0.78, cx + 0.20, 0.94, fill=cloth, outline=Outline, width=2)
    if style.get("cinder"):
        for i in range(3):
            line(draw, cell, [(cx - 0.14 + i * 0.10, 0.50 + bob), (cx - 0.10 + i * 0.10, 0.64 + bob)], accent, 2)
        ellipse(draw, cell, cx - 0.08, 0.14 + bob, cx + 0.08, 0.22 + bob, fill=accent)
    if style.get("frost"):
        for i in range(3):
            poly(draw, cell, [(cx - 0.26 + i * 0.16, 0.30 + bob), (cx - 0.22 + i * 0.16, 0.22 + bob),
                              (cx - 0.18 + i * 0.16, 0.30 + bob)], fill=accent, outline=Outline, width=1)
    if style.get("storm"):
        # Forked lightning horns and a crest: the storm warden must not read
        # as a furnace warden wearing a blue palette.
        for side in (-1, 1):
            line(draw, cell, [(cx + side * 0.28, 0.12 + bob), (cx + side * 0.42, 0.06 + bob),
                              (cx + side * 0.38, 0.18 + bob)], accent, 3)
            poly(draw, cell, [(cx + side * 0.42, 0.06 + bob), (cx + side * 0.50, 0.12 + bob),
                              (cx + side * 0.36, 0.18 + bob)], fill=accent)
        for i in range(3):
            x = cx - 0.22 + i * 0.22
            poly(draw, cell, [(x - 0.05, 0.18 + bob), (x + 0.05, 0.18 + bob), (x, 0.04 + bob)],
                 fill=accent, outline=Outline, width=1)


def _serpent(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.04
    # Coiled body.
    for i, (x, y, w, h) in enumerate(((0.50, 0.80, 0.42, 0.14), (0.46, 0.72, 0.34, 0.12), (0.54, 0.64, 0.26, 0.10))):
        ellipse(draw, cell, cx + x - 0.5 - w / 2, y - h / 2 + bob, cx + x - 0.5 + w / 2, y + h / 2 + bob, fill=body if i % 2 else light, outline=Outline, width=2)
    # Neck and head.
    line(draw, cell, [(cx, 0.64 + bob), (cx - 0.10 + sway, 0.46 + bob), (cx - 0.02, 0.30 + bob)], light, 8)
    ellipse(draw, cell, cx - 0.13, 0.20 + bob, cx + 0.10, 0.36 + bob, fill=body, outline=Outline, width=3)
    _enemy_eyes(draw, cell, cx - 0.025, 0.27 + bob, style, spread=0.024, r=0.013)
    # Fins and crest.
    poly(draw, cell, [(cx - 0.13, 0.27 + bob), (cx - 0.28, 0.20 + bob), (cx - 0.14, 0.34 + bob)], fill=accent, outline=Outline, width=1)
    poly(draw, cell, [(cx + 0.02, 0.18 + bob), (cx + 0.10, 0.08 + bob), (cx + 0.13, 0.22 + bob)], fill=accent, outline=Outline, width=1)
    for i in range(4):
        x = cx - 0.20 + i * 0.13
        poly(draw, cell, [(x, 0.46 + bob), (x + 0.04, 0.36 + bob), (x + 0.08, 0.46 + bob)], fill=accent)


def _matriarch(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.03
    # Trunk and roots.
    poly(draw, cell, [(cx - 0.10, 0.30 + bob), (cx + 0.10, 0.30 + bob), (cx + 0.18, 0.92), (cx - 0.18, 0.92)], fill=cloth, outline=Outline, width=3)
    for sign in (-1, 1):
        line(draw, cell, [(cx, 0.86), (cx + sign * 0.22, 0.94), (cx + sign * 0.30, 0.90)], cloth, 5)
    # Crown of petals.
    for i in range(7):
        a = math.pi + i * math.pi / 6
        x = cx + math.cos(a) * 0.26
        y = 0.22 + bob + math.sin(a) * 0.12
        ellipse(draw, cell, x - 0.06, y - 0.05, x + 0.06, y + 0.05, fill=accent if i % 2 else light, outline=Outline, width=1)
    ellipse(draw, cell, cx - 0.10, 0.24 + bob, cx + 0.10, 0.40 + bob, fill=light, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.03, 0.29 + bob, cx + 0.03, 0.35 + bob, fill=style["eye"])
    if style.get("heads", 1) > 1:
        # The Hydra flowers a head for each name in its legend.
        for i in range(style["heads"]):
            hx = cx + (i - (style["heads"] - 1) / 2) * 0.20
            hy = 0.19 + bob + (i % 2) * 0.04
            poly(draw, cell, [
                (hx - 0.09, hy + 0.01), (hx, hy - 0.12), (hx + 0.09, hy + 0.01),
                (hx + 0.07, hy + 0.08), (hx - 0.07, hy + 0.08),
            ], fill=light, outline=Outline, width=2)
            ellipse(draw, cell, hx - 0.03, hy - 0.02, hx + 0.03, hy + 0.04, fill=style["eye"])
    # Thorn arms.
    for sign in (-1, 1):
        line(draw, cell, [(cx + sign * 0.12, 0.46), (cx + sign * 0.30, 0.44 + sway), (cx + sign * 0.38, 0.60)], body, 4)
        for k in range(3):
            x = cx + sign * (0.20 + k * 0.06)
            poly(draw, cell, [(x, 0.47), (x + sign * 0.04, 0.40), (x + sign * 0.02, 0.50)], fill=accent)


def _regent(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    # Gear halo.
    for i in range(10):
        a = i * math.tau / 10 + t * math.tau
        x = cx + math.cos(a) * 0.30
        y = 0.32 + bob + math.sin(a) * 0.26
        rect(draw, cell, x - 0.025, y - 0.025, x + 0.025, y + 0.025, fill=accent)
    ellipse(draw, cell, cx - 0.24, 0.04 + bob, cx + 0.24, 0.52 + bob, outline=accent, width=2)
    # Robed clockwork torso.
    poly(draw, cell, [(cx - 0.14, 0.30 + bob), (cx + 0.14, 0.30 + bob), (cx + 0.24, 0.90), (cx - 0.24, 0.90)], fill=cloth, outline=Outline, width=3)
    rect(draw, cell, cx - 0.10, 0.42 + bob, cx + 0.10, 0.64 + bob, fill=body, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.05, 0.48 + bob, cx + 0.05, 0.58 + bob, fill=accent)
    line(draw, cell, [(cx, 0.53 + bob), (cx + 0.03, 0.48 + bob)], cloth, 1)
    # Head with crown.
    ellipse(draw, cell, cx - 0.09, 0.18 + bob, cx + 0.09, 0.34 + bob, fill=light, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.03, 0.24 + bob, cx + 0.03, 0.29 + bob, fill=style["eye"])
    poly(draw, cell, [(cx - 0.12, 0.17 + bob), (cx - 0.15, 0.06 + bob), (cx - 0.05, 0.13 + bob), (cx, 0.03 + bob), (cx + 0.05, 0.13 + bob), (cx + 0.15, 0.06 + bob), (cx + 0.12, 0.17 + bob)], fill=accent, outline=Outline, width=1)
    # Pendulum arms.
    line(draw, cell, [(cx - 0.14, 0.44), (cx - 0.28, 0.62), (cx - 0.26, 0.82)], body, 4)
    line(draw, cell, [(cx + 0.14, 0.44), (cx + 0.28, 0.62), (cx + 0.26, 0.82)], body, 4)
    if style.get("storm"):
        # Forked bolts above the crown so the storm sovereign reads as the
        # weather boss rather than a recast clockwork regent.
        for side in (-1, 1):
            sx = cx + side * 0.30
            line(draw, cell, [
                (sx, 0.16 + bob),
                (sx + side * 0.11, 0.28 + bob),
                (sx - side * 0.03, 0.40 + bob),
                (sx + side * 0.13, 0.54 + bob),
            ], accent, 3)
            poly(draw, cell, [
                (sx + side * 0.13, 0.54 + bob),
                (sx + side * 0.03, 0.44 + bob),
                (sx + side * 0.21, 0.44 + bob),
            ], fill=accent)
        for i in range(3):
            x = cx - 0.20 + i * 0.20
            poly(draw, cell, [(x - 0.05, 0.16 + bob), (x + 0.05, 0.16 + bob), (x, 0.01 + bob)],
                 fill=accent, outline=Outline, width=1)


def _sovereign(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    # Wide swamp body.
    ellipse(draw, cell, cx - 0.34, 0.40 + bob, cx + 0.34, 0.88 + bob, fill=body, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.24, 0.46 + bob, cx + 0.20, 0.76 + bob, fill=light)
    # Crown of reeds.
    for i in range(7):
        x = cx - 0.18 + i * 0.06
        h = 0.10 + (i % 3) * 0.03
        line(draw, cell, [(x, 0.34 + bob), (x + (i - 3) * 0.01, 0.34 - h + bob)], accent, 2)
    # Eyes.
    for x in (-0.14, 0.0, 0.14):
        ellipse(draw, cell, cx + x - 0.035, 0.48 + bob, cx + x + 0.035, 0.54 + bob, fill=style["eye"])
    # Tendrils.
    for sign in (-1, 1):
        line(draw, cell, [(cx + sign * 0.26, 0.68), (cx + sign * 0.42, 0.80), (cx + sign * 0.36, 0.94)], cloth, 4)
    for i in range(3):
        ellipse(draw, cell, cx - 0.10 + i * 0.10, 0.86 + bob, cx - 0.06 + i * 0.10, 0.90 + bob, fill=accent)


def _giant(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.02
    # Massive hunched body.
    poly(draw, cell, [(cx - 0.30, 0.40 + bob), (cx - 0.18, 0.24 + bob), (cx + 0.18, 0.24 + bob), (cx + 0.30, 0.40 + bob), (cx + 0.24, 0.82), (cx + 0.08, 0.90), (cx - 0.08, 0.90), (cx - 0.24, 0.82)], fill=body, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.16, 0.34 + bob, cx + 0.16, 0.62 + bob, fill=cloth)
    # Small head.
    ellipse(draw, cell, cx - 0.09, 0.16 + bob, cx + 0.09, 0.30 + bob, fill=light, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.02, 0.21 + bob, cx + 0.04, 0.26 + bob, fill=style["eye"])
    # Long arms.
    line(draw, cell, [(cx - 0.26, 0.38), (cx - 0.42, 0.62 + sway), (cx - 0.34, 0.90)], body, 7)
    line(draw, cell, [(cx + 0.26, 0.38), (cx + 0.42, 0.62 - sway), (cx + 0.34, 0.90)], body, 7)
    # Broken chains.
    for i in range(3):
        ellipse(draw, cell, cx - 0.20 + i * 0.10, 0.68, cx - 0.17 + i * 0.10, 0.71, outline=accent, width=1)


def _queen(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    # Wings behind the body.
    for sign in (-1, 1):
        poly(draw, cell, [(cx, 0.38 + bob), (cx + sign * 0.42, 0.18 + bob), (cx + sign * 0.30, 0.52 + bob)], fill=(*accent[:3], 110), outline=Outline, width=1)
    # Abdomen and thorax.
    ellipse(draw, cell, cx - 0.26, 0.58 + bob, cx + 0.26, 0.92 + bob, fill=body, outline=Outline, width=3)
    for i in range(3):
        ellipse(draw, cell, cx - 0.18 + i * 0.02, 0.66 + i * 0.08 + bob, cx + 0.18 - i * 0.02, 0.72 + i * 0.08 + bob, fill=cloth)
    ellipse(draw, cell, cx - 0.15, 0.36 + bob, cx + 0.15, 0.62 + bob, fill=light, outline=Outline, width=3)
    # Head, eyes and crown of antennae.
    ellipse(draw, cell, cx - 0.10, 0.20 + bob, cx + 0.10, 0.39 + bob, fill=light, outline=Outline, width=2)
    for x in (-0.05, 0.05):
        ellipse(draw, cell, cx + x - 0.025, 0.27 + bob, cx + x + 0.025, 0.31 + bob, fill=style["eye"])
    for i in range(-2, 3):
        line(draw, cell, [(cx + i * 0.045, 0.19 + bob), (cx + i * 0.07, 0.08 + bob)], accent, 2)
    # Legs and stinger.
    for sign in (-1, 1):
        for i in range(3):
            line(draw, cell, [(cx + sign * 0.18, 0.60 + i * 0.08), (cx + sign * 0.36, 0.70 + i * 0.08), (cx + sign * 0.30, 0.84 + i * 0.04)], body, 3)
    poly(draw, cell, [(cx, 0.92 + bob), (cx - 0.05, 0.82 + bob), (cx + 0.05, 0.82 + bob)], fill=accent, outline=Outline, width=1)


def _cantor(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """The Void Cantor: a floating chorister whose lower body dissolves.

    It used the small-enemy `hunched` body at 1.0 scale, which read as a scaled
    up scavenger rather than a boss, so it gets its own silhouette: a tattered
    choral robe that frays into ribbons, a broad hood, three eyes and two
    spindly conducting arms raised over a severed hymn.
    """
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.018
    sink = 0.012 + 0.006 * math.sin(t * math.tau)  # it hovers, never touches down
    # Ribbon tatters trailing below the robe.
    for i in range(7):
        x0 = cx - 0.24 + i * 0.08
        depth = 0.20 + (i % 3) * 0.05
        poly(draw, cell, [(x0 - 0.035, 0.68 + sink), (x0 + 0.035, 0.68 + sink),
                          (x0 + 0.02 + sway, 0.68 + depth + sink), (x0 - 0.01 + sway, 0.68 + depth * 0.8 + sink)],
             fill=cloth, outline=Outline, width=1)
    # Choral robe: wide mantle tapering to a ragged waist.
    poly(draw, cell, [(cx - 0.30, 0.42 + bob), (cx - 0.16, 0.24 + bob), (cx + 0.16, 0.24 + bob),
                      (cx + 0.30, 0.42 + bob), (cx + 0.24, 0.70 + sink), (cx - 0.24, 0.70 + sink)],
         fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.10, 0.44 + bob), (cx + 0.10, 0.44 + bob), (cx + 0.13, 0.68 + sink), (cx - 0.13, 0.68 + sink)],
         fill=body)
    # Choir stalls stitched down the front.
    for i in range(3):
        y = 0.50 + i * 0.06 + bob
        line(draw, cell, [(cx - 0.08, y), (cx + 0.08, y)], accent, 2)
        ellipse(draw, cell, cx - 0.012, y - 0.012, cx + 0.012, y + 0.012, fill=light)
    # Shoulder cowl with hanging stole ends.
    poly(draw, cell, [(cx - 0.26, 0.38 + bob), (cx - 0.10, 0.28 + bob), (cx + 0.10, 0.28 + bob), (cx + 0.26, 0.38 + bob),
                      (cx + 0.18, 0.47 + bob), (cx - 0.18, 0.47 + bob)],
         fill=mix(cloth, light, 0.28), outline=Outline, width=2)
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.19, 0.45 + bob), (cx + sign * 0.25, 0.45 + bob),
                          (cx + sign * 0.28 + sway, 0.66 + bob), (cx + sign * 0.21 + sway, 0.66 + bob)],
             fill=accent, outline=Outline, width=1)
    # Deep hood, three-eyes and a shadowed mouth open in song.
    ellipse(draw, cell, cx - 0.14, 0.10 + bob, cx + 0.14, 0.34 + bob, fill=cloth, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.105, 0.145 + bob, cx + 0.105, 0.30 + bob, fill=(12, 11, 20))
    _enemy_eyes(draw, cell, cx, 0.205 + bob, dict(style, eyes='many'), spread=0.058, r=0.021)
    ellipse(draw, cell, cx - 0.022, 0.252 + bob, cx + 0.022, 0.286 + bob, fill=accent)
    # Conducting arms with long bony fingers.
    for sign in (-1, 1):
        line(draw, cell, [(cx + sign * 0.19, 0.44 + bob), (cx + sign * 0.31, 0.35 + bob), (cx + sign * 0.34, 0.23 + bob)],
             body, 5)
        for f in range(3):
            fx = cx + sign * (0.32 + f * 0.018)
            line(draw, cell, [(cx + sign * 0.34, 0.23 + bob), (fx, 0.10 + bob - f * 0.012)], light, 2)
    # Hymn glyphs orbiting the hood.
    for i in range(4):
        a = t * math.tau + i * math.pi / 2
        gx = cx + math.cos(a) * 0.30
        gy = 0.20 + bob + math.sin(a) * 0.055
        poly(draw, cell, [(gx, gy - 0.022), (gx + 0.016, gy), (gx, gy + 0.022), (gx - 0.016, gy)],
             fill=accent, outline=Outline, width=1)


def _oracle(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A hovering seer: no feet, wide sleeves, a scrying orb held at the chest.

    Late sections previously borrowed the prism entity for their casters, which
    read as geometric shards rather than a person, so tide callers and frost
    oracles get a shared oracle body with their own palettes.
    """
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    drift = math.sin(t * math.tau) * 0.012
    lift = 0.02 + drift
    # Draped gown that tapers away instead of standing on legs.
    poly(draw, cell, [(cx - 0.17, 0.40 + bob), (cx + 0.17, 0.40 + bob), (cx + 0.26, 0.84 + lift),
                      (cx + 0.05, 0.90 + lift), (cx - 0.02, 0.86 + lift), (cx - 0.10, 0.92 + lift), (cx - 0.26, 0.83 + lift)],
         fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.09, 0.44 + bob), (cx + 0.09, 0.44 + bob), (cx + 0.13, 0.82 + lift), (cx - 0.13, 0.82 + lift)],
         fill=body)
    # Sash and hem band.
    rect(draw, cell, cx - 0.13, 0.56 + bob, cx + 0.13, 0.585 + bob, fill=accent)
    rect(draw, cell, cx - 0.24, 0.79 + lift, cx + 0.24, 0.815 + lift, fill=mix(cloth, light, 0.35))
    # Shoulders and wide hanging sleeves.
    poly(draw, cell, [(cx - 0.18, 0.40 + bob), (cx - 0.09, 0.33 + bob), (cx + 0.09, 0.33 + bob), (cx + 0.18, 0.40 + bob),
                      (cx + 0.12, 0.47 + bob), (cx - 0.12, 0.47 + bob)],
         fill=mix(cloth, light, 0.3), outline=Outline, width=2)
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.14, 0.42 + bob), (cx + sign * 0.27, 0.40 + bob + drift),
                          (cx + sign * 0.30, 0.62 + bob + drift * 2), (cx + sign * 0.19, 0.60 + bob)],
             fill=body, outline=Outline, width=2)
    # Hood, shadowed face, single studying eye.
    ellipse(draw, cell, cx - 0.10, 0.20 + bob, cx + 0.10, 0.36 + bob, fill=cloth, outline=Outline, width=3)
    ellipse(draw, cell, cx - 0.072, 0.235 + bob, cx + 0.072, 0.335 + bob, fill=(14, 13, 22))
    _enemy_eyes(draw, cell, cx, 0.283 + bob, dict(style, eyes='single'), spread=0.0, r=0.021)
    # Scrying orb between the hands, haloed.
    ellipse(draw, cell, cx - 0.055, 0.505 + bob, cx + 0.055, 0.615 + bob, fill=(*accent[:3], 60))
    ellipse(draw, cell, cx - 0.035, 0.525 + bob, cx + 0.035, 0.595 + bob, fill=accent, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.014, 0.542 + bob, cx + 0.008, 0.564 + bob, fill=(255, 255, 255))
    # Rising motes of the tide or the cold.
    for i in range(3):
        my = 0.86 - ((t * 0.5 + i * 0.33) % 1) * 0.22
        ellipse(draw, cell, cx - 0.20 + i * 0.16, my, cx - 0.185 + i * 0.16, my + 0.015, fill=accent)
    if style.get("frost"):
        # Tall ice shards and a crystalline crest: a frost caster is not a
        # tide caller wearing a blue palette.
        for side in (-1, 1):
            poly(draw, cell, [(cx + side * 0.16, 0.48 + bob),
                              (cx + side * 0.44, 0.06 + bob),
                              (cx + side * 0.30, 0.52 + bob)],
                 fill=accent, outline=Outline, width=2)
        for i in range(3):
            x = cx - 0.22 + i * 0.22
            y = 0.20 + (i % 2) * 0.06
            poly(draw, cell, [(x, y - 0.04), (x + 0.03, y), (x, y + 0.05), (x - 0.03, y)], fill=accent, outline=Outline, width=1)
    if style.get("tide"):
        for i in range(2):
            line(draw, cell, [(cx - 0.26, 0.46 + i * 0.06 + bob), (cx - 0.14, 0.44 + i * 0.06 + bob)], accent, 2)
    if style.get("storm"):
        # Forked bolts and a jagged crest: the storm oracle must not wear the
        # tide caller's silhouette with a different palette.
        for side in (-1, 1):
            sx = cx + side * 0.30
            line(draw, cell, [
                (sx, 0.18 + bob),
                (sx + side * 0.10, 0.32 + bob),
                (sx - side * 0.02, 0.44 + bob),
                (sx + side * 0.12, 0.58 + bob),
            ], accent, 3)
            poly(draw, cell, [
                (sx + side * 0.12, 0.58 + bob),
                (sx + side * 0.02, 0.48 + bob),
                (sx + side * 0.20, 0.48 + bob),
            ], fill=accent)
        for i in range(3):
            x = cx - 0.20 + i * 0.20
            poly(draw, cell, [(x - 0.045, 0.18 + bob), (x + 0.045, 0.18 + bob), (x, 0.03 + bob)],
                 fill=accent, outline=Outline, width=1)


def _herald(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A tall banner-bearing wraith; the banner streams behind the shoulder."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    wave = math.sin(t * math.tau) * 0.03
    # Banner on a pole, behind the body.
    line(draw, cell, [(cx + 0.28, 0.10), (cx + 0.28, 0.92)], mix(cloth, light, 0.4), 4)
    poly(draw, cell, [(cx + 0.28, 0.14), (cx + 0.02, 0.18 + wave), (cx + 0.04, 0.33 + wave), (cx + 0.28, 0.36)],
         fill=cloth, outline=Outline, width=2)
    poly(draw, cell, [(cx + 0.25, 0.185), (cx + 0.07, 0.215 + wave), (cx + 0.08, 0.285 + wave), (cx + 0.25, 0.315)],
         fill=mix(cloth, accent, 0.35))
    for i in range(3):
        line(draw, cell, [(cx + 0.10, 0.225 + wave + i * 0.025), (cx + 0.23, 0.24 + i * 0.025)], accent, 1)
    # Ragged cloak and shoulders.
    poly(draw, cell, [(cx - 0.24, 0.90), (cx - 0.17, 0.36 + bob), (cx - 0.06, 0.28 + bob), (cx + 0.06, 0.28 + bob),
                      (cx + 0.17, 0.36 + bob), (cx + 0.20, 0.90), (cx + 0.08, 0.84), (cx + 0.02, 0.92), (cx - 0.06, 0.85),
                      (cx - 0.14, 0.91)],
         fill=cloth, outline=Outline, width=3)
    rect(draw, cell, cx - 0.09, 0.38 + bob, cx + 0.09, 0.84, fill=body)
    poly(draw, cell, [(cx - 0.19, 0.38 + bob), (cx - 0.08, 0.31 + bob), (cx + 0.08, 0.31 + bob), (cx + 0.19, 0.38 + bob),
                      (cx + 0.13, 0.45 + bob), (cx - 0.13, 0.45 + bob)],
         fill=mix(cloth, light, 0.32), outline=Outline, width=2)
    # Ember crown over a skull-like face.
    ellipse(draw, cell, cx - 0.085, 0.19 + bob, cx + 0.085, 0.33 + bob, fill=light, outline=Outline, width=3)
    _enemy_eyes(draw, cell, cx, 0.245 + bob, dict(style, eyes='glare'), spread=0.036, r=0.019)
    poly(draw, cell, [(cx - 0.055, 0.29 + bob), (cx + 0.055, 0.29 + bob), (cx + 0.035, 0.325 + bob), (cx - 0.035, 0.325 + bob)],
         fill=mix(light, Outline, 0.3))
    for i in range(-2, 3):
        line(draw, cell, [(cx + i * 0.042, 0.19 + bob), (cx + i * 0.055, 0.10 + bob)], accent, 2)
    # One arm holding the standard.
    line(draw, cell, [(cx + 0.13, 0.44 + bob), (cx + 0.24, 0.52 + bob), (cx + 0.28, 0.42 + bob)], body, 4)


def _witch(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    """A petal witch: wide hat, blooming gown, staff crowned with a blossom."""
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.014
    # Gown made of layered petals.
    poly(draw, cell, [(cx - 0.12, 0.46 + bob), (cx + 0.12, 0.46 + bob), (cx + 0.30, 0.88), (cx - 0.30, 0.88)],
         fill=cloth, outline=Outline, width=3)
    for i in range(5):
        px = cx - 0.24 + i * 0.12
        ellipse(draw, cell, px - 0.075, 0.72 + bob * 0.5, px + 0.075, 0.90, fill=mix(cloth, accent, 0.30),
                outline=Outline, width=1)
    for i in range(3):
        px = cx - 0.13 + i * 0.13
        ellipse(draw, cell, px - 0.05, 0.54 + bob, px + 0.05, 0.66 + bob, fill=mix(cloth, accent, 0.5), outline=Outline, width=1)
    # Shawl and thin arms.
    poly(draw, cell, [(cx - 0.16, 0.44 + bob), (cx - 0.07, 0.38 + bob), (cx + 0.07, 0.38 + bob), (cx + 0.16, 0.44 + bob),
                      (cx + 0.10, 0.50 + bob), (cx - 0.10, 0.50 + bob)],
         fill=body, outline=Outline, width=2)
    line(draw, cell, [(cx - 0.13, 0.47 + bob), (cx - 0.24, 0.56 + bob), (cx - 0.22, 0.66 + sway)], body, 4)
    line(draw, cell, [(cx + 0.13, 0.47 + bob), (cx + 0.26, 0.52 + bob), (cx + 0.29, 0.40 + sway)], body, 4)
    # Head under a wide pointed hat.
    ellipse(draw, cell, cx - 0.075, 0.26 + bob, cx + 0.075, 0.39 + bob, fill=light, outline=Outline, width=2)
    _enemy_eyes(draw, cell, cx, 0.315 + bob, dict(style, eyes='pair'), spread=0.032, r=0.017)
    ellipse(draw, cell, cx - 0.21, 0.235 + bob, cx + 0.21, 0.285 + bob, fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.075, 0.26 + bob), (cx - 0.02, 0.20 + bob + sway), (cx + 0.02, 0.12 + bob), (cx + 0.045, 0.20 + bob), (cx + 0.075, 0.26 + bob)],
         fill=cloth, outline=Outline, width=2)
    ellipse(draw, cell, cx - 0.03, 0.225 + bob, cx + 0.03, 0.255 + bob, fill=accent)
    if not style.get("siren"):
        # Staff crowned with a blossom; the siren carries lightning instead.
        line(draw, cell, [(cx + 0.29 + sway, 0.16), (cx + 0.27, 0.92)], mix(cloth, light, 0.4), 3)
        for i in range(5):
            a = i * math.tau / 5
            bx, by = cx + 0.29 + math.cos(a) * 0.035, 0.13 + math.sin(a) * 0.035
            ellipse(draw, cell, bx - 0.028, by - 0.028, bx + 0.028, by + 0.028, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, cx + 0.275, 0.115, cx + 0.305, 0.145, fill=(255, 248, 220))
    if style.get("siren"):
        # A storm-caller: forked lightning around the hat instead of a petal staff.
        for side in (-1, 1):
            line(draw, cell, [(cx + side * 0.22, 0.30 + bob), (cx + side * 0.38, 0.12 + bob),
                              (cx + side * 0.32, 0.30 + bob), (cx + side * 0.46, 0.10 + bob)],
                 accent, 3)
            poly(draw, cell, [(cx + side * 0.46, 0.10 + bob), (cx + side * 0.36, 0.22 + bob),
                              (cx + side * 0.50, 0.24 + bob)], fill=accent)
        poly(draw, cell, [(cx - 0.14, 0.42 + bob), (cx, 0.16 + bob), (cx + 0.14, 0.42 + bob)],
             fill=accent, outline=Outline, width=1)


def _tyrant(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    # Clamp the lunge so the cloak hem and cleaver stay inside the 192px cell.
    cx = min(0.50 + lunge, 0.52)
    sway = math.sin(t * math.tau) * 0.02
    bone = mix(light, (232, 226, 208), 0.45)
    dark_bone = mix(bone, Outline, 0.34)
    # Tattered emperor cloak behind everything, with a ragged hem.
    poly(draw, cell, [(cx - 0.29, 0.30 + bob), (cx + 0.29, 0.30 + bob), (cx + 0.44, 0.90),
                      (cx + 0.30, 0.82), (cx + 0.20, 0.92), (cx + 0.06, 0.84), (cx - 0.06, 0.93),
                      (cx - 0.20, 0.83), (cx - 0.32, 0.91), (cx - 0.44, 0.90)],
         fill=cloth, outline=Outline, width=3)
    # Pauldrons: layered bone plates with spikes.
    for sign in (-1, 1):
        poly(draw, cell, [(cx + sign * 0.13, 0.32 + bob), (cx + sign * 0.34, 0.26 + bob),
                          (cx + sign * 0.40, 0.42 + bob), (cx + sign * 0.17, 0.46 + bob)],
             fill=bone, outline=Outline, width=3)
        poly(draw, cell, [(cx + sign * 0.20, 0.30 + bob), (cx + sign * 0.35, 0.24 + bob),
                          (cx + sign * 0.26, 0.34 + bob)], fill=dark_bone)
        for i in range(2):
            sp = cx + sign * (0.28 + i * 0.06)
            line(draw, cell, [(sp, 0.30 + bob - i * 0.02), (sp + sign * 0.05, 0.16 + bob - i * 0.05)],
                 accent, 3)
    # Breastplate over a visible ribcage.
    rect(draw, cell, cx - 0.19, 0.34 + bob, cx + 0.19, 0.72 + bob, fill=body, outline=Outline, width=3, radius=0.04)
    for i in range(4):
        y = 0.42 + i * 0.065 + bob
        line(draw, cell, [(cx - 0.15, y), (cx + 0.15, y)], dark_bone, 3)
        line(draw, cell, [(cx - 0.15, y - 1.2 / cell), (cx + 0.15, y - 1.2 / cell)], bone, 1)
    rect(draw, cell, cx - 0.03, 0.36 + bob, cx + 0.03, 0.72 + bob, fill=dark_bone, outline=Outline, width=1)
    # Sternum jewel.
    poly(draw, cell, [(cx, 0.60 + bob), (cx + 0.045, 0.655 + bob), (cx, 0.71 + bob), (cx - 0.045, 0.655 + bob)],
         fill=accent, outline=Outline, width=1)
    # Skull with a heavy jaw, sockets and a ribbed crown.
    ellipse(draw, cell, cx - 0.125, 0.13 + bob, cx + 0.125, 0.31 + bob, fill=bone, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.09, 0.24 + bob), (cx + 0.09, 0.24 + bob), (cx + 0.07, 0.335 + bob), (cx - 0.07, 0.335 + bob)],
         fill=bone, outline=Outline, width=2)
    for i in range(4):
        rect(draw, cell, cx - 0.065 + i * 0.037, 0.285 + bob, cx - 0.05 + i * 0.037, 0.325 + bob, fill=dark_bone)
    _enemy_eyes(draw, cell, cx, 0.205 + bob, dict(style, eyes='hollow'), spread=0.052, r=0.030)
    ellipse(draw, cell, cx - 0.018, 0.245 + bob, cx + 0.018, 0.27 + bob, fill=dark_bone)
    # Crown of five tall bone spikes with a gem at the centre.
    for i in range(-2, 3):
        h = 0.10 if i == 0 else 0.075 - abs(i) * 0.012
        poly(draw, cell, [(cx + i * 0.052 - 0.022, 0.145 + bob), (cx + i * 0.052 + 0.022, 0.145 + bob),
                          (cx + i * 0.058, 0.145 + bob - h)], fill=bone, outline=Outline, width=1)
    poly(draw, cell, [(cx, 0.105 + bob), (cx + 0.022, 0.145 + bob), (cx, 0.185 + bob), (cx - 0.022, 0.145 + bob)],
         fill=accent, outline=Outline, width=1)
    # Great cleaver held low, blade catching the light.
    poly(draw, cell, [(cx + 0.24, 0.48 + bob), (cx + 0.44, 0.22 + sway), (cx + 0.40, 0.60 + bob), (cx + 0.27, 0.64 + bob)],
         fill=mix(light, (236, 240, 248), 0.35), outline=Outline, width=3)
    line(draw, cell, [(cx + 0.28, 0.55 + bob), (cx + 0.40, 0.35 + sway)], mix(light, (255, 255, 255), 0.6), 2)
    line(draw, cell, [(cx + 0.24, 0.57 + bob), (cx + 0.30, 0.72 + bob)], cloth, 6)
    rect(draw, cell, cx + 0.215, 0.505 + bob, cx + 0.275, 0.535 + bob, fill=accent, outline=Outline, width=1)


def _hound(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.46 + lunge
    # Ribbed torso and four legs.
    ellipse(draw, cell, cx - 0.26, 0.46 + bob, cx + 0.18, 0.68 + bob, fill=body, outline=Outline, width=3)
    for i in range(3):
        line(draw, cell, [(cx - 0.20 + i * 0.10, 0.48 + bob), (cx - 0.18 + i * 0.10, 0.64 + bob)], light, 2)
    for x in (cx - 0.20, cx - 0.08, cx + 0.04, cx + 0.14):
        line(draw, cell, [(x, 0.64 + bob), (x, 0.92)], body, 3)
    # Skull head with a long snout and a hanging jaw.
    ellipse(draw, cell, cx + 0.10, 0.36 + bob, cx + 0.34, 0.58 + bob, fill=light, outline=Outline, width=2)
    poly(draw, cell, [(cx + 0.30, 0.44 + bob), (cx + 0.46, 0.48 + bob), (cx + 0.30, 0.54 + bob)], fill=light, outline=Outline, width=1)
    _enemy_eyes(draw, cell, cx + 0.21, 0.46 + bob, dict(style, eyes=style.get("eyes", "glare")), spread=0.035, r=0.018)
    line(draw, cell, [(cx + 0.30, 0.55 + bob), (cx + 0.42, 0.57 + bob)], cloth, 2)
    # Ears, tail and a broken collar.
    poly(draw, cell, [(cx + 0.14, 0.37 + bob), (cx + 0.12, 0.26 + bob), (cx + 0.22, 0.35 + bob)], fill=cloth, outline=Outline, width=1)
    line(draw, cell, [(cx - 0.25, 0.52 + bob), (cx - 0.42, 0.36)], body, 3)
    ellipse(draw, cell, cx - 0.03, 0.50 + bob, cx + 0.09, 0.60 + bob, outline=accent, width=1)
    # Variant signatures.
    if style.get("magma"):
        for i in range(4):
            line(draw, cell, [(cx - 0.22 + i * 0.12, 0.48 + bob), (cx - 0.16 + i * 0.12, 0.62 + bob)], accent, 2)
        poly(draw, cell, [(cx + 0.40, 0.46 + bob), (cx + 0.50, 0.30 + bob), (cx + 0.46, 0.49 + bob)], fill=accent, outline=Outline, width=2)
        poly(draw, cell, [(cx - 0.30, 0.30 + bob), (cx - 0.40, 0.12 + bob), (cx - 0.18, 0.26 + bob)], fill=accent, outline=Outline, width=2)
    if style.get("cinder"):
        # Ember spines and a ragged lower jaw: the ash hound must not share
        # the magma hound's outline with a different palette.
        for i in range(5):
            x = cx - 0.22 + i * 0.10
            poly(draw, cell, [(x - 0.035, 0.46 + bob), (x + 0.035, 0.46 + bob),
                              (x, 0.28 + bob - (i % 2) * 0.05)],
                 fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(cx + 0.30, 0.52 + bob), (cx + 0.50, 0.58 + bob),
                          (cx + 0.36, 0.63 + bob)], fill=accent, outline=Outline, width=1)
        line(draw, cell, [(cx - 0.26, 0.40 + bob), (cx - 0.44, 0.22 + bob)], accent, 3)
    if style.get("grave"):
        # Bone plaques and a ritual crest: the catacomb hound must not wear
        # the void hound's silhouette with a different palette.
        for i in range(4):
            x = cx - 0.20 + i * 0.11
            poly(draw, cell, [(x - 0.03, 0.46 + bob), (x + 0.03, 0.46 + bob), (x, 0.32 + bob)],
                 fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(cx - 0.36, 0.36 + bob), (cx - 0.46, 0.18 + bob), (cx - 0.26, 0.30 + bob)],
             fill=light, outline=Outline, width=2)
    if style.get("void"):
        # Ragged spectral tails and a horned crown instead of grave plaques.
        for side in (-1, 1):
            line(draw, cell, [(cx - 0.20, 0.52 + bob), (cx - 0.38 + side * 0.06, 0.24 + bob)], accent, 3)
            poly(draw, cell, [(cx + side * 0.16, 0.36 + bob), (cx + side * 0.30, 0.14 + bob),
                              (cx + side * 0.26, 0.40 + bob)], fill=cloth, outline=Outline, width=1)


def _hierophant(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.50 + lunge
    sway = math.sin(t * math.tau) * 0.03
    # Long drowned robe and inner mantle.
    poly(draw, cell, [(cx - 0.22, 0.42 + bob), (cx + 0.22, 0.42 + bob),
                      (cx + 0.36, 0.94), (cx + 0.18, 0.88), (cx, 0.96),
                      (cx - 0.18, 0.88), (cx - 0.36, 0.94)],
         fill=cloth, outline=Outline, width=3)
    poly(draw, cell, [(cx - 0.14, 0.44 + bob), (cx + 0.14, 0.44 + bob),
                      (cx + 0.20, 0.88), (cx - 0.20, 0.88)],
         fill=body)
    for i in range(3):
        line(draw, cell, [(cx - 0.16 + i * 0.16, 0.46 + bob), (cx - 0.22 + i * 0.16, 0.90)], light, 2)
    poly(draw, cell, [(cx, 0.48 + bob), (cx + 0.07, 0.58 + bob), (cx, 0.68 + bob), (cx - 0.07, 0.58 + bob)],
         fill=accent, outline=Outline, width=2)
    # Mask and halo of eyes.
    ellipse(draw, cell, cx - 0.13, 0.22 + bob, cx + 0.13, 0.42 + bob, fill=light, outline=Outline, width=3)
    for x in (-0.06, 0.06):
        ellipse(draw, cell, cx + x - 0.03, 0.29 + bob, cx + x + 0.03, 0.35 + bob, fill=style["eye"])
        ellipse(draw, cell, cx + x - 0.012, 0.315 + bob, cx + x + 0.012, 0.34 + bob, fill=Outline)
    ellipse(draw, cell, cx - 0.28, 0.08 + bob, cx + 0.28, 0.22 + bob, outline=accent, width=3)
    for i in range(5):
        a = math.pi + i * math.pi / 4
        x = cx + math.cos(a) * 0.26
        y = 0.16 + bob + math.sin(a) * 0.06
        ellipse(draw, cell, x - 0.028, y - 0.028, x + 0.028, y + 0.028, fill=accent, outline=Outline, width=1)
    # Four conducting arms.
    for sign in (-1, 1):
        for i, y in enumerate((0.48, 0.62)):
            line(draw, cell, [(cx + sign * 0.16, y + bob), (cx + sign * (0.38 + i * 0.04), y - 0.04 + sway)], light, 3)
            line(draw, cell, [(cx + sign * (0.30 + i * 0.03), y + 0.05), (cx + sign * (0.42 + i * 0.04), y + 0.12)], accent, 2)


def _behemoth(draw: ImageDraw.ImageDraw, cell: int, style: dict, row: int, frame: int, t: float) -> None:
    bob, lunge = _enemy_common(draw, cell, style, row, frame, t)
    body, light, cloth, accent = style["body"], style["light"], style["cloth"], style["accent"]
    cx = 0.46 + lunge
    sway = math.sin(t * math.tau) * 0.02
    # Tail with glowing tip.
    line(draw, cell, [(cx - 0.30, 0.52 + bob), (cx - 0.42, 0.38 + sway)], light, 4)
    ellipse(draw, cell, cx - 0.45, 0.34 + sway, cx - 0.39, 0.41 + sway, fill=accent, outline=Outline, width=1)
    # Huge low body and four armored legs.
    for x in (cx - 0.24, cx - 0.10, cx + 0.04, cx + 0.18):
        rect(draw, cell, x - 0.04, 0.64 + bob, x + 0.04, 0.93, fill=body, outline=Outline, width=2, radius=0.01)
    ellipse(draw, cell, cx - 0.32, 0.40 + bob, cx + 0.24, 0.72 + bob, fill=body, outline=Outline, width=3)
    for i in range(3):
        line(draw, cell, [(cx - 0.22 + i * 0.12, 0.46 + bob), (cx - 0.18 + i * 0.12, 0.66 + bob)], light, 3)
    ellipse(draw, cell, cx - 0.08, 0.50 + bob, cx + 0.04, 0.62 + bob, fill=accent, outline=Outline, width=2)
    # Horned skull.
    ellipse(draw, cell, cx + 0.14, 0.32 + bob, cx + 0.40, 0.56 + bob, fill=light, outline=Outline, width=3)
    for x in (cx + 0.20, cx + 0.32):
        ellipse(draw, cell, x - 0.035, 0.40 + bob, x + 0.035, 0.46 + bob, fill=style["eye"])
    for sign, base in ((-1, cx + 0.20), (1, cx + 0.35)):
        poly(draw, cell, [(base, 0.34 + bob), (base + sign * 0.10, 0.16 + bob), (base + sign * 0.05, 0.36 + bob)],
             fill=accent, outline=Outline, width=2)
    poly(draw, cell, [(cx + 0.34, 0.52 + bob), (cx + 0.46, 0.56 + bob), (cx + 0.32, 0.58 + bob)], fill=light, outline=Outline, width=1)
    # Spiked ridge.
    for i in range(5):
        x = cx - 0.26 + i * 0.11
        poly(draw, cell, [(x, 0.42 + bob), (x + 0.04, 0.26 + bob), (x + 0.09, 0.42 + bob)], fill=accent, outline=Outline, width=2)


ENEMY_DRAW = {
    "construct": _construct,
    "hunched": _hunched,
    "scavenger": _scavenger,
    "bombardier": _bombardier,
    "cave_crawler": _cave_crawler,
    "plague_caster": _plague_caster,
    "hive_guard": _hive_guard,
    "archer": _archer,
    "wisp": _wisp,
    "beast": _beast,
    "duelist": _duelist,
    "keeper": _keeper,
    "warden": _warden,
    "serpent": _serpent,
    "matriarch": _matriarch,
    "regent": _regent,
    "sovereign": _sovereign,
    "giant": _giant,
    "queen": _queen,
    "tyrant": _tyrant,
    "hound": _hound,
    "hierophant": _hierophant,
    "cantor": _cantor,
    "oracle": _oracle,
    "herald": _herald,
    "witch": _witch,
    "behemoth": _behemoth,
}


def rim_light(img: Image.Image, color: tuple[int, ...], offset: int = 2 * SS,
              strength: int = 96) -> None:
    """Lights the top-left silhouette edge so actors read against dark tiles.

    Takes the alpha channel, shifts a copy down-right, and keeps only the band
    where the shifted copy is empty: the outline that faces the light source.
    """
    alpha = img.getchannel("A")
    shifted = Image.new("L", img.size, 0)
    shifted.paste(alpha, (offset, offset))
    rim = ImageChops.subtract(alpha, shifted).filter(ImageFilter.GaussianBlur(SS * 0.8))
    layer = Image.new("RGBA", img.size, tuple(color[:3]) + (0,))
    layer.putalpha(rim.point(lambda value: int(value * strength / 255)))
    img.alpha_composite(layer)


def bevel_light(img: Image.Image, color: tuple[int, ...] = (255, 255, 255),
                strength: int = 44) -> None:
    """A tight top-left bevel highlight shared by actor sheets and UI icons.

    The wider rim_light reads at gameplay size; this narrower band gives the
    silhouette a crisp lit edge so sprites and icons do not look flat.
    """
    alpha = img.getchannel("A")
    shifted = Image.new("L", img.size, 0)
    shifted.paste(alpha, (SS, SS))
    rim = ImageChops.subtract(alpha, shifted).filter(ImageFilter.GaussianBlur(0.45 * SS))
    layer = Image.new("RGBA", img.size, tuple(color[:3]) + (0,))
    layer.putalpha(rim.point(lambda value: int(value * strength / 255)))
    img.alpha_composite(layer)


def guardian_signature(draw: ImageDraw.ImageDraw, cell: int, style: dict, seed: int) -> None:
    """Give a guardian variant its own crown, wing spread and trailing count."""
    body = style["light"][:3]
    trim = style["accent"][:3]
    spikes = 3 + seed % 5
    for i in range(spikes):
        x = 0.16 + i * (0.68 / max(1, spikes - 1))
        top = 0.005 + ((seed + i * 3) % 4) * 0.035
        poly(draw, cell, [(x - 0.035, 0.24), (x + 0.035, 0.24), (x, top)], fill=body)
    spread = 0.17 + (seed % 6) * 0.02
    for side in (-1, 1):
        poly(draw, cell, [
            (0.5 + side * 0.28, 0.32),
            (0.5 + side * (0.28 + spread), 0.12 + (seed % 3) * 0.03),
            (0.5 + side * (0.20 + spread * 0.5), 0.58),
        ], fill=body)
    tails = 2 + seed % 4
    for i in range(tails):
        x = 0.26 + i * (0.48 / max(1, tails - 1))
        line(draw, cell, [(x, 0.74), (x + 0.08 * ((seed + i) % 3 - 1), 0.99)], trim, 3 + seed % 3)


def enemy_frame(kind: str, row: int, frame: int, frames: int, cell: int = ENEMY_CELL) -> Image.Image:
    img = blank(cell)
    draw = ImageDraw.Draw(img)
    style = ENEMY_STYLES[kind]
    t = frame / frames
    bob, _ = _enemy_common(draw, cell, style, row, frame, t)
    # Redraw shadow once over the base after the common helper.
    if row == 3:
        draw.rectangle((0, 0, cell * SS, cell * SS), fill=(0, 0, 0, 0))
        _enemy_common(draw, cell, style, row, frame, t)
    glow(img, lambda g: ellipse(g, cell, 0.42, 0.26 + bob, 0.58, 0.42 + bob, fill=style["accent"], ), 2.4)
    ENEMY_DRAW[style["kind"]](draw, cell, style, row, frame, t)
    if kind in GUARDIAN_SIGNATURES:
        guardian_signature(draw, cell, style, GUARDIAN_SIGNATURES[kind])
    if row != 3:
        # Rim light belongs on living frames only; the death strip fades out.
        rim_light(img, mix(style["light"], (255, 255, 255), 0.35))
        bevel_light(img, mix(style["light"][:3], (255, 255, 255), 0.5))
    if row == 3:
        alpha = max(60, 255 - frame * 50)
        overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
        overlay.alpha_composite(img)
        img = overlay
        img.putalpha(img.getchannel("A").point(lambda value: min(value, alpha)))
    return img


# ---------------------------------------------------------------------------
# Tiles
# ---------------------------------------------------------------------------


def tile_image(biome: str, tile_type: str, variant: int) -> Image.Image:
    cell = TILE
    img = Image.new("RGBA", (cell * SS, cell * SS), (0, 0, 0, 0))
    if tile_type == "empty":
        return img
    draw = ImageDraw.Draw(img)
    art = BIOME_ART[biome]
    rng = random.Random(f"{biome}:{tile_type}:{variant}")
    dark, base, light, accent = art["dark"], art["base"], art["light"], art["accent"]

    if tile_type in ("floor", "wall", "hazard", "secret"):
        rect(draw, cell, 0, 0, 1, 1, fill=dark)
    if tile_type == "floor":
        rect(draw, cell, 0, 0, 1, 1, fill=base)
        rect(draw, cell, 0, 0, 1, 0.28, fill=light)
        rect(draw, cell, 0, 0.24, 1, 0.30, fill=mix(light, accent, 0.4))
        for _ in range(3 + variant):
            x = rng.uniform(0.08, 0.9)
            y = rng.uniform(0.35, 0.9)
            line(draw, cell, [(x, y), (x + rng.uniform(-0.12, 0.12), y + rng.uniform(0.08, 0.22))], dark, 1)
        if biome in ("forest", "sanctuary"):
            for _ in range(2 + variant):
                x = rng.uniform(0.1, 0.85)
                ellipse(draw, cell, x, 0.02, x + 0.07, 0.09, fill=art["foliage"])
    elif tile_type == "wall":
        rect(draw, cell, 0, 0, 1, 1, fill=base)
        for row in range(3):
            y = row / 3
            line(draw, cell, [(0, y), (1, y)], dark, 2)
            offset = 0.5 if row % 2 else 0.0
            for col in range(2):
                x = (col + offset) / 2
                line(draw, cell, [(x, y), (x, y + 1 / 3)], dark, 2)
        rect(draw, cell, 0, 0, 1, 0.07, fill=light)
        if biome == "crystal":
            for _ in range(2 + variant):
                x = rng.uniform(0.1, 0.8)
                y = rng.uniform(0.15, 0.75)
                poly(draw, cell, [(x, y), (x + 0.08, y + 0.04), (x + 0.05, y + 0.16), (x - 0.03, y + 0.12)], fill=accent, outline=dark, width=1)
    elif tile_type == "platform":
        rect(draw, cell, 0.02, 0.18, 0.98, 0.44, fill=base, outline=Outline, width=1, radius=0.02)
        rect(draw, cell, 0.02, 0.18, 0.98, 0.28, fill=light)
        rect(draw, cell, 0.12, 0.42, 0.22, 0.82, fill=dark)
        rect(draw, cell, 0.78, 0.42, 0.88, 0.82, fill=dark)
        line(draw, cell, [(0.03, 0.44), (0.97, 0.44)], accent, 1)
    elif tile_type == "hazard":
        rect(draw, cell, 0, 0.35, 1, 1, fill=dark)
        for i in range(4):
            x = 0.08 + i * 0.24 + variant * 0.01
            poly(draw, cell, [(x, 0.72), (x + 0.10, 0.18), (x + 0.20, 0.72)], fill=art["hazard"], outline=Outline, width=1)
            line(draw, cell, [(x + 0.10, 0.24), (x + 0.10, 0.62)], accent, 1)
    elif tile_type == "water":
        rect(draw, cell, 0, 0.1, 1, 1, fill=art["water"])
        for i in range(4):
            y = 0.18 + i * 0.2
            line(draw, cell, [(0, y), (0.25, y - 0.04), (0.5, y), (0.75, y - 0.04), (1, y)], mix(art["water"], light, 0.55), 1)
            line(draw, cell, [(0, y + 0.05), (0.3, y + 0.01), (0.6, y + 0.05), (1, y + 0.02)], rgba(light[:3], 100), 1)
    elif tile_type == "ladder":
        rect(draw, cell, 0.22, 0, 0.29, 1, fill=art["foliage"] if biome == "forest" else mix(base, light, 0.3))
        rect(draw, cell, 0.70, 0, 0.77, 1, fill=art["foliage"] if biome == "forest" else mix(base, light, 0.3))
        for i in range(4):
            y = 0.12 + i * 0.24
            rect(draw, cell, 0.20, y, 0.79, y + 0.07, fill=light, outline=Outline, width=1)
    elif tile_type == "door":
        rect(draw, cell, 0, 0, 1, 1, fill=dark)
        rect(draw, cell, 0.12, 0.16, 0.88, 1, fill=base, outline=Outline, width=2, radius=0.10)
        rect(draw, cell, 0.20, 0.24, 0.80, 1, fill=mix(art["water"], dark, 0.55), outline=light, width=1, radius=0.08)
        ellipse(draw, cell, 0.32, 0.30, 0.44, 0.42, outline=accent, width=1)
        line(draw, cell, [(0.38, 0.31), (0.44, 0.37)], accent, 1)
        ellipse(draw, cell, 0.70, 0.56, 0.75, 0.61, fill=accent)
    elif tile_type == "secret":
        rect(draw, cell, 0, 0, 1, 1, fill=base)
        line(draw, cell, [(0.08, 0.05), (0.25, 0.38), (0.18, 0.70), (0.36, 0.96)], dark, 2)
        line(draw, cell, [(0.62, 0.06), (0.72, 0.31), (0.60, 0.55), (0.78, 0.80)], dark, 2)
        poly(draw, cell, [(0.42, 0.36), (0.58, 0.36), (0.62, 0.52), (0.50, 0.66), (0.38, 0.52)], fill=None, outline=accent, width=2)
        line(draw, cell, [(0.5, 0.41), (0.5, 0.59)], accent, 1)
    return img


# ---------------------------------------------------------------------------
# Backgrounds, props, UI, particles
# ---------------------------------------------------------------------------


def background_image(biome: str) -> Image.Image:
    art = BACKGROUND_ART[biome]
    size = 512
    img = Image.new("RGBA", (size, size), (0, 0, 0, 255))
    draw = ImageDraw.Draw(img)
    top, bottom = art["top"], art["bottom"]
    for y in range(size):
        t = y / size
        color = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3)) + (255,)
        draw.line([(0, y), (size, y)], fill=color)
    rng = random.Random(f"background:{biome}")
    for _ in range(150):
        x, y = rng.randrange(size), rng.randrange(size)
        radius = rng.choice((1, 1, 1, 2))
        alpha = rng.randrange(30, 150)
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=art["accent"] + (alpha,))
    # Distant fog.
    fog = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fog_draw = ImageDraw.Draw(fog)
    for _ in range(7):
        x = rng.randrange(-100, size)
        y = rng.randrange(80, size - 60)
        w = rng.randrange(120, 320)
        h = rng.randrange(24, 70)
        fog_draw.ellipse((x, y, x + w, y + h), fill=art["accent"] + (18,))
    fog = fog.filter(ImageFilter.GaussianBlur(18))
    img.alpha_composite(fog)
    # Silhouettes.
    sil = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sil)
    color = art["silhouette"] + (255,)
    if biome in ("ruins", "sanctuary"):
        for i in range(5):
            x = 20 + i * 105 + rng.randrange(-15, 15)
            w = rng.randrange(48, 90)
            h = rng.randrange(130, 300)
            sd.rectangle((x, size - h, x + w, size), fill=color)
            if biome == "sanctuary":
                sd.arc((x - 10, size - h - 35, x + w + 10, size - h + 60), 180, 360, fill=color, width=18)
            else:
                sd.polygon([(x, size - h), (x + w / 2, size - h - 32), (x + w, size - h)], fill=color)
    elif biome == "forest":
        for i in range(11):
            x = i * 52 + rng.randrange(-12, 12)
            trunk = max(8, 22 - i % 3 * 4)
            height = rng.randrange(170, 330)
            sd.rectangle((x, size - height, x + trunk, size), fill=color)
            sd.ellipse((x - 55, size - height - 60, x + trunk + 55, size - height + 60), fill=color)
    elif biome == "caves":
        for i in range(12):
            x = i * 48 + rng.randrange(-10, 10)
            width = rng.randrange(18, 42)
            height = rng.randrange(60, 180)
            sd.polygon([(x, 0), (x + width, 0), (x + width / 2, height)], fill=color)
            sd.polygon([(x, size), (x + width, size), (x + width / 2, size - height * 0.7)], fill=color)
    elif biome == "crystal":
        for i in range(12):
            x = rng.randrange(0, size)
            y = size - rng.randrange(80, 280)
            w = rng.randrange(18, 52)
            h = rng.randrange(70, 220)
            sd.polygon([(x, y), (x + w, y + h * 0.25), (x + w * 0.6, y + h), (x - w * 0.2, y + h * 0.55)], fill=color)
            sd.line([(x + w * 0.3, y + 12), (x + w * 0.4, y + h * 0.7)], art["accent"] + (80,), width=2)
    elif biome == "void":
        for i in range(5):
            x = 40 + i * 105
            sd.polygon([(x, size), (x + 24, size * 0.25), (x + 12, size * 0.55), (x + 52, 0), (x + 66, size)], fill=color)
        sd.ellipse((190, 150, 330, 290), outline=art["accent"] + (130,), width=2)
        sd.ellipse((214, 174, 306, 266), outline=art["accent"] + (70,), width=1)
    elif biome == "ash":
        # Burnt trunks, a broken arch and drifting embers.
        for i in range(9):
            x = i * 58 + rng.randrange(-14, 14)
            h = rng.randrange(150, 340)
            w = rng.randrange(8, 20)
            sd.polygon([(x, size), (x + w, size), (x + w * 0.7, size - h), (x + w * 0.1, size - h)], fill=color)
            for b in range(2):
                by = size - h * (0.55 + b * 0.2)
                sd.line([(x + w * 0.4, by), (x + w * 0.4 + rng.choice((-1, 1)) * rng.randrange(20, 46), by - 24)], fill=color, width=4)
        sd.arc((150, size - 190, 380, size + 30), 180, 360, fill=color, width=26)
        for _ in range(40):
            ex, ey = rng.randrange(size), rng.randrange(size)
            sd.ellipse((ex, ey, ex + 2, ey + 2), fill=art["accent"] + (rng.randrange(70, 170),))
    elif biome == "abyss":
        # Sunken arches and tall kelp fans under deep water.
        for i in range(4):
            x = 20 + i * 130 + rng.randrange(-12, 12)
            w = rng.randrange(58, 86)
            h = rng.randrange(140, 230)
            sd.rectangle((x, size - h, x + w, size), fill=color)
            sd.arc((x - 6, size - h - w * 0.5, x + w + 6, size - h + w * 0.5), 180, 360, fill=color, width=14)
        for i in range(14):
            x = rng.randrange(size)
            h = rng.randrange(90, 260)
            sway = rng.randrange(-14, 14)
            sd.line([(x, size), (x + sway * 0.4, size - h * 0.5), (x + sway, size - h)], fill=color, width=rng.randrange(3, 7))
        for _ in range(30):
            bx, by = rng.randrange(size), rng.randrange(size)
            r = rng.randrange(1, 4)
            sd.ellipse((bx - r, by - r, bx + r, by + r), outline=art["accent"] + (90,), width=1)
    elif biome == "frost":
        # Jagged ice ridges across a pale horizon.
        for i in range(8):
            x = i * 66 + rng.randrange(-18, 18)
            w = rng.randrange(70, 140)
            h = rng.randrange(90, 240)
            sd.polygon([(x, size), (x + w * 0.45, size - h), (x + w, size)], fill=color)
        for i in range(6):
            x = rng.randrange(size)
            y = size - rng.randrange(180, 320)
            sd.polygon([(x, y), (x + 16, y + 34), (x + 4, y + 60), (x - 10, y + 30)], fill=color)
        sd.rectangle((0, size - 26, size, size), fill=art["silhouette"] + (255,))
    elif biome == "bloom":
        # Overgrown arches swallowed by enormous blossoms.
        for i in range(4):
            x = 10 + i * 128 + rng.randrange(-10, 10)
            w = rng.randrange(64, 92)
            h = rng.randrange(150, 230)
            sd.rectangle((x, size - h, x + 16, size), fill=color)
            sd.rectangle((x + w - 16, size - h, x + w, size), fill=color)
            sd.arc((x, size - h - 20, x + w, size - h + w), 180, 360, fill=color, width=16)
        for _ in range(16):
            cx, cy = rng.randrange(size), rng.randrange(60, size - 40)
            r = rng.randrange(10, 26)
            for petal in range(6):
                a = petal * math.tau / 6
                px, py = cx + math.cos(a) * r * 0.7, cy + math.sin(a) * r * 0.7
                sd.ellipse((px - r * 0.5, py - r * 0.5, px + r * 0.5, py + r * 0.5), fill=color)
    elif biome == "foundry":
        # Chimney stacks, pipe gantries and furnace glow behind the wall.
        for i in range(6):
            x = 10 + i * 86 + rng.randrange(-14, 14)
            w = rng.randrange(28, 50)
            h = rng.randrange(180, 380)
            sd.rectangle((x, size - h, x + w, size), fill=color)
            sd.rectangle((x - 6, size - h, x + w + 6, size - h + 14), fill=color)
        for i in range(3):
            y = size - 120 - i * 70
            sd.rectangle((0, y, size, y + 10), fill=color)
            for gx in range(30, size, 90):
                sd.line([(gx, y), (gx, y + 40)], fill=color, width=5)
        for _ in range(26):
            gx, gy = rng.randrange(size), rng.randrange(size)
            sd.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=art["accent"] + (rng.randrange(60, 150),))
    elif biome == "mire":
        # Gnarled swamp trees with hanging moss over still water.
        for i in range(9):
            x = i * 58 + rng.randrange(-16, 16)
            h = rng.randrange(160, 320)
            w = rng.randrange(10, 24)
            lean = rng.randrange(-26, 26)
            sd.polygon([(x, size), (x + w, size), (x + w + lean, size - h), (x + lean, size - h)], fill=color)
            for m in range(3):
                mx = x + lean + rng.randrange(-30, 30)
                sd.line([(mx, size - h + 30), (mx + rng.randrange(-8, 8), size - h + rng.randrange(70, 140))],
                        fill=color, width=rng.randrange(2, 5))
        sd.rectangle((0, size - 34, size, size), fill=art["silhouette"] + (255,))
        for _ in range(20):
            bx, by = rng.randrange(size), size - rng.randrange(6, 40)
            sd.line([(bx, by), (bx + rng.randrange(10, 40), by)], fill=art["accent"] + (50,), width=1)
    elif biome == "hive":
        # Giant hexagonal chambers stacked into comb walls.
        def cell(cx: float, cy: float, r: float) -> None:
            sd.polygon(
                [(cx + math.cos(math.pi / 3 * i - math.pi / 6) * r,
                  cy + math.sin(math.pi / 3 * i - math.pi / 6) * r) for i in range(6)],
                fill=color,
            )

        for row in range(4):
            for col in range(6):
                cx = 40 + col * 92 + (46 if row % 2 else 0)
                cy = size - 40 - row * 84
                cell(cx, cy, rng.randrange(30, 44))
        for _ in range(30):
            gx, gy = rng.randrange(size), rng.randrange(size)
            sd.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=art["accent"] + (rng.randrange(70, 160),))
    elif biome == "catacomb":
        # Receding stone arches over stacked tomb niches.
        for i in range(5):
            x = 12 + i * 104 + rng.randrange(-8, 8)
            w = rng.randrange(58, 76)
            h = rng.randrange(190, 300)
            sd.rectangle((x, size - h, x + 14, size), fill=color)
            sd.rectangle((x + w - 14, size - h, x + w, size), fill=color)
            sd.arc((x, size - h - 24, x + w, size - h + w), 180, 360, fill=color, width=14)
            for niche in range(3):
                ny = size - h + 46 + niche * 62
                sd.rectangle((x + 22, ny, x + w - 22, ny + 26), fill=color)
        for _ in range(24):
            dx, dy = rng.randrange(size), rng.randrange(size)
            sd.ellipse((dx - 2, dy - 2, dx + 2, dy + 2), fill=art["accent"] + (rng.randrange(40, 120),))
    sil = sil.filter(ImageFilter.GaussianBlur(1.2))
    img.alpha_composite(sil)
    return img


def prop_image(kind: str) -> Image.Image:
    cell = 192 if kind in ("furn_dais", "furn_rug") or kind.startswith("building_") else 96
    img = blank(cell)
    draw = ImageDraw.Draw(img)
    palette = {
        "memory_fountain": ((92, 88, 112), (166, 160, 188), (111, 231, 255)),
        "shrine": ((74, 66, 58), (176, 158, 128), (255, 214, 130)),
        "statue": ((104, 92, 78), (178, 158, 128), (255, 217, 138)),
        "crystal_cluster": ((78, 52, 128), (196, 144, 255), (116, 244, 255)),
        "ancient_tree": ((52, 74, 48), (112, 152, 86), (198, 255, 156)),
        "ruins_door": ((90, 74, 60), (160, 132, 104), (255, 217, 138)),
        "sanctuary_altar": ((126, 100, 52), (232, 204, 138), (255, 244, 196)),
        "void_rift": ((16, 16, 28), (64, 56, 92), (92, 232, 255)),
        "memory_chest": ((80, 60, 44), (146, 112, 70), (255, 217, 138)),
        "barrel": ((78, 52, 32), (150, 102, 56), (255, 170, 80)),
        "lever": ((64, 58, 74), (140, 134, 160), (255, 225, 140)),
        "npc_archivist": ((50, 58, 100), (128, 146, 214), (150, 220, 255)),
        "npc_smith": ((86, 46, 34), (196, 110, 70), (255, 180, 90)),
        "npc_gardener": ((38, 70, 44), (110, 160, 96), (190, 255, 150)),
        "bone_pile": ((46, 44, 38), (168, 162, 140), (143, 216, 200)),
        "hive_comb": ((62, 42, 16), (168, 120, 48), (255, 196, 96)),
        "station_hearth": ((54, 36, 28), (146, 104, 72), (255, 170, 80)),
        "station_armory": ((52, 46, 40), (150, 138, 118), (220, 196, 140)),
        "station_infirmary": ((42, 54, 52), (168, 190, 176), (150, 240, 210)),
        "station_wellspring": ((40, 52, 58), (120, 168, 184), (111, 231, 255)),
        "station_watchtower": ((58, 48, 34), (176, 150, 104), (255, 224, 140)),
        "station_bulwark": ((48, 48, 56), (140, 144, 168), (200, 214, 255)),
        "station_vault": ((56, 42, 24), (156, 118, 56), (255, 208, 110)),
        "station_training": ((60, 44, 28), (170, 128, 76), (255, 196, 120)),
        "station_meditation": ((46, 48, 56), (150, 156, 170), (150, 240, 255)),
        "station_notice": ((54, 40, 26), (160, 122, 72), (240, 224, 176)),
        "furn_table": ((52, 40, 28), (148, 114, 74), (255, 214, 140)),
        "furn_chair": ((48, 38, 28), (128, 98, 66), (220, 180, 120)),
        "furn_shelf": ((45, 36, 26), (124, 92, 58), (230, 200, 150)),
        "furn_crate": ((55, 44, 30), (140, 110, 72), (210, 180, 120)),
        "furn_planter": ((38, 52, 38), (104, 146, 90), (180, 240, 160)),
        "furn_lantern": ((50, 48, 54), (150, 146, 160), (255, 224, 150)),
        "furn_rug": ((44, 40, 48), (106, 92, 118), (206, 168, 108)),
        "furn_banner": ((34, 58, 66), (86, 142, 154), (255, 214, 140)),
        "furn_bench": ((54, 40, 26), (140, 104, 66), (220, 180, 120)),
        "furn_dais": ((46, 42, 34), (134, 116, 88), (226, 196, 132)),
        "furn_column": ((50, 46, 40), (142, 132, 112), (224, 196, 140)),
        "cog_pillar": ((52, 44, 32), (154, 128, 82), (255, 190, 96)),
        "ice_spire": ((44, 62, 78), (160, 206, 230), (220, 248, 255)),
        "coral": ((30, 62, 58), (108, 170, 156), (120, 240, 220)),
        "npc_warden": ((44, 50, 66), (124, 140, 176), (150, 210, 255)),
        "npc_lamplighter": ((48, 42, 32), (150, 122, 76), (255, 216, 130)),
        "building_archive": ((38, 40, 62), (128, 126, 158), (168, 170, 255)),
        "building_forge": ((52, 32, 26), (150, 98, 70), (255, 158, 78)),
        "building_garden": ((34, 50, 34), (112, 148, 96), (168, 240, 150)),
        "building_barracks": ((46, 46, 52), (140, 142, 158), (196, 214, 255)),
        "building_lamphouse": ((50, 40, 26), (162, 128, 78), (255, 214, 130)),
        "building_hearth": ((52, 40, 30), (158, 118, 78), (255, 190, 110)),
        "npc_hearthkeeper": ((60, 42, 28), (190, 140, 88), (255, 196, 120)),
        "furn_books": ((46, 34, 44), (168, 132, 96), (206, 178, 120)),
        "furn_candle": ((42, 36, 30), (196, 186, 160), (255, 214, 130)),
        "furn_anvil": ((40, 40, 46), (108, 112, 126), (255, 150, 70)),
        "furn_weapon_rack": ((40, 34, 28), (140, 116, 82), (196, 214, 255)),
        "furn_stool": ((44, 34, 24), (150, 116, 78), (226, 200, 150)),
        "furn_vines": ((34, 48, 32), (92, 130, 78), (150, 210, 120)),
        "furn_brazier": ((42, 34, 28), (128, 104, 76), (255, 168, 82)),
        "furn_herbs": ((38, 42, 30), (126, 132, 88), (196, 226, 150)),
        "furn_desk": ((44, 34, 26), (150, 116, 78), (240, 226, 190)),
        "furn_cauldron": ((34, 34, 38), (94, 98, 106), (150, 240, 170)),
        "furn_strings": ((46, 38, 26), (168, 138, 84), (255, 220, 140)),
        "furn_chandelier": ((40, 34, 30), (150, 130, 100), (255, 214, 140)),
        "furn_tapestry": ((48, 36, 44), (148, 116, 140), (255, 214, 150)),
        "cairn_stack": ((40, 38, 36), (118, 116, 112), (255, 196, 110)),
        "furn_lectern": ((44, 34, 26), (150, 116, 78), (240, 226, 190)),
        "furn_bellows": ((52, 36, 24), (150, 104, 62), (255, 150, 70)),
        "furn_seed_trays": ((48, 38, 28), (132, 100, 66), (150, 220, 110)),
        "furn_dummy": ((54, 42, 28), (182, 150, 104), (200, 60, 60)),
        "furn_ladder": ((46, 36, 26), (150, 116, 78), (255, 214, 130)),
        "furn_pantry": ((45, 36, 26), (124, 92, 58), (220, 140, 90)),
    }[kind]
    dark, light, accent = palette
    ellipse(draw, cell, 0.18, 0.82, 0.82, 0.94, fill=Shadow)
    if kind.startswith("building_"):
        # A house facade: pitched roof, plaster wall, lit windows, a plank door
        # and a hanging sign that carries the resident's colour.
        roof = mix(dark, (18, 14, 12), 0.35)
        win = mix(accent, (255, 244, 210), 0.55)
        # Chimney behind the roofline.
        rect(draw, cell, 0.70, 0.10, 0.80, 0.30, fill=roof, outline=Outline, width=2)
        # Wall block.
        rect(draw, cell, 0.10, 0.40, 0.90, 0.94, fill=light, outline=Outline, width=3, radius=0.02)
        # Pitched roof.
        poly(draw, cell, [(0.02, 0.42), (0.50, 0.08), (0.98, 0.42)], fill=roof, outline=Outline, width=3)
        poly(draw, cell, [(0.10, 0.40), (0.50, 0.14), (0.90, 0.40)], outline=mix(roof, light, 0.5), width=1)
        rect(draw, cell, 0.04, 0.38, 0.96, 0.44, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.04, 0.42, 0.96, 0.455, fill=accent)
        # Windows with warm light and cross mullions.
        for x0 in (0.17, 0.61):
            rect(draw, cell, x0, 0.51, x0 + 0.22, 0.66, fill=win, outline=Outline, width=2)
            line(draw, cell, [(x0 + 0.11, 0.51), (x0 + 0.11, 0.66)], dark, 1)
            line(draw, cell, [(x0, 0.585), (x0 + 0.22, 0.585)], dark, 1)
        # Door and step.
        rect(draw, cell, 0.40, 0.60, 0.60, 0.94, fill=dark, outline=Outline, width=3, radius=0.03)
        rect(draw, cell, 0.44, 0.64, 0.56, 0.94, fill=mix(dark, light, 0.35), outline=Outline, width=1)
        ellipse(draw, cell, 0.525, 0.76, 0.555, 0.79, fill=accent, outline=Outline, width=1)
        rect(draw, cell, 0.38, 0.93, 0.62, 0.97, fill=light, outline=Outline, width=1)
        # Hanging sign above the door.
        rect(draw, cell, 0.40, 0.465, 0.60, 0.495, fill=accent, outline=Outline, width=1)
        line(draw, cell, [(0.44, 0.495), (0.44, 0.60)], dark, 1)
        line(draw, cell, [(0.56, 0.495), (0.56, 0.60)], dark, 1)
        if kind == "building_archive":
            for i in range(3):
                rect(draw, cell, 0.43 + i * 0.05, 0.468, 0.455 + i * 0.05, 0.492, fill=dark)
        elif kind == "building_forge":
            poly(draw, cell, [(0.44, 0.49), (0.50, 0.468), (0.56, 0.49), (0.52, 0.492), (0.50, 0.478), (0.48, 0.492)], fill=dark)
        elif kind == "building_garden":
            line(draw, cell, [(0.12, 0.44), (0.14, 0.70), (0.10, 0.94)], accent, 2)
            line(draw, cell, [(0.88, 0.44), (0.86, 0.72), (0.90, 0.94)], accent, 2)
            ellipse(draw, cell, 0.08, 0.86, 0.22, 0.98, fill=mix(light, accent, 0.4), outline=Outline, width=1)
            ellipse(draw, cell, 0.78, 0.86, 0.92, 0.98, fill=mix(light, accent, 0.4), outline=Outline, width=1)
        elif kind == "building_barracks":
            for x0 in (0.14, 0.76):
                rect(draw, cell, x0, 0.46, x0 + 0.10, 0.90, fill=accent, outline=Outline, width=1)
                poly(draw, cell, [(x0, 0.90), (x0 + 0.05, 0.96), (x0 + 0.10, 0.90)], fill=dark)
        elif kind == "building_lamphouse":
            rect(draw, cell, 0.50, 0.02, 0.54, 0.12, fill=dark, outline=Outline, width=1)
            ellipse(draw, cell, 0.44, 0.05, 0.60, 0.14, fill=win, outline=accent, width=1)
            for x0 in (0.28, 0.68):
                rect(draw, cell, x0, 0.54, x0 + 0.04, 0.60, fill=dark, outline=Outline, width=1)
                ellipse(draw, cell, x0 - 0.02, 0.50, x0 + 0.06, 0.58, fill=win, outline=accent, width=1)
        elif kind == "building_hearth":
            # A steaming bowl on the hanging sign, and smoke from the chimney.
            ellipse(draw, cell, 0.44, 0.472, 0.56, 0.492, fill=win, outline=Outline, width=1)
            line(draw, cell, [(0.50, 0.468), (0.50, 0.455)], mix(accent, (255, 255, 255), 0.5), 1)
            for i, (sx, wob) in enumerate(((0.76, 0.0), (0.79, 0.02), (0.73, -0.02))):
                line(draw, cell, [(sx, 0.08 - i * 0.03), (sx + wob, 0.03 - i * 0.03)], mix(light, accent, 0.4), 1)
        glow(
            img,
            lambda d: ellipse(d, cell, 0.14, 0.46, 0.86, 0.72, fill=(255, 206, 130, 46)),
            blur=6.0,
        )
    elif kind == "memory_fountain":
        # A sacred stone well of memory: stepped ashlar plinth, heavy coping stones,
        # twin timber uprights with an arched gabled canopy, hanging bronze bucket rope,
        # and a shimmering deep crystalline water basin.
        wood = (78, 56, 38)
        wood_dark = (48, 32, 22)
        iron = (52, 50, 64)
        # Stepped circular masonry plinth
        ellipse(draw, cell, 0.12, 0.74, 0.88, 0.96, fill=dark, outline=Outline, width=2)
        ellipse(draw, cell, 0.16, 0.64, 0.84, 0.88, fill=mix(dark, light, 0.35), outline=Outline, width=2)
        # Deep interior shadow / well cavity
        ellipse(draw, cell, 0.24, 0.58, 0.76, 0.76, fill=(12, 16, 26), outline=Outline, width=2)
        # Crystalline well water surface
        ellipse(draw, cell, 0.28, 0.61, 0.72, 0.73, fill=accent)
        ellipse(draw, cell, 0.33, 0.63, 0.67, 0.71, fill=(210, 248, 255))
        # Radial stone masonry coping blocks around the rim
        for a_deg in (0, 36, 72, 108, 144, 180, 216, 252, 288, 324):
            rad = math.radians(a_deg)
            cos_a, sin_a = math.cos(rad), math.sin(rad)
            p0 = (0.50 + cos_a * 0.26, 0.72 + sin_a * 0.10)
            p1 = (0.50 + cos_a * 0.34, 0.72 + sin_a * 0.13)
            line(draw, cell, [p0, p1], Outline, 1)
        # Twin carved timber uprights
        rect(draw, cell, 0.20, 0.24, 0.26, 0.72, fill=wood, outline=Outline, width=2)
        rect(draw, cell, 0.74, 0.24, 0.80, 0.72, fill=wood, outline=Outline, width=2)
        # Iron reinforcement strapping on posts
        for y_band in (0.34, 0.52):
            rect(draw, cell, 0.19, y_band, 0.27, y_band + 0.03, fill=iron)
            rect(draw, cell, 0.73, y_band, 0.81, y_band + 0.03, fill=iron)
        # Crossbeam and winding spindle axle
        rect(draw, cell, 0.18, 0.22, 0.82, 0.28, fill=wood_dark, outline=Outline, width=2)
        # Gabled tiled timber roof hood
        poly(draw, cell, [(0.14, 0.24), (0.50, 0.08), (0.86, 0.24), (0.82, 0.27), (0.50, 0.13), (0.18, 0.27)],
             fill=mix(wood, light, 0.25), outline=Outline, width=2)
        # Spindle drum and hanging hemp rope
        rect(draw, cell, 0.42, 0.26, 0.58, 0.32, fill=(160, 134, 96), outline=Outline, width=1)
        line(draw, cell, [(0.50, 0.30), (0.50, 0.60)], (190, 165, 120), 2)
        # Iron suspension loop and bucket rim
        rect(draw, cell, 0.47, 0.58, 0.53, 0.64, fill=iron, outline=Outline, width=1)
        # Glowing memory rune on the stone facade
        poly(draw, cell, [(0.50, 0.79), (0.52, 0.83), (0.50, 0.87), (0.48, 0.83)], fill=accent)
    elif kind == "statue":
        # A weathered memorial: stepped plinth, robed guardian with a bowed
        # hood, a sword planted point-down, and moss in the cracks.
        moss = (78, 96, 58)
        chip = mix(light, dark, 0.55)
        # Two-tier plinth.
        rect(draw, cell, 0.22, 0.84, 0.78, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.28, 0.78, 0.72, 0.86, fill=chip, outline=Outline, width=2)
        rect(draw, cell, 0.30, 0.845, 0.70, 0.855, fill=mix(dark, light, 0.35))
        # Robe body, widest at the hem.
        poly(
            draw,
            cell,
            [(0.37, 0.42), (0.50, 0.38), (0.63, 0.42), (0.69, 0.80), (0.31, 0.80)],
            fill=light,
            outline=Outline,
            width=3,
        )
        poly(draw, cell, [(0.44, 0.44), (0.56, 0.44), (0.60, 0.78), (0.40, 0.78)], fill=mix(light, dark, 0.22))
        # Shoulder mantle.
        poly(draw, cell, [(0.34, 0.43), (0.50, 0.37), (0.66, 0.43), (0.62, 0.52), (0.38, 0.52)], fill=chip, outline=Outline, width=2)
        line(draw, cell, [(0.34, 0.445), (0.66, 0.445)], mix(light, (255, 255, 255), 0.3), 1)
        # Sword: hilt at the chest, blade down through the robe.
        rect(draw, cell, 0.41, 0.50, 0.59, 0.515, fill=dark, outline=Outline, width=1)
        rect(draw, cell, 0.485, 0.455, 0.515, 0.505, fill=dark)
        poly(draw, cell, [(0.475, 0.515), (0.525, 0.515), (0.515, 0.80), (0.485, 0.80)], fill=(214, 222, 232), outline=Outline, width=1)
        # Bowed hood and shadowed face.
        poly(draw, cell, [(0.38, 0.36), (0.50, 0.16), (0.62, 0.36), (0.56, 0.42), (0.44, 0.42)], fill=chip, outline=Outline, width=3)
        ellipse(draw, cell, 0.44, 0.275, 0.56, 0.375, fill=(26, 26, 34), outline=Outline, width=1)
        # Weathering: hairline cracks, a chipped corner and moss at the base.
        line(draw, cell, [(0.60, 0.47), (0.64, 0.60), (0.61, 0.70)], mix(chip, Outline, 0.35), 1)
        line(draw, cell, [(0.40, 0.58), (0.37, 0.66)], mix(chip, Outline, 0.35), 1)
        poly(draw, cell, [(0.72, 0.78), (0.78, 0.78), (0.78, 0.82)], fill=dark)
        ellipse(draw, cell, 0.26, 0.80, 0.36, 0.87, fill=moss)
        ellipse(draw, cell, 0.64, 0.82, 0.74, 0.88, fill=moss)
        ellipse(draw, cell, 0.46, 0.84, 0.56, 0.90, fill=mix(moss, (60, 90, 50), 0.5))
    elif kind == "crystal_cluster":
        for i, (x, h) in enumerate(((0.34, 0.62), (0.50, 0.80), (0.66, 0.52))):
            poly(draw, cell, [(x, 0.90 - h), (x + 0.10, 0.90 - h * 0.55), (x + 0.05, 0.92), (x - 0.07, 0.92), (x - 0.11, 0.90 - h * 0.62)],
                 fill=light if i == 1 else dark, outline=Outline, width=2)
            line(draw, cell, [(x + 0.01, 0.92 - h * 0.7), (x + 0.01, 0.88)], accent, 1)
    elif kind == "ancient_tree":
        # A gnarled, leaning tree: split trunk, root flare, layered canopy and
        # a few glowing spores caught in the branches.
        bark_hi = mix(light, (190, 170, 120), 0.45)
        # Canopy sits behind the trunk so the silhouette reads as one tree.
        ellipse(draw, cell, 0.10, 0.06, 0.62, 0.46, fill=dark, outline=Outline, width=3)
        ellipse(draw, cell, 0.38, 0.02, 0.92, 0.42, fill=dark, outline=Outline, width=3)
        ellipse(draw, cell, 0.20, 0.12, 0.80, 0.44, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.30, 0.10, 0.68, 0.34, fill=mix(light, accent, 0.35))
        ellipse(draw, cell, 0.24, 0.16, 0.44, 0.32, fill=mix(light, accent, 0.2))
        # Root flare and a leaning, forked trunk.
        poly(draw, cell, [(0.34, 0.90), (0.66, 0.90), (0.60, 0.60), (0.52, 0.42), (0.44, 0.60)], fill=dark, outline=Outline, width=2)
        poly(draw, cell, [(0.44, 0.88), (0.38, 0.90), (0.44, 0.80)], fill=dark, outline=Outline, width=1)
        poly(draw, cell, [(0.56, 0.88), (0.64, 0.90), (0.56, 0.80)], fill=dark, outline=Outline, width=1)
        line(draw, cell, [(0.50, 0.86), (0.52, 0.62), (0.48, 0.46)], bark_hi, 2)
        line(draw, cell, [(0.53, 0.58), (0.72, 0.40)], bark_hi, 2)
        line(draw, cell, [(0.47, 0.56), (0.30, 0.36)], bark_hi, 2)
        # Spores drifting from the canopy.
        for sx, sy in ((0.66, 0.30), (0.74, 0.44), (0.34, 0.42), (0.24, 0.50)):
            ellipse(draw, cell, sx - 0.02, sy - 0.02, sx + 0.02, sy + 0.02, fill=accent)
    elif kind == "ruins_door":
        rect(draw, cell, 0.16, 0.16, 0.84, 0.94, fill=dark, outline=Outline, width=3, radius=0.28)
        rect(draw, cell, 0.24, 0.26, 0.76, 0.94, fill=light, outline=Outline, width=2, radius=0.22)
        ellipse(draw, cell, 0.44, 0.42, 0.56, 0.54, fill=accent, outline=Outline, width=1)
        line(draw, cell, [(0.50, 0.46), (0.50, 0.56)], dark, 1)
    elif kind == "sanctuary_altar":
        # A tiered stone altar holding a floating gold memory core.
        stone = mix(light, dark, 0.35)
        rect(draw, cell, 0.16, 0.80, 0.84, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.22, 0.70, 0.78, 0.82, fill=stone, outline=Outline, width=2)
        rect(draw, cell, 0.28, 0.52, 0.72, 0.72, fill=light, outline=Outline, width=3)
        rect(draw, cell, 0.28, 0.52, 0.72, 0.56, fill=mix(light, (255, 255, 255), 0.45))
        # Carved rune band on the altar face.
        for i in range(3):
            rect(draw, cell, 0.36 + i * 0.11, 0.60, 0.42 + i * 0.11, 0.66, fill=dark)
        # Candles at the corners.
        for x in (0.24, 0.70):
            rect(draw, cell, x, 0.46, x + 0.06, 0.52, fill=(236, 226, 200), outline=Outline, width=1)
            ellipse(draw, cell, x + 0.01, 0.41, x + 0.05, 0.46, fill=(255, 214, 130))
        # Memory core, floating over the slab with a shaft of light.
        ellipse(draw, cell, 0.40, 0.16, 0.60, 0.36, fill=(255, 234, 160, 55))
        ellipse(draw, cell, 0.43, 0.19, 0.57, 0.33, fill=accent, outline=Outline, width=2)
        ellipse(draw, cell, 0.465, 0.225, 0.505, 0.265, fill=(255, 255, 255))
        poly(draw, cell, [(0.44, 0.34), (0.56, 0.34), (0.62, 0.52), (0.38, 0.52)], fill=(255, 234, 160, 26))
    elif kind == "void_rift":
        poly(draw, cell, [(0.46, 0.10), (0.64, 0.35), (0.56, 0.55), (0.70, 0.84), (0.50, 0.70), (0.40, 0.92), (0.32, 0.60), (0.38, 0.34)],
             fill=dark, outline=accent, width=2)
        ellipse(draw, cell, 0.42, 0.34, 0.56, 0.54, fill=accent)
    elif kind == "memory_chest":
        rect(draw, cell, 0.20, 0.48, 0.80, 0.88, fill=dark, outline=Outline, width=3, radius=0.04)
        rect(draw, cell, 0.20, 0.38, 0.80, 0.56, fill=light, outline=Outline, width=3, radius=0.10)
        rect(draw, cell, 0.46, 0.48, 0.54, 0.62, fill=accent, outline=Outline, width=1)
        rect(draw, cell, 0.20, 0.57, 0.80, 0.61, fill=accent)
    elif kind == "barrel":
        ellipse(draw, cell, 0.24, 0.30, 0.76, 0.92, fill=dark, outline=Outline, width=3)
        for y in (0.42, 0.62, 0.82):
            rect(draw, cell, 0.22, y, 0.78, y + 0.05, fill=light, outline=Outline, width=1)
        rect(draw, cell, 0.40, 0.36, 0.60, 0.44, fill=accent, outline=Outline, width=1)
    elif kind == "shrine":
        # A small wayside shrine: stepped base, gabled stone hood and a memory
        # flame burning in the alcove, so shrines never read as fountains.
        stone = mix(light, dark, 0.30)
        rect(draw, cell, 0.20, 0.84, 0.80, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.26, 0.78, 0.74, 0.86, fill=stone, outline=Outline, width=2)
        # Pillars and the dark alcove between them.
        rect(draw, cell, 0.30, 0.44, 0.40, 0.80, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.60, 0.44, 0.70, 0.80, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.40, 0.44, 0.60, 0.80, fill=(20, 18, 26), outline=Outline, width=2)
        line(draw, cell, [(0.33, 0.46), (0.33, 0.79)], mix(light, (255, 255, 255), 0.28), 1)
        line(draw, cell, [(0.63, 0.46), (0.63, 0.79)], mix(light, (255, 255, 255), 0.28), 1)
        # Gabled hood with a carved keystone.
        poly(draw, cell, [(0.18, 0.46), (0.50, 0.16), (0.82, 0.46)], fill=stone, outline=Outline, width=3)
        poly(draw, cell, [(0.26, 0.44), (0.50, 0.21), (0.74, 0.44)], fill=mix(stone, light, 0.35))
        rect(draw, cell, 0.455, 0.28, 0.545, 0.35, fill=dark, outline=Outline, width=1)
        # Memory flame in the alcove, with its halo.
        ellipse(draw, cell, 0.42, 0.50, 0.58, 0.74, fill=(255, 214, 130, 60))
        poly(draw, cell, [(0.50, 0.50), (0.565, 0.60), (0.545, 0.72), (0.50, 0.78), (0.455, 0.72), (0.435, 0.60)],
             fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(0.50, 0.55), (0.535, 0.63), (0.52, 0.72), (0.50, 0.75), (0.48, 0.72), (0.465, 0.63)],
             fill=(255, 250, 220))
        # Offerings stacked at the foot.
        ellipse(draw, cell, 0.30, 0.86, 0.38, 0.92, fill=accent)
        ellipse(draw, cell, 0.62, 0.86, 0.70, 0.92, fill=accent)
    elif kind == "lever":
        # A floor lever: iron base plate, pivot housing and a brass handle.
        rect(draw, cell, 0.24, 0.74, 0.76, 0.94, fill=dark, outline=Outline, width=3, radius=0.04)
        rect(draw, cell, 0.30, 0.78, 0.70, 0.82, fill=light, outline=Outline, width=1)
        for x in (0.30, 0.70):
            ellipse(draw, cell, x - 0.022, 0.88, x + 0.022, 0.924, fill=light)
        ellipse(draw, cell, 0.40, 0.62, 0.60, 0.80, fill=mix(light, dark, 0.35), outline=Outline, width=2)
        # Handle canted to the right, read as "ready".
        line(draw, cell, [(0.50, 0.70), (0.64, 0.40)], Outline, 8)
        line(draw, cell, [(0.50, 0.70), (0.64, 0.40)], light, 4)
        ellipse(draw, cell, 0.60, 0.30, 0.72, 0.42, fill=accent, outline=Outline, width=2)
        ellipse(draw, cell, 0.635, 0.335, 0.665, 0.365, fill=(255, 252, 226))
        ellipse(draw, cell, 0.44, 0.66, 0.56, 0.78, fill=mix(light, (255, 255, 255), 0.2), outline=Outline, width=1)
    elif kind == "bone_pile":
        # A readable pile at 60 px: crossed femurs behind a skull with sockets,
        # a jaw, and two rib arcs curving out of the heap.
        rect(draw, cell, 0.14, 0.86, 0.86, 0.94, fill=(0, 0, 0, 70))
        # Crossed femurs behind the skull.
        line(draw, cell, [(0.20, 0.88), (0.78, 0.62)], light, 6)
        line(draw, cell, [(0.22, 0.64), (0.80, 0.88)], light, 6)
        for x, y in ((0.19, 0.87), (0.76, 0.61), (0.21, 0.63), (0.79, 0.87)):
            ellipse(draw, cell, x - 0.035, y - 0.035, x + 0.035, y + 0.035, fill=light, outline=Outline, width=1)
        # Rib arcs.
        for i, (x0, y0, x1) in enumerate(((0.30, 0.70, 0.56), (0.34, 0.78, 0.62))):
            line(draw, cell, [(x0, y0), (0.46, y0 - 0.05 - i * 0.02), (x1, y0 + 0.01)], light, 3)
        # Skull: cranium, brow, sockets, nose and teeth.
        ellipse(draw, cell, 0.32, 0.26, 0.68, 0.62, fill=light, outline=Outline, width=3)
        poly(draw, cell, [(0.35, 0.50), (0.65, 0.50), (0.60, 0.66), (0.40, 0.66)], fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.375, 0.375, 0.465, 0.475, fill=dark)
        ellipse(draw, cell, 0.535, 0.375, 0.625, 0.475, fill=dark)
        poly(draw, cell, [(0.48, 0.47), (0.52, 0.47), (0.50, 0.53)], fill=dark)
        for i in range(4):
            rect(draw, cell, 0.425 + i * 0.04, 0.575, 0.45 + i * 0.04, 0.645, fill=dark)
        line(draw, cell, [(0.36, 0.33), (0.44, 0.30)], mix(light, (255, 255, 255), 0.4), 2)
    elif kind == "hive_comb":
        # A honeycomb cluster: hexagonal wax cells, one burst cell glowing, and
        # drips running off the bottom edge.
        def hexagon(cx: float, cy: float, r: float) -> list[tuple[float, float]]:
            return [
                (cx + math.cos(math.pi / 3 * i - math.pi / 6) * r,
                 cy + math.sin(math.pi / 3 * i - math.pi / 6) * r)
                for i in range(6)
            ]

        wax = mix(dark, light, 0.45)
        poly(draw, cell, hexagon(0.33, 0.30, 0.15), fill=wax, outline=Outline, width=2)
        poly(draw, cell, hexagon(0.33, 0.30, 0.09), fill=mix(light, accent, 0.35))
        poly(draw, cell, hexagon(0.67, 0.30, 0.15), fill=wax, outline=Outline, width=2)
        poly(draw, cell, hexagon(0.67, 0.30, 0.09), fill=mix(light, accent, 0.35))
        poly(draw, cell, hexagon(0.50, 0.56, 0.15), fill=wax, outline=Outline, width=2)
        poly(draw, cell, hexagon(0.50, 0.56, 0.10), fill=(255, 220, 130))
        poly(draw, cell, hexagon(0.50, 0.56, 0.045), fill=(255, 255, 210))
        poly(draw, cell, hexagon(0.28, 0.76, 0.13), fill=wax, outline=Outline, width=2)
        poly(draw, cell, hexagon(0.72, 0.76, 0.13), fill=wax, outline=Outline, width=2)
        # Honey drips.
        line(draw, cell, [(0.42, 0.70), (0.42, 0.86)], mix(accent, (255, 255, 255), 0.3), 3)
        ellipse(draw, cell, 0.40, 0.85, 0.44, 0.90, fill=mix(accent, (255, 255, 255), 0.3))
        line(draw, cell, [(0.60, 0.68), (0.60, 0.80)], mix(accent, (255, 255, 255), 0.3), 3)
        ellipse(draw, cell, 0.58, 0.79, 0.62, 0.84, fill=mix(accent, (255, 255, 255), 0.3))
    elif kind == "cog_pillar":
        # A riveted foundry column crowned by a turning gear, with pipe elbows.
        steel = mix(light, dark, 0.25)
        rect(draw, cell, 0.22, 0.86, 0.78, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.33, 0.40, 0.67, 0.88, fill=steel, outline=Outline, width=3)
        for y in (0.50, 0.62, 0.74, 0.84):
            rect(draw, cell, 0.33, y, 0.67, y + 0.035, fill=dark, outline=Outline, width=1)
        for x, y in ((0.37, 0.46), (0.63, 0.46), (0.37, 0.80), (0.63, 0.80)):
            ellipse(draw, cell, x - 0.022, y - 0.022, x + 0.022, y + 0.022, fill=light)
        # Crown gear: rim, teeth and hub.
        rim = 0.21
        for i in range(10):
            a = i * math.tau / 10
            tx, ty = 0.50 + math.cos(a) * rim, 0.26 + math.sin(a) * rim
            poly(draw, cell, [(tx - 0.045, ty - 0.045), (tx + 0.045, ty - 0.045), (tx + 0.045, ty + 0.045), (tx - 0.045, ty + 0.045)],
                 fill=steel, outline=Outline, width=1)
        ellipse(draw, cell, 0.50 - rim, 0.26 - rim, 0.50 + rim, 0.26 + rim, fill=steel, outline=Outline, width=2)
        ellipse(draw, cell, 0.50 - rim * 0.55, 0.26 - rim * 0.55, 0.50 + rim * 0.55, 0.26 + rim * 0.55, fill=dark, outline=Outline, width=1)
        ellipse(draw, cell, 0.46, 0.22, 0.54, 0.30, fill=accent, outline=Outline, width=1)
        # Steam pipe along the side.
        line(draw, cell, [(0.71, 0.60), (0.80, 0.60), (0.80, 0.44)], mix(light, dark, 0.5), 4)
    elif kind == "ice_spire":
        # A cluster of faceted shards rising from a frozen shelf.
        shelf = mix(dark, light, 0.4)
        shards = ((0.50, 0.10, 0.15, 0.82), (0.28, 0.40, 0.11, 0.84), (0.72, 0.36, 0.10, 0.84), (0.60, 0.52, 0.08, 0.86))
        for cx, top, half, base in shards:
            poly(draw, cell, [(cx, top), (cx + half, top + (base - top) * 0.62), (cx + half * 0.55, base), (cx - half * 0.55, base), (cx - half, top + (base - top) * 0.62)],
                 fill=light, outline=Outline, width=2)
            poly(draw, cell, [(cx, top + 0.02), (cx + half * 0.42, base - 0.05), (cx, base - 0.03), (cx - half * 0.42, base - 0.05)],
                 fill=mix(light, accent, 0.45))
        poly(draw, cell, [(0.50, 0.16), (0.555, 0.46), (0.50, 0.74), (0.445, 0.46)], fill=accent)
        ellipse(draw, cell, 0.44, 0.34, 0.56, 0.50, fill=(210, 245, 255, 80))
        # Frozen shelf in front, so the shards are planted rather than floating.
        poly(draw, cell, [(0.10, 0.82), (0.90, 0.82), (0.80, 0.94), (0.20, 0.94)], fill=shelf, outline=Outline, width=2)
        poly(draw, cell, [(0.16, 0.845), (0.84, 0.845), (0.78, 0.905), (0.22, 0.905)], fill=mix(shelf, (230, 250, 255), 0.22))
        for x in (0.26, 0.50, 0.74):
            ellipse(draw, cell, x - 0.03, 0.905, x + 0.03, 0.935, fill=(232, 250, 255, 210))
    elif kind == "coral":
        # Branching abyss coral: a thick trunk, two fans and polyp tips.
        rock = mix(dark, light, 0.15)
        ellipse(draw, cell, 0.18, 0.86, 0.82, 0.98, fill=rock, outline=Outline, width=2)
        line(draw, cell, [(0.50, 0.94), (0.48, 0.62), (0.44, 0.40)], dark, 9)
        line(draw, cell, [(0.48, 0.66), (0.30, 0.50), (0.24, 0.30)], dark, 6)
        line(draw, cell, [(0.49, 0.60), (0.70, 0.48), (0.78, 0.28)], dark, 6)
        line(draw, cell, [(0.44, 0.44), (0.36, 0.22)], dark, 4)
        line(draw, cell, [(0.50, 0.94), (0.48, 0.62), (0.44, 0.40)], light, 5)
        line(draw, cell, [(0.48, 0.66), (0.30, 0.50), (0.24, 0.30)], light, 3)
        line(draw, cell, [(0.49, 0.60), (0.70, 0.48), (0.78, 0.28)], light, 3)
        line(draw, cell, [(0.44, 0.44), (0.36, 0.22)], light, 2)
        for x, y in ((0.24, 0.28), (0.78, 0.26), (0.36, 0.20), (0.44, 0.38)):
            ellipse(draw, cell, x - 0.035, y - 0.035, x + 0.035, y + 0.035, fill=accent, outline=Outline, width=1)
        # Fan ribs between the branches.
        for i in range(3):
            line(draw, cell, [(0.50, 0.58), (0.62 + i * 0.03, 0.40 - i * 0.06)], mix(light, accent, 0.4), 2)
    elif kind == "furn_table":
        rect(draw, cell, 0.14, 0.44, 0.86, 0.56, fill=light, outline=Outline, width=2, radius=0.03)
        for x in (0.22, 0.78):
            line(draw, cell, [(x, 0.56), (x, 0.94)], dark, 4)
        rect(draw, cell, 0.22, 0.34, 0.44, 0.42, fill=accent, outline=Outline, width=1)
        rect(draw, cell, 0.56, 0.36, 0.74, 0.42, fill=(240, 232, 204), outline=Outline, width=1)
        line(draw, cell, [(0.63, 0.30), (0.63, 0.36)], accent, 2)
    elif kind == "furn_chair":
        rect(draw, cell, 0.32, 0.24, 0.68, 0.48, fill=dark, outline=Outline, width=2, radius=0.03)
        rect(draw, cell, 0.28, 0.46, 0.72, 0.58, fill=light, outline=Outline, width=2, radius=0.03)
        for x in (0.32, 0.68):
            line(draw, cell, [(x, 0.58), (x, 0.92)], dark, 3)
    elif kind == "furn_shelf":
        rect(draw, cell, 0.18, 0.16, 0.82, 0.94, fill=dark, outline=Outline, width=3, radius=0.02)
        for y in (0.34, 0.54, 0.74):
            rect(draw, cell, 0.20, y, 0.80, y + 0.04, fill=light)
        for i, x in enumerate((0.24, 0.36, 0.52, 0.66)):
            rect(draw, cell, x, 0.22, x + 0.08, 0.34, fill=accent if i % 2 else (210, 190, 160), outline=Outline, width=1)
            rect(draw, cell, x, 0.42, x + 0.07, 0.54, fill=(190, 220, 180) if i % 2 else accent, outline=Outline, width=1)
        rect(draw, cell, 0.28, 0.62, 0.54, 0.74, fill=(230, 220, 190), outline=Outline, width=1)
    elif kind == "furn_crate":
        rect(draw, cell, 0.20, 0.34, 0.80, 0.92, fill=light, outline=Outline, width=3, radius=0.02)
        line(draw, cell, [(0.20, 0.34), (0.80, 0.92)], dark, 2)
        line(draw, cell, [(0.80, 0.34), (0.20, 0.92)], dark, 2)
        rect(draw, cell, 0.20, 0.58, 0.80, 0.63, fill=accent)
    elif kind == "furn_planter":
        poly(draw, cell, [(0.28, 0.58), (0.72, 0.58), (0.64, 0.94), (0.36, 0.94)], fill=dark, outline=Outline, width=2)
        for sign, x in ((-1, 0.34), (1, 0.66), (-1, 0.44), (1, 0.56)):
            line(draw, cell, [(0.50, 0.58), (x, 0.30 + abs(x - 0.5) * 0.4)], light, 3)
            ellipse(draw, cell, x - 0.07, 0.24 + abs(x - 0.5) * 0.3, x + 0.07, 0.38 + abs(x - 0.5) * 0.3, fill=accent, outline=Outline, width=1)
    elif kind == "furn_dais":
        ellipse(draw, cell, 0.02, 0.06, 0.98, 0.94, fill=dark, outline=Outline, width=2)
        ellipse(draw, cell, 0.07, 0.11, 0.93, 0.89, fill=light, outline=Outline, width=1)
        ellipse(draw, cell, 0.14, 0.18, 0.86, 0.82, fill=dark, outline=accent, width=2)
        ellipse(draw, cell, 0.20, 0.24, 0.80, 0.76, outline=light, width=1)
        for i in range(8):
            a = i * math.tau / 8
            x = 0.50 + math.cos(a) * 0.40
            y = 0.50 + math.sin(a) * 0.40
            rect(draw, cell, x - 0.012, y - 0.012, x + 0.012, y + 0.012, fill=accent)
    elif kind == "furn_column":
        rect(draw, cell, 0.26, 0.88, 0.74, 0.96, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.32, 0.82, 0.68, 0.90, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.36, 0.16, 0.64, 0.84, fill=light, outline=Outline, width=2)
        for x in (0.42, 0.50, 0.58):
            line(draw, cell, [(x, 0.20), (x, 0.80)], dark, 1)
        rect(draw, cell, 0.28, 0.10, 0.72, 0.18, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.30, 0.18, 0.70, 0.21, fill=accent)
        rect(draw, cell, 0.34, 0.44, 0.66, 0.48, fill=accent)
    elif kind == "furn_rug":
        # A round woven carpet with fringe, not a framed square picture.
        ellipse(draw, cell, 0.04, 0.08, 0.96, 0.92, fill=dark, outline=Outline, width=1)
        ellipse(draw, cell, 0.10, 0.15, 0.90, 0.85, outline=accent, width=2)
        ellipse(draw, cell, 0.16, 0.21, 0.84, 0.79, outline=light, width=1)
        for i in range(8):
            a = i * math.tau / 8
            x0 = 0.50 + math.cos(a) * 0.13
            y0 = 0.50 + math.sin(a) * 0.13
            x1 = 0.50 + math.cos(a) * 0.25
            y1 = 0.50 + math.sin(a) * 0.25
            poly(draw, cell, [(x0, y0), (x1, y1), (0.50 + math.cos(a + 0.5) * 0.14, 0.50 + math.sin(a + 0.5) * 0.14)], fill=accent)
        ellipse(draw, cell, 0.42, 0.42, 0.58, 0.58, fill=accent, outline=Outline, width=1)
        for i in range(16):
            a = i * math.tau / 16
            x = 0.50 + math.cos(a) * 0.45
            y = 0.50 + math.sin(a) * 0.45
            line(draw, cell, [(x, y), (0.50 + math.cos(a) * 0.50, 0.50 + math.sin(a) * 0.50)], light, 1)
    elif kind == "furn_banner":
        # Standing banner: pole, crossbar and hanging cloth.
        rect(draw, cell, 0.46, 0.14, 0.54, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.36, 0.90, 0.64, 0.96, fill=dark, outline=Outline, width=2)
        line(draw, cell, [(0.24, 0.16), (0.76, 0.16)], accent, 3)
        poly(draw, cell, [(0.26, 0.18), (0.74, 0.18), (0.72, 0.74), (0.50, 0.86), (0.28, 0.74)],
             fill=light, outline=Outline, width=2)
        poly(draw, cell, [(0.34, 0.25), (0.66, 0.25), (0.64, 0.68), (0.50, 0.78), (0.36, 0.68)],
             outline=accent, width=1)
        ellipse(draw, cell, 0.43, 0.38, 0.57, 0.52, fill=dark, outline=accent, width=2)
        line(draw, cell, [(0.30, 0.18), (0.32, 0.28)], accent, 2)
        line(draw, cell, [(0.70, 0.18), (0.68, 0.28)], accent, 2)
    elif kind == "furn_bench":
        rect(draw, cell, 0.10, 0.44, 0.90, 0.56, fill=light, outline=Outline, width=3, radius=0.03)
        for x in (0.18, 0.38, 0.62, 0.82):
            line(draw, cell, [(x, 0.56), (x, 0.94)], dark, 3)
        rect(draw, cell, 0.12, 0.30, 0.88, 0.38, fill=dark, outline=Outline, width=2)
        for x in (0.22, 0.50, 0.78):
            rect(draw, cell, x - 0.03, 0.32, x + 0.03, 0.36, fill=accent)
    elif     kind == "furn_lantern":
        line(draw, cell, [(0.50, 0.94), (0.50, 0.42)], dark, 4)
        poly(draw, cell, [(0.34, 0.42), (0.66, 0.42), (0.60, 0.16), (0.40, 0.16)], fill=accent, outline=Outline, width=2)
        rect(draw, cell, 0.42, 0.22, 0.58, 0.38, fill=(255, 244, 200))
        ellipse(draw, cell, 0.30, 0.08, 0.70, 0.48, fill=(255, 220, 140, 60))
        rect(draw, cell, 0.34, 0.92, 0.66, 0.98, fill=dark)
    elif kind == "furn_chandelier":
        # A hanging candle ring: iron hoop, six lit candles, warm halo.
        line(draw, cell, [(0.50, 0.02), (0.50, 0.30)], dark, 3)
        ellipse(draw, cell, 0.14, 0.30, 0.86, 0.52, outline=dark, width=4)
        ellipse(draw, cell, 0.14, 0.30, 0.86, 0.52, outline=mix(dark, light, 0.3), width=1)
        line(draw, cell, [(0.20, 0.31), (0.50, 0.06)], dark, 2)
        line(draw, cell, [(0.80, 0.31), (0.50, 0.06)], dark, 2)
        for x in (0.22, 0.35, 0.48, 0.61, 0.74):
            rect(draw, cell, x - 0.02, 0.24, x + 0.02, 0.38, fill=(240, 230, 200), outline=Outline, width=1)
            ellipse(draw, cell, x - 0.02, 0.18, x + 0.02, 0.25, fill=(255, 244, 200))
        ellipse(draw, cell, 0.08, 0.10, 0.92, 0.62, fill=(255, 216, 130, 46))
    elif kind == "furn_tapestry":
        # A wall hanging: rod, woven panel with the resident's accent emblem.
        rect(draw, cell, 0.16, 0.10, 0.84, 0.16, fill=dark, outline=Outline, width=2)
        ellipse(draw, cell, 0.12, 0.08, 0.18, 0.18, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, 0.82, 0.08, 0.88, 0.18, fill=accent, outline=Outline, width=1)
        rect(draw, cell, 0.22, 0.16, 0.78, 0.90, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.26, 0.20, 0.74, 0.86, fill=mix(light, dark, 0.35))
        poly(draw, cell, [(0.50, 0.30), (0.62, 0.48), (0.50, 0.66), (0.38, 0.48)], fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(0.50, 0.38), (0.56, 0.48), (0.50, 0.58), (0.44, 0.48)], fill=mix(accent, (255, 255, 255), 0.4))
        line(draw, cell, [(0.26, 0.78), (0.74, 0.78)], mix(dark, light, 0.4), 1)
        for x in (0.30, 0.42, 0.54, 0.66):
            line(draw, cell, [(x, 0.86), (x, 0.94)], accent, 1)
    elif kind == "cairn_stack":
        # Four weathered stones balanced into a cairn, with a lit rune slot.
        ellipse(draw, cell, 0.12, 0.84, 0.88, 0.98, fill=Shadow)
        for (x0, y0, x1, y1) in ((0.20, 0.70, 0.80, 0.86), (0.28, 0.56, 0.72, 0.72), (0.36, 0.44, 0.64, 0.58), (0.42, 0.34, 0.58, 0.46)):
            ellipse(draw, cell, x0, y0, x1, y1, fill=light, outline=Outline, width=2)
            ellipse(draw, cell, x0 + 0.05, y0 + 0.02, x0 + 0.16, y0 + 0.06, fill=(255, 255, 255, 55))
        rect(draw, cell, 0.455, 0.50, 0.545, 0.545, fill=accent, outline=Outline, width=1)
        glow(draw._image, lambda d: ellipse(d, cell, 0.34, 0.30, 0.66, 0.60, fill=(255, 190, 110, 60)), blur=4.0)
    elif kind == "furn_desk":
        # A writing desk with an open ledger and a quill.
        rect(draw, cell, 0.10, 0.46, 0.90, 0.60, fill=light, outline=Outline, width=2, radius=0.02)
        for x in (0.16, 0.84):
            rect(draw, cell, x - 0.04, 0.60, x + 0.04, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.26, 0.34, 0.62, 0.48, fill=accent, outline=Outline, width=1)
        line(draw, cell, [(0.44, 0.34), (0.44, 0.48)], Outline, 1)
        for i in range(3):
            line(draw, cell, [(0.28, 0.39 + i * 0.03), (0.42, 0.39 + i * 0.03)], dark, 1)
        line(draw, cell, [(0.68, 0.36), (0.76, 0.20)], (240, 236, 220), 2)
        rect(draw, cell, 0.74, 0.30, 0.80, 0.38, fill=dark, outline=Outline, width=1)
    elif kind == "furn_cauldron":
        # An iron pot on three legs, with a slow green light inside.
        ellipse(draw, cell, 0.18, 0.42, 0.82, 0.62, fill=dark, outline=Outline, width=3)
        poly(draw, cell, [(0.16, 0.50), (0.84, 0.50), (0.74, 0.88), (0.26, 0.88)], fill=light, outline=Outline, width=3)
        ellipse(draw, cell, 0.22, 0.44, 0.78, 0.58, fill=accent, outline=Outline, width=1)
        for x in (0.30, 0.50, 0.70):
            line(draw, cell, [(x, 0.88), (x + 0.02, 0.96)], dark, 3)
        glow(draw._image, lambda d: ellipse(d, cell, 0.24, 0.34, 0.76, 0.62, fill=(120, 240, 160, 55)), blur=5.0)
    elif kind == "furn_strings":
        # A string of small lamps strung along the back wall.
        line(draw, cell, [(0.02, 0.26), (0.98, 0.34)], dark, 2)
        for i in range(5):
            x = 0.10 + i * 0.20
            y = 0.26 + i * 0.016
            line(draw, cell, [(x, y), (x, y + 0.10)], dark, 1)
            ellipse(draw, cell, x - 0.05, y + 0.10, x + 0.05, y + 0.22, fill=accent, outline=Outline, width=1)
            ellipse(draw, cell, x - 0.12, y + 0.04, x + 0.12, y + 0.28, fill=(255, 220, 140, 40))
    elif kind == "furn_books":
        # A leaning stack of tomes with a ribbon marker.
        for i, (x0, y0, w) in enumerate(((0.24, 0.74, 0.50), (0.28, 0.62, 0.46), (0.22, 0.50, 0.52))):
            rect(draw, cell, x0, y0, x0 + w, y0 + 0.11, fill=(light if i % 2 else accent), outline=Outline, width=2)
            rect(draw, cell, x0, y0 + 0.015, x0 + 0.05, y0 + 0.095, fill=dark)
        line(draw, cell, [(0.62, 0.50), (0.62, 0.38), (0.68, 0.34)], accent, 2)
        ellipse(draw, cell, 0.18, 0.86, 0.82, 0.96, fill=(0, 0, 0, 70))
    elif kind == "furn_candle":
        rect(draw, cell, 0.40, 0.86, 0.60, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.44, 0.48, 0.56, 0.88, fill=light, outline=Outline, width=2)
        line(draw, cell, [(0.50, 0.48), (0.50, 0.40)], dark, 2)
        ellipse(draw, cell, 0.44, 0.28, 0.56, 0.42, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, 0.33, 0.16, 0.67, 0.50, fill=(255, 220, 140, 55))
    elif kind == "furn_lectern":
        # The Archivist's reading stand: a slanted top holding an open book on one post.
        rect(draw, cell, 0.30, 0.86, 0.70, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.45, 0.48, 0.55, 0.88, fill=light, outline=Outline, width=2)
        poly(draw, cell, [(0.16, 0.50), (0.84, 0.40), (0.86, 0.48), (0.18, 0.58)], fill=light, outline=Outline, width=2)
        poly(draw, cell, [(0.22, 0.46), (0.50, 0.40), (0.50, 0.30), (0.24, 0.36)], fill=accent, outline=Outline, width=1)
        poly(draw, cell, [(0.50, 0.40), (0.78, 0.36), (0.76, 0.26), (0.50, 0.30)], fill=accent, outline=Outline, width=1)
        for i in range(3):
            line(draw, cell, [(0.28, 0.40 - i * 0.025), (0.46, 0.36 - i * 0.025)], dark, 1)
        line(draw, cell, [(0.50, 0.40), (0.52, 0.56)], (200, 60, 60), 2)
    elif kind == "furn_bellows":
        # The Smith's bellows: two boards with a pleated leather bag and a brass nozzle.
        poly(draw, cell, [(0.16, 0.50), (0.70, 0.40), (0.86, 0.54), (0.70, 0.66), (0.16, 0.60)], fill=light, outline=Outline, width=2)
        for x in (0.30, 0.42, 0.54):
            line(draw, cell, [(x, 0.48), (x + 0.02, 0.62)], dark, 2)
        rect(draw, cell, 0.84, 0.51, 0.96, 0.57, fill=(214, 170, 90), outline=Outline, width=1)
        line(draw, cell, [(0.16, 0.50), (0.06, 0.36)], dark, 3)
        line(draw, cell, [(0.16, 0.60), (0.06, 0.74)], dark, 3)
        rect(draw, cell, 0.20, 0.70, 0.76, 0.92, fill=dark, outline=Outline, width=2, radius=0.02)
        glow(draw._image, lambda d: ellipse(d, cell, 0.80, 0.42, 1.0, 0.66, fill=(255, 150, 70, 70)), blur=3.0)
    elif kind == "furn_seed_trays":
        # The Gardener's seed trays: three wooden flats of seedlings on a low trestle.
        for x in (0.20, 0.80):
            rect(draw, cell, x - 0.03, 0.62, x + 0.03, 0.92, fill=dark, outline=Outline, width=2)
        for i, y in enumerate((0.36, 0.48, 0.60)):
            rect(draw, cell, 0.10 + i * 0.03, y, 0.90 - i * 0.03, y + 0.08, fill=light, outline=Outline, width=2)
            for k in range(5):
                x = 0.18 + i * 0.03 + k * 0.14
                line(draw, cell, [(x, y + 0.01), (x, y - 0.05)], accent, 2)
                ellipse(draw, cell, x - 0.025, y - 0.08, x + 0.025, y - 0.04, fill=accent)
    elif kind == "furn_dummy":
        # The Warden's training dummy: a straw body on a post, with a painted target.
        rect(draw, cell, 0.46, 0.60, 0.54, 0.92, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.30, 0.86, 0.70, 0.94, fill=dark, outline=Outline, width=2)
        ellipse(draw, cell, 0.30, 0.34, 0.70, 0.70, fill=light, outline=Outline, width=2)
        line(draw, cell, [(0.16, 0.44), (0.84, 0.44)], dark, 4)
        ellipse(draw, cell, 0.38, 0.12, 0.62, 0.36, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.41, 0.44, 0.59, 0.62, outline=accent, width=2)
        ellipse(draw, cell, 0.47, 0.50, 0.53, 0.56, fill=accent)
        for x in (0.36, 0.64):
            line(draw, cell, [(x, 0.66), (x + (0.04 if x > 0.5 else -0.04), 0.74)], (214, 190, 130), 1)
    elif kind == "furn_ladder":
        # The Lamplighter's ladder with an oil can hooked on a rung.
        for x in (0.32, 0.62):
            line(draw, cell, [(x, 0.92), (x + 0.06, 0.08)], light, 3)
        for i in range(6):
            y = 0.82 - i * 0.13
            line(draw, cell, [(0.33 + (0.82 - y) * 0.07, y), (0.63 + (0.82 - y) * 0.07, y)], dark, 3)
        rect(draw, cell, 0.66, 0.40, 0.80, 0.56, fill=(120, 118, 128), outline=Outline, width=2, radius=0.02)
        line(draw, cell, [(0.80, 0.44), (0.88, 0.38)], (120, 118, 128), 2)
        ellipse(draw, cell, 0.68, 0.30, 0.78, 0.40, fill=accent, outline=Outline, width=1)
        glow(draw._image, lambda d: ellipse(d, cell, 0.58, 0.20, 0.88, 0.50, fill=(255, 214, 130, 60)), blur=4.0)
    elif kind == "furn_pantry":
        # The Hearthkeeper's pantry: an open cupboard of jars, a cheese and hanging herbs.
        rect(draw, cell, 0.14, 0.16, 0.86, 0.94, fill=dark, outline=Outline, width=3, radius=0.02)
        for y in (0.40, 0.64):
            rect(draw, cell, 0.16, y, 0.84, y + 0.04, fill=light, outline=Outline, width=1)
        jars = ((0.22, 0.26, accent), (0.38, 0.28, (200, 170, 90)), (0.54, 0.26, (150, 70, 110)),
                (0.70, 0.30, accent), (0.24, 0.52, (200, 170, 90)), (0.44, 0.50, (150, 70, 110)))
        for x, y, c in jars:
            rect(draw, cell, x, y, x + 0.11, 0.40 if y < 0.40 else 0.64, fill=c, outline=Outline, width=1, radius=0.02)
            rect(draw, cell, x + 0.01, y - 0.03, x + 0.10, y, fill=light, outline=Outline, width=1)
        poly(draw, cell, [(0.60, 0.64), (0.80, 0.64), (0.80, 0.54)], fill=(240, 210, 110), outline=Outline, width=1)
        for x in (0.30, 0.50, 0.70):
            line(draw, cell, [(x, 0.68), (x, 0.84)], (110, 150, 80), 2)
    elif kind == "furn_anvil":
        rect(draw, cell, 0.30, 0.82, 0.70, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.40, 0.64, 0.60, 0.84, fill=dark, outline=Outline, width=2)
        poly(draw, cell, [(0.18, 0.52), (0.82, 0.52), (0.72, 0.66), (0.28, 0.66)], fill=light, outline=Outline, width=2)
        poly(draw, cell, [(0.16, 0.52), (0.10, 0.56), (0.18, 0.60)], fill=light, outline=Outline, width=1)
        rect(draw, cell, 0.36, 0.46, 0.56, 0.52, fill=accent)
        for i in range(3):
            line(draw, cell, [(0.58 + i * 0.06, 0.50), (0.62 + i * 0.06, 0.40)], (255, 190, 120, 120), 2)
    elif kind == "furn_weapon_rack":
        rect(draw, cell, 0.20, 0.30, 0.28, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.72, 0.30, 0.80, 0.94, fill=dark, outline=Outline, width=2)
        rect(draw, cell, 0.20, 0.42, 0.80, 0.48, fill=light, outline=Outline, width=2)
        for x in (0.34, 0.50, 0.66):
            line(draw, cell, [(x, 0.18), (x, 0.86)], light, 3)
            poly(draw, cell, [(x - 0.03, 0.22), (x, 0.12), (x + 0.03, 0.22)], fill=accent, outline=Outline, width=1)
            line(draw, cell, [(x - 0.05, 0.40), (x + 0.05, 0.40)], accent, 2)
    elif kind == "furn_stool":
        ellipse(draw, cell, 0.28, 0.36, 0.72, 0.58, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.34, 0.40, 0.66, 0.54, fill=accent, outline=Outline, width=1)
        for x in (0.36, 0.64):
            line(draw, cell, [(x, 0.54), (x, 0.88)], dark, 3)
        line(draw, cell, [(0.36, 0.70), (0.64, 0.70)], dark, 2)
    elif kind == "furn_vines":
        for x, drop in ((0.28, 0.86), (0.44, 0.68), (0.60, 0.92), (0.76, 0.74)):
            line(draw, cell, [(x, 0.10), (x + 0.03, drop)], light, 2)
            for t in (0.30, 0.48, 0.66):
                if t > drop:
                    continue
                ellipse(draw, cell, x - 0.05, t, x + 0.06, t + 0.07, fill=accent, outline=Outline, width=1)
    elif kind == "furn_brazier":
        line(draw, cell, [(0.40, 0.92), (0.46, 0.60)], dark, 4)
        line(draw, cell, [(0.60, 0.92), (0.54, 0.60)], dark, 4)
        poly(draw, cell, [(0.24, 0.56), (0.76, 0.56), (0.66, 0.74), (0.34, 0.74)], fill=dark, outline=Outline, width=2)
        for x, h in ((0.38, 0.26), (0.50, 0.36), (0.62, 0.24)):
            poly(draw, cell, [(x - 0.05, 0.58), (x, 0.58 - h), (x + 0.05, 0.58)], fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, 0.22, 0.30, 0.78, 0.72, fill=(255, 170, 90, 45))
    elif kind == "furn_herbs":
        line(draw, cell, [(0.16, 0.18), (0.84, 0.18)], dark, 3)
        for x, drop in ((0.28, 0.70), (0.42, 0.62), (0.56, 0.74), (0.70, 0.64)):
            line(draw, cell, [(x, 0.18), (x, drop)], light, 2)
            for t in (0.30, 0.44, 0.58):
                if t > drop:
                    continue
                ellipse(draw, cell, x - 0.045, t, x + 0.045, t + 0.08, fill=accent, outline=Outline, width=1)
    elif kind == "station_hearth":
        ellipse(draw, cell, 0.18, 0.62, 0.82, 0.96, fill=dark, outline=Outline, width=3)
        ellipse(draw, cell, 0.24, 0.56, 0.76, 0.76, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.34, 0.60, 0.66, 0.74, fill=accent)
        for x, h in ((0.40, 0.20), (0.50, 0.28), (0.60, 0.18)):
            poly(draw, cell, [(x - 0.045, 0.60), (x, 0.60 - h), (x + 0.045, 0.60)], fill=accent, outline=Outline, width=1)
        rect(draw, cell, 0.16, 0.90, 0.84, 0.96, fill=light)
    elif kind == "station_armory":
        # Thin posts, a bright shield and three visible weapons; at 60px the old
        # version collapsed into two black slabs.
        rect(draw, cell, 0.18, 0.34, 0.25, 0.94, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.75, 0.34, 0.82, 0.94, fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.18, 0.34, 0.82, 0.41, fill=accent, outline=Outline, width=1)
        for x in (0.36, 0.50, 0.64):
            line(draw, cell, [(x, 0.22), (x, 0.86)], light, 3)
            poly(draw, cell, [(x - 0.035, 0.24), (x, 0.14), (x + 0.035, 0.24)], fill=accent, outline=Outline, width=1)
            line(draw, cell, [(x - 0.05, 0.46), (x + 0.05, 0.46)], accent, 2)
        ellipse(draw, cell, 0.32, 0.56, 0.68, 0.80, fill=light, outline=accent, width=3)
        line(draw, cell, [(0.50, 0.58), (0.50, 0.78)], accent, 2)
        line(draw, cell, [(0.40, 0.66), (0.60, 0.66)], accent, 2)
    elif kind == "station_infirmary":
        rect(draw, cell, 0.16, 0.48, 0.84, 0.86, fill=dark, outline=Outline, width=3, radius=0.04)
        rect(draw, cell, 0.22, 0.40, 0.48, 0.54, fill=light, outline=Outline, width=2, radius=0.03)
        rect(draw, cell, 0.52, 0.56, 0.78, 0.82, fill=light)
        line(draw, cell, [(0.65, 0.60), (0.65, 0.78)], accent, 2)
        line(draw, cell, [(0.58, 0.69), (0.72, 0.69)], accent, 2)
        for x in (0.22, 0.78):
            line(draw, cell, [(x, 0.86), (x, 0.96)], dark, 3)
    elif kind == "station_wellspring":
        ellipse(draw, cell, 0.16, 0.60, 0.84, 0.96, fill=dark, outline=Outline, width=3)
        ellipse(draw, cell, 0.24, 0.58, 0.76, 0.78, fill=accent)
        ellipse(draw, cell, 0.30, 0.60, 0.70, 0.72, fill=light)
        for x in (0.22, 0.78):
            line(draw, cell, [(x, 0.62), (x, 0.20)], light, 3)
        line(draw, cell, [(0.20, 0.20), (0.80, 0.20)], light, 4)
        line(draw, cell, [(0.50, 0.20), (0.50, 0.44)], accent, 2)
    elif kind == "station_watchtower":
        poly(draw, cell, [(0.34, 0.96), (0.42, 0.30), (0.58, 0.30), (0.66, 0.96)], fill=dark, outline=Outline, width=3)
        for y in (0.48, 0.64, 0.80):
            rect(draw, cell, 0.42, y, 0.58, y + 0.05, light)
        ellipse(draw, cell, 0.38, 0.12, 0.62, 0.32, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.45, 0.17, 0.55, 0.27, fill=accent)
        poly(draw, cell, [(0.30, 0.12), (0.50, 0.02), (0.70, 0.12)], fill=light, outline=Outline, width=1)
    elif kind == "station_bulwark":
        rect(draw, cell, 0.10, 0.44, 0.90, 0.92, fill=dark, outline=Outline, width=3, radius=0.04)
        for y in (0.56, 0.72):
            rect(draw, cell, 0.10, y, 0.90, y + 0.04, light)
        poly(draw, cell, [(0.50, 0.28), (0.74, 0.40), (0.66, 0.70), (0.50, 0.82), (0.34, 0.70), (0.26, 0.40)], fill=light, outline=Outline, width=2)
        line(draw, cell, [(0.50, 0.38), (0.50, 0.72)], accent, 3)
        line(draw, cell, [(0.38, 0.50), (0.62, 0.50)], accent, 3)
    elif kind == "station_vault":
        rect(draw, cell, 0.14, 0.46, 0.86, 0.94, fill=dark, outline=Outline, width=3, radius=0.04)
        rect(draw, cell, 0.14, 0.30, 0.86, 0.54, fill=light, outline=Outline, width=3, radius=0.08)
        for x in (0.26, 0.74):
            rect(draw, cell, x - 0.03, 0.32, x + 0.03, 0.92, fill=accent)
        rect(draw, cell, 0.46, 0.56, 0.54, 0.66, fill=accent, outline=Outline, width=1)
        ellipse(draw, cell, 0.47, 0.58, 0.53, 0.64, fill=dark)
    elif kind == "station_training":
        rect(draw, cell, 0.46, 0.34, 0.54, 0.94, fill=dark, outline=Outline, width=2)
        line(draw, cell, [(0.22, 0.48), (0.78, 0.48)], light, 4)
        line(draw, cell, [(0.22, 0.48), (0.18, 0.62)], light, 3)
        line(draw, cell, [(0.78, 0.48), (0.82, 0.62)], light, 3)
        ellipse(draw, cell, 0.38, 0.18, 0.62, 0.38, fill=light, outline=Outline, width=2)
        ellipse(draw, cell, 0.44, 0.24, 0.56, 0.34, fill=accent)
        for y in (0.52, 0.66):
            line(draw, cell, [(0.36, y), (0.64, y)], accent, 2)
    elif kind == "station_meditation":
        ellipse(draw, cell, 0.18, 0.62, 0.82, 0.90, fill=dark, outline=Outline, width=3)
        ellipse(draw, cell, 0.26, 0.58, 0.74, 0.74, fill=light, outline=Outline, width=2)
        poly(draw, cell, [(0.50, 0.32), (0.62, 0.46), (0.50, 0.60), (0.38, 0.46)], fill=accent, outline=Outline, width=2)
        for x in (0.20, 0.80):
            rect(draw, cell, x - 0.025, 0.30, x + 0.025, 0.64, fill=light)
    elif kind == "station_notice":
        for x in (0.24, 0.76):
            rect(draw, cell, x - 0.03, 0.30, x + 0.03, 0.94, fill=dark)
        rect(draw, cell, 0.10, 0.22, 0.90, 0.68, fill=light, outline=Outline, width=3, radius=0.03)
        rect(draw, cell, 0.18, 0.30, 0.42, 0.44, fill=(240, 232, 200), outline=Outline, width=1)
        rect(draw, cell, 0.48, 0.28, 0.62, 0.42, fill=(235, 226, 190), outline=Outline, width=1)
        rect(draw, cell, 0.66, 0.34, 0.82, 0.48, fill=(245, 236, 205), outline=Outline, width=1)
        rect(draw, cell, 0.18, 0.50, 0.58, 0.62, fill=(238, 230, 198), outline=Outline, width=1)
        for x, y in ((0.30, 0.38), (0.55, 0.36), (0.74, 0.42)):
            ellipse(draw, cell, x - 0.015, y - 0.015, x + 0.015, y + 0.015, fill=accent)
    elif kind.startswith("npc_"):
        # A hooded resident: shoulders, arms, robe hem and boots all connect to
        # a single silhouette so the figure reads as a person at 58 px tall.
        trim = mix(accent, (255, 246, 214), 0.35)
        hem = mix(dark, Outline, 0.45)
        skin = (214, 178, 146)
        # Boots peek under the hem.
        rect(draw, cell, 0.40, 0.88, 0.48, 0.95, fill=hem, outline=Outline, width=2, radius=0.015)
        rect(draw, cell, 0.52, 0.88, 0.60, 0.95, fill=hem, outline=Outline, width=2, radius=0.015)
        # Robe: shoulders wider than the waist so it is not a plain box.
        poly(
            draw,
            cell,
            [(0.36, 0.40), (0.50, 0.36), (0.64, 0.40), (0.70, 0.90), (0.30, 0.90)],
            fill=dark,
            outline=Outline,
            width=3,
        )
        # Front panel and vertical fold for form.
        poly(draw, cell, [(0.43, 0.44), (0.57, 0.44), (0.61, 0.86), (0.39, 0.86)], fill=mix(dark, light, 0.30))
        line(draw, cell, [(0.50, 0.46), (0.50, 0.85)], hem, 2)
        # Shoulder mantle, then the hem band with its accent trim.
        poly(draw, cell, [(0.34, 0.38), (0.50, 0.33), (0.66, 0.38), (0.62, 0.50), (0.38, 0.50)], fill=light, outline=Outline, width=2)
        rect(draw, cell, 0.31, 0.85, 0.69, 0.90, fill=hem, outline=Outline, width=2)
        rect(draw, cell, 0.31, 0.855, 0.69, 0.875, fill=trim)
        # Arms with cuffs, one raised so the pose has gesture.
        line(draw, cell, [(0.37, 0.46), (0.30, 0.60), (0.32, 0.72)], dark, 7)
        line(draw, cell, [(0.63, 0.46), (0.70, 0.60), (0.67, 0.70)], dark, 7)
        ellipse(draw, cell, 0.28, 0.70, 0.37, 0.79, fill=skin, outline=Outline, width=2)
        ellipse(draw, cell, 0.64, 0.68, 0.73, 0.77, fill=skin, outline=Outline, width=2)
        # Hood brim over a shadowed face with a single bright gaze.
        draw.polygon(
            [(int(0.34 * cell * SS), int(0.40 * cell * SS)), (int(0.50 * cell * SS), int(0.14 * cell * SS)),
             (int(0.66 * cell * SS), int(0.40 * cell * SS))],
            fill=mix(light, (255, 255, 255), 0.18),
            outline=Outline,
            width=int(3 * SS),
        )
        ellipse(draw, cell, 0.42, 0.24, 0.58, 0.40, fill=(18, 16, 26), outline=Outline, width=2)
        rect(draw, cell, 0.455, 0.321, 0.487, 0.343, fill=accent, radius=0.004)
        rect(draw, cell, 0.513, 0.321, 0.545, 0.343, fill=accent, radius=0.004)
        # Role props silhouette the resident at a glance.
        if kind == "npc_archivist":
            # A tome held open, pages catching the vault light.
            rect(draw, cell, 0.36, 0.62, 0.50, 0.80, fill=mix(accent, (255, 255, 255), 0.35), outline=Outline, width=2)
            rect(draw, cell, 0.50, 0.62, 0.64, 0.80, fill=trim, outline=Outline, width=2)
            line(draw, cell, [(0.50, 0.63), (0.50, 0.79)], Outline, 2)
            ellipse(draw, cell, 0.46, 0.30, 0.55, 0.38, fill=(30, 26, 40, 0))
        elif kind == "npc_smith":
            # Hammer over the shoulder and a heavy apron.
            rect(draw, cell, 0.68, 0.20, 0.72, 0.66, fill=mix(dark, (90, 70, 50), 0.4), outline=Outline, width=2)
            poly(draw, cell, [(0.60, 0.16), (0.80, 0.16), (0.81, 0.24), (0.59, 0.24)], fill=light, outline=Outline, width=2)
            rect(draw, cell, 0.42, 0.55, 0.58, 0.86, fill=mix(dark, (40, 34, 30), 0.5), outline=Outline, width=2)
            for y in (0.62, 0.70, 0.78):
                line(draw, cell, [(0.43, y), (0.57, y)], accent, 1)
        elif kind == "npc_gardener":
            # Shears and a sprig of living green.
            line(draw, cell, [(0.70, 0.60), (0.80, 0.44)], light, 3)
            line(draw, cell, [(0.74, 0.60), (0.66, 0.44)], light, 3)
            ellipse(draw, cell, 0.74, 0.30, 0.84, 0.42, fill=accent, outline=Outline, width=2)
            line(draw, cell, [(0.79, 0.42), (0.82, 0.55)], mix(dark, (40, 80, 40), 0.3), 2)
        elif kind == "npc_warden":
            # Crested helm and a gate spear planted at the shoulder.
            poly(draw, cell, [(0.38, 0.20), (0.50, 0.02), (0.62, 0.20)], fill=trim, outline=Outline, width=2)
            line(draw, cell, [(0.80, 0.14), (0.80, 0.94)], light, 4)
            poly(draw, cell, [(0.74, 0.12), (0.80, 0.02), (0.86, 0.12)], fill=accent, outline=Outline, width=2)
            rect(draw, cell, 0.38, 0.54, 0.62, 0.72, fill=mix(dark, light, 0.25), outline=light, width=2)
        elif kind == "npc_lamplighter":
            # A hung lantern that reads as the room's light source: halo first,
            # then the hot lantern glass over it.
            ellipse(draw, cell, 0.58, 0.42, 0.84, 0.76, fill=(255, 228, 160, 60))
            line(draw, cell, [(0.70, 0.30), (0.70, 0.52)], hem, 2)
            rect(draw, cell, 0.62, 0.50, 0.78, 0.66, fill=mix(accent, (255, 255, 255), 0.4), outline=Outline, width=2)
            ellipse(draw, cell, 0.655, 0.53, 0.745, 0.63, fill=(255, 244, 206))
        elif kind == "npc_hearthkeeper":
            # A wooden ladle over the shoulder and a steaming bowl at the hip.
            line(draw, cell, [(0.70, 0.30), (0.78, 0.62)], mix(dark, (90, 70, 50), 0.4), 3)
            ellipse(draw, cell, 0.74, 0.60, 0.82, 0.68, fill=mix(accent, (255, 255, 255), 0.4), outline=Outline, width=2)
            ellipse(draw, cell, 0.26, 0.62, 0.36, 0.70, fill=mix(dark, light, 0.3), outline=Outline, width=2)
            line(draw, cell, [(0.31, 0.60), (0.31, 0.54)], mix(accent, (255, 255, 255), 0.5), 1)
    return img


def ui_image(kind: str) -> Image.Image:
    cell = 64
    img = blank(cell)
    draw = ImageDraw.Draw(img)
    accent = {
        "health": ((228, 72, 82), (255, 158, 156)),
        "mana": ((92, 176, 255), (206, 240, 255)),
        "stamina": ((226, 190, 92), (255, 244, 194)),
        "memory_fragment": ((150, 120, 255), (228, 214, 255)),
        "fragment_shard": ((112, 231, 255), (216, 252, 255)),
        "weapon_sword": ((52, 82, 140), (111, 231, 255)),
        "weapon_spear": ((42, 148, 178), (170, 250, 255)),
        "weapon_greatsword": ((160, 90, 40), (255, 217, 138)),
    }[kind]
    dark, light = accent
    ellipse(draw, cell, 0.08, 0.08, 0.92, 0.92, fill=(16, 16, 30, 235), outline=(255, 217, 138, 255), width=3)
    ellipse(draw, cell, 0.15, 0.15, 0.85, 0.85, outline=(80, 68, 48, 255), width=2)
    if kind == "health":
        poly(draw, cell, [(0.50, 0.78), (0.22, 0.48), (0.23, 0.31), (0.36, 0.24), (0.50, 0.36), (0.64, 0.24), (0.77, 0.31), (0.78, 0.48)],
             fill=dark, outline=Outline, width=2)
        ellipse(draw, cell, 0.31, 0.28, 0.45, 0.40, fill=light)
    elif kind == "mana":
        poly(draw, cell, [(0.50, 0.16), (0.72, 0.52), (0.50, 0.84), (0.28, 0.52)], fill=dark, outline=Outline, width=2)
        poly(draw, cell, [(0.50, 0.24), (0.62, 0.51), (0.50, 0.72)], fill=light)
    elif kind == "stamina":
        poly(draw, cell, [(0.62, 0.18), (0.36, 0.52), (0.50, 0.52), (0.38, 0.84), (0.68, 0.45), (0.54, 0.45)],
             fill=dark, outline=Outline, width=2)
    elif kind == "weapon_sword":
        # Remembrance Arming Sword: elegant diagonal blade, curved golden quillons & memory core gem
        h_x, h_y = 0.32, 0.68
        t_x, t_y = 0.72, 0.28
        dx, dy = t_x - h_x, t_y - h_y
        dist = math.hypot(dx, dy)
        ux, uy = dx / dist, dy / dist
        nx, ny = -uy, ux
        poly(draw, cell, [
            (h_x + nx * 0.05, h_y + ny * 0.05),
            (t_x - ux * 0.06 + nx * 0.03, t_y - uy * 0.06 + ny * 0.03),
            (t_x, t_y),
            (t_x - ux * 0.06 - nx * 0.03, t_y - uy * 0.06 - ny * 0.03),
            (h_x - nx * 0.05, h_y - ny * 0.05),
        ], fill=(205, 238, 255), outline=Outline, width=2)
        line(draw, cell, [(h_x, h_y), (t_x - ux * 0.04, t_y - uy * 0.04)], (255, 255, 255), 2)
        line(draw, cell, [
            (h_x + nx * 0.16 + ux * 0.03, h_y + ny * 0.16 + uy * 0.03),
            (h_x, h_y),
            (h_x - nx * 0.16 + ux * 0.03, h_y - ny * 0.16 + uy * 0.03)
        ], (255, 217, 138), 3)
        p_x, p_y = h_x - ux * 0.12, h_y - uy * 0.12
        line(draw, cell, [(h_x, h_y), (p_x, p_y)], (42, 38, 54), 3)
        ellipse(draw, cell, p_x - 0.04, p_y - 0.04, p_x + 0.04, p_y + 0.04, fill=(255, 217, 138), outline=Outline, width=1)
        ellipse(draw, cell, h_x - 0.025, h_y - 0.025, h_x + 0.025, h_y + 0.025, fill=(111, 231, 255))
    elif kind == "weapon_spear":
        # Astral Winged Spear: long haft, winged lugs, leaf spearhead and fluttering silk tassel
        h_x, h_y = 0.26, 0.74
        t_x, t_y = 0.76, 0.24
        dx, dy = t_x - h_x, t_y - h_y
        dist = math.hypot(dx, dy)
        ux, uy = dx / dist, dy / dist
        nx, ny = -uy, ux
        b_x, b_y = t_x - ux * 0.26, t_y - uy * 0.26
        line(draw, cell, [(h_x, h_y), (b_x, b_y)], (40, 32, 28), 4)
        line(draw, cell, [(h_x, h_y), (b_x, b_y)], (140, 110, 80), 2)
        ellipse(draw, cell, h_x - 0.03, h_y - 0.03, h_x + 0.03, h_y + 0.03, fill=(255, 217, 138), outline=Outline, width=1)
        poly(draw, cell, [
            (b_x + nx * 0.06, b_y + ny * 0.06),
            (b_x + nx * 0.11 + ux * 0.08, b_y + ny * 0.11 + uy * 0.08),
            (t_x, t_y),
            (b_x - nx * 0.11 + ux * 0.08, b_y - ny * 0.11 + uy * 0.08),
            (b_x - nx * 0.06, b_y - ny * 0.06),
        ], fill=(205, 238, 255), outline=Outline, width=2)
        line(draw, cell, [(b_x, b_y), (t_x, t_y)], (255, 255, 255), 2)
        line(draw, cell, [
            (b_x + nx * 0.10, b_y + ny * 0.10),
            (b_x - nx * 0.10, b_y - ny * 0.10)
        ], (255, 217, 138), 3)
        tas_1 = (b_x - nx * 0.07 - ux * 0.06, b_y - ny * 0.07 - uy * 0.06)
        tas_2 = (b_x - nx * 0.14 - ux * 0.04, b_y - ny * 0.14 - uy * 0.04)
        line(draw, cell, [(b_x, b_y), tas_1, tas_2], (111, 231, 255), 2)
    elif kind == "weapon_greatsword":
        # Colossus Zweihänder: broad fluked blade, molten amber runic fissures, brass crossguard
        h_x, h_y = 0.30, 0.70
        t_x, t_y = 0.74, 0.26
        dx, dy = t_x - h_x, t_y - h_y
        dist = math.hypot(dx, dy)
        ux, uy = dx / dist, dy / dist
        nx, ny = -uy, ux
        poly(draw, cell, [
            (h_x + nx * 0.09, h_y + ny * 0.09),
            (t_x - ux * 0.07 + nx * 0.06, t_y - uy * 0.07 + ny * 0.06),
            (t_x, t_y),
            (t_x - ux * 0.07 - nx * 0.06, t_y - uy * 0.07 - ny * 0.06),
            (h_x - nx * 0.09, h_y - ny * 0.09),
        ], fill=(195, 225, 245), outline=Outline, width=2)
        fluke_m = (h_x + ux * 0.16, h_y + uy * 0.16)
        line(draw, cell, [
            (fluke_m[0] + nx * 0.15 + ux * 0.03, fluke_m[1] + ny * 0.15 + uy * 0.03),
            fluke_m,
            (fluke_m[0] - nx * 0.15 + ux * 0.03, fluke_m[1] - ny * 0.15 + uy * 0.03)
        ], (255, 217, 138), 3)
        line(draw, cell, [(h_x, h_y), (t_x - ux * 0.05, t_y - uy * 0.05)], (255, 170, 60), 3)
        line(draw, cell, [(h_x, h_y), (t_x - ux * 0.05, t_y - uy * 0.05)], (255, 235, 160), 1)
        line(draw, cell, [
            (h_x + nx * 0.20, h_y + ny * 0.20),
            (h_x - nx * 0.20, h_y - ny * 0.20)
        ], (255, 217, 138), 4)
        p_x, p_y = h_x - ux * 0.14, h_y - uy * 0.14
        line(draw, cell, [(h_x, h_y), (p_x, p_y)], (32, 30, 44), 4)
        ellipse(draw, cell, p_x - 0.05, p_y - 0.05, p_x + 0.05, p_y + 0.05, fill=(255, 217, 138), outline=Outline, width=1)
    else:
        poly(draw, cell, [(0.50, 0.16), (0.74, 0.46), (0.50, 0.84), (0.26, 0.46)], fill=dark, outline=Outline, width=2)
        poly(draw, cell, [(0.50, 0.26), (0.63, 0.46), (0.50, 0.70), (0.37, 0.46)], fill=light)
    return img


def particle_image(kind: str) -> Image.Image:
    cell = 64
    img = blank(cell)
    draw = ImageDraw.Draw(img)
    rng = random.Random(f"particle:{kind}")
    layers = {
        "spark": (255, 228, 132),
        "smoke": (150, 140, 170),
        "blood": (172, 36, 52),
        "magic": (156, 112, 255),
    }
    color = layers[kind]
    if kind == "smoke":
        for _ in range(7):
            x, y = rng.uniform(0.25, 0.75), rng.uniform(0.25, 0.75)
            r = rng.uniform(0.10, 0.24)
            ellipse(draw, cell, x - r, y - r, x + r, y + r, fill=rgba(color, rng.randrange(30, 70)))
    elif kind == "spark":
        for i in range(12):
            angle = i / 12 * math.tau
            length = rng.uniform(0.18, 0.36)
            line(draw, cell, [(0.5, 0.5), (0.5 + math.cos(angle) * length, 0.5 + math.sin(angle) * length)], rgba(color, 190), 1)
        ellipse(draw, cell, 0.42, 0.42, 0.58, 0.58, fill=(255, 255, 255, 255))
    elif kind == "blood":
        for _ in range(6):
            x, y = rng.uniform(0.32, 0.68), rng.uniform(0.32, 0.68)
            r = rng.uniform(0.04, 0.11)
            ellipse(draw, cell, x - r, y - r, x + r, y + r, fill=rgba(color, 220))
        poly(draw, cell, [(0.5, 0.18), (0.62, 0.46), (0.5, 0.78), (0.38, 0.46)], fill=rgba(color, 235))
    else:
        for i in range(8):
            angle = i / 8 * math.tau
            x = 0.5 + math.cos(angle) * 0.28
            y = 0.5 + math.sin(angle) * 0.28
            ellipse(draw, cell, x - 0.05, y - 0.05, x + 0.05, y + 0.05, fill=rgba(color, 210))
        ellipse(draw, cell, 0.38, 0.38, 0.62, 0.62, fill=(220, 250, 255, 240))
    return img


def banner_image() -> Image.Image:
    width, height = 1200, 300
    img = Image.new("RGBA", (width, height), (9, 9, 18, 255))
    draw = ImageDraw.Draw(img)
    for y in range(height):
        t = y / height
        color = (int(9 + t * 38), int(9 + t * 26), int(18 + t * 62), 255)
        draw.line([(0, y), (width, y)], fill=color)
    rng = random.Random("banner")
    for _ in range(160):
        x, y = rng.randrange(width), rng.randrange(height)
        r = rng.choice((1, 1, 2))
        draw.ellipse((x - r, y - r, x + r, y + r), fill=(111, 231, 255, rng.randrange(30, 130)))
    for i in range(9):
        x = 80 + i * 132
        y = 40 + (i % 3) * 22
        draw.polygon([(x, y), (x + 18, y + 32), (x, y + 64), (x - 18, y + 32)], fill=(150, 120, 255, 55), outline=(180, 230, 255, 120), width=2)
    font_path = None
    for candidate in ("C:/Windows/Fonts/georgia.ttf", "C:/Windows/Fonts/arialbd.ttf"):
        if Path(candidate).exists():
            font_path = candidate
            break
    title_font = ImageFont.truetype(font_path, 64) if font_path else ImageFont.load_default()
    sub_font = ImageFont.truetype(font_path, 22) if font_path else ImageFont.load_default()
    draw.text((width / 2, 132), "MEMORY RECONSTRUCTION", font=title_font, fill=(255, 226, 174, 255), anchor="mm")
    draw.text((width / 2, 192), "Every fragment remembers a world", font=sub_font, fill=(192, 212, 232, 255), anchor="mm")
    return img


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------


def build() -> None:
    SPRITES.mkdir(parents=True, exist_ok=True)
    rng = random.Random(20261020)

    # Player animation strips.
    player_meta = {
        "frameSize": {"width": PLAYER_CELL, "height": PLAYER_CELL},
        "origin": {"x": 0.5, "y": 0.88},
        "animations": {},
    }
    # Every stance carries its own held weapon in idle, walk, attack and dash, so the
    # silhouette changes when the player switches, not only the hit effect.
    player_anims = [
        ("idle", "idle", "sword", 4, 6, True),
        ("walk", "walk", "sword", 6, 10, True),
        ("dash", "dash", "sword", 4, 14, False),
        ("dash_spear", "dash", "spear", 4, 14, False),
        ("dash_greatsword", "dash", "greatsword", 4, 14, False),
        ("idle_spear", "idle", "spear", 4, 6, True),
        ("idle_greatsword", "idle", "greatsword", 4, 6, True),
        ("walk_spear", "walk", "spear", 6, 10, True),
        ("walk_greatsword", "walk", "greatsword", 6, 10, True),
        ("attack", "attack", "sword", 5, 13, False),
        ("attack_spear", "attack", "spear", 4, 18, False),
        ("attack_greatsword", "attack", "greatsword", 6, 9, False),
    ]
    for state, render_state, weapon, frames, fps, loop in player_anims:
        sheet = Image.new("RGBA", (PLAYER_CELL * frames, PLAYER_CELL), (0, 0, 0, 0))
        for frame in range(frames):
            sheet.alpha_composite(
                downsample(player_frame(render_state, frame, frames, weapon), PLAYER_CELL),
                (frame * PLAYER_CELL, 0),
            )
        path = SPRITES / "player" / f"{state}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(path)
        player_meta["animations"][state] = {
            "texture": f"sprites/player/{state}.png",
            "frames": frames,
            "fps": fps,
            "loop": loop,
        }
        print(f"player/{state}.png ({frames} frames)")

    # Enemy sheets: 4 columns x 4 rows (idle, walk, attack, death). Bosses are
    # authored at 192px so they stay sharp at their large display size; mobs use
    # 96px. The runtime renders with nearest filtering.
    boss_styles = {
        "guardian", "spirit", "crystalGolem", "crystalGuardian", "cinderWarden",
        "clockworkRegent", "leviathan", "forgottenGiant", "forgotten", "frostWarden",
        "mireSovereign", "thornMatriarch", "hiveQueen", "boneTyrant", "keeper",
        "choirHierophant", "hollowBehemoth", "drownedBlademaster", "stormWarlord",
        "dreadChampion", "reliquaryWarden", "ruinWarlord", "abyssalRevenant", "saltOrchardHydra",
        "chitinSovereign", "stormSovereign", "firstMemory",
    }
    enemy_meta = {}
    for kind in ENEMY_STYLES:
        cell = BOSS_CELL if kind in boss_styles else ENEMY_CELL
        sheet = Image.new("RGBA", (cell * 4, cell * 4), (0, 0, 0, 0))
        for row in range(4):
            for frame in range(4):
                cell_img = downsample(enemy_frame(kind, row, frame, 4, cell), cell)
                sheet.alpha_composite(cell_img, (frame * cell, row * cell))
        path = SPRITES / "enemies" / f"{kind}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        sheet.save(path)
        kind_tag = ENEMY_STYLES[kind].get("kind", "")
        # Heavies read weighty, skitterers read frantic: fps follows archetype,
        # not a single global triplet that made every mob feel identical.
        if kind_tag in ("construct", "warden", "tyrant", "regent", "matriarch", "queen", "giant", "behemoth", "sovereign", "hierophant"):
            walk_fps, attack_fps = 7, 10
        elif kind_tag in ("wisp", "cantor", "oracle", "herald", "witch"):
            walk_fps, attack_fps = 10, 14
        elif kind_tag in ("beast", "hound", "bombardier", "archer"):
            walk_fps, attack_fps = 11, 13
        else:
            walk_fps, attack_fps = 9, 12
        if cell == BOSS_CELL:
            walk_fps = max(6, walk_fps - 1)
        enemy_meta[kind] = {
            "texture": f"sprites/enemies/{kind}.png",
            "frameWidth": cell,
            "frameHeight": cell,
            "columns": 4,
            "rows": 4,
            "origin": {"x": 0.5, "y": 0.90},
            "animations": {
                "idle": {"row": 0, "frames": 4, "fps": 5, "loop": True},
                "walk": {"row": 1, "frames": 4, "fps": walk_fps, "loop": True},
                "attack": {"row": 2, "frames": 4, "fps": attack_fps, "loop": False},
                "death": {"row": 3, "frames": 4, "fps": 8, "loop": False},
            },
        }
        print(f"enemies/{kind}.png")

    # Tilesets.
    tileset_meta = {}
    for biome in BIOME_ART:
        atlas = Image.new("RGBA", (TILE * TILE_COLUMNS, TILE * len(TILE_ROWS)), (0, 0, 0, 0))
        for row, tile_type in enumerate(TILE_ROWS):
            for variant in range(TILE_COLUMNS):
                tile = downsample(tile_image(biome, tile_type, variant), TILE)
                atlas.alpha_composite(tile, (variant * TILE, row * TILE))
        path = SPRITES / "tilesets" / f"{biome}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        atlas.save(path)
        tileset_meta[biome] = {
            "texture": f"sprites/tilesets/{biome}.png",
            "tileSize": TILE,
            "columns": TILE_COLUMNS,
            "rows": len(TILE_ROWS),
            "rowMap": {name: index for index, name in enumerate(TILE_ROWS)},
        }
        print(f"tilesets/{biome}.png")

    # Backgrounds.
    background_meta = {}
    for biome in BACKGROUND_ART:
        path = SPRITES / "backgrounds" / f"{biome}.png"
        path.parent.mkdir(parents=True, exist_ok=True)
        background_image(biome).save(path)
        background_meta[biome] = f"sprites/backgrounds/{biome}.png"
        print(f"backgrounds/{biome}.png")

    # Props.
    props = [
        "memory_fountain", "statue", "crystal_cluster", "ancient_tree", "ruins_door",
        "sanctuary_altar", "void_rift", "memory_chest", "barrel", "lever", "shrine",
        "npc_archivist", "npc_smith", "npc_gardener", "bone_pile", "hive_comb",
        "station_hearth", "station_armory", "station_infirmary", "station_wellspring",
        "station_watchtower", "station_bulwark", "station_vault", "station_training",
        "station_meditation", "station_notice", "npc_warden", "npc_lamplighter",
        "cog_pillar", "ice_spire", "coral",
        "furn_table", "furn_chair", "furn_shelf", "furn_crate", "furn_planter", "furn_lantern",
        "furn_rug", "furn_banner", "furn_bench", "furn_dais", "furn_column",
        "furn_books", "furn_candle", "furn_anvil", "furn_weapon_rack", "furn_stool",
        "furn_vines", "furn_brazier", "furn_herbs", "cairn_stack",
        "furn_desk", "furn_cauldron", "furn_strings", "furn_chandelier", "furn_tapestry",
        "building_archive", "building_forge", "building_garden", "building_barracks",
        "building_lamphouse", "building_hearth", "npc_hearthkeeper",
        "furn_lectern", "furn_bellows", "furn_seed_trays", "furn_dummy", "furn_ladder", "furn_pantry",
    ]
    prop_meta = {}
    for prop in props:
        path = SPRITES / "props" / f"{prop}.png"
        prop_size = 192 if prop in ("furn_dais", "furn_rug") or prop.startswith("building_") else 96
        prop_img = prop_image(prop)
        # The chest doubles as the shop's relic-line icon and a world pickup.
        if prop == "memory_chest":
            bevel_light(prop_img, strength=52)
        save_cell(prop_img, prop_size, path)
        prop_meta[prop] = f"sprites/props/{prop}.png"
        print(f"props/{prop}.png")

    # UI icons.
    ui = [
        "health", "mana", "stamina", "memory_fragment", "fragment_shard",
        "weapon_sword", "weapon_spear", "weapon_greatsword",
    ]
    ui_meta = {}
    for icon in ui:
        path = SPRITES / "ui" / f"{icon}.png"
        icon_image = ui_image(icon)
        bevel_light(icon_image, strength=52)
        save_cell(icon_image, 64, path)
        ui_meta[icon] = f"sprites/ui/{icon}.png"
        print(f"ui/{icon}.png")

    # Particles.
    particle_meta = {}
    for particle in ["spark", "smoke", "blood", "magic"]:
        path = SPRITES / "particles" / f"{particle}.png"
        save_cell(particle_image(particle), 64, path)
        particle_meta[particle] = f"sprites/particles/{particle}.png"
        print(f"particles/{particle}.png")

    banner_image().save(ASSETS / "banner.png")

    atlas = {
        "version": "2.0.0",
        "theme": {
            "name": "Memory Light",
            "description": "Weathered matter lit by remembered light: indigo shadow, cyan memory, gold sanctuary.",
            "palette": {
                "void": "#0A0A14",
                "indigo": "#1F2442",
                "memoryCyan": "#6FE7FF",
                "paleGold": "#FFD98A",
                "lavender": "#B89CFF",
                "ember": "#FF6B6B",
                "sanctuary": "#FFF4D0",
            },
        },
        "player": player_meta,
        "enemies": enemy_meta,
        "tilesets": tileset_meta,
        "backgrounds": background_meta,
        "props": prop_meta,
        "ui": ui_meta,
        "particles": particle_meta,
    }
    atlas_path = ASSETS / "data" / "sprite_atlas.json"
    atlas_path.parent.mkdir(parents=True, exist_ok=True)
    atlas_text = json.dumps(atlas, indent=2) + "\n"
    atlas_path.write_text(atlas_text, encoding="utf-8")
    # The game imports the atlas from src/data; keep the two copies in step.
    (SRC_DATA / "sprite_atlas.json").write_text(atlas_text, encoding="utf-8")

    graphics_assets = {
        "version": "2.0.0",
        "generated": "2026-10-20",
        "atlas": "data/sprite_atlas.json",
        "assets": {
            "player": {state: meta["texture"] for state, meta in player_meta["animations"].items()},
            "enemies": {kind: meta["texture"] for kind, meta in enemy_meta.items()},
            "tilesets": {biome: meta["texture"] for biome, meta in tileset_meta.items()},
            "backgrounds": background_meta,
            "props": prop_meta,
            "ui": ui_meta,
            "particles": particle_meta,
        },
        "notes": "Hand-painted 2.5D sprite sheets and tile atlases for the Memory Light art direction.",
    }
    graphics_text = json.dumps(graphics_assets, indent=2) + "\n"
    (ASSETS / "data" / "graphics.assets.json").write_text(graphics_text, encoding="utf-8")
    # Keep the src copy in step, just as the atlas is mirrored above.
    (SRC_DATA / "graphics.assets.json").write_text(graphics_text, encoding="utf-8")

    music = json.loads((SRC_DATA / "music.json").read_text(encoding="utf-8"))
    manifest = {
        "version": "2.0.0",
        "generated": "2026-10-20",
        "textures": {
            **{f"player_{state}": meta["texture"] for state, meta in player_meta["animations"].items()},
            **{f"enemy_{kind}": meta["texture"] for kind, meta in enemy_meta.items()},
            **{f"tileset_{biome}": meta["texture"] for biome, meta in tileset_meta.items()},
            **{f"background_{biome}": path for biome, path in background_meta.items()},
            **{f"prop_{prop}": path for prop, path in prop_meta.items()},
            **{f"ui_{icon}": path for icon, path in ui_meta.items()},
            **{f"particle_{particle}": path for particle, path in particle_meta.items()},
        },
        "audio": {track["id"]: f"music/{track['id']}.wav" for track in music["tracks"]},
        "shaders": {
            "sprite": "shaders/sprite.wgsl",
            "sprite_lit": "shaders/sprite_lit.wgsl",
            "post_bloom": "shaders/post_bloom.wgsl",
            "post_vignette": "shaders/post_vignette.wgsl",
            "post_crt": "shaders/post_crt.wgsl",
            "post_colorgrading": "shaders/post_colorgrading.wgsl",
            "particle": "shaders/particle.wgsl",
            "light": "shaders/light.wgsl",
        },
        "data": {
            "graphics": "data/graphics.config.json",
            "audio": "data/audio.config.json",
            "gameplay": "data/gameplay.config.json",
            "sprite_atlas": "data/sprite_atlas.json",
            "graphics_assets": "data/graphics.assets.json",
            "items": "data/items.json",
            "enemies": "data/enemies.json",
            "abilities": "data/abilities.json",
            "biomes": "data/biomes.json",
            "dialogue": "data/dialogue.json",
            "lore": "data/lore.json",
            "equipment": "data/equipment.json",
        },
    }
    (ASSETS / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    # The manifest advertises data files to mod tools: mirror every canonical
    # JSON from src/data so the shipped copies cannot drift (the two atlas
    # files and graphics.assets.json are generated above, not mirrored).
    for key, rel in manifest["data"].items():
        if key in ("sprite_atlas", "graphics_assets"):
            continue
        source = SRC_DATA / Path(rel).name
        if source.exists():
            target = ASSETS / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(source.read_text(encoding="utf-8"), encoding="utf-8")
    print(f"sprite atlas: {atlas_path.relative_to(ROOT)}")
    print("asset generation complete")


if __name__ == "__main__":
    build()
