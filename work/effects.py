"""Pack a private battle atlas, retaining each clip's original moving origin."""

import json
from pathlib import Path

from artwork import Renderer, exports, load
from motion import duration
from PIL import Image
from sc_studio.rendering import pil_image

CLIPS = {
    "vfx_env": {
        "blast": "vfx_revengetower_explosion_01",
        "plume": "fx_th18_Meteor_RevealImpactExplosion",
        "ring": "fx_th18_Meteor_RevealImpactExplosionRing",
        "dust": "ImpactSmoke",
        "flame": "vfx_hotcandle_fire_02",
        "stone": "vfx_revengetower_Rock_01",
    },
    "vfx_spells": {
        "ice": "fx_spell_Freeze_Surface",
        "mist": "fx_spell_Freeze_Cloud",
        "shard": "fx_spell_Freeze_Shard",
    },
}


def build():
    atlas = Image.new("RGBA", (2048, 2048))
    clips = {}
    x = y = bottom = 0
    for file, symbols in CLIPS.items():
        doc = load(file)
        renderer = Renderer(doc)
        names = exports(doc)
        for key, name in symbols.items():
            symbol = names[name]
            cells = clips[key] = []
            # The freeze surface holds the expanded frame for most of its life.
            count = duration(doc, symbol)
            for index in range(min(count, 20) if key == "ice" else count):
                raw, rect = renderer.render(symbol, index)
                image = pil_image(raw)
                if file == "vfx_env":
                    image = image.reduce(2)
                w, h = image.size
                if x + w > atlas.width:
                    x, y = 0, bottom
                if y + h > atlas.height:
                    raise ValueError("Battle atlas overflow")
                atlas.paste(image, (x, y))
                cells.append([x, y, w, h, *map(round, rect.getRect())])
                x += w + 2
                bottom = max(bottom, y + h + 2)
    out = Path("work/sprites")
    out.mkdir(exist_ok=True)
    atlas.crop((0, 0, atlas.width, bottom)).save(out / "effects.webp", quality=94)
    (out / "effects.json").write_text(json.dumps(clips), encoding="ascii")


if __name__ == "__main__":
    build()
