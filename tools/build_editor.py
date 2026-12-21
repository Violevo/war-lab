"""Generate the portable editor. Never commit its embedded reference image."""

import argparse
import base64
import shutil
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Compare without writing")
    args = parser.parse_args(argv)
    reference = ROOT / "work/reference-original.png"
    source = (ROOT / "outputs/editor.template.html").read_text("utf-8")
    image = "data:,"
    if reference.is_file():
        image = (
            "data:image/png;base64," + base64.b64encode(reference.read_bytes()).decode()
        )
    target = ROOT / "outputs/Editor.html"
    if source.count("__REFERENCE_IMAGE__") != 1:
        raise ValueError("Expected a single image placeholder")
    html = source.replace("__REFERENCE_IMAGE__", image)
    if target.exists() and target.read_bytes().replace(b"\r\n", b"\n") == html.encode():
        print("Editor is current")
        return
    if args.check:
        parser.error("Editor is missing or differs from the template and local image")
    if target.exists():
        backup = ROOT / "work/recovery" / uuid.uuid4().hex / target.name
        backup.parent.mkdir(parents=True)
        shutil.copy2(target, backup)
        print("Previous editor saved to", backup)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as tmp:
        tmp.write(html.encode())
    Path(tmp.name).replace(target)
    print(f"Built {target.name} with reference: {reference.is_file()}")


if __name__ == "__main__":
    main()
