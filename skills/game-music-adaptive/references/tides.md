# Tides • Generating and directing a game score

Tides is a playable example of the whole path from a theme to game events. It makes new notes locally using authored musical rules. The [instrument adapter](../assets/ensemble.mjs) plays 61 recordings from [Versilian Studios’ VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/), distributed under [CC0](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE). The [sample index](../assets/recordings/index.json) lists source paths, modifications and playback roots. It includes an upright piano, harp, viola section, bowed and short cellos, double bass, marimba, glockenspiel and percussion. No model, API key or external sample download is required.

## Separate the piece, version and mood

A piece has its own melody, rhythm, harmony and instrumentation. A version number varies that music. A mood expresses game state. Hold two of these fixed when auditioning the third.

| Piece | ID | Listen for |
| --- | --- | --- |
| Lantern Bay | `lantern` | Piano over broad string chords. Version 71 recalls the original demo. |
| Glass Reef | `reef` | A rising harp figure curling back down over a sparse piano response |
| The Long Return | `return` | Low bowed melody with long notes and a minor progression |
| Sunlit Shoals | `shoals` | Offbeat marimba figures over a short cello pulse |
| Northern Lights | `north` | A high piano echo over open strings |
| Harbor Waltz | `harbor` | Violas over three piano beats within the shared six-eighth bar |

The [piece library](../assets/pieces.mjs) supplies written motifs and accompaniments. Lantern Bay retains the original seed-driven writing. The [shuffle helper](../assets/playlist.mjs) keeps a cycle of heard pieces separate from the random choices inside each piece. Automatic draws use every piece before refilling the cycle. The last piece of one cycle cannot immediately open the next. Manual choices and pins may repeat.

## Play it

Run these commands in the installed `game-music-adaptive/assets` directory with Node 22 or newer. Choose unused output paths outside the skill.

```sh
node --test *.test.mjs
node bundle.mjs "$HOME/Tides.html"
```

Open the resulting HTML file in a browser. It contains its own code and works offline. Alternatively serve the assets directory over localhost and open `tides.html`.

1. Press **Auto tour**. At the default pace each mood lasts eight bars or 20 seconds, with Suspense at 1:00, Scary at 1:20 and Chase at 1:40. The first pass lasts four minutes. The three timing controls remember your selections when local storage is available.
2. Select **Calm**, then **Scary**, then **Relief**. The highlight marks the request. The large title changes with playback. Click **Discovery** during a phrase. It adds an immediate musical answer while the bar continues. Use **Quiet** to hear reactions alone after the last release fades.
3. Hold a mood for at least 32 bars. Move Intensity to change the instrumental balance or solo a part to hear the written rests. Some moods leave out entire parts. Clear Solo to hear the ensemble again.
4. Leave Calm selected and use **Next piece**. Choosing a piece directly in the menu holds the version number constant. **Vary** changes the version. You can also enter a number and press Enter.
5. **Pause** keeps your place. **Stop** followed by **Play** shuffles to another piece and version. **Pin** holds your selection for replay. A pinned choice, rotation rate and listening history survive reloads where the browser allows local storage.
6. **Change piece** defaults to every 80 seconds. Choose 20, 40, 80 or 160 seconds, or switch only on a new play. Auto tour holds one composition to compare moods. Quiet suspends rotation. The same transition system handles changes of mood, piece and version.

## Shape the transitions

- **Tour passage** controls the dwell time of each automatically selected mood. Choose 10, 20, 30, 40, 60 or 80 seconds. Changing the setting keeps the current position. Shortening it below elapsed time advances at the next available bar. A manual selection leaves the tour and holds that mood.
- **Transition** sets a 1.25, 2.5 or 5 second blend. The director commits on the next available downbeat. A string or cello carries a note shared by both chords. When the chords share no pitches, the closest step into the new chord takes its place. The next arrangement eases in with percussion entering last. A second change releases an unfinished bridge. Quiet lets the previous harmony decay and admits reactions.
- **Reaction** sets a 1.25, 2.5, 3.75 or 5 second musical gesture. The first attack is immediate. A quieter second instrument answers it. The sample and room decay can continue after the phrase. The setting applies to the next trigger.

## What is generated

[score.mjs](../assets/score.mjs) contains the authored vocabulary. Each mood specifies its mode, harmonic routes, rhythmic cells, lead role, register and density. The seed chooses a tonic and controls variants of a call and answer. The generator develops these shapes using chord tones, rhythmic changes, contrary motion, accents, ornamentation and rests. An eight-bar section can introduce an answering voice, thin the texture or change the accompaniment. Note choices also depend on the mood, bar and visit. A dedicated deterministic random stream keeps game logic independent.

Each bar is six eighth notes at 72 quarter notes per minute. This common grid allows a direct transition between any two moods. Faster moods subdivide the pulse. The clock keeps running through quiet sections. The arrangement can continue beyond 32 bars, though the harmonic vocabulary and 32-bar form will become recognizable. Extend these rules with additional themes, meters, silence and longer scene forms after listening to real play sessions. Different seeds can share material.

## Generate a batch

```sh
node generate.mjs "$HOME/Theme-71" 71 32 3
node generate.mjs "$HOME/Tides-Library" 71 32 1 all
```

Arguments are a new directory, version, bars per mood, number of variations and optional piece ID or `all`. The first example creates 36 Lantern Bay arrangements and eight cue previews. The second exports all six pieces with twelve moods and eight cue previews each, totaling 120 MIDI files. Both write a manifest. Quiet has no notes. The previews use the starting Calm harmony. Live cues adapt to the harmony at trigger time. Keep the generator revision and seed together to reproduce a particular score.

