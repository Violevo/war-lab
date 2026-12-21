import json
from pathlib import Path

from artwork import Renderer, exports, load
from mapart import items, mapped
from PIL import Image
from sc_studio.rendering import pil_image

folder = Path("work/sprites")
folder.mkdir(exist_ok=True)


def sheet(r, e, name, key, count=1, w=200):
    i = e[name]
    imgs = []
    for j in range(count):
        a, b = r.render(i, j * 2)
        a = pil_image(a)
        imgs.append(a)
    ww = max(a.width for a in imgs)
    hh = max(a.height for a in imgs)
    img = Image.new("RGBA", (ww * count, hh))
    for j, a in enumerate(imgs):
        img.paste(a, (ww * j + (ww - a.width) // 2, hh - a.height))
    if ww > w:
        img = img.resize((w * count, round(hh * w / ww)), Image.Resampling.LANCZOS)
    img.save(folder / (str(key) + ".webp"), quality=92)
    print(key, name, ww, hh, flush=True)


if __name__ == "__main__":
    m = mapped()
    for f in ["buildings", "buildings2"]:
        d = load(f)
        r = Renderer(d)
        e = exports(d)
        for idx, k in enumerate(items):
            file, name, base = m[k]
            if file != f:
                continue

            try:
                sheet(r, e, name, "b" + str(idx))
            except Exception as ex:
                print("error", k, repr(ex))
        del d, r
    Path("work/sprites/b.json").write_text(
        json.dumps({k[0]: i for i, k in enumerate(items)})
    )
