---
name: game-music-review
description: Audit a game soundtrack for repetition, drift, clicks, audible seams, masking, broken mutes and excessive memory. Check WAV stems, rendered transitions, gameplay recordings and runtime traces. Use when a score gets tiring, switches abruptly or needs release evidence.
---

# Review what a player hears

Start at a reproducible listening position. Record build, output device or emulator, scene, game state, mix settings, seed and timeline. Identify the failure a player cares about. A clean waveform, a correct event log and a convincing performance answer different questions.

## 1. Check the files

From this skill's directory, run the dependency-free [WAV checker](scripts/check_stems.py) on the parts of **one** section. Supply the actual exit frame and your target budget. Here the exit is four 6/8 bars at 60 quarter notes per minute, 44.1 kHz. The 64 MiB figure is an illustrative limit.

```sh
python3 scripts/check_stems.py --body-frames 529200 --max-mib 64 --json path/to/phrase/*.wav
python3 -B scripts/test_check_stems.py
```

It supports aligned mono or stereo PCM16/24 WAVs. Invalid or truncated inputs, incompatible shapes, silence, impossible body lengths and budget overruns fail. Full-scale samples, possible overload when summing with all faders at unity, cancellation and stereo fold-down losses over 6 dB deserve inspection. Omit deliberately empty layers or check a differently scored section separately. The checker reports float32 memory at the file rate. Recompute at the device rate for the **whole active set**, including tails and look-ahead.

Equal lengths can hide a one-beat slip. Test a known marker or an impulse through the same export and decode path. Preserve intended performance offsets and natural silence. Inspect post-decode onset, exit and phase at both ends. Compare the stem sum with the pre-master reference using identical faders, panning, effects and latency. A residual can come from nonlinear processing, independent reverb or timing differences.

## 2. Audition the arrangement

- Render every permitted directed join with at least a bar on either side, including self-loops if legal. Inspect both the instant of the next attack and the later end of the old tail. Check bass motion, doubled attacks, pedal bleed, chord clashes and missing space. Include the **first** entry with no previous tail.
- Listen in order, then shuffle the joins at matched loudness. Note exact time, from/to IDs and which part caused the issue. Solo a suspect stem and listen again in context. If audio is unavailable, supply an audition reel or the exact route and label the listening result unverified.
- Hold the mix fixed for several phrases, then hold one phrase while sweeping the mix. Repetition in the first test suggests a writing or sequencing issue. Clicks, pumping or disappearing rhythm in the second point toward routing or fades.
- Compare with movement, dialogue, navigation cues and warnings active on a small speaker, headphones and mono where available. Check whether a listener can still locate each important event. Record an actual post-bus signal. For a rendered mix, `ffmpeg -hide_banner -i mix.wav -af ebur128=peak=true -f null -` estimates integrated loudness and true peak. Choose targets against the game mix. Avoid normalizing each instrument to the same loudness.

## 3. Try to break playback

| Test | Evidence to collect |
| --- | --- |
| Reverse a continuous control repeatedly, including near its old threshold | Fader direction changes without resetting the playhead. Source starts still match the scheduled musical boundaries. |
| Hold a state for a realistic long visit, leave and re-enter | Track opener, motif family, shortest return, repeated sequences, rest time and legal edges. Compare more than one seed. Count **audible melodies**, since different IDs can share the same hook. |
| Change state just before and after commitment | At most one compatible destination per boundary. No duplicate stinger when signals flap. |
| Pause during overlap, background during load, resume, reload and start again | No stale attacks, duplicate players, lost settings or leaked wet returns. Check bounded active voices, callbacks and resident PCM after several cycles. |
| Toggle music and effects independently, including master zero | Measure the four combinations after the ramp and tail. Confirm volume choices survive reload and genuine first-touch unlock works on the target. |
| Delay or remove the next stem, stall the scheduler or deny a decode | Log late/missing choices. Fallback remains playable. A stale completion cannot unmute the scene. |

For the supplied reference in **game-music-adaptive**, run `node --test assets/transport.test.mjs` in that skill. It checks deterministic scheduling and a simulated 150-phrase traversal. A simulated half hour has zero listening time. Verify actual playback separately.

## 4. Report the limits

Return the highest-impact defect first, then a short reproduction, what was heard, measurements and the smallest useful change. Separate source and simulation tests, offline audio, real-clock browser capture, physical device results and a listener's judgement. If the request is review-only, stop at findings. For fixes route compositional issues to **game-music-composition**, transport problems to **game-music-adaptive** and general game audio routing to **game-audio**.
