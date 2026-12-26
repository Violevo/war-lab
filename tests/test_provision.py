"""Exercise recovery without contacting providers or starting any Android device."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import provision as dep


class ProvisionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.apk = self.root / "Clash.apk"
        self.enterContext(patch.multiple(dep, WORK=self.root, APK=self.apk))

    def test_bad_input_does_not_replace_destination(self):
        self.apk.write_bytes(b"previous")
        wrong = self.root / "other.apk"
        wrong.write_bytes(b"wrong")
        with self.assertRaisesRegex(ValueError, "checksum"):
            dep.install_apk(wrong)
        self.assertEqual(self.apk.read_bytes(), b"previous")

    def test_copy_is_independent(self):
        original = self.root / "source"
        original.write_bytes(b"fixture")
        with patch.object(dep, "APK_HASH", dep.digest(original)):
            dep.install_apk(original)
        self.assertFalse(self.apk.samefile(original))
        self.assertEqual(self.apk.read_bytes(), original.read_bytes())

    def test_empty_dependency_is_incomplete(self):
        (self.root / "adb.exe").touch()
        self.assertFalse(dep.complete(self.root, ["adb.exe"]))

    def test_preserve_incomplete_install(self):
        item = self.root / "sdk"
        item.mkdir()
        (item / "custom").write_bytes(b"keep")
        dep.preserve(item)
        self.assertEqual(
            next((self.root / "recovery").rglob("custom")).read_bytes(), b"keep"
        )

    def test_invalid_download_never_unpacks(self):
        def fake(*args):
            self.assertEqual(args[0], "curl.exe")
            args[-1].write_bytes(b"corrupt")

        with (
            patch.object(dep, "run", fake),
            self.assertRaisesRegex(ValueError, "Checksum"),
        ):
            dep.archive("sdk/platform-tools")
        self.assertFalse((self.root / "sdk").exists())

    def test_corrupt_art_catalog(self):
        art = self.root / "sprites"
        art.mkdir()
        for file in (
            "levels.json",
            "motion.json",
            "b.json",
            "terrain.webp",
            "4000008.webp",
            "28000001.webp",
            "lv35_15_1.webp",
        ):
            (art / file).write_bytes(b"invalid")
        self.assertFalse(dep.art_ok())
        (art / "levels.json").write_text(json.dumps({"Wall": {"15": "missing"}}))
        self.assertFalse(dep.art_ok())
        (art / "missing.webp").write_bytes(b"wall")
        (art / "motion.json").write_text(
            json.dumps(
                {
                    "sheets": {"walk": {"image": "motion_1"}},
                    "models": [28000001],
                }
            )
        )
        self.assertFalse(dep.art_ok())
        (art / "motion_1.webp").write_bytes(b"walk")
        self.assertFalse(dep.art_ok())
        (art / "model_28000001.webp").write_bytes(b"model")
        self.assertFalse(dep.art_ok())  # Old TH15-only artwork.
        (art / "levels.json").write_text(
            json.dumps(
                {
                    "Wall": {"20": "missing"},
                    "Town Hall": {"19": "missing"},
                    "Firecracker Tower": {"2": "missing"},
                }
            )
        )
        self.assertTrue(dep.art_ok())

    def test_managed_tool_corruption_is_detected(self):
        path = self.root / "sdk/platform-tools"
        path.mkdir(parents=True)
        _, sha, names = dep.ARCHIVES["sdk/platform-tools"]
        for name in names:
            (path / name).write_bytes(b"good")
        info = {
            "archive": sha,
            "files": {name: dep.digest(path / name) for name in names},
        }
        (path / ".war-lab-install.json").write_text(json.dumps(info))
        self.assertTrue(dep.archive_ok("sdk/platform-tools"))
        (path / names[0]).write_bytes(b"altered")
        self.assertFalse(dep.archive_ok("sdk/platform-tools"))
