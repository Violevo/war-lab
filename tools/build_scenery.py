"""Render the optional village layers from the local package for the practice UI."""

from pathlib import Path

from artwork import Renderer, exports, load
from sc_studio.rendering import pil_image


def build():
    folder = Path("work/sprites")
    folder.mkdir(exist_ok=True)
    for source, symbol, name in (
        ("background_gamearea", "Player_village_bg", "meadow"),
        ("background_player", "Player_Background", "shore"),
    ):
        doc = load(source)
        image, _ = Renderer(doc).render(exports(doc)[symbol], scale=0.68)
        pil_image(image).save(folder / f"{name}.webp", quality=92)


if __name__ == "__main__":
    build()
