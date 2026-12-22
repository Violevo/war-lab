import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "work"))
import instance
import launch


class LaunchTests(unittest.TestCase):
    def test_origin(self):
        host = f"127.0.0.1:{instance.WEB}"
        self.assertTrue(instance.local_request({"Host": host}))
        self.assertTrue(
            instance.local_request({"Host": host, "Origin": "http://" + host})
        )
        self.assertFalse(instance.local_request({"Host": host, "Origin": "null"}))
        self.assertFalse(instance.local_request({"Host": "other"}))

    def test_occupied_profile(self):
        with (
            patch.object(launch, "occupied", return_value=True),
            self.assertRaises(RuntimeError),
        ):
            with launch.running():
                self.fail()

    def test_failed_boot(self):
        with (
            patch.object(launch, "occupied", return_value=False),
            patch.object(launch, "ready", return_value=False),
            patch("builtins.open"),
            patch.object(launch.subprocess, "CREATE_NO_WINDOW", 0, create=True),
            patch.object(launch.subprocess, "Popen") as start,
            patch.object(launch, "cleanup") as cleanup,
        ):
            start.return_value.poll.return_value = 1
            with self.assertRaises(RuntimeError):
                with launch.running():
                    self.fail()
            cleanup.assert_called_once()

    def test_launcher_recognizes_the_shipped_page(self):
        with patch.object(launch.urllib.request, "urlopen") as request:
            request.return_value.__enter__.return_value.read.return_value = (
                launch.W.parent / "outputs/war.html"
            ).read_bytes()
            self.assertTrue(launch.ready())
