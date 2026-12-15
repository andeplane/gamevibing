#!/usr/bin/env python3
"""Check equal-length PCM WAV stems before auditioning the actual game mix."""

import argparse
import json
import math
import struct
import sys
import wave
from contextlib import ExitStack


def samples(reader, count):
    """Return one interleaved block. wave returns PCM in host byte order."""
    width = reader.getsampwidth()
    data = reader.readframes(count)
    if len(data) != count * reader.getnchannels() * width:
        raise ValueError("truncated audio data")
    if width == 2:
        return [v / 32768 for v in memoryview(data).cast("h")]
    return [int.from_bytes(v, sys.byteorder, signed=True) / 8388608
            for (v,) in struct.iter_unpack("3s", data)]


class Levels:
    def __init__(self):
        self.peak = self.energy = self.mono_energy = 0

    def add(self, block, channels):
        self.peak = max(self.peak, max(block), -min(block))
        self.energy += sum(v * v for v in block)
        if channels == 2:
            # Duplicate the mono mean into both channels for equal-power comparison.
            self.mono_energy += sum((l + r) ** 2 for l, r in zip(block[::2], block[1::2])) / 2

    def report(self, frames, channels):
        return {
            "peak": self.peak,
            "rms": math.sqrt(self.energy / (frames * channels)),
            "mono_ratio": math.sqrt(self.mono_energy / self.energy)
            if channels == 2 and self.energy else None,
        }


def check(paths, body_frames=None, max_mib=None):
    with ExitStack() as stack:
        sources = []
        for path in paths:
            try:
                r = stack.enter_context(wave.open(path, "rb"))
            except (wave.Error, EOFError, struct.error) as exc:
                raise ValueError(f"{path}: invalid or unsupported WAV ({exc})") from exc
            if r.getsampwidth() not in (2, 3) or r.getnchannels() not in (1, 2):
                raise ValueError(f"{path}: expected mono or stereo PCM16 or PCM24 WAV")
            shape = r.getframerate(), r.getnchannels(), r.getnframes()
            if not sources:
                rate, channels, frames = shape
                if not rate or not frames:
                    raise ValueError(f"{path}: empty audio or invalid sample rate")
            elif shape != (rate, channels, frames):
                raise ValueError(f"{path}: expected {rate} Hz, {channels} channels, "
                                 f"{frames} frames, got {shape}")
            sources.append(r)

        if body_frames is None:
            body_frames = frames
        if not 0 < body_frames <= frames:
            raise ValueError(f"body length must be between 1 and {frames} frames")
        if max_mib is not None and not (math.isfinite(max_mib) and max_mib > 0):
            raise ValueError("memory limit must be positive and finite")

        # One float32 decode of every full file at the source rate, including tails.
        mib = frames * channels * len(paths) * 4 / 2**20
        errors, warnings = [], []
        if max_mib is not None and mib > max_mib:
            errors.append(f"{mib:.3f} MiB decoded exceeds {max_mib:g} MiB")

        meters = [Levels() for _ in paths]
        unity = Levels()
        for start in range(0, frames, 8192):
            count = min(8192, frames - start)
            blocks = []
            for path, reader, meter in zip(paths, sources, meters):
                try:
                    block = samples(reader, count)
                except (ValueError, EOFError, wave.Error) as exc:
                    raise ValueError(f"{path}: {exc}") from exc
                meter.add(block, channels)
                blocks.append(block)
            unity.add(list(map(sum, zip(*blocks))), channels)

        stems = []
        for path, reader, meter in zip(paths, sources, meters):
            if reader.readframes(1):
                raise ValueError(f"{path}: partial frame at end of audio data")
            if not meter.peak:
                errors.append(f"{path}: silent stem")
            elif meter.peak >= 1 - 2 ** (1 - 8 * reader.getsampwidth()):
                warnings.append(f"{path}: sample at full scale")
            stems.append({"path": path, **meter.report(frames, channels)})
        mix = unity.report(frames, channels)
        if unity.peak >= 1:
            warnings.append("unity sum reaches or exceeds full scale")
        elif not unity.peak and not errors:
            warnings.append("stems cancel in the unity sum")
        for entry in stems + [{"path": "unity sum", **mix}]:
            if entry["mono_ratio"] is not None and entry["mono_ratio"] < 0.5:
                warnings.append(f"{entry['path']}: stereo to mono loses over 6 dB")

        return dict(ok=not errors, rate=rate, channels=channels, frames=frames,
                    body_frames=body_frames, tail_frames=frames - body_frames,
                    decoded_mib=mib, stems=stems, unity_sum=mix,
                    errors=errors, warnings=warnings)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", metavar="FILE.wav")
    parser.add_argument("--body-frames", type=int, help="frames before release, default entire file")
    parser.add_argument("--max-mib", type=float, help="budget for all decoded float32 buffers")
    parser.add_argument("--json", action="store_true", help="machine-readable report")
    args = parser.parse_args()
    if len(args.files) < 2:
        parser.error("supply at least two WAV stems")
    try:
        result = check(args.files, args.body_frames, args.max_mib)
    except (ValueError, OSError, EOFError, wave.Error, struct.error) as exc:
        result = dict(ok=False, errors=[str(exc)], warnings=[])
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        if "stems" in result:
            print("{rate} Hz | {channels} ch | {body_frames} body + {tail_frames} tail frames"
                  " | {decoded_mib:.3f} MiB float32".format(**result))
            for s in result["stems"] + [dict(path="unity sum", **result["unity_sum"])]:
                print("{path}  peak {peak:.5f}  RMS {rms:.5f}".format(**s))
        for key in ("warnings", "errors"):
            for msg in result[key]:
                print(f"{key[:-1]}: {msg}", file=sys.stderr)
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
