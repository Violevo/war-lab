import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import build_editor


class EditorTests(unittest.TestCase):
    def test_checks_never_replace_edits(self):
        with TemporaryDirectory() as tmp, patch.object(build_editor, "ROOT", Path(tmp)):
            out = Path(tmp) / "outputs"
            out.mkdir()
            (out / "editor.template.html").write_text("__REFERENCE_IMAGE__")
            target = out / "Editor.html"
            target.write_bytes(b"personal edits")
            for flag in ("--check", "--unknown"):
                with self.assertRaises(SystemExit), patch("sys.stderr"):
                    build_editor.main([flag])
                self.assertEqual(target.read_bytes(), b"personal edits")
            build_editor.main([])
            build_editor.main(["--check"])
            backups = list((Path(tmp) / "work/recovery").glob("*/Editor.html"))
            self.assertEqual([p.read_bytes() for p in backups], [b"personal edits"])
