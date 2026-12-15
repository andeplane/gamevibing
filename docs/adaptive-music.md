# Designing adaptive game music

Research notes, 15 December 2026. The [composition](../skills/game-music-composition/SKILL.md), [adaptive playback](../skills/game-music-adaptive/SKILL.md) and [review](../skills/game-music-review/SKILL.md) skills put these findings into practice. All three work with an existing score. None requires a particular AI model.

## What changed our approach

A depth slider solves an abrupt switch. It cannot vary the tune during a long, level swim. Run two independent decisions. Move the instrumental balance continuously with the player. At a **musical** exit, select another written phrase, thin the arrangement or leave space for the world. Use listening history for the latter. A change of one metre should never be the reason to restart the song.

Imagine an exploration level. At the entrance the player hears a plucked figure. As they descend, the plucks give way to sustained strings while the same bar continues. At a fork the harmony can go two ways. A bell answers only after a discovery. On the return trip the score remembers which answer was just heard. A warning still speaks immediately, even if the next musical exit is several seconds away.

## Recent reports and what to test

The posts below describe their authors' experiences. X examples were read through public mirrors or reporting. No claim here depends on a viral video's playback quality.

| Date | Evidence | Consequence for the workflow |
| --- | --- | --- |
| Dec 15 | A musician describes revising tuning and stereo balance in an old tracker file on [Reddit](https://www.reddit.com/r/ChatGPT/comments/1yl8096/using_astra_63s_new_ability_to_hear/). | Retain the source. Make one edit and check that the original phrase survives. The author did not supply a controlled accuracy test. |
| Dec 14 | The [Reason demo author](https://www.reddit.com/r/vibecoding/comments/1ykx78j/not_sure_if_everyone_is_aware_of_how_good_astra/) reports using a custom integration and arranging rendered clips. A [different transcription example](https://www.reddit.com/r/OpenAI/comments/1ykvzhs/absolutely_floored_63_astra_as_a_full_musical/) targeted separate MusicXML parts. | Specify whether the recipient needs note edits, notation or mix control. Ask for a round trip through the target editor. |
| Dec 14 | In [Show HN](https://news.ycombinator.com/item?id=50884859), the 128 Computer author describes building a studio around Strudel and Astra. The [source repository](https://github.com/128-Computer/studio) documents named patterns in a song file and an interactive mixer. | Use diffable musical source and a fast audition loop. Check sample pack terms separately. The studio is an alternative authoring tool, independent of this example. |
| Dec 14 | The [music-skill release](https://github.com/owoevan-dev/music-skill/releases/tag/v0.16.0) and [project notes](https://github.com/owoevan-dev/music-skill) describe instrumental rendering, per-part revision and game exports. | Compare stems before nonlinear mastering. Keep notes and rendering choices reproducible so a single revision is inexpensive. |
| Dec 13 | [Discussion of an Astra music demo on HN](https://news.ycombinator.com/item?id=50875425) raises the problem of articulation. [Bilawal Sidhu's X example](https://x.com/bilawalsidhu/status/2132140356338593848) used accompaniment around a played riff, as [reported here](https://www.aimusicpreneur.com/ai-tools-news/gpt-6-3-astra-6-music-builds-first-3-days-2026/). | Preserve the strongest performance. Judge attacks, releases and dynamics in isolation and in context. Accompaniment from another take needs alignment and musical review. |
| Dec 11–12 | [Kieran Klaassen's X thread](https://x.com/kieranklaassen/status/2131499602310472147) describes building strings around piano and listening after edits ([mirror](https://xitter.gq/kieranklaassen/status/2131499602310472147)). [Additional demos](https://themusic.tech/news/gpt-6-3-astra-music-transcription-tabs-scores-audio-apps-x) range from transcription to synthesis. | Work on a short call and answer, change one part, render, listen and keep the preferred take. [The model documentation](https://developers.openai.com/api/docs/models/gpt-6.3-astra) lists audio as input. This project uses an explicit renderer. |
| Dec 10 | An [r/GameAudio composer](https://www.reddit.com/r/GameAudio/comments/1yhk6qj/procedural_audio_how_far_do_you_actually_take_it/) describes testing neighbors of four-bar modules with several melodic and harmonic choices, streaming layers and overlapping tails. They still heard occasional awkward voice leading. | Make a transition graph and audition each permitted direction. For four mutually compatible phrases without self-loops there are twelve joins. |

## Techniques with a longer track record

- [Winifred Phillips on hybrid scoring](https://winifredphillips.wpcomstaging.com/2021/11/15/hybrid-horizontal-vertical-structure-for-game-music-composers-from-spyder-to-sackboy-gdc-2021/) connects layered orchestration with section changes. [The composer of Creaks](https://blog.playstation.com/2020/07/22/composing-the-self-generating-soundtrack-for-creaks/) ties controlled variation to player progress. Together they suggest writing options around the actual time a player can spend in a room.
- [PlatinumGames' paired examples](https://www.platinumgames.com/official-blog/article/9581) demonstrate an intermediate timbre when a transition is uncertain. Try that technique when a state can reverse quickly. Keep an unprocessed mix for comparison.
- [A discussion of release tails](https://www.reddit.com/r/GameAudio/comments/1vnpu4h/music_loops_are_really_two_separate_problems_and/) and [a developer's report of late fades](https://www.reddit.com/r/GameMusicComposition/comments/1y0dmt8/indie_dev_wants_combat_music_that_loops/) show why matching sample counts is only the first check. Listen around the downbeat and where the previous release ends.

## From a recorded cue to a playable generator

[Tides](../skills/game-music-adaptive/references/tides.md) lets you hear the difference between a long-lived mood and a short reaction. It generates editable notes from a seed and performs them with Web Audio. Its tour covers twelve moods. Quiet keeps the clock going and leaves room for the game. The reference includes the event mapping, scheduling policy, instrument adapter and a batch MIDI exporter.

## What was actually tested in the recorded phrase example

The included example uses fresh MIDI, five instruments per phrase and a GeneralUser GS bank. Four different 12-second bodies each have two seconds of release. It is a short comparison set. The shared cadence remains recognizable. A longer experience needs additional families of phrases, varied cadence spacing, a place for silence and trials with real players.

- Node 22 rendered 20 stereo PCM16 WAVs at 44.1 kHz. Each had 529200 musical frames plus 88200 release frames. The reviewer checked shape, nonzero samples, summed peaks and decoded cost. The authoring test used [GeneralUser GS](https://github.com/mrbumpy409/GeneralUser-GS) with SHA-256 `9575028c7a1f589f5770fccc8cff2734566af40cd26ed836944e9a5152688cfe`. No bank is bundled.
- A deterministic 150-phrase simulation used every legal edge with no recurrence in the two most recent choices. The **separate** listening test used four-second excerpts centered on these joins, in order — `reach arch reach turn reach rest arch turn arch rest turn rest reach`. This short path deliberately revisits IDs sooner than the normal picker to cover every directed edge.
- In Chromium, the first five voices started together. The next five started twelve seconds later with the old voices still playing. Sweeping intensity produced no extra starts. The browser checks covered pause, resume, stop, missing files and five screen widths. Simulated backgrounding during load and stopping during a pending resume produced no unwanted starts. At a 48 kHz context rate the preloaded demo cost about 103 MiB of decoded sample data. This excludes browser overhead and is not a mobile memory target.
- These checks do not establish musical quality over a long play session, hardware speaker balance, audio focus on a phone or production streaming performance.
