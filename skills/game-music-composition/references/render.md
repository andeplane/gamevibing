# Render an editable phrase set

Work on a copy of this skill's `scripts/` folder in a fresh directory. Run the following there. This keeps dependencies and music outside the skill installation. Use Node 22+, npm 11+ and a trusted General MIDI bank in SF2 format. [GeneralUser GS](https://github.com/mrbumpy409/GeneralUser-GS) is one option. Review the [bank's terms](https://github.com/mrbumpy409/GeneralUser-GS/blob/main/documentation/LICENSE.txt) and supply your own file. The scripts do not fetch a bank or upload audio.

```sh
set -e
bank="/absolute/path/to/GeneralUser-GS.sf2"
npm ci --ignore-scripts --no-fund --no-audit
node phrases.cjs phrases
for id in reach arch turn rest
do
  node render.cjs "phrases/$id.mid" "$bank" "phrases/$id" \
    --body-seconds 12 --tail-seconds 2 --gain 1.35
done
```

A new run needs unused output paths. A successful phrase directory contains `01.wav` through `05.wav` and `manifest.json`. A failed render may leave partial files. Use only completed manifests. Keep the .mid files as editable masters. The scripts are [phrases.cjs](../scripts/phrases.cjs) and [render.cjs](../scripts/render.cjs).

## What to change

- In `phrases.cjs`, edit `forms` and `chords`. Each event is an offset in eighths within the bar, MIDI key, duration in eighths, and velocity. Try replacing only the final answer in one phrase. Listen to it after every possible predecessor. The parts use GM programs numbered from zero.
- The example declares 60 **quarter** notes per minute. One 6/8 bar lasts three seconds. Four bars take 12 seconds, then two seconds of release. If the beat unit were a dotted quarter at 60, the same bars would take eight seconds. For changing tempi, derive the body from the score's exit tick through its tempo map.
- The example choices are `reach`, `arch`, `turn` and `rest`. The last is sparse. Each resolves toward A and E over the boundary into D minor. Try each directed pair of different IDs. Pre-author a smaller graph if the harmony changes.
- Each render has one fixed gain, dry stereo PCM16 at 44.1 kHz by default. For a different bank, render the densest passage first, inspect peaks in isolation and in combination and adjust the common `--gain` before re-rendering. Use `--rate 48000` for a 48 kHz project. Avoid a separate gain correction for each file unless deliberately changing its musical balance.

## Render an existing piece

```sh
node render.cjs my-score.mid "$bank" my-take --body-seconds 120 --tail-seconds 6
```

This small renderer accepts trusted Type 1 MIDI with ticks per quarter note, one unique melodic channel per part, one bank-zero program per part and CC 1, 7, 10, 11 and 64. It uses the score's tempo map. No new attacks may start in the tail. Notes and pedal must release by the end. FluidSynth ignores note-off velocity here. Use the original editor for drums, pitch bends, MPE, overlapping instances of one key, plugin automation or special articulations. Keep a wet reference bounce for comparison.

The manifest's `bodyFrames` is the **exclusive** end of the musical phrase. The WAV length must be `bodyFrames + tailFrames`. On a 44.1 kHz clock a 12-second phrase exits at frame 529200 and has another 88200 frames for release. Verify the decoded format on the target. Identical WAV lengths alone cannot reveal that a player entered a beat late.

## Useful editors and alternatives

- [Tone.js MIDI](https://github.com/Tonejs/Midi), [js-synthesizer](https://github.com/jet2jet/js-synthesizer) and [FluidSynth](https://www.fluidsynth.org/) are the file-based route used here. The WebAssembly build can print file-system stub messages. Check the exit code, manifest, nonzero PCM and audible patch selection.
- [128 Computer](https://github.com/128-Computer/studio) is an alternative for pattern-based writing with Strudel and an interactive mixer. Keep the song source and check the sample pack before distributing audio.
- [Ardour](https://manual.ardour.org/working-with-sessions/interchange-with-other-daws/stem-exports/) supports arranging and exporting stems. [LMMS](https://docs.lmms.io/user-manual/getting-started/faq) needs a configured SoundFont for MIDI import. Imported patches and controllers can differ between editors. Compare against your reference before accepting an edit.
