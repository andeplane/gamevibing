---
name: game-music-adaptive
description: Build or repair an adaptive game soundtrack that changes instrumentation continuously and varies the actual music over long sessions. Use for depth, danger or exploration layers, musical state changes, phrase scheduling, soundtrack libraries, playlist shuffling, game events, mood switching, procedural music, seeded themes, MIDI export, stingers, repeated openings and loop seams.
---

# Score the player's journey

Map the **rate of change** of each game signal to a musical decision. Ask what the listener should notice during a small reversal, a sustained change and a whole session in one state. Preserve existing controls, the host audio graph and the project's lifecycle.

| What changes | Musical response | Failure to avoid |
| --- | --- | --- |
| A continuous quantity such as height, speed, light or depth | Smoothly change gains, sends or tone of synchronized roles | Restarting a tune when a number crosses a threshold |
| A new encounter or location that lasts | Request a compatible musical destination. Commit at a written exit, possibly through a bridge | Rapid changes queueing several contradictory transitions |
| A single discovery | A short, debounced accent in a compatible register. Dip the melody underneath if needed | Replaying the opening or masking interaction feedback |
| Long stretches with the same input | Change the written answer, texture or harmony. Leave room for ambient sound | Dressing up one repeated motif with random volume changes |
| Immediate danger or a player mute | Make the warning or user control effective immediately. Let the musical response follow | Waiting a bar to give critical feedback |

## Choose a working example

- [Tides](references/tides.md) generates and performs a score locally. Use it to rotate six compositions without repeating their openings, pin a favorite, audition mood changes, trigger short reactions, generate editable MIDI variations in batches or connect game events. Run `node bundle.mjs /path/to/new/Tides.html` from this skill's `assets` directory for a standalone player.
- [The phrase player](references/audition.md) uses pre-rendered recordings. Use it to test a fixed set of stems, phrase history, synchronized starts and overlapping tails.

## One transport, two independent choices

**Vertical layering.** Use an instrument or group per role. Keep at least one stable musical reference during the handover. Normalize a meaningful input range, clamp outliers, smooth target changes on the audio clock and listen during a fast reversal. For discrete switches use distinct enter and leave conditions and a minimum dwell where appropriate. Give a long string swell and a rhythmic attack different fade times. Changing a fader should create zero new voices. Verify the mix at intermediate values, where more parts may be audible than at either end.

**Horizontal sequencing.** Build a graph of approved exits, entries and transition clips. Record the metric origin, tempo map, harmonic landing, pickup, body length and tail for each phrase. Use these rules at each decision point.

1. Select among compatible, ready successors for the current game state. Coalesce state requests until the commitment point. After committing, apply newer requests at the next safe exit.
2. Prefer a different recent melody family, a different opening on the next visit and occasional space. Track history across scene reloads if appropriate. Use a separate reproducible music seed. Repeatedly reseeding from the same level or choosing one variant every frame will betray the pattern.
3. Relax the oldest repeat preference if the choices run out. Never jump to a musically invalid edge. For a missing asset, use an authored hold, bridge or ambience while waiting. An unbounded random retry is a bug.
4. Start the next body at the outgoing **exit frame**. Allow the old release to finish over it. For a pickup, schedule the destination early enough that its downbeat lands on the exit. Budget both voices. A tail wrapped into the head can work for a fixed loop but invents a previous chord on the first play and can clash after a different predecessor.

A score can pass every alignment test and still sound repetitive. Vary phrase lengths, cadence rates, rhythms and melodic contours across the larger form. Treat silence as a scored choice with its own re-entry rules. The four example phrases are a short test fixture.

## Engine contract

- Use one audio clock. Schedule every stem at the same future time or sample index. Schedule the next boundary from the previous planned origin. A timer can fill a look-ahead window but must not define the beat. Log a missed deadline and recover at one safe point instead of firing a backlog.
- Measure actual decoded frames. Memory in MiB for float32 PCM is `frames × channels × 4 / 1048576` per buffer. A 126-second, five-part stereo cue at 44.1 kHz costs about 212 MiB decoded, before copies and effects. For longer scores budget current, next and releasing sections, prefetch only likely successors and evict after the last voice. Consider fewer submixes, an engine streamer with sample timing or a low-memory stereo fallback.
- Route music, including its effects returns, through the music control. Keep gameplay effects independently controllable. Keep user volume separate from temporary ducking. Limit simultaneous voices and cancel obsolete loads, scheduled attacks and callbacks on teardown. A late load must not revive muted or paused playback.
- Pause the audio clock only if the whole graph should pause. Otherwise retain the offset and phrase state, recreate one-shot sources at that offset on resume, and fade in. Guard resume behind the host's focus and gesture policy. Restarting at the head on every pause or chart visit is audible repetition.

Try the [working browser example](references/audition.md) for the scheduling contract, memory limits and engine mappings. For editable parts use **game-music-composition**. For long-session, mute and release tests use **game-music-review**.
