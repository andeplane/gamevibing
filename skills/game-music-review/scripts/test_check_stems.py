"""Run with python3 test_check_stems.py from this folder."""

import json
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

from check_stems import check


class CheckStems(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def wav(self, name, data, width=2, channels=1, rate=44100):
        path = self.root / (name + ".wav")
        with wave.open(str(path), "wb") as wav:
            wav.setparams((channels, width, rate, 0, "NONE", ""))
            wav.writeframes(b"".join(v.to_bytes(width, "little", signed=True) for v in data))
        return str(path)

    def test_body_tail_and_budget(self):
        a = self.wav("a", [8192] * 8200)
        b = self.wav("b", [-4194304] * 8200, width=3)
        result = check([a, b], body_frames=8000, max_mib=1)
        self.assertTrue(result["ok"])
        self.assertEqual(result["tail_frames"], 200)
        self.assertEqual(result["decoded_mib"], 8200 * 2 * 4 / 2**20)
        self.assertEqual(result["unity_sum"]["rms"], 0.25)
        self.assertEqual(result["stems"][1]["peak"], 0.5)
        self.assertFalse(check([a, b], max_mib=0.062)["ok"])
        for n in (0, 8201):
            with self.assertRaises(ValueError):
                check([a, b], body_frames=n)

    def test_stereo_and_interstem_cancellation(self):
        a = self.wav("a", [20000, -20000], channels=2)
        b = self.wav("b", [-20000, 20000], channels=2)
        result = check([a, b])
        self.assertTrue(result["ok"])
        self.assertEqual(result["stems"][0]["mono_ratio"], 0)
        self.assertEqual(result["unity_sum"]["peak"], 0)
        self.assertEqual(len(result["warnings"]), 3)

    def test_unity_clip_is_a_warning(self):
        a = self.wav("a", [32767, -32768])
        b = self.wav("b", [8192, -8192])
        result = check([a, b])
        self.assertTrue(result["ok"])
        self.assertEqual(result["unity_sum"]["peak"], 1.25)
        self.assertEqual(len(result["warnings"]), 2)

    def test_bad_input(self):
        a = self.wav("a", [100, 200])
        self.assertFalse(check([a, self.wav("quiet", [0, 0])])["ok"])
        for bad in (self.wav("empty", []), self.wav("short", [200]),
                    self.wav("stereo", [1] * 4, channels=2),
                    self.wav("rate", [1, 2], rate=48000), self.wav("eight", [1, 2], width=1)):
            with self.assertRaises(ValueError):
                check([a, bad])

    def test_cli_truncated_and_partial_frame(self):
        a = self.wav("a", [100, 200])
        b = Path(self.wav("b", [100, 200]))
        raw = b.read_bytes()
        for data in (raw[:-1], raw[:4], raw[:4] + (41).to_bytes(4, "little") + raw[8:40]
                     + (5).to_bytes(4, "little") + raw[44:] + b"X"):
            b.write_bytes(data)
            proc = subprocess.run([sys.executable, str(Path(__file__).with_name("check_stems.py")),
                                   a, str(b), "--json"], text=True, capture_output=True)
            self.assertEqual(proc.returncode, 1, proc.stdout)
            self.assertTrue(json.loads(proc.stdout)["errors"])


if __name__ == "__main__":
    unittest.main()