The player exports the first 32 bars of the currently audible variation. It preserves note events, timing, velocity and separate active instrument tracks. It omits live reactions, transitional voices, mixer changes, sampled timbres and pitch effects. The general MIDI bell role uses celesta in external players. [midi.mjs](../assets/midi.mjs) uses type 1 MIDI with a General MIDI percussion track on channel 10 when needed. A DAW or GM-compatible renderer can play these files. The separate melodic stem renderer in **game-music-composition** rejects percussion. Filter out `voice === 'drums'` before encoding for that tool and handle percussion separately.

## Send game events

The demo exposes `window.tides`. After a user gesture starts playback, try these separately.

```js
tides.setTrack('reef',71);   // choose a piece and repeatable version
tides.handle('stalked');      // enter Suspense at the next available bar
tides.react('discovery');     // add a short answer now
tides.handle('pursuit');      // enter Chase
tides.setMood('relief');      // request a mood directly
tides.setTiming({tourBars:16, transitionSeconds:5, cueSeconds:2.5});
tides.state();                // inspect live, pending and target
```

For an actual game, import the director and instruments directly. Use your existing context and music bus after unlock. The host owns pause, volume, persistence and teardown.

```js
import {director} from './director.mjs';
import {ensemble,loadBank} from './ensemble.mjs';

export async function startMusic(context, musicBus, seed, signal) {
  const bank = await loadBank(context, signal);
  signal?.throwIfAborted();
  const band = ensemble(context, musicBus, bank);
  band.mix(.57, null, .76);
  const score = director(context, band.play, {
    mood:'calm', track:'reef', seed, onTransition:band.transition,
    timing:{tourBars:8, transitionSeconds:2.5, cueSeconds:2.5}
  });
  score.start();
  const timer = setInterval(score.pump, 40);
  return {
    event: score.handle,
    setTiming: score.setTiming,
    mood: score.setMood,
    piece: score.setTrack,
    intensity(value) { band.mix(value, null, .76); }, // 0 to 1
    close() { clearInterval(timer); score.dispose(); band.dispose(); }
  };
}
```

For automatic rotation in a game, give the director `trackBars:32` and a `nextTrack(currentId, seed)` callback returning `{track, seed}`. The host can choose a library per location and hold a signature piece during an encounter with `score.setRotation(0)`. Keep listening history in the save game to carry it across visits. The director defaults to Lantern Bay with rotation off for compatibility with existing integrations.

Serve the recordings folder beside the example page when using modules. `bundle.mjs` inlines the MP3 data in a single HTML file. The compressed sample folder is about 2.4 MB. Budget the decoded samples separately at the device sample rate. Stop pending loads with an AbortController when leaving a scene. Cache the decoded bank across music changes and keep music separate from the effects bus.

The [director](../assets/director.mjs) schedules notes on the audio clock. The 40 ms timer feeds a 130 ms look-ahead window. The last request before commitment wins. A change after commitment waits for the following bar. Long stalls re-anchor once. Keep urgent feedback on the game's independent effects bus. Music can be muted, delayed or busy. The example rejects reactions within 420 ms of any reaction. It blocks repeats of the same cue for 72% of its original duration.

| Game situation | Example event | Sustained mood |
| --- | --- | --- |
| Home, base, inventory, rest | `safe` | Calm |
| Reveal, landmark, first sight | `vista` | Wonder |
| Mini-game, companions, comedy | `play` | Playful |
| Travel, traversal, exploration | `explore` | Adventure |
| Puzzle, clue, unfamiliar area | `clueNearby` | Mystery |
| Stealth, hidden threat | `stalked` | Suspense |
| Horror, dread, danger revealed | `horror` | Scary |
| Escape, race, countdown | `pursuit` | Chase |
| Sustained confrontation | `encounter` | Battle |
| Grief, aftermath, separation | `mourn` | Sorrow |
| Reunion, rescue, recovery | `regroup` | Relief |
| Goal, victory, celebration | `win` | Triumph |
| Dialogue, ambient break | `dialogue` | Quiet |

| Momentary event | `found` | `solved` | `pickup` | `danger` | `startled` | `dodged` | `failed` | `checkpoint` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reaction | Discovery | Secret | Reward | Warning | Surprise | Close call | Setback | Success |

Choose the winning sustained state in game logic. For example, an active pursuit can outrank ordinary exploration, and the game can request Relief only after danger has stayed absent. Trigger rewards on the edge of a meaningful event. Avoid firing cues every frame. Add mappings for the game's actual situations. No fixed list covers every genre.

## Check the result

Time every directed pair with the included tests. Verify representative transitions by ear and in a real browser too. Exercise rapidly reversed requests, pause, stops with notes scheduled, low volume, backgrounding and a delayed timer. Verify a saved MIDI file against the heard variation using an independent parser. Compare different seeds after ignoring velocity and tiny timing offsets. A unique note sequence alone cannot establish that a listener will prefer it.

The approach draws on [Returnal’s location themes](https://blog.playstation.com/2021/04/09/the-music-of-returnal-an-interview-with-composer-bobby-krlic/), [Creaks’ melodic variation](https://blog.playstation.com/2020/07/22/composing-the-self-generating-soundtrack-for-creaks/), [Nour’s action-linked harmony](https://blog.playstation.com/2021/03/17/nour-play-with-your-foods-sous-chef-an-interactive-soundtrack/) and [Godot’s transition rules](https://docs.godotengine.org/en/stable/classes/class_audiostreaminteractive.html).
