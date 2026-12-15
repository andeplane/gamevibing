---
name: game-music-composition
description: Compose or revise original game music as editable MIDI parts, perform it with sampled instruments and render synchronized stems. Use for a hummed idea, a score sketch, instrument realism, compatible phrase variants or a request for separately editable layers.
---

# Compose music the game can rearrange

**Choose a musical job.** Pick one playable moment, the sound that must remain clear, and the change a player should be able to hear. A small cue may only need a stereo mix. Use stems for independent control, alternate phrases for a changing tune and an editable score when the player or composer wants note-level changes. Agree on the useful deliverable before spending time on a polished bounce.

## Start with one exchange

1. Write a short call, a contrasting answer and a landing. Establish the pulse, register and harmony that persist when parts disappear. Try two endings with a single different interval or a rest. Audition at matched level under real gameplay sound.
2. Mark **entry, permitted exits, body end and tail end** in the score. For each permitted successor, play the last bar into the first. Check the lowest moving voice, any held leading tone, the reverb over the new chord and duplicated attacks. Delete a bad edge or write a bridge. Sharing a key and tempo is insufficient.
3. Give parts different jobs. Try an anchor that works alone, movement that can recede, a low answering line and an occasional bright gesture. Write thinning and silence into the form. If every permutation has the same ostinato, changing the orchestration will still feel repetitive.
4. Test the smallest mix, the densest mix and the journey between them. Vary the answer's **rhythm, contour or harmony** before adding another patch. Save a clean baseline and compare one change at a time.

### From a recording

For a supplied recording, mark the pickup and first downbeat, meter, tempo changes and uncertain measures. Align bass and pulse first, then inner parts and fills. Transcribe or re-perform a few bars. Solo each part and audition it against the original at the same timestamp. Keep ambiguous pitches marked. Prefer supplied MIDI or isolated tracks to guesses about buried parts. Respect the requested scope and the source material's usage rights.

A model with audio input can listen and revise notation or code. A producer can also arrange recorded clips on separate tracks. Verify what is actually editable by changing **one note** and rendering it again. A stem is audio, MIDI carries events, and MusicXML carries notation. Preserve the source, patch mapping, automation and a reference mix if another editor needs the same sound.

### Make the players believable

- Set voicings, playable ranges, breaths and rests for the chosen instruments. Let a cello answer a rising line with contrary motion when the harmony allows.
- Shape velocity for the attack and expression for the sustained phrase. Listen for repeated identical bow attacks, implausible chord stretches, unbroken pedal and identical accents. Use recorded articulations or a better instrument when velocity alone cannot change the attack.
- Compare slow patches by ear around a downbeat. Compensate their audible onset with intentional pre-roll inside a common export window. Randomly moving every onset can destroy the groove.
- Preserve intentional initial rests. Export from one origin, with the same tempo map, rate and frame count for each layer of a section. Use one gain reference. If effects are shared, keep a separate return or recreate it at runtime. Compare the unity sum to the intended **pre-master** mix when they share the same signal path. Independent normalization and repeated master compression destroy that comparison.

## Generate variations at scale

For reproducible game themes, write a small musical vocabulary and generate note events from it. Separate the theme seed, mood, visit, phrase and performance choices. Test that several seeds change actual notes and rhythms. Keep versioned examples and listen again after changing the rules. For the offline Tides player and batch MIDI generator, use **game-music-adaptive** and its `references/tides.md`.

## Try the included four-phrase score

The [render recipe](references/render.md) uses Node, Tone.js MIDI and FluidSynth. It produces four editable, interchangeable 6/8 phrases with five roles each. It includes a sparse answer, CC11 swells, exact body and tail lengths, and a manifest per phrase. No paid service or game-engine dependency is required. Adapt the roles and phrase graph to the project.

For another editor, preserve the editable source there and export the same common-origin stems. Keep the engine independent of that editor. Record tool versions, bank and sample provenance, patches, source hashes and export settings. Check redistribution terms separately for music, raw samples, presets and tools.

For runtime scheduling use **game-music-adaptive**. For checking WAVs and judging the result over a long play session use **game-music-review**. A useful handoff includes the playable mix, editable parts, stem identities, allowed joins and what remains unheard or unverified.
