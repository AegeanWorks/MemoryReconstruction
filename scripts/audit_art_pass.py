"""Compare regenerated actor/UI art with the git baseline to prove the bevel pass."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BASELINE = ROOT / 'temp' / 'art-baseline'
OUT = ROOT / 'docs/qa/art-pass-audit.json'


def luminance(image: Image.Image) -> list[int]:
    rgb = image.convert('RGBA')
    alpha = rgb.getchannel('A')
    return [
        (r * 299 + g * 587 + b * 114) // 1000 if a > 128 else 0
        for (r, g, b, a) in rgb.getdata()
    ]


def baseline_for(rel: str) -> Path | None:
    target = BASELINE / rel
    if not target.exists():
        result = subprocess.run(
            ['git', 'show', 'HEAD:assets/' + rel], cwd=ROOT, capture_output=True, timeout=30
        )
        if result.returncode != 0:
            return None
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(result.stdout)
    return target


def main() -> int:
    with (ROOT / 'src/data/sprite_atlas.json').open(encoding='utf-8') as handle:
        atlas = json.load(handle)
    paths = (
        list(atlas['ui'].values())
        + [meta['texture'] for meta in atlas['enemies'].values()]
        + ['sprites/props/memory_chest.png']
    )
    result: dict[str, int] = {}
    for rel in paths:
        current = ROOT / 'assets' / rel
        old = baseline_for(rel)
        if old is None or not current.exists():
            result[rel] = -1
            continue
        with Image.open(old) as before_image:
            before = luminance(before_image)
        with Image.open(current) as after_image:
            after = luminance(after_image)
        result[rel] = sum(1 for a, b in zip(before, after) if b > a + 5)
    with OUT.open('w', encoding='utf-8') as handle:
        json.dump(result, handle, indent=1, sort_keys=True)
        handle.write('\n')
    failed = [key for key, delta in result.items() if delta <= 0]
    print(f'[{"FAIL" if failed else "OK"}] {len(result) - len(failed)}/{len(result)} assets brightened')
    for key in failed[:5]:
        print('  no change:', key)
    return 1 if failed else 0


if __name__ == '__main__':
    raise SystemExit(main())
