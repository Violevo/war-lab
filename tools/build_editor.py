"""Generate the portable editor. Never commit its embedded reference image."""

import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    reference = ROOT / "work/reference-original.png"
    source = (ROOT / "outputs/editor.template.html").read_text("utf-8")
    image = "data:,"
    if reference.is_file():
        image = (
            "data:image/png;base64," + base64.b64encode(reference.read_bytes()).decode()
        )
    target = ROOT / "outputs/Editor.html"
    target.write_text(source.replace("__REFERENCE_IMAGE__", image), encoding="utf-8")
    print(f"Built {target.name} with reference: {reference.is_file()}")


if __name__ == "__main__":
    main()
